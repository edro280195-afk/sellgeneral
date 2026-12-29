/** Tope de bolsas por pedido. El backend lo valida igual (OrderPackagePolicy.MaxPackagesPerOrder). */
export const MAX_BAGS_PER_ORDER = 50;

export function bagLabel(count: number): string {
  return `${count} bolsa${count === 1 ? '' : 's'}`;
}

/**
 * Bolsas que el pedido declara pero todavía no tienen su QR generado.
 */
export function missingPackageCount(
  order: { packagesConfirmed?: boolean; packageCount?: number | null; totalPackages?: number | null } | null | undefined,
  generated: number
): number {
  if (!order?.packagesConfirmed) return 0;
  const declared = order.totalPackages ?? order.packageCount ?? 0;
  return Math.max(0, declared - generated);
}

/**
 * Cierre del aviso de "pedido creado" sobre las bolsas.
 */
export function describeBagsOutcome(
  requested: number | null,
  actual: number | null | undefined
): string | null {
  if (requested === null) return null;
  const total = actual ?? 0;
  if (total > requested) return `ya tenía ${bagLabel(total)} con QR; se respetaron`;
  if (requested === 0) return 'va sin bolsas';
  return `🛍️ ${bagLabel(total)} con QR listas para imprimir`;
}
