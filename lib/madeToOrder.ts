/** Most units of a made-to-order line (same value as App\Support\MadeToOrder::MAX_PER_LINE). */
export const MTO_MAX_PER_LINE = 100

/** A made-to-order product is never sold out, whatever its stock says. */
export function isSoldOut(p: { stock?: number | null; is_made_to_order?: boolean | null }): boolean {
  return !p.is_made_to_order && Number(p.stock ?? 0) <= 0
}
