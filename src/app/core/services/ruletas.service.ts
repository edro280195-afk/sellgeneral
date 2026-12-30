import { Injectable, effect, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import {
  CriterioRanking,
  ModoPeriodo,
  OrdenLugares,
  RuletaCandidata,
  RuletaClienta,
  RuletaJuego,
  ajustarCantidadRuletas,
  azar,
  crearRuletaPorDefecto,
  limpiarNombre,
  siguienteGiro,
} from '../../features/admin/ruletas/ruletas.util';

export interface TopBuyerRankingItemDto {
  clientId: number;
  name: string;
  phone: string;
  totalSpent: number;
  ordersCount: number;
  tandasCount: number;
  tag: string;
}

export interface TopBuyersRankingResponseDto {
  totalOrders: number;
  periodLabel: string;
  buyers: TopBuyerRankingItemDto[];
}

export interface RuletasEstado {
  v: 2;
  tituloShow: string;
  modoPeriodo: ModoPeriodo;
  anio: number;
  desde: string;
  hasta: string;
  criterioRanking: CriterioRanking;
  /** Momento en que se congeló la lista. Null = todavía en preparación. */
  cerradaEn: string | null;
  /** Clientas congeladas por id de ruleta al iniciar el show. */
  gruposCongelados: Record<string, RuletaClienta[]>;
  /** Etiquetas de rango congeladas por id de ruleta. */
  rangosCongelados: Record<string, string>;
  /** Offset inicial (1-indexed) por id de ruleta. */
  iniciosCongelados: Record<string, number>;
  excluidas: number[];
  ruletas: RuletaJuego[];
  orden: OrdenLugares;
  ritmo: 'show' | 'rapido';
  nombre: 'completo' | 'corto';
  numeros: boolean;
  sonido: boolean;
}

function estadoInicial(): RuletasEstado {
  const anioActual = new Date().getFullYear();
  return {
    v: 2,
    tituloShow: 'La gran rifa de las consentidas',
    modoPeriodo: 'anio',
    anio: anioActual,
    desde: `${anioActual}-01-01`,
    hasta: new Date().toLocaleDateString('en-CA'),
    criterioRanking: 'monto',
    cerradaEn: null,
    gruposCongelados: {},
    rangosCongelados: {},
    iniciosCongelados: {},
    excluidas: [],
    ruletas: [0, 1, 2].map(i => crearRuletaPorDefecto(i, { tamano: 20, ganadoras: 3, giros: 10 })),
    orden: 'desc',
    ritmo: 'show',
    nombre: 'completo',
    numeros: true,
    sonido: true,
  };
}

/**
 * Servicio multi-tenant para la Gala de Ruletas personalizables.
 * Aísla el estado en localStorage por negocio (`activeBusinessId`) para que cambiar
 * de tienda nunca mezcle rifas, y cada giro se guarda antes de animar para soportar
 * recargas en medio de un Facebook Live.
 */
@Injectable({ providedIn: 'root' })
export class RuletasService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  private currentStorageKey = this.buildStorageKey(this.auth.activeBusinessId());

  readonly estado = signal<RuletasEstado>(this.leer(this.currentStorageKey));
  readonly seGuarda = signal(true);

  constructor() {
    effect(() => {
      const bizId = this.auth.activeBusinessId();
      const nextKey = this.buildStorageKey(bizId);
      if (nextKey !== this.currentStorageKey) {
        this.currentStorageKey = nextKey;
        this.estado.set(this.leer(nextKey));
      }
    });
  }

  private buildStorageKey(businessId: number | null): string {
    return `nenis-ruletas-gala-v2-biz-${businessId ?? 'default'}`;
  }

  actualizar(cambio: Partial<RuletasEstado>): void {
    this.estado.update(e => ({ ...e, ...cambio }));
    this.persistir();
  }

  actualizarRuleta(ruletaId: string, cambio: Partial<RuletaJuego>): void {
    this.actualizar({
      ruletas: this.estado().ruletas.map(r => (r.id === ruletaId ? { ...r, ...cambio } : r)),
    });
  }

  establecerCantidadRuletas(cantidad: number): void {
    if (this.hayResultados() || this.estado().cerradaEn) return;
    this.actualizar({
      ruletas: ajustarCantidadRuletas(this.estado().ruletas, cantidad),
    });
  }

  eliminarRuleta(ruletaId: string): void {
    const actuales = this.estado().ruletas;
    if (actuales.length <= 1 || this.hayResultados() || this.estado().cerradaEn) return;
    this.actualizar({
      ruletas: actuales.filter(r => r.id !== ruletaId),
    });
  }

  clientasCongeladasDe(ruletaId: string): RuletaClienta[] {
    return this.estado().gruposCongelados[ruletaId] ?? [];
  }

  hayResultados(): boolean {
    return this.estado().ruletas.some(r => r.salidas.length > 0);
  }

  borrarResultados(ruletaId?: string): void {
    this.actualizar({
      ruletas: this.estado().ruletas.map(r =>
        !ruletaId || r.id === ruletaId ? { ...r, salidas: [] } : r
      ),
    });
  }

  congelarParaShow(
    grupos: Record<string, RuletaClienta[]>,
    rangos: Record<string, string>,
    inicios: Record<string, number>
  ): void {
    // Asegura que giros y ganadoras de cada ruleta no excedan las clientas reales disponibles
    const ruletasAjustadas = this.estado().ruletas.map(r => {
      const disponibles = Math.max(1, (grupos[r.id] ?? []).length);
      const ganadoras = Math.min(r.ganadoras, disponibles);
      const giros = Math.min(Math.max(r.giros, ganadoras), disponibles);
      return { ...r, ganadoras, giros };
    });

    this.actualizar({
      cerradaEn: new Date().toISOString(),
      gruposCongelados: grupos,
      rangosCongelados: rangos,
      iniciosCongelados: inicios,
      ruletas: ruletasAjustadas,
    });
  }

  reabrirPreparacion(): void {
    this.actualizar({
      cerradaEn: null,
      gruposCongelados: {},
      rangosCongelados: {},
      iniciosCongelados: {},
    });
  }

  /** Decide quién sale entre las que quedan, todas con la misma oportunidad, y lo guarda antes de animar. */
  sortear(ruletaId: string): RuletaClienta | null {
    const juego = this.estado().ruletas.find(r => r.id === ruletaId);
    if (!juego) return null;
    const giro = siguienteGiro(juego, this.estado().orden);
    const quedan = this.clientasCongeladasDe(ruletaId).filter(
      c => !juego.salidas.some(s => s.clienteId === c.id)
    );
    if (!giro || !quedan.length) return null;

    const elegida = quedan[azar(quedan.length)];
    this.actualizarRuleta(ruletaId, {
      salidas: [
        ...juego.salidas,
        { clienteId: elegida.id, lugar: giro.lugar, fecha: new Date().toISOString() },
      ],
    });
    return elegida;
  }

  deshacerUltimoGiro(ruletaId: string): void {
    const juego = this.estado().ruletas.find(r => r.id === ruletaId);
    if (!juego || !juego.salidas.length) return;
    this.actualizarRuleta(ruletaId, {
      salidas: juego.salidas.slice(0, -1),
    });
  }

  async cargarRanking(opciones: {
    modoPeriodo: ModoPeriodo;
    anio: number;
    desde: string;
    hasta: string;
    criterioRanking: CriterioRanking;
  }): Promise<{ lista: RuletaCandidata[]; pedidos: number; periodLabel: string }> {
    let params = new HttpParams().set('sortBy', opciones.criterioRanking === 'pedidos' ? 'orders' : 'amount');

    if (opciones.modoPeriodo === 'historico') {
      params = params.set('allTime', 'true');
    } else if (opciones.modoPeriodo === 'rango') {
      if (opciones.desde) params = params.set('fromDate', opciones.desde);
      if (opciones.hasta) params = params.set('toDate', opciones.hasta);
    } else {
      params = params.set('year', String(opciones.anio));
    }

    const res = await firstValueFrom(
      this.http.get<TopBuyersRankingResponseDto>(`${environment.apiUrl}/raffles/top-buyers-ranking`, { params })
    );

    const lista: RuletaCandidata[] = (res.buyers ?? []).map(b => ({
      id: b.clientId,
      nombre: limpiarNombre(b.name),
      telefono: (b.phone ?? '').replace(/\D/g, '').slice(-10),
      compras: Number(b.totalSpent ?? 0),
      pedidos: Number(b.ordersCount ?? 0),
      tandas: Number(b.tandasCount ?? 0),
      tag: b.tag,
    }));

    return {
      lista,
      pedidos: res.totalOrders ?? 0,
      periodLabel: res.periodLabel ?? '',
    };
  }

  private persistir(): void {
    try {
      localStorage.setItem(this.currentStorageKey, JSON.stringify(this.estado()));
      this.seGuarda.set(true);
    } catch {
      this.seGuarda.set(false);
    }
  }

  private leer(key: string): RuletasEstado {
    const base = estadoInicial();
    try {
      const guardado = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<RuletasEstado> | null;
      if (guardado?.v !== 2 || !Array.isArray(guardado.ruletas) || guardado.ruletas.length === 0) {
        return base;
      }
      return {
        ...base,
        ...guardado,
        ruletas: guardado.ruletas.map((r, i) => crearRuletaPorDefecto(i, r)),
      };
    } catch {
      return base;
    }
  }
}
