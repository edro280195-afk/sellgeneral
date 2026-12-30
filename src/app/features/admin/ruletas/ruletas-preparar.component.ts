import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { RuletasEstado, RuletasService } from '../../../core/services/ruletas.service';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { RuletaMotivoComponent } from './ruleta-motivo.component';
import {
  CriterioRanking,
  MAX_RULETAS,
  MAX_TAMANO_RULETA,
  MIN_RULETAS,
  MIN_TAMANO_RULETA,
  ModoPeriodo,
  RuletaCandidata,
  RuletaClienta,
  RuletaFuente,
  RuletaJuego,
  RuletaTema,
  TEMAS_RULETA,
  calcularTramos,
  limitarGanadoras,
  limitarGiros,
  limitarTamano,
  lugaresDe,
  nombreLugar,
  pareceMostrador,
  posiblesDuplicadas,
  resumenGiros,
} from './ruletas.util';

/** Pantalla privada: arma N ruletas personalizables, ganadoras, giros, premios y lista congelada. Aquí sí se ven montos. */
@Component({
  selector: 'app-ruletas-preparar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppIconComponent, CurrencyPipe, DatePipe, DecimalPipe, FormsModule, RouterLink, RuletaMotivoComponent],
  templateUrl: './ruletas-preparar.component.html',
  styleUrl: './ruletas-preparar.component.css',
})
export class RuletasPrepararComponent {
  readonly rifa = inject(RuletasService);
  readonly iniciar = output<void>();

  readonly minRuletas = MIN_RULETAS;
  readonly maxRuletas = MAX_RULETAS;
  readonly minTamano = MIN_TAMANO_RULETA;
  readonly maxTamano = MAX_TAMANO_RULETA;
  readonly temas = TEMAS_RULETA;
  readonly presetsCantidad = [1, 2, 3, 4, 5];
  readonly aniosDisponibles = [new Date().getFullYear() - 1, new Date().getFullYear(), new Date().getFullYear() + 1];

  readonly lugares = lugaresDe;
  readonly nombreLugar = nombreLugar;
  readonly resumen = resumenGiros;
  readonly mostrador = pareceMostrador;
  readonly estado = this.rifa.estado;

  readonly cargando = signal(false);
  readonly error = signal('');
  readonly pedidos = signal(0);
  readonly periodLabel = signal('');
  readonly confirmaBorrar = signal(false);
  readonly manualSearchByRuleta = signal<Record<string, string>>({});
  private readonly candidatas = signal<RuletaCandidata[]>([]);

  readonly cerrada = computed(() => !!this.estado().cerradaEn);
  readonly girosHechos = computed(() => this.estado().ruletas.reduce((s, r) => s + r.salidas.length, 0));
  readonly elegibles = computed(() => this.candidatas().filter(c => !this.estado().excluidas.includes(c.id)));
  readonly quitadas = computed(() => this.candidatas().filter(c => this.estado().excluidas.includes(c.id)));

  readonly reparto = computed(() =>
    calcularTramos(this.estado().ruletas, this.candidatas(), this.estado().excluidas)
  );

  readonly totalClientasShow = computed(() => {
    const e = this.estado();
    if (this.cerrada()) {
      return e.ruletas.reduce((sum, r) => sum + (e.gruposCongelados[r.id]?.length ?? 0), 0);
    }
    const tramos = this.reparto().tramos;
    return e.ruletas.reduce((sum, r) => sum + (tramos[r.id]?.clientas.length ?? 0), 0);
  });

  readonly totalGanadorasShow = computed(() =>
    this.estado().ruletas.reduce((sum, r) => sum + r.ganadoras, 0)
  );

  readonly duplicadas = computed(() => {
    if (this.cerrada()) return [];
    return posiblesDuplicadas(this.elegibles(), Math.max(20, this.reparto().totalComprasUsadas));
  });

  readonly ruletasIncompletas = computed(() => {
    const e = this.estado();
    return e.ruletas
      .map(r => {
        const lista = this.clientasDe(r.id);
        const minimo = Math.max(2, r.ganadoras);
        return { ruleta: r, cantidad: lista.length, minimo };
      })
      .filter(x => x.cantidad < x.minimo);
  });

