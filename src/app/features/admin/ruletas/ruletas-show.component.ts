import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  afterRenderEffect,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import confetti from 'canvas-confetti';
import { RuletasService } from '../../../core/services/ruletas.service';
import { ThemeService } from '../../../core/services/theme.service';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { EntradaRueda, RuletaRuedaComponent } from './ruleta-rueda.component';
import { RuletaMotivoComponent } from './ruleta-motivo.component';
import { RuletasSonido } from './ruletas-sonido';
import {
  RuletaClienta,
  RuletaJuego,
  RuletaTema,
  limitarGiros,
  lugaresDe,
  nombreCorto,
  nombreLugar,
  nombreParaRebanada,
  palabraLugar,
  resumenGiros,
  siguienteGiro,
} from './ruletas.util';

type Vista = 'portada' | 'lista' | 'ruleta' | 'final';

interface Revelacion {
  lugar: number;
  nombre: string;
  numero: number;
  ruletaNombre: string;
  premio: string;
  palabras: { letra: string; retraso: string }[][];
  tamano: string;
}

const espera = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/**
 * Show público de Gala Multi-Ruleta (1 a 10 ruletas): telón, lista de participantes,
 * ruleta de lujo en Canvas, podio de ganadoras, revelación cinematográfica y resumen final.
 * Nunca muestra montos de compra. 100% compatible con iOS Safari / Chrome iOS / PWA.
 */
@Component({
  selector: 'app-ruletas-show',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppIconComponent, RuletaRuedaComponent, RuletaMotivoComponent],
  templateUrl: './ruletas-show.component.html',
  styleUrls: ['./ruletas-escenario.css', './ruletas-show.component.css'],
})
export class RuletasShowComponent implements OnDestroy {
  private readonly rifa = inject(RuletasService);
  readonly theme = inject(ThemeService);
  readonly salir = output<void>();

  readonly nombreLugar = nombreLugar;
  readonly palabraLugar = palabraLugar;
  readonly resumen = resumenGiros;
  readonly destellos = Array.from({ length: 16 }, (_, i) => ({
    left: (i * 61 + 7) % 96,
    top: (i * 37 + 16) % 74,
    lado: 14 + ((i * 7) % 26),
    retraso: -i * 0.43,
  }));

  readonly estado = this.rifa.estado;
  readonly vista = signal<Vista>('portada');
  readonly actualIndex = signal(this.primeraPendiente());
  readonly abierto = signal(false);
  readonly intermedio = signal(false);
  readonly ocupado = signal(false);
  readonly girando = signal(false);
  readonly cerca = signal(false);
  readonly flecha = signal<RuletaClienta | null>(null);
  readonly fuera = signal<RuletaClienta | null>(null);
  readonly revelada = signal<Revelacion | null>(null);
  readonly mostrandoSalida = signal(false);
  readonly copiado = signal('');

  /** El sorteo se guarda antes de animar; estas banderas evitan adelantar el resultado en pantalla. */
  private readonly ocultaTablero = signal(false);
  private readonly ocultaRueda = signal(false);

  private readonly rueda = viewChild(RuletaRuedaComponent);
  private readonly podio = viewChild<ElementRef<HTMLElement>>('podio');
  private readonly sonido = new RuletasSonido();
  private readonly calma =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private bloqueo: WakeLockSentinel | null = null;
  private vivo = true;
  private readonly alVolver = () => {
    if (document.visibilityState === 'visible') void this.mantenerPantalla();
  };

  readonly ruletas = computed(() => this.estado().ruletas);

  readonly indiceSeguro = computed(() => {
    const total = this.ruletas().length;
    if (total === 0) return 0;
    return Math.min(Math.max(0, this.actualIndex()), total - 1);
  });

  readonly juego = computed<RuletaJuego>(() => this.ruletas()[this.indiceSeguro()]);

  readonly temaEscenario = computed<RuletaTema>(() => {
    if (this.vista() === 'ruleta') return this.juego().tema;
    return this.ruletas()[0]?.tema ?? 'corona';
  });

  readonly siguienteRuleta = computed<RuletaJuego | null>(
    () => this.ruletas()[this.indiceSeguro() + 1] ?? null
  );

  readonly salidas = computed(() =>
    this.juego().salidas.slice(0, this.ocultaTablero() ? -1 : undefined)
  );

  readonly turno = computed(() =>
    siguienteGiro({ ...this.juego(), salidas: this.salidas() }, this.estado().orden)
  );

