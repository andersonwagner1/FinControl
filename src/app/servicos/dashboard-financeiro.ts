import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, forkJoin, map, Observable, throwError } from 'rxjs';
import { RetornoApi } from '../modelos/banco-conta-disponivel';
import { LinhaDashboardFinanceiro } from '../modelos/dashboard-financeiro';
import { LinhaTabelaDashboard, SankeyFinanceiro } from '../modelos/movimentacao-financeira';

interface MovimentoApi {
  id: number;
  dtMovimentacao: string | null;
  nrDia: number | null;
  vlCredito: number | null;
  vlDebito: number | null;
  vlSaldo: number | null;
  dsObservacao: string | null;
  icSituacao: 'SIM' | 'NAO';
  bancoContaId: number | null;
  competenciaId: number | null;
  tipoMovimentacaoId: number | null;
  investimentoId: number | null;
}

interface BancoContaApi {
  id: number;
  bancoId: number | null;
  contaId: number | null;
}

interface BancoApi {
  id: number;
  dsBanco: string;
}

interface ContaApi {
  id: number;
  dsConta: string;
}

interface CategoriaApi {
  id: number;
  dsCategoria: string;
  icTipo: string;
}

interface TipoMovimentacaoApi {
  id: number;
  dsTipoMovimentacao: string;
  categoriaId: number | null;
  icRelatorio: string | null;
  icTipoMovimentacao: string;
}

interface InvestimentoApi {
  id: number;
  dsInvestimento: string;
}

interface CompetenciaApi {
  id: number;
  nrAno: number;
  nrMes: number;
}

export interface DetalheTabelaDashboard {
  bancoConta: string;
  valor: number;
  dsTipoMovimentacao: string;
}

@Injectable({ providedIn: 'root' })
export class ServicoDashboardFinanceiro {
  private readonly http = inject(HttpClient);
  private readonly enderecoApi = 'http://localhost:8080/api';

  consultar(): Observable<LinhaDashboardFinanceiro[]> {
    return forkJoin({
      movimentos: this.listar<MovimentoApi>('/movimentacoes'),
      bancosContas: this.listar<BancoContaApi>('/bancos-contas'),
      bancos: this.listar<BancoApi>('/bancos'),
      contas: this.listar<ContaApi>('/contas'),
      categorias: this.listar<CategoriaApi>('/categorias-movimentacao'),
      tipos: this.listar<TipoMovimentacaoApi>('/tipos-movimentacao'),
      investimentos: this.listar<InvestimentoApi>('/investimentos'),
      competencias: this.listar<CompetenciaApi>('/competencias'),
    }).pipe(
      map(({ movimentos, bancosContas, bancos, contas, categorias, tipos, investimentos, competencias }) => {
        const contasPorId = new Map(contas.map((conta) => [conta.id, conta.dsConta]));
        const bancosPorId = new Map(bancos.map((banco) => [banco.id, banco.dsBanco]));
        const bancosContasPorId = new Map(bancosContas.map((vinculo) => [vinculo.id, vinculo]));
        const categoriasPorId = new Map(categorias.map((categoria) => [categoria.id, categoria]));
        const tiposPorId = new Map(tipos.map((tipo) => [tipo.id, tipo]));
        const investimentosPorId = new Map(investimentos.map((investimento) => [investimento.id, investimento.dsInvestimento]));
        const competenciasPorId = new Map(competencias.map((competencia) => [competencia.id, competencia]));

        return movimentos
          .filter((movimento) => movimento.icSituacao === 'SIM')
          .map((movimento): LinhaDashboardFinanceiro => {
            const vinculo = movimento.bancoContaId === null ? undefined : bancosContasPorId.get(movimento.bancoContaId);
            const tipo = movimento.tipoMovimentacaoId === null ? undefined : tiposPorId.get(movimento.tipoMovimentacaoId);
            const categoria = tipo?.categoriaId === null || tipo?.categoriaId === undefined
              ? undefined
              : categoriasPorId.get(tipo.categoriaId);
            const competencia = movimento.competenciaId === null
              ? undefined
              : competenciasPorId.get(movimento.competenciaId);
            const data = this.normalizarData(movimento.dtMovimentacao);
            const dia = data ? Number(data.slice(8, 10)) : movimento.nrDia ?? 0;
            const mes = data ? Number(data.slice(5, 7)) : competencia?.nrMes ?? 0;
            const ano = data ? Number(data.slice(0, 4)) : competencia?.nrAno ?? 0;

            return {
              id: movimento.id,
              idConta: vinculo?.contaId ?? null,
              idBanco: vinculo?.bancoId ?? null,
              bancoContaId: movimento.bancoContaId,
              bancoConta: vinculo
                ? `${bancosPorId.get(vinculo.bancoId ?? -1) ?? 'Banco'} / ${contasPorId.get(vinculo.contaId ?? -1) ?? 'Conta'}`
                : 'Não identificado',
              dsObservacao: movimento.dsObservacao ?? '',
              dtMovimentacao: data,
              nrDia: dia,
              nrMes: mes,
              nrAno: ano,
              vlCredito: movimento.vlCredito ?? 0,
              vlDebito: movimento.vlDebito ?? 0,
              vlSaldo: movimento.vlSaldo,
              idTipoMovimentacao: movimento.tipoMovimentacaoId,
              dsTipoMovimentacao: tipo?.dsTipoMovimentacao ?? 'Não identificado',
              icRelatorio: tipo?.icRelatorio ?? '',
              dsCategoria: categoria?.dsCategoria ?? 'Não categorizado',
              icTipo: categoria?.icTipo ?? this.mapearTipo(tipo?.icTipoMovimentacao ?? ''),
              dsInvestimento: movimento.investimentoId === null
                ? ''
                : investimentosPorId.get(movimento.investimentoId) ?? '',
            };
          });
      }),
      catchError((erro: unknown) => this.tratarErroHttp(erro)),
    );
  }

