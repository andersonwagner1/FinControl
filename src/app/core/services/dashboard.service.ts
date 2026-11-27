import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { DashboardCart } from '../models/dashboard-cart.model';

export interface RelatorioMensal {
  mes: string;
  saldoAnterior: number;
  resgate: number;
  renda: number;
  credito: number;
  rendimento: number;
  totalCredito: number;
  rendimentoNegativo: number;
  aplicacao: number;
  debito: number;
  mensal: number;
  totalDebito: number;
  saldoFinal: number;
  saldoFinalMovimentacao: number;
  icCorreto : boolean;
}

export interface TabelaDashboardResponse {
  sucesso: boolean;
  mensagem: string;
  valor: RelatorioMensal[];
}

export interface DetalheRelatorio {
  bancoConta: string;
  valor: number;
  dsTipoMovimentacao: string;
}

export interface DetalheRelatorioResponse {
  sucesso: boolean;
  mensagem: string;
  valor: DetalheRelatorio[];
}

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly apiUrl = 'http://localhost:8080/api/dashboard';

  constructor(private http: HttpClient) {}

  getDashboardCart(competenciaInicial: string, competenciaFinal: string): Observable<DashboardCart> {
    const params = new HttpParams()
      .set('competenciaInicial', competenciaInicial)
      .set('competenciaFinal', competenciaFinal);

    return this.http.get<DashboardCart>(`${this.apiUrl}/cart`, { params });
  }

  getRelatorio(ano: number, bancoContaId = 0): Observable<RelatorioMensal[]> {
    return this.http
      .get<TabelaDashboardResponse>(`${this.apiUrl}/tabela/${ano}/${bancoContaId}`)
      .pipe(map(response => response.valor ?? []));
  }

  getDetalhamento(ano: number, mes: number, icRelatorio: string): Observable<DetalheRelatorio[]> {
    return this.http
      .get<DetalheRelatorioResponse>(`http://localhost:8080/api/dashboard/tabela/${ano}/${mes}/${icRelatorio}`)
      .pipe(map(response => response.valor ?? []));
  }
}
