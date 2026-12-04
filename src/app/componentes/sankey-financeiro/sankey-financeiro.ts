import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import type { EChartsOption } from 'echarts';
import { NgxEchartsModule } from 'ngx-echarts';
import {
  LinhaTabelaDashboard,
  MovimentacaoFinanceira,
  SankeyFinanceiro,
} from '../../modelos/movimentacao-financeira';
import { DetalheTabelaDashboard, ServicoDashboardFinanceiro } from '../../servicos/dashboard-financeiro';

type TipoDetalhamento = 'INICIAL' | 'CREDITO' | 'RENDA' | 'MENSAL' | 'DEBITO' | 'APLICACAO' | 'RESGATE' | 'RENDIMENTO' | 'RENDIMENTO_NEGATIVO' | 'FINAL';

@Component({
  selector: 'app-sankey-financeiro',
  imports: [CurrencyPipe, NgxEchartsModule],
  templateUrl: './sankey-financeiro.html',
  styleUrl: './sankey-financeiro.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComponenteSankeyFinanceiro {
  private readonly servico = inject(ServicoDashboardFinanceiro);
  readonly movimentacoes = input<readonly MovimentacaoFinanceira[]>([]);
  readonly linhasMensais = input<readonly LinhaTabelaDashboard[]>([]);
  readonly ano = input(new Date().getFullYear());
  readonly mes = input(new Date().getMonth() + 1);
  readonly saldoAnterior = input(0);
  readonly temaEscuro = input(false);
  protected readonly modalAberto = signal(false);
  protected readonly carregandoDetalhe = signal(false);
  protected readonly erroDetalhe = signal(false);
  protected readonly detalhe = signal<DetalheTabelaDashboard[]>([]);
  protected readonly tituloDetalhe = signal('');
  protected readonly fluxo = signal<SankeyFinanceiro>({
    nodes: [], links: [], totalEntradas: 0, totalSaidas: 0, saldoRemanescente: 0, deficit: 0,
  });
  protected readonly linhasMensaisFiltradas = computed(() => this.linhasMensais());
  private requisicaoSankey = 0;
  private readonly carregarFluxoSankey = effect(() => {
    const ano = this.ano();
    const mes = this.mes();
    if (!Number.isInteger(ano) || !Number.isInteger(mes) || mes < 1 || mes > 12) return;

    const requisicao = ++this.requisicaoSankey;
    this.servico.consultarSankey(ano, mes).subscribe({
      next: (fluxo) => {
        if (requisicao === this.requisicaoSankey) this.fluxo.set(fluxo);
      },
      error: () => {
        if (requisicao === this.requisicaoSankey) {
          this.fluxo.set({ nodes: [], links: [], totalEntradas: 0, totalSaidas: 0, saldoRemanescente: 0, deficit: 0 });
        }
      },
    });
  });
  protected readonly opcoes = computed<EChartsOption>(() => {
    const fluxo = this.fluxo();
    const nodes = Array.isArray(fluxo?.nodes) ? fluxo.nodes : [];
    const links = Array.isArray(fluxo?.links) ? fluxo.links : [];
    const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
    const rotulos = new Map(nodes.map((no) => [no.name, no.label]));

    return {
      aria: { enabled: true, description: 'Fluxo das entradas, saídas e saldo da conta corrente no período.' },
      tooltip: {
        trigger: 'item',
        formatter: (parametros) => {
          if (Array.isArray(parametros)) {
            return '';
          }
          const item = parametros as {
            dataType?: string;
            name?: string;
            value?: number;
            data?: { source?: string; target?: string; value?: number };
          };
          if (item.dataType === 'edge' && item.data) {
            const origem = rotulos.get(item.data.source ?? '') ?? item.data.source ?? '';
            const destino = rotulos.get(item.data.target ?? '') ?? item.data.target ?? '';
            return `${origem} → ${destino}<br/>${moeda.format(item.data.value ?? 0)}`;
          }
          return `${rotulos.get(item.name ?? '') ?? item.name ?? 'Movimentação'}<br/>${moeda.format(item.value ?? 0)}`;
        },
      },
      series: [{
        type: 'sankey',
        orient: 'horizontal',
        data: nodes.map(({ name }) => ({ name })),
        links,
        nodeAlign: 'justify',
        nodeGap: 18,
        nodeWidth: 18,
        layoutIterations: 32,
        emphasis: { focus: 'adjacency' },
        label: {
          color: this.temaEscuro() ? '#e6edf0' : '#33434c',
          fontSize: 12,
          formatter: (parametro) => rotulos.get(parametro.name ?? '') ?? parametro.name ?? '',
        },
        lineStyle: {
          color: 'gradient',
          curveness: 0.5,
          opacity: 0.48,
        },
        itemStyle: {
          borderWidth: 0,
          borderRadius: 4,
        },
        levels: [
          { depth: 0, itemStyle: { color: '#39a985' } },
          { depth: 1, itemStyle: { color: '#518fc3' } },
          { depth: 2, itemStyle: { color: '#df9068' } },
          { depth: 3, itemStyle: { color: '#8b78bc' } },
        ],
      }],
    };
  });

  protected readonly valorDoDeficit = computed(() => this.fluxo().deficit);

  protected nomeCompetencia(linha: LinhaTabelaDashboard): string {
    return linha.mes;
  }

  protected podeAbrirDetalhe(valor: number | null | undefined): boolean {
    return true;
    //return valor !== null && valor !== undefined && Number.isFinite(Number(valor)) && Number(valor) !== 0;
  }

  protected abrirDetalhamento(linha: LinhaTabelaDashboard, tipo: TipoDetalhamento, valor: number | null | undefined): void {
    //if (!this.podeAbrirDetalhe(valor)) return;
   // console.log('Abrindo detalhamento para', linha, tipo, valor, linha.mes);
    const mes = this.numeroMes(linha.mes);
   // if (!mes) return;

    this.tituloDetalhe.set(`${this.rotulo(tipo)} · ${linha.mes} ${this.ano()}`);
    this.modalAberto.set(true);
    this.carregandoDetalhe.set(true);
    this.erroDetalhe.set(false);
    this.detalhe.set([]);
//console.log('Abrindo detalhamento para', linha, tipo, valor);
    this.servico.consultarDetalhamento(this.ano(), mes, tipo).subscribe({
      next: (detalhe) => {
        this.detalhe.set(detalhe);
        this.carregandoDetalhe.set(false);
      },
      error: () => {
        this.erroDetalhe.set(true);
        this.carregandoDetalhe.set(false);
      },
    });
  }

  protected fecharDetalhamento(): void {
    this.modalAberto.set(false);
  }

  protected totalDetalhe(): number {
    return this.detalhe().reduce((total, item) => total + (Number(item.valor) || 0), 0);
  }

  private numeroMes(mes: string): number {
    const numero = Number(mes);
    if (Number.isInteger(numero) && numero >= 1 && numero <= 12) return numero;
    const nomes = ['janeiro', 'fevereiro', 'marÃ§o', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    const indice = nomes.indexOf(mes.trim().toLocaleLowerCase('pt-BR'));
    return indice >= 0 ? indice + 1 : 0;
  }

  private rotulo(tipo: TipoDetalhamento): string {
    const rotulos: Record<TipoDetalhamento, string> = {
      INICIAL: 'Saldo anterior',
      CREDITO: 'CrÃ©dito', RENDA: 'Renda', MENSAL: 'Mensal', DEBITO: 'DÃ©bito',
      APLICACAO: 'AplicaÃ§Ã£o', RESGATE: 'Resgate', RENDIMENTO: 'Rendimento',
      RENDIMENTO_NEGATIVO: 'Rendimento negativo', FINAL: 'Saldo final',
    };
    return rotulos[tipo];
  }
}
