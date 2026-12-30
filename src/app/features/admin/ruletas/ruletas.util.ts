export const MIN_RULETAS = 1;
export const MAX_RULETAS = 10;
export const MIN_TAMANO_RULETA = 2;
export const MAX_TAMANO_RULETA = 40;
export const DEFAULT_TAMANO_RULETA = 20;

export type RuletaTema = 'corona' | 'mono' | 'corazon' | 'estrella' | 'diamante';
export type RuletaFuente = 'compras' | 'tandas' | 'manual';
export type OrdenLugares = 'asc' | 'desc';
export type ModoPeriodo = 'anio' | 'rango' | 'historico';
export type CriterioRanking = 'monto' | 'pedidos';

export interface RuletaPresetMeta {
  readonly nombre: string;
  readonly tema: RuletaTema;
}

export const RULETA_PRESETS: readonly RuletaPresetMeta[] = [
  { nombre: 'Corona', tema: 'corona' },
  { nombre: 'Moño', tema: 'mono' },
  { nombre: 'Corazón', tema: 'corazon' },
  { nombre: 'Estrella', tema: 'estrella' },
  { nombre: 'Diamante', tema: 'diamante' },
  { nombre: 'Perla', tema: 'corona' },
  { nombre: 'Mariposa', tema: 'mono' },
  { nombre: 'Brillo', tema: 'corazon' },
  { nombre: 'Reina', tema: 'estrella' },
  { nombre: 'Gala', tema: 'diamante' },
];

export const TEMAS_RULETA: readonly { id: RuletaTema; etiqueta: string; color: string }[] = [
  { id: 'corona', etiqueta: 'Corona', color: '#c4155f' },
  { id: 'mono', etiqueta: 'Moño', color: '#e0337f' },
  { id: 'corazon', etiqueta: 'Corazón', color: '#8a45b8' },
  { id: 'estrella', etiqueta: 'Estrella', color: '#d48a18' },
  { id: 'diamante', etiqueta: 'Diamante', color: '#1b8a82' },
];

export interface RuletaClienta {
  id: number;
  nombre: string;
  compras: number;
  pedidos: number;
  tandas: number;
}

export interface RuletaCandidata extends RuletaClienta {
  telefono: string;
  tag?: string;
}

/** Resultado de un giro. `lugar` null = la clienta salió sin premio. */
export interface RuletaSalida {
  clienteId: number;
  lugar: number | null;
  fecha: string;
}

export interface RuletaJuego {
  id: string;
  nombre: string;
  tema: RuletaTema;
  fuente: RuletaFuente;
  /** Cantidad objetivo de clientas en esta ruleta (2..40). */
  tamano: number;
  /** Solo aplica cuando fuente === 'tandas'. */
  minTandas: number;
  /** Solo aplica cuando fuente === 'manual'. */
  manualIds: number[];
  /** Cantidad de ganadoras en esta ruleta (1..clientas). */
  ganadoras: number;
  /** Total de giros: primero las que quedan fuera y al final las ganadoras. */
  giros: number;
  /** Un premio por lugar. */
  premios: string[];
  salidas: RuletaSalida[];
}

export interface RuletaTramoCalculado {
  ruletaId: string;
  clientas: RuletaClienta[];
  /** Rango legible: ej. "1 al 20", "≥ 2 tandas", "Selección manual". */
  rango: string;
  /** Offset base (1-indexed) para numeración en pantalla si aplica. */
  inicioRanking: number;
}

export function crearRuletaPorDefecto(indice: number, opciones?: Partial<RuletaJuego>): RuletaJuego {
  const preset = RULETA_PRESETS[indice % RULETA_PRESETS.length];
  const tamano = limitarTamano(opciones?.tamano ?? DEFAULT_TAMANO_RULETA);
  const ganadoras = limitarGanadoras(opciones?.ganadoras ?? Math.min(3, tamano), tamano);
  const giros = limitarGiros(opciones?.giros ?? Math.min(10, tamano), ganadoras, tamano);

  return {
    id: opciones?.id ?? `ruleta-${indice + 1}-${Math.random().toString(36).slice(2, 7)}`,
    nombre: opciones?.nombre?.trim() || preset.nombre,
    tema: opciones?.tema ?? preset.tema,
    fuente: opciones?.fuente ?? 'compras',
    tamano,
    minTandas: Math.max(1, Math.min(20, Math.round(opciones?.minTandas ?? 2))),
    manualIds: opciones?.manualIds ? [...opciones.manualIds] : [],
    ganadoras,
    giros,
    premios: opciones?.premios ? [...opciones.premios] : [],
    salidas: opciones?.salidas ? [...opciones.salidas] : [],
  };
}

export function ajustarCantidadRuletas(actuales: readonly RuletaJuego[], cantidadObjetivo: number): RuletaJuego[] {
  const cantidad = Math.min(MAX_RULETAS, Math.max(MIN_RULETAS, Math.round(cantidadObjetivo) || 1));
  if (cantidad === actuales.length) return [...actuales];
  if (cantidad < actuales.length) return actuales.slice(0, cantidad);

  const resultado = [...actuales];
  const plantilla = actuales.at(-1);
  for (let i = actuales.length; i < cantidad; i++) {
    resultado.push(
      crearRuletaPorDefecto(i, {
        tamano: plantilla?.tamano ?? DEFAULT_TAMANO_RULETA,
        ganadoras: plantilla?.ganadoras ?? 3,
        giros: plantilla?.giros ?? 10,
      })
    );
  }
  return resultado;
}