  readonly clientasActuales = computed(() => this.clientasDe(this.juego().id));

  readonly quedan = computed(() =>
    Math.max(0, this.clientasActuales().length - this.salidas().length)
  );

  readonly lugaresPorRuleta = computed(() => this.ruletas().map(lugaresDe));

  readonly totalClientas = computed(() =>
    this.ruletas().reduce((s, r) => s + this.rifa.clientasCongeladasDe(r.id).length, 0)
  );

  readonly porGanar = computed(() =>
    this.ruletas().reduce((s, r) => s + r.ganadoras, 0)
  );

  readonly totalGanadorasActuales = computed(() =>
    this.ruletas().reduce((s, r) => s + r.salidas.filter(x => x.lugar).length, 0)
  );

  readonly entradas = computed<EntradaRueda[]>(() => {
    const idas = new Set(
      this.juego()
        .salidas.slice(0, this.ocultaRueda() ? -1 : undefined)
        .map(s => s.clienteId)
    );
    return this.clientasActuales()
      .filter(c => !idas.has(c.id))
      .map(c => ({ id: c.id, numero: c.numero, texto: nombreParaRebanada(this.nombre(c)) }));
  });

  readonly nombreTienda = computed(() => this.theme.name() || "Neni's App");

  readonly gridColsClass = computed(() => {
    const n = this.ruletas().length;
    if (n === 1) return 'cols-1';
    if (n === 2) return 'cols-2';
    return 'cols-3';
  });