  readonly puedeAbrirShow = computed(() => {
    if (this.cargando()) return false;
    return this.estado().ruletas.length >= 1 && this.ruletasIncompletas().length === 0;
  });

  readonly sinPremio = computed(() =>
    this.estado().ruletas.flatMap(r => lugaresDe(r).filter(l => !r.premios[l - 1]?.trim())).length
  );

  constructor() {
    if (!this.cerrada()) {
      void this.cargar();
    }
  }

  async cargar(): Promise<void> {
    if (this.cargando()) return;
    this.cargando.set(true);
    this.error.set('');
    try {
      const e = this.estado();
      const { lista, pedidos, periodLabel } = await this.rifa.cargarRanking({
        modoPeriodo: e.modoPeriodo,
        anio: e.anio,
        desde: e.desde,
        hasta: e.hasta,
        criterioRanking: e.criterioRanking,
      });
      this.candidatas.set(lista);
      this.pedidos.set(pedidos);
      this.periodLabel.set(periodLabel);
    } catch {
      this.error.set('No se pudo cargar el ranking de clientas. Revisa tu conexión e inténtalo otra vez.');
    } finally {
      this.cargando.set(false);
    }
  }

  clientasDe(ruletaId: string): RuletaClienta[] {
    if (this.cerrada()) {
      return this.estado().gruposCongelados[ruletaId] ?? [];
    }
    return this.reparto().tramos[ruletaId]?.clientas ?? [];
  }

  rangoDe(ruletaId: string): string {
    if (this.cerrada()) {
      return this.estado().rangosCongelados[ruletaId] ?? '';
    }
    return this.reparto().tramos[ruletaId]?.rango ?? '';
  }

  inicioDe(ruletaId: string): number {
    if (this.cerrada()) {
      return this.estado().iniciosCongelados[ruletaId] ?? 1;
    }
    return this.reparto().tramos[ruletaId]?.inicioRanking ?? 1;
  }

  faltaClientas(ruleta: RuletaJuego): boolean {
    return this.clientasDe(ruleta.id).length < Math.max(2, ruleta.ganadoras);
  }

  cambiarCantidadRuletas(nuevaCantidad: number): void {
    this.rifa.establecerCantidadRuletas(nuevaCantidad);
  }

  eliminarRuleta(ruletaId: string): void {
    this.rifa.eliminarRuleta(ruletaId);
  }

  cambiarPeriodo(modoPeriodo: ModoPeriodo): void {
    this.rifa.actualizar({ modoPeriodo });
    if (!this.cerrada()) void this.cargar();
  }

  cambiarAnio(anio: number): void {
    this.rifa.actualizar({ anio });
    if (!this.cerrada()) void this.cargar();
  }

  cambiarFecha(campo: 'desde' | 'hasta', valor: string): void {
    this.rifa.actualizar({ [campo]: valor });
    if (!this.cerrada()) void this.cargar();
  }

  cambiarCriterio(criterioRanking: CriterioRanking): void {
    this.rifa.actualizar({ criterioRanking });
    if (!this.cerrada()) void this.cargar();
  }

  cambiarNombreRuleta(ruletaId: string, nombre: string): void {
    this.rifa.actualizarRuleta(ruletaId, { nombre: nombre.slice(0, 28) });
  }

  cambiarTema(ruletaId: string, tema: RuletaTema): void {
    this.rifa.actualizarRuleta(ruletaId, { tema });
  }

  cambiarFuente(ruletaId: string, fuente: RuletaFuente): void {
    this.rifa.actualizarRuleta(ruletaId, { fuente });
  }

  cambiarTamano(ruleta: RuletaJuego, paso: number): void {
    const tamano = limitarTamano(ruleta.tamano + paso);
    const ganadoras = limitarGanadoras(ruleta.ganadoras, tamano);
    const giros = limitarGiros(ruleta.giros, ganadoras, tamano);
    this.rifa.actualizarRuleta(ruleta.id, { tamano, ganadoras, giros });
  }

  aplicarTamanoATodas(tamano: number): void {
    if (this.cerrada() || this.girosHechos() > 0) return;
    const seguro = limitarTamano(tamano);
    this.rifa.actualizar({
      ruletas: this.estado().ruletas.map(r => {
        const ganadoras = limitarGanadoras(r.ganadoras, seguro);
        const giros = limitarGiros(r.giros, ganadoras, seguro);
        return { ...r, tamano: seguro, ganadoras, giros };
      }),
    });
  }