  consultarTabela(ano: number, bancoContaId = 0): Observable<LinhaTabelaDashboard[]> {
    return this.http.get<RetornoApi<LinhaTabelaDashboard[]>>(
      `${this.enderecoApi}/dashboard/tabela/${ano}/${bancoContaId}`,
    ).pipe(
      map((resposta) => {
        if (!resposta.sucesso || !Array.isArray(resposta.valor)) {
          throw new Error(resposta.mensagem || 'A API retornou uma tabela mensal inválida.');
        }
        return resposta.valor;
      }),
    );
  }

  consultarDetalhamento(ano: number, mes: number, icRelatorio: string): Observable<DetalheTabelaDashboard[]> {
    return this.http.get<RetornoApi<DetalheTabelaDashboard[]>>(
      `${this.enderecoApi}/dashboard/tabela-detalhe/${ano}/${mes}/${icRelatorio}`,
    ).pipe(
      map((resposta) => {
        if (!resposta.sucesso || !Array.isArray(resposta.valor)) {
          throw new Error(resposta.mensagem || 'A API retornou um detalhamento invÃ¡lido.');
        }
        return resposta.valor;
      }),
    );
  }

  consultarSankey(ano: number, mes: number): Observable<SankeyFinanceiro> {
    return this.http.get<any>(
      `${this.enderecoApi}/dashboard/sanky/${ano}/${mes}`,
    ).pipe(
      map((resposta) => {
        const objeto = resposta && typeof resposta === 'object'
          ? resposta as Record<string, unknown>
          : {};
        if (objeto['sucesso'] === false) {
          throw new Error(String(objeto['mensagem'] ?? 'A API retornou um fluxo Sankey invalido.'));
        }
        const valor = objeto['valor'] ?? resposta;
        if (objeto['sucesso'] === false && !objeto['valor']) {
          throw new Error(resposta.mensagem || 'A API retornou um fluxo Sankey inválido.');
        }
        return this.normalizarSankey(valor as SankeyFinanceiro);
      }),
    );
  }

  private listar<T>(recurso: string): Observable<T[]> {
    return this.http.get<RetornoApi<T[]>>(`${this.enderecoApi}${recurso}`).pipe(
      map((resposta) => {
        if (!resposta.sucesso || !Array.isArray(resposta.valor)) {
          throw new Error(resposta.mensagem || `A API retornou uma lista inválida para ${recurso}.`);
        }
        return resposta.valor;
      }),
    );
  }

  private normalizarSankey(valor: SankeyFinanceiro): SankeyFinanceiro {
    const bruto = (valor ?? {}) as unknown;
    const objeto = bruto && typeof bruto === 'object' && !Array.isArray(bruto)
      ? bruto as Record<string, unknown>
      : {};
    const dados = objeto['data'] && typeof objeto['data'] === 'object' && !Array.isArray(objeto['data'])
      ? objeto['data'] as Record<string, unknown>
      : objeto;
    const listaArestas = Array.isArray(bruto) ? bruto : undefined;
    const arestas = dados['links'] ?? dados['ligacoes'] ?? listaArestas ?? [];
    const nodes = dados['nodes'] ?? dados['nos'] ?? this.criarNosSankey(arestas);
    return {
      nodes: Array.isArray(nodes) ? nodes.map((no) => {
        const item = (no ?? {}) as Record<string, unknown>;
        const name = String(item['name'] ?? item['id'] ?? '');
        return { name, label: String(item['label'] ?? item['name'] ?? item['id'] ?? name) };
      }).filter((no) => no.name) : [],
      links: Array.isArray(arestas) ? arestas.map((link) => {
        const item = (link ?? {}) as Record<string, unknown>;
        return {
          source: String(item['source'] ?? item['origem'] ?? ''),
          target: String(item['target'] ?? item['destino'] ?? ''),
          value: Number(item['value'] ?? item['valor'] ?? 0),
        };
      }).filter((link) => link.source && link.target) : [],
      totalEntradas: Number(dados['totalEntradas'] ?? 0),
      totalSaidas: Number(dados['totalSaidas'] ?? 0),
      saldoRemanescente: Number(dados['saldoRemanescente'] ?? 0),
      deficit: Number(dados['deficit'] ?? 0),
    };
  }

  private criarNosSankey(arestas: unknown): Array<{ name: string; label: string }> {
    const nomes = new Set<string>();
    if (Array.isArray(arestas)) {
      for (const aresta of arestas) {
        const item = (aresta ?? {}) as Record<string, unknown>;
        const origem = String(item['source'] ?? item['origem'] ?? '');
        const destino = String(item['target'] ?? item['destino'] ?? '');
        if (origem) nomes.add(origem);
        if (destino) nomes.add(destino);
      }
    }
    return [...nomes].map((name) => ({ name, label: name }));
  }

  private mapearTipo(tipo: string): string {
    switch (tipo) {
      case 'CREDITO': return 'C';
      case 'DEBITO': return 'D';
      case 'APLICACAO': return 'A';
      case 'RESGATE': return 'R';
      default: return '';
    }
  }

  private normalizarData(data: string | null): string | null {
    if (!data) {
      return null;
    }
    const isoDate = /^(\d{4}-\d{2}-\d{2})/.exec(data);
    if (isoDate) {
      return isoDate[1];
    }
    const date = new Date(data);
    return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
  }

  private tratarErroHttp(erro: unknown): Observable<never> {
    if (erro instanceof HttpErrorResponse && erro.status === 0) {
      return throwError(() => new Error('Não foi possível conectar à API. Verifique se o servidor está em execução.'));
    }
    return throwError(() => erro);
  }
}