  constructor() {
    this.sonido.activo = this.estado().sonido;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.alVolver);
    }
    afterRenderEffect(() => this.enfocarLugar());
  }

  ngOnDestroy(): void {
    this.vivo = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.alVolver);
    }
    void this.bloqueo?.release().catch(() => undefined);
    this.sonido.cerrar();
    confetti.reset();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.mostrandoSalida()) {
      this.mostrandoSalida.set(false);
    }
  }

  clientasDe(ruletaId: string): (RuletaClienta & { numero: number })[] {
    const inicio = this.estado().iniciosCongelados[ruletaId] ?? 1;
    return this.rifa.clientasCongeladasDe(ruletaId).map((c, i) => ({
      ...c,
      numero: inicio + i,
    }));
  }

  rangoDe(ruletaId: string): string {
    return this.estado().rangosCongelados[ruletaId] ?? '';
  }

  rangoCorto(ruletaId: string): string {
    return this.rangoDe(ruletaId).replace(' al ', '–');
  }

  nombre(c: RuletaClienta): string {
    return this.estado().nombre === 'corto' ? nombreCorto(c.nombre) : c.nombre;
  }

  numeroEnRuletaActual(c: RuletaClienta): number {
    const found = this.clientasActuales().find(x => x.id === c.id);
    return found?.numero ?? 1;
  }

  /** Lugar ganado, 0 si salió sin premio, null si sigue en juego. */
  resultado(ruleta: RuletaJuego, id: number): number | null {
    const esActual = ruleta.id === this.juego().id;
    const salidas = esActual ? this.salidas() : ruleta.salidas;
    const salida = salidas.find(s => s.clienteId === id);
    return salida ? salida.lugar ?? 0 : null;
  }

  ganadora(ruleta: RuletaJuego, lugar: number): RuletaClienta | undefined {
    const esActual = ruleta.id === this.juego().id;
    const salidas = esActual ? this.salidas() : ruleta.salidas;
    const salida = salidas.find(s => s.lugar === lugar);
    if (!salida) return undefined;
    return this.rifa.clientasCongeladasDe(ruleta.id).find(c => c.id === salida.clienteId);
  }

  cambiarGiros(paso: number): void {
    const actual = this.juego();
    const limite = this.clientasActuales().length;
    if (actual.salidas.length || this.ocupado() || limite < 1) return;
    this.rifa.actualizarRuleta(actual.id, {
      giros: limitarGiros(actual.giros + paso, actual.ganadoras, limite),
    });
  }

  alternarSonido(): void {
    this.sonido.activo = !this.sonido.activo;
    this.rifa.actualizar({ sonido: this.sonido.activo });
    if (this.sonido.activo) this.sonido.tic();
  }

  async abrirTelon(): Promise<void> {
    if (this.ocupado()) return;
    this.sonido.preparar();
    this.vista.set('lista');
    void this.mantenerPantalla();
    await this.mover(true);
  }

  async irALista(): Promise<void> {
    if (this.ocupado() || this.vista() === 'portada' || this.vista() === 'lista') return;
    this.ocupado.set(true);
    await this.mover(false);
    this.flecha.set(null);
    this.fuera.set(null);
    this.vista.set('lista');
    await this.mover(true);
    this.ocupado.set(false);
  }

  async irARuleta(indice: number): Promise<void> {
    if (
      this.ocupado() ||
      this.vista() === 'portada' ||
      indice < 0 ||
      indice >= this.ruletas().length ||
      (this.vista() === 'ruleta' && indice === this.indiceSeguro())
    ) {
      return;
    }
    this.ocupado.set(true);
    await this.mover(false);
    this.actualIndex.set(indice);
    this.flecha.set(null);
    this.fuera.set(null);
    this.vista.set('ruleta');
    this.intermedio.set(true);
    this.sonido.presentacion();
    await espera(this.rapido() ? 450 : 1650);
    this.intermedio.set(false);
    this.ocupado.set(false);
    await this.mover(true);
  }

  async irAlFinal(): Promise<void> {
    if (this.ocupado() || this.vista() === 'portada') return;
    this.ocupado.set(true);
    await this.mover(false);
    this.vista.set('final');
    await this.mover(true);
    this.sonido.fanfarria();
    this.celebrar(2);
    this.ocupado.set(false);
  }

  async girar(): Promise<void> {
    const rueda = this.rueda();
    const turno = this.turno();
    const actual = this.juego();
    if (this.ocupado() || !rueda || !turno) return;

    this.ocupado.set(true);
    this.sonido.preparar();
    this.fuera.set(null);

    const entradas = this.entradas();
    this.ocultaTablero.set(true);
    this.ocultaRueda.set(true);
    const elegida = this.rifa.sortear(actual.id);
    const indice = entradas.findIndex(e => e.id === elegida?.id);
    if (!elegida || indice < 0) {
      this.mostrarTodo();
      this.ocupado.set(false);
      return;
    }

    const gana = turno.lugar !== null;
    const ms = this.rapido() ? 2200 : gana ? 10000 : 6000;
    const porId = new Map(this.clientasActuales().map(c => [c.id, c]));
    let ultimo = -1;
    let latido = 0;
    this.girando.set(true);

    await rueda.girar(indice, {
      ms,
      vueltas: this.rapido() ? 3 : gana ? 7 : 5,
      paso: (i, avance) => {
        if (i !== ultimo) {
          if (ultimo >= 0) this.sonido.tic();
          ultimo = i;
          this.flecha.set(porId.get(entradas[i].id) ?? null);
        }
        if (gana && !this.rapido() && avance > 0.66) {
          this.cerca.set(true);
          if (avance * ms - latido > 820) {
            latido = avance * ms;
            this.sonido.latido();
          }
        }
      },
    });

    if (!this.vivo) return;
    this.girando.set(false);
    await espera(this.rapido() ? 250 : gana ? 700 : 350);
    this.cerca.set(false);

    if (turno.lugar) {
      this.revelar(elegida, turno.lugar);
      return;
    }

    this.sonido.fuera();
    this.fuera.set(elegida);
    this.flecha.set(null);
    this.ocultaTablero.set(false);
    await espera(this.rapido() ? 200 : 900);
    await rueda.sacar(indice);
    this.ocultaRueda.set(false);
    this.ocupado.set(false);
  }

  async continuar(): Promise<void> {
    const id = this.juego().salidas.at(-1)?.clienteId;
    const indice = this.entradas().findIndex(e => e.id === id);
    this.revelada.set(null);
    this.flecha.set(null);
    this.ocultaTablero.set(false);
    if (this.turno() && indice >= 0) {
      await this.rueda()?.sacar(indice);
    }
    this.ocultaRueda.set(false);
    this.ocupado.set(false);
  }

  pedirSalida(): void {
    if (!this.ocupado()) this.mostrandoSalida.set(true);
  }

  cerrarSalida(): void {
    this.mostrandoSalida.set(false);
  }

  confirmarSalida(): void {
    this.mostrandoSalida.set(false);
    this.salir.emit();
  }

  private textoResumenGanadoras(): string {
    const encabezado = `${this.estado().tituloShow || 'Resultados de la Gala'} — ${this.nombreTienda()}`;
    const bloques = this.ruletas().map((r, i) => {
      const rango = this.rangoDe(r.id);
      const header = `Ruleta ${r.nombre}${rango ? ` (${rango})` : ''}`;
      const filas = this.lugaresPorRuleta()[i].map(l => {
        const g = this.ganadora(r, l);
        const premio = r.premios[l - 1]?.trim();
        return `• ${nombreLugar(l)}: ${g?.nombre ?? 'Por salir'}${premio ? ` — ${premio}` : ''}`;
      });
      return [header, ...filas].join('\n');
    });
    return `${encabezado}\n\n${bloques.join('\n\n')}`;
  }

  async copiarGanadoras(): Promise<void> {
    const texto = this.textoResumenGanadoras();
    try {
      await navigator.clipboard.writeText(texto);
      this.copiado.set('¡Lista copiada!');
    } catch {
      this.copiado.set('No se pudo copiar. Toma captura de pantalla.');
    }
  }

  compartirWhatsapp(): void {
    const texto = encodeURIComponent(this.textoResumenGanadoras());
    window.open(`https://wa.me/?text=${texto}`, '_blank', 'noopener,noreferrer');
  }

  private rapido(): boolean {
    return this.calma || this.estado().ritmo === 'rapido';
  }

  private primeraPendiente(): number {
    const lista = this.rifa.estado().ruletas;
    const i = lista.findIndex(r => r.salidas.length < r.giros);
    return i < 0 ? Math.max(0, lista.length - 1) : i;
  }

  /** Con más de 3 lugares el podio se desliza: deja a la vista el que se está jugando. */
  private enfocarLugar(): void {
    const podio = this.podio()?.nativeElement;
    if (!this.turno() || !podio) return;
    const li =
      podio.querySelector<HTMLElement>('.sigue') ??
      (podio.firstElementChild as HTMLElement | null);
    if (!li) return;
    podio.scrollTo({
      left: li.offsetLeft - (podio.clientWidth - li.offsetWidth) / 2,
      top: li.offsetTop - (podio.clientHeight - li.offsetHeight) / 2,
      behavior: this.calma ? 'auto' : 'smooth',
    });
  }

  private mostrarTodo(): void {
    this.ocultaTablero.set(false);
    this.ocultaRueda.set(false);
  }

  private async mover(abrir: boolean): Promise<void> {
    this.abierto.set(abrir);
    this.sonido.telon();
    await espera(this.calma ? 30 : 1500);
  }

  private revelar(c: RuletaClienta, lugar: number): void {
    const nombre = this.nombre(c);
    const larga = Math.max(...nombre.split(' ').map(p => p.length));
    let n = 0;
    this.revelada.set({
      lugar,
      nombre,
      numero: this.numeroEnRuletaActual(c),
      ruletaNombre: this.juego().nombre,
      premio: this.juego().premios[lugar - 1]?.trim() ?? '',
      palabras: nombre
        .split(' ')
        .map(p => [...p].map(letra => ({ letra, retraso: `${(0.35 + ++n * 0.045).toFixed(2)}s` }))),
      tamano: `min(${nombre.length > 24 ? 'clamp(34px,7.8vw,90px)' : 'clamp(46px,11vw,128px)'}, ${Math.floor(88 / Math.max(1, larga * 0.6))}vw)`,
    });
    this.sonido.fanfarria();
    this.celebrar(1);
  }

  private celebrar(tandas: number): void {
    const corazon = confetti.shapeFromPath({
      path: 'M0 9C-10 2-9-7-4-7-1-7 0-4 0-3 0-4 1-7 4-7 9-7 10 2 0 9Z',
    });
    for (let t = 0; t < tandas; t++) {
      for (const x of [0, 1]) {
        setTimeout(() => {
          if (!this.vivo) return;
          void confetti({
            particleCount: 90,
            angle: x ? 122 : 58,
            spread: 62,
            startVelocity: Math.min(75, window.innerHeight / 12),
            origin: { x, y: 0.78 },
            ticks: 320,
            scalar: 1.25,
            zIndex: 400,
            disableForReducedMotion: true,
            shapes: [corazon, 'star', 'circle', 'square'],
            colors: ['#ffffff', '#ffb3d3', '#ff5fa2', '#ffe08a', '#d9a9f7', '#fff3cf'],
          });
        }, t * 900);
      }
    }
  }

  private async mantenerPantalla(): Promise<void> {
    if (this.vista() === 'portada' && !this.bloqueo) return;
    try {
      this.bloqueo = (await navigator.wakeLock?.request('screen')) ?? null;
    } catch {
      this.bloqueo = null;
    }
  }
}