/**
 * Reparte las candidatas elegibles entre las N ruletas configuradas:
 * - Las ruletas con fuente `'compras'` consumen tramos consecutivos del top de compradoras.
 * - Las de `'tandas'` filtran por `tandas >= minTandas` ordenadas por tandas y compras.
 * - Las de `'manual'` usan los IDs elegidos manualmente por la vendedora.
 */
export function calcularTramos(
  ruletas: readonly RuletaJuego[],
  candidatas: readonly RuletaCandidata[],
  excluidas: readonly number[]
): {
  tramos: Record<string, RuletaTramoCalculado>;
  totalComprasUsadas: number;
  siguientesEnFila: RuletaCandidata[];
} {
  const excluidasSet = new Set(excluidas);
  const elegibles = candidatas.filter(c => !excluidasSet.has(c.id));
  const compradoras = elegibles.filter(c => c.compras > 0 || c.pedidos > 0);
  const porId = new Map(elegibles.map(c => [c.id, c]));

  const tramos: Record<string, RuletaTramoCalculado> = {};
  let cursorCompras = 0;

  for (const r of ruletas) {
    if (r.fuente === 'compras') {
      const slice = compradoras.slice(cursorCompras, cursorCompras + r.tamano);
      const inicio = cursorCompras + 1;
      const fin = cursorCompras + Math.max(slice.length, r.tamano);
      tramos[r.id] = {
        ruletaId: r.id,
        clientas: slice.map(aRuletaClienta),
        rango: slice.length > 0 ? `${inicio} al ${cursorCompras + slice.length}` : `${inicio} al ${fin}`,
        inicioRanking: inicio,
      };
      cursorCompras += r.tamano;
    } else if (r.fuente === 'tandas') {
      const min = Math.max(1, r.minTandas || 1);
      const lista = elegibles
        .filter(c => c.tandas >= min)
        .sort((a, b) => b.tandas - a.tandas || b.compras - a.compras || a.nombre.localeCompare(b.nombre, 'es'))
        .slice(0, r.tamano)
        .map(aRuletaClienta);
      tramos[r.id] = {
        ruletaId: r.id,
        clientas: lista,
        rango: min === 1 ? '1+ tanda' : `${min}+ tandas`,
        inicioRanking: 1,
      };
    } else {
      const vistos = new Set<number>();
      const lista: RuletaClienta[] = [];
      for (const id of r.manualIds) {
        if (vistos.has(id)) continue;
        const found = porId.get(id);
        if (found) {
          vistos.add(id);
          lista.push(aRuletaClienta(found));
        }
        if (lista.length >= r.tamano) break;
      }
      tramos[r.id] = {
        ruletaId: r.id,
        clientas: lista,
        rango: 'Lista manual',
        inicioRanking: 1,
      };
    }
  }

  return {
    tramos,
    totalComprasUsadas: cursorCompras,
    siguientesEnFila: compradoras.slice(cursorCompras, cursorCompras + 6),
  };
}

function aRuletaClienta(c: RuletaCandidata): RuletaClienta {
  return {
    id: c.id,
    nombre: c.nombre,
    compras: c.compras,
    pedidos: c.pedidos,
    tandas: c.tandas,
  };
}

/** Quita espacios dobles y suaviza los nombres guardados todo en mayúsculas o minúsculas. */
export function limpiarNombre(nombre: string): string {
  const limpio = (nombre ?? '').replace(/\s+/g, ' ').trim();
  if (!limpio) return 'Clienta';
  if (limpio !== limpio.toUpperCase() && limpio !== limpio.toLowerCase()) return limpio;
  return limpio
    .toLocaleLowerCase('es')
    .replace(/(^|[\s.-])(\p{L})/gu, (_, antes, letra) => antes + letra.toLocaleUpperCase('es'));
}

const claveNombre = (nombre: string) =>
  nombre
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .sort()
    .join(' ');

/** Clientas que parecen ser la misma (mismo nombre o mismo teléfono) y que juntas podrían entrar al top. */
export function posiblesDuplicadas(candidatas: readonly RuletaCandidata[], totalLugares: number): RuletaCandidata[][] {
  const corte = candidatas[Math.max(0, totalLugares - 1)]?.compras ?? 0;
  const grupos = new Map<string, RuletaCandidata[]>();
  for (const c of candidatas) {
    const tel = c.telefono.replace(/\D/g, '').slice(-10);
    for (const llave of [`n:${claveNombre(c.nombre)}`, tel.length === 10 ? `t:${tel}` : '']) {
      if (llave.length > 2) grupos.set(llave, [...(grupos.get(llave) ?? []), c]);
    }
  }
  const unicos = new Map<string, RuletaCandidata[]>();
  for (const grupo of grupos.values()) {
    if (grupo.length > 1 && grupo.reduce((s, c) => s + c.compras, 0) >= corte) {
      unicos.set(
        grupo
          .map(c => c.id)
          .sort((a, b) => a - b)
          .join(),
        grupo
      );
    }
  }
  return [...unicos.values()];
}

