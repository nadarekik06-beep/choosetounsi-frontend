// Quantity offers. Every amount comes from the API (OrderPricing); nothing is computed here.
import { API_BASE } from '@/lib/constants'

export interface OfferCard {
  quantity: number
  total: number
  normal_total: number | null
  savings: number
  per_piece: number
  available: boolean
  /** Pieces still to choose have different prices: the total is a "from" price */
  from?: boolean
  best?: boolean
}

export interface OfferVariant { id: number; label: string; stock: number }

export interface OfferBlock {
  product_id: number
  product_name: string
  product_slug: string
  offer_id: number
  preset: string
  label: string
  quantity: number
  cards: OfferCard[]
  selection: OfferCard | null
  next: { quantity: number; add_amount: number; savings: number } | null
  variants: OfferVariant[]
  /** Cart and checkout: the rows of this product */
  cart_item_ids?: number[]
}

export interface PackOnProduct {
  id: number
  name: string
  slug: string
  image_url: string | null
  products: { name: string; quantity: number }[]
  pack_price: number
  original_price: number
  savings: number
}

/** Units (variant id each, 0 = none) as the API's `pieces`. */
export function groupUnits(units: number[]): { variant_id: number | null; quantity: number }[] {
  const counts = new Map<number, number>()
  units.forEach(u => counts.set(u, (counts.get(u) ?? 0) + 1))
  return [...counts].map(([id, quantity]) => ({ variant_id: id || null, quantity }))
}

export async function fetchOffer(productId: number, units: number[], locale: string, signal?: AbortSignal): Promise<OfferBlock | null> {
  const res = await fetch(`${API_BASE}/products/${productId}/offer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'Accept-Language': locale },
    body: JSON.stringify({ pieces: groupUnits(units) }),
    signal,
  })
  if (!res.ok) return null
  return (await res.json()).data ?? null
}
