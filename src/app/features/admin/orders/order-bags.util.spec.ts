import { describe, expect, it } from 'vitest';
import { bagLabel, describeBagsOutcome, missingPackageCount } from './order-bags.util';

describe('order-bags.util', () => {
  it('formatea singular y plural de bolsas', () => {
    expect(bagLabel(1)).toBe('1 bolsa');
    expect(bagLabel(0)).toBe('0 bolsas');
    expect(bagLabel(4)).toBe('4 bolsas');
  });

  it('calcula bolsas faltantes solo cuando el pedido tiene bolsas confirmadas', () => {
    expect(missingPackageCount({ packagesConfirmed: false, packageCount: 3 }, 0)).toBe(0);
    expect(missingPackageCount({ packagesConfirmed: true, packageCount: 3 }, 1)).toBe(2);
    expect(missingPackageCount({ packagesConfirmed: true, totalPackages: 2 }, 3)).toBe(0);
    expect(missingPackageCount(null, 0)).toBe(0);
  });

  it('describe correctamente el resultado de creación de bolsas', () => {
    expect(describeBagsOutcome(null, 2)).toBeNull();
    expect(describeBagsOutcome(0, 0)).toBe('va sin bolsas');
    expect(describeBagsOutcome(2, 2)).toContain('2 bolsas con QR');
    expect(describeBagsOutcome(1, 3)).toContain('ya tenía 3 bolsas con QR');
  });
});