/** Nombres que suelen ser ventas de mostrador y no una clienta real. */
export function pareceMostrador(nombre: string): boolean {
  return /\b(mostrador|publico|general|efectivo|ventas?|tienda|cliente|clienta|prueba|test|anonim[oa])\b/.test(
    (nombre ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  );
}

/** Entero uniforme entre 0 y n-1, con azar criptográfico y sin sesgo de módulo. */
export function azar(n: number): number {
  if (n <= 1) return 0;
  const valor = new Uint32Array(1);
  const limite = Math.floor(2 ** 32 / n) * n;
  do crypto.getRandomValues(valor);
  while (valor[0] >= limite);
  return valor[0] % n;
}

export function limitarTamano(tamano: number): number {
  return Math.min(MAX_TAMANO_RULETA, Math.max(MIN_TAMANO_RULETA, Math.round(tamano) || DEFAULT_TAMANO_RULETA));
}

export function limitarGanadoras(ganadoras: number, limite = MAX_TAMANO_RULETA): number {
  const tope = Math.max(1, Math.min(MAX_TAMANO_RULETA, limite));
  return Math.min(tope, Math.max(1, Math.round(ganadoras) || 1));
}

/** Nunca menos giros que ganadoras ni más que clientas en la ruleta. */
export function limitarGiros(giros: number, ganadoras: number, limite = MAX_TAMANO_RULETA): number {
  const tope = Math.max(ganadoras, Math.min(MAX_TAMANO_RULETA, limite));
  return Math.min(tope, Math.max(ganadoras, Math.round(giros) || ganadoras));
}

export function perdedorasDe(juego: Pick<RuletaJuego, 'giros' | 'ganadoras'>): number {
  return Math.max(0, juego.giros - juego.ganadoras);
}

export function lugaresDe(juego: Pick<RuletaJuego, 'ganadoras'>): number[] {
  return Array.from({ length: Math.max(1, juego.ganadoras) }, (_, i) => i + 1);
}

/** Qué se juega en el siguiente giro: null si la ruleta terminó; lugar null si la que salga queda fuera. */
export function siguienteGiro(
  juego: Pick<RuletaJuego, 'giros' | 'ganadoras' | 'salidas'>,
  orden: OrdenLugares
): { numero: number; lugar: number | null } | null {
  const hechos = juego.salidas.length;
  if (hechos >= juego.giros) return null;
  if (hechos < perdedorasDe(juego)) return { numero: hechos + 1, lugar: null };
  const libres = lugaresDe(juego).filter(l => !juego.salidas.some(s => s.lugar === l));
  if (!libres.length) return null;
  return { numero: hechos + 1, lugar: orden === 'asc' ? libres[0] : libres[libres.length - 1] };
}

export function resumenGiros(juego: Pick<RuletaJuego, 'giros' | 'ganadoras'>): string {
  const fuera = perdedorasDe(juego);
  const ganan = juego.ganadoras === 1 ? '1 gana' : `${juego.ganadoras} ganan`;
  return fuera ? `${fuera} ${fuera === 1 ? 'queda' : 'quedan'} fuera y ${ganan}` : `Nadie queda fuera, ${ganan}`;
}

const ABREVIADO = ['1er', '2do', '3er', '4to', '5to', '6to', '7mo', '8vo', '9no', '10mo'];
const ORDINAL = ['Primer', 'Segundo', 'Tercer', 'Cuarto', 'Quinto', 'Sexto', 'Séptimo', 'Octavo', 'Noveno', 'Décimo'];

export function nombreLugar(lugar: number): string {
  return ABREVIADO[lugar - 1] ? `${ABREVIADO[lugar - 1]} lugar` : `Lugar ${lugar}`;
}

export function palabraLugar(lugar: number): string {
  return ORDINAL[lugar - 1] ? `${ORDINAL[lugar - 1]} lugar` : `Lugar ${lugar}`;
}

const CONECTORES = new Set(['de', 'del', 'la', 'las', 'los', 'ma', 'ma.', 'maria', 'maría', 'y']);

/** Versión corta para la rebanada; la placa siempre muestra el nombre completo. */
export function nombreParaRebanada(nombre: string): string {
  if (nombre.length <= 18) return nombre;
  const corto: string[] = [];
  let fuertes = 0;
  for (const palabra of nombre.split(' ')) {
    corto.push(palabra);
    if (!CONECTORES.has(palabra.toLowerCase()) && ++fuertes === 2) break;
  }
  const texto = corto.join(' ');
  return texto.length <= 24 ? texto : `${texto.slice(0, 22).trimEnd()}…`;
}

export function nombreCorto(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/);
  return palabras.length > 1 ? `${palabras[0]} ${palabras[1][0].toLocaleUpperCase('es')}.` : nombre;
}
