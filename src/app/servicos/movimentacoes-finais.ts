import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, throwError } from 'rxjs';
import { RetornoApi } from '../modelos/banco-conta-disponivel';
import { MovimentacaoFinalMensal, ResumoMovimentacaoFinal } from '../modelos/resumo-movimentacao-final';

interface SaldoFinalDto {
  bancoContaId: number;
  mes: number;
  ano: number;
  saldoFinal: number;
}

export interface BasAbraFechaBancoConta {
  bancoContaId: number;
  competenciaId: number;
}

@Injectable({ providedIn: 'root' })
export class ServicoMovimentacoesFinais {
  private readonly http = inject(HttpClient);
  private readonly enderecoApi = 'http://localhost:8080/api';

  consultar(ano: number, mes: number, bancoId: number, contaId: number): Observable<ResumoMovimentacaoFinal> {
    const parametros = new HttpParams()
      .set('ano', ano)
      .set('mes', mes)
      .set('bancoId', bancoId)
      .set('contaId', contaId);

    return this.http
      .get<RetornoApi<ResumoMovimentacaoFinal>>(`${this.enderecoApi}/movimentacoes-finais/consulta`, { params: parametros })
      .pipe(
        map((resposta) => {
          if (!resposta.sucesso || !resposta.valor) {
            throw new Error(resposta.mensagem || 'A API retornou um resumo financeiro inválido.');
          }
          return resposta.valor;
        }),
        catchError((erro: unknown) => {
          if (erro instanceof HttpErrorResponse && erro.status === 0) {
            return throwError(() => new Error('Não foi possível conectar à API. Verifique se o servidor está em execução.'));
          }
          if (erro instanceof HttpErrorResponse && erro.status === 404) {
            return throwError(() => new Error('Não há saldo final cadastrado para a combinação selecionada.'));
          }
          return throwError(() => erro);
        }),
      );
  }

  listar(ano: number, bancoId: number, contaId: number): Observable<MovimentacaoFinalMensal[]> {
    const parametros = new HttpParams()
      .set('ano', ano)
      .set('bancoId', bancoId)
      .set('contaId', contaId);
    return this.http.get<RetornoApi<MovimentacaoFinalMensal[]> | MovimentacaoFinalMensal[]>(`${this.enderecoApi}/movimentacoes-finais/consulta/ano`, { params: parametros }).pipe(
      map((resposta) => {
        const valor = this.ehRetornoApi(resposta) ? resposta.valor : resposta;
        if (!Array.isArray(valor) || (this.ehRetornoApi(resposta) && !resposta.sucesso)) throw new Error('A API retornou uma lista inválida de movimentações finais.');
        return valor;
      }),
      catchError((erro: unknown) => this.tratarErro(erro)),
    );
  }

  ajustarSaldoFinal(bancoContaId: number, mes: number, ano: number, saldoFinal: number): Observable<void> {
    const dto: SaldoFinalDto = {
      bancoContaId: Number(bancoContaId),
      mes: Number(mes),
      ano: Number(ano),
      saldoFinal: Number(saldoFinal),
    };
    const parametros = new HttpParams()
      .set('bancoContaId', dto.bancoContaId)
      .set('mes', dto.mes)
      .set('ano', dto.ano)
      .set('saldoFinal', dto.saldoFinal);

    return this.http
      .post<RetornoApi<unknown>>(`${this.enderecoApi}/movimentacoes-finais/saldo-final`, dto, { params: parametros })
      .pipe(
        map((resposta) => {
          if (!resposta.sucesso) {
            throw new Error(resposta.mensagem || 'A API não confirmou o ajuste do saldo final.');
          }
        }),
        catchError((erro: unknown) => this.tratarErro(erro)),
      );
  }

  fecharOuAbrirMes(bancoContaId: number, competenciaId: number): Observable<unknown> {
    const dto: BasAbraFechaBancoConta = {
      bancoContaId : Number(bancoContaId),
      competenciaId: Number(competenciaId),
    };
    
    return this.http.put<unknown>(`${this.enderecoApi}/movimentacoes-finais/fechamento`, dto);
  }

  private ehRetornoApi(resposta: RetornoApi<unknown> | unknown): resposta is RetornoApi<unknown> {
    return typeof resposta === 'object' && resposta !== null && 'sucesso' in resposta && 'valor' in resposta;
  }

  private tratarErro(erro: unknown): Observable<never> {
    if (erro instanceof HttpErrorResponse && erro.status === 0) return throwError(() => new Error('Não foi possível conectar à API. Verifique se o servidor está em execução.'));
    return throwError(() => erro);
  }
}