  cambiarMinTandas(ruleta: RuletaJuego, paso: number): void {
    const minTandas = Math.max(1, Math.min(20, (ruleta.minTandas || 2) + paso));
    this.rifa.actualizarRuleta(ruleta.id, { minTandas });
  }

  cambiarGanadoras(ruleta: RuletaJuego, paso: number): void {
    const ganadoras = limitarGanadoras(ruleta.ganadoras + paso, ruleta.tamano);
    const giros = limitarGiros(ruleta.giros, ganadoras, ruleta.tamano);
    this.rifa.actualizarRuleta(ruleta.id, { ganadoras, giros });
  }

  cambiarGiros(ruleta: RuletaJuego, paso: number): void {
    const giros = limitarGiros(ruleta.giros + paso, ruleta.ganadoras, ruleta.tamano);
    this.rifa.actualizarRuleta(ruleta.id, { giros });
  }

  premio(ruleta: RuletaJuego, lugar: number): string {
    return ruleta.premios[lugar - 1] ?? '';
  }

  cambiarPremio(ruleta: RuletaJuego, lugar: number, texto: string): void {
    const antes = ruleta.premios;
    const premios = Array.from({ length: Math.max(antes.length, lugar) }, (_, i) =>
      i === lugar - 1 ? texto : antes[i] ?? ''
    );
    this.rifa.actualizarRuleta(ruleta.id, { premios });
  }

  busquedaManual(ruletaId: string): string {
    return this.manualSearchByRuleta()[ruletaId] ?? '';
  }

  setBusquedaManual(ruletaId: string, texto: string): void {
    this.manualSearchByRuleta.update(map => ({ ...map, [ruletaId]: texto }));
  }

  sugerenciasManuales(ruleta: RuletaJuego): RuletaCandidata[] {
    const q = this.busquedaManual(ruleta.id)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    const yaEstan = new Set(ruleta.manualIds);
    return this.elegibles()
      .filter(c => {
        if (yaEstan.has(c.id)) return false;
        if (!q) return true;
        const norm = c.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        return norm.includes(q) || c.telefono.includes(q);
      })
      .slice(0, 8);
  }

  agregarManual(ruleta: RuletaJuego, clientId: number): void {
    if (ruleta.manualIds.includes(clientId) || ruleta.manualIds.length >= ruleta.tamano) return;
    this.rifa.actualizarRuleta(ruleta.id, { manualIds: [...ruleta.manualIds, clientId] });
    this.setBusquedaManual(ruleta.id, '');
  }

  quitarManual(ruleta: RuletaJuego, clientId: number): void {
    this.rifa.actualizarRuleta(ruleta.id, {
      manualIds: ruleta.manualIds.filter(id => id !== clientId),
    });
  }

  quitar(id: number): void {
    this.rifa.actualizar({ excluidas: [...this.estado().excluidas, id] });
  }

  regresar(id: number): void {
    this.rifa.actualizar({ excluidas: this.estado().excluidas.filter(x => x !== id) });
  }

  opcion(cambio: Partial<RuletasEstado>): void {
    this.rifa.actualizar(cambio);
  }

  abrirShow(): void {
    if (!this.puedeAbrirShow()) return;
    if (!this.cerrada()) {
      const tramos = this.reparto().tramos;
      const grupos: Record<string, RuletaClienta[]> = {};
      const rangos: Record<string, string> = {};
      const inicios: Record<string, number> = {};
      for (const r of this.estado().ruletas) {
        grupos[r.id] = tramos[r.id]?.clientas ?? [];
        rangos[r.id] = tramos[r.id]?.rango ?? '';
        inicios[r.id] = tramos[r.id]?.inicioRanking ?? 1;
      }
      this.rifa.congelarParaShow(grupos, rangos, inicios);
    }
    this.iniciar.emit();
  }

  rehacerLista(): void {
    this.rifa.reabrirPreparacion();
    void this.cargar();
  }

  borrarResultados(): void {
    if (!this.confirmaBorrar()) {
      this.confirmaBorrar.set(true);
      return;
    }
    this.rifa.borrarResultados();
    this.confirmaBorrar.set(false);
  }
}
