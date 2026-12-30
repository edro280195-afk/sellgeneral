import { describe, expect, it } from 'vitest';
import {
  RuletaCandidata,
  ajustarCantidadRuletas,
  calcularTramos,
  crearRuletaPorDefecto,
  limitarGanadoras,
  limitarGiros,
  nombreParaRebanada,
  pareceMostrador,
  posiblesDuplicadas,
  siguienteGiro,
} from './ruletas.util';

function makeCandidata(id: number, nombre: string, compras: number, tandas = 0, telefono = ''): RuletaCandidata {
  return { id, nombre, compras, pedidos: compras > 0 ? 2 : 0, tandas, telefono };
}

describe('ruletas.util (multi-ruleta personalizable)', () => {
  it('ajusta dinámicamente la cantidad de ruletas de 1 hasta 10 conservando las existentes', () => {
    const base = [crearRuletaPorDefecto(0, { nombre: 'VIP Oro', tamano: 12, ganadoras: 4, giros: 8 })];
    const cinco = ajustarCantidadRuletas(base, 5);
    expect(cinco).toHaveLength(5);
    expect(cinco[0].nombre).toBe('VIP Oro');
    expect(cinco[4].tamano).toBe(12);
    expect(cinco[4].ganadoras).toBe(4);

    const acotadoMax = ajustarCantidadRuletas(cinco, 99);
    expect(acotadoMax).toHaveLength(10);

    const acotadoMin = ajustarCantidadRuletas(cinco, 0);
    expect(acotadoMin).toHaveLength(1);
  });

  it('reparte tramos consecutivos por compras, filtra por tandas y arma listas manuales', () => {
    const candidatas: RuletaCandidata[] = [
      makeCandidata(1, 'Ana', 5000, 1),
      makeCandidata(2, 'Betty', 4000, 3),
      makeCandidata(3, 'Carla', 3000, 2),
      makeCandidata(4, 'Diana', 2000, 0),
      makeCandidata(5, 'Elena', 1000, 4),
    ];

    const r1 = crearRuletaPorDefecto(0, { id: 'r1', fuente: 'compras', tamano: 2 });
    const r2 = crearRuletaPorDefecto(1, { id: 'r2', fuente: 'compras', tamano: 2 });
    const r3 = crearRuletaPorDefecto(2, { id: 'r3', fuente: 'tandas', tamano: 5, minTandas: 2 });
    const r4 = crearRuletaPorDefecto(3, { id: 'r4', fuente: 'manual', tamano: 5, manualIds: [4, 1] });

    const { tramos, siguientesEnFila } = calcularTramos([r1, r2, r3, r4], candidatas, []);

    expect(tramos['r1'].clientas.map(c => c.id)).toEqual([1, 2]);
    expect(tramos['r1'].rango).toBe('1 al 2');
    expect(tramos['r2'].clientas.map(c => c.id)).toEqual([3, 4]);
    expect(tramos['r2'].rango).toBe('3 al 4');
    expect(tramos['r3'].clientas.map(c => c.id)).toEqual([5, 2, 3]); // ordenadas por tandas desc
    expect(tramos['r4'].clientas.map(c => c.id)).toEqual([4, 1]);
    expect(siguientesEnFila.map(c => c.id)).toEqual([5]);
  });

  it('determina giros de eliminación y orden de premiación (desc y asc)', () => {
    const juego = crearRuletaPorDefecto(0, { tamano: 10, ganadoras: 3, giros: 5, salidas: [] });
    // Giros 1 y 2 quedan fuera (5 - 3 = 2)
    expect(siguienteGiro(juego, 'desc')).toEqual({ numero: 1, lugar: null });
    juego.salidas.push({ clienteId: 10, lugar: null, fecha: '' }, { clienteId: 11, lugar: null, fecha: '' });
    // Giro 3: 3er lugar en desc, 1er lugar en asc
    expect(siguienteGiro(juego, 'desc')).toEqual({ numero: 3, lugar: 3 });
    expect(siguienteGiro(juego, 'asc')).toEqual({ numero: 3, lugar: 1 });
  });

  it('detecta posibles duplicadas y ventas de mostrador', () => {
    const lista = [
      makeCandidata(1, 'Maria Lopez', 900, 0, '8671234567'),
      makeCandidata(2, 'María López', 800, 0, '8679999999'),
      makeCandidata(3, 'Venta Mostrador', 500, 0),
    ];
    expect(posiblesDuplicadas(lista, 3)).toHaveLength(1);
    expect(pareceMostrador('Venta Mostrador')).toBe(true);
    expect(pareceMostrador('Ana Sofía García')).toBe(false);
    expect(limitarGiros(2, 5, 10)).toBe(5);
    expect(limitarGanadoras(15, 8)).toBe(8);
    expect(nombreParaRebanada('María de la Luz Hernández García')).toContain('María de la Luz');
  });
});
