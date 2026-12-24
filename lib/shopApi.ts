'use client'

/**
 * lib/shopApi.ts
 * Cart, Favorites, and Checkout API calls for the frontend.
 * Updated to support product variants + Buy Now direct checkout.
 */

import { fallbackError } from '@/lib/i18n/clientLocale'
import type { PricedProduct } from '@/app/components/promotions/ProductPrice'
import { API_BASE } from '@/lib/constants'
import { clearLocalSession } from '@/lib/auth'
import { CART_HEADER, getCartToken, guestHeaders, markSessionExpired } from '@/lib/guestCart'

function getToken(): string | null {
  if (typeof window === 'undefined') return null
  return localStorage.getItem('ct_auth_token')
}

/** Placing an order is never replayed automatically (the buyer confirms again). */
const ORDER_PLACEMENT = /^\/checkout(\/buy-now)?$/

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  retried = false,
): Promise<T> {
  const token = getToken()
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      // Signed in: exactly as before. Guest: the guest cart (created on the first write).
      ...(token ? { Authorization: `Bearer ${token}` } : guestHeaders(method !== 'GET')),
    },
    body: body != null ? JSON.stringify(body) : undefined,
  })

  const json = await res.json().catch(() => ({}))

  // Expired / revoked login: drop it and carry on as a guest (guest cart),
  // instead of leaving the buyer stuck on an error.
  if (res.status === 401 && token && !retried) {
    markSessionExpired()
    clearLocalSession()
    if (!ORDER_PLACEMENT.test(path)) {
      return request<T>(method, path, body, true)
    }
    throw Object.assign(new Error(json.message ?? fallbackError('request')), {
      status: 401,
      data: { ...json, code: 'session_expired' },
    })
  }

  if (!res.ok) {
    throw Object.assign(new Error(json.message ?? fallbackError('request')), {
      status: res.status,
      data: json,
    })
  }

  return json
}

// ─── Variant types ────────────────────────────────────────────────────────────

export interface VariantOptionEntry {
  id: number
  value: string
  color_hex?: string | null
  primary_image?: string | null
}

export interface SelectableAxis {
  slug: string
  name: string
  type: 'select' | 'color' | 'multiselect' | string
  options: VariantOptionEntry[]
}

export interface ProductVariant {
  id: number
  sku: string | null
  stock: number
  is_active: boolean
  price: number
  price_override: number | null
  label: string
  option_map: Record<string, VariantOptionEntry>
}

// ─── Cart types ───────────────────────────────────────────────────────────────

export interface CartItem {
  id: number
  product_id: number | null
  variant_id: number | null
  variant_label: string | null
  variant_options: Record<string, VariantOptionEntry>
  name: string
  slug: string
  sku: string | null
  price: number                 // unit price after promotion (what checkout charges)
  original_price?: number       // crossed-out reference price when discounted
  discount_percent?: number
  promo_type?: 'flash_sale' | 'promotion' | null
  promotion?: { is_flash_sale?: boolean; ends_at?: string | null; source?: 'seller' | 'admin' } | null
  /** (original − final) × quantity: what the promotion saves on this line */
  line_savings?: number
  /** Added during a promotion that has ended: normal price now (promo_ended_price = the old promo price) */
  promo_ended?: boolean
  promo_ended_price?: number | null
  quantity: number
  line_total: number
  stock: number
  image_url: string | null
  category: string | null
  seller_id?: number | null
  seller_name?: string | null
  is_sponsored?: boolean
  /** "Sur commande" line: made after the order (stock then = the per-line maximum) */
  is_made_to_order?: boolean
  preparation_days?: number | null
  /** false: delivery_charge is charged once per shop parcel at checkout */
  free_delivery?: boolean
  delivery_charge?: number
  // ── Pack fields ─────────────────────────────────────────────────────────────
  is_pack?: boolean
  pack_id?: number | null
  pack_slug?: string | null
  pack_selections?: { pack_item_id: number; variant_id: number | null }[]
}

/** One shop's part of the cart (one shop = one parcel), computed by the server. */
export interface CartShopSummary {
  seller_id: number | null
  seller_name: string
  /** Cart rows of this shop (a pack row may appear under several shops) */
  item_ids: number[]
  units: number
  /** Saved by ordering several items from this shop */
  multi_item_discount: number
  /** Exactly one item from this shop: the least a second one would save (else null) */
  upsell_min_saving: number | null
  /** Both present only when some shop of the cart charges delivery apart (absent = free) */
  free_delivery?: boolean
  delivery_fee?: number
}

/** Cart totals for a set of rows (all of them, or the selected ones): server figures only. */
export interface CartSummary {
  shops: CartShopSummary[]
  subtotal: number
  multi_item_discount: number
  /** false: total includes the shops' separate delivery fees (delivery_fee = their sum) */
  free_delivery?: boolean
  delivery_fee?: number
  total: number
  /** What quantity offers take off (already deducted from total) */
  offer_discount?: number
}

export interface CartResponse {
  success: boolean
  data: {
    items: CartItem[]
    count: number
    subtotal: number
    /** Σ line_savings */
    savings?: number
    /** Names of the items whose promotion ended while in the cart */
    promo_ended?: string[]
    /** Packs deleted while in this cart (their rows were just removed) */
    removed_packs?: string[]
    /** Per-shop multi-item discount and totals for the whole cart */
    summary?: CartSummary
    /** One block per product with a quantity offer, shown under its line */
    offers?: import('@/lib/offers').OfferBlock[]
  }
}

// ─── Favorites types ──────────────────────────────────────────────────────────

/** A favorite carries the server's promotion pricing block (see PromotionService). */
export interface FavoriteItem extends PricedProduct {
  id: number
  product_id: number | null
  variant_id: number | null
  variant_label: string | null
  variant_options: Record<string, VariantOptionEntry>
  name: string
  slug: string
  price: number
  stock: number
  image_url: string | null
  category: string | null
}

// ─── Checkout types ───────────────────────────────────────────────────────────

export interface CheckoutPayload {
  /** Total shown to the customer; the server answers 409 price_changed instead of charging a different one. */
  expected_total?: number
  // Shipping address snapshot — see lib/shippingAddress.ts
  recipient_name: string
  phone: string
  phone_secondary?: string
  wilaya: string
  delegation: string
  address: string
  postal_code?: string
  notes?: string
  payment_method?: 'cod' | 'card' | 'd17' | 'wallet'
  item_ids?: number[]
  coupon_codes?: string[]
  /** One per confirmation (UUID): a repeated key returns the same order instead of a new one. */
  idempotency_key?: string
  /** Guest checkout only: where to send the order confirmation (optional). */
  email?: string
}

export interface BuyNowPayload {
  expected_total?: number
  product_id: number
  variant_id?: number | null
  quantity: number
  pieces?: { variant_id: number | null; quantity: number }[]
  // Shipping address snapshot — see lib/shippingAddress.ts
  recipient_name: string
  phone: string
  phone_secondary?: string
  wilaya: string
  delegation: string
  address: string
  postal_code?: string
  notes?: string
  payment_method?: 'cod' | 'card' | 'd17' | 'wallet'
  coupon_code?: string
  /** One per confirmation (UUID): a repeated key returns the same order instead of a new one. */
  idempotency_key?: string
  /** Guest checkout only: where to send the order confirmation (optional). */
  email?: string
}

/**
 * One seller = one parcel with its own cash-on-delivery amount. Delivery is either
 * free (delivery_fee 0, is_free_delivery true) or the shop's fee (already in total).
 */
export interface QuoteParcel {
  seller_id: number | null
  seller_name: string
  items_subtotal: number
  /** Saved by quantity offers in this parcel (items_subtotal is before it) */
  offer_discount?: number
  coupon_code: string | null
  coupon_discount: number
  is_free_delivery: boolean
  /** S | L | XL: the largest item of the parcel; the delivery fee is the one for that size */
  parcel_size?: 'S' | 'L' | 'XL'
  delivery_fee: number
  /** Saved by ordering several items from this shop (already deducted from total) */
  multi_item_discount?: number
  /** Exactly one item from this shop: the least a second one would save (else null) */
  upsell_min_saving?: number | null
  total: number
  cod_amount: number
  /** The parcel's lines, priced by the server (cart_id is null for buy-now) */
  lines?: QuoteLine[]
}

export interface QuoteLine {
  cart_id: number | null
  kind: 'product' | 'pack'
  name: string
  quantity: number
  unit_price: number
  total: number
  /** This line's share of the seller's coupon */
  discount: number
  // Promotion breakdown (product lines; same numbers as the order lines)
  product_id?: number | null
  variant_id?: number | null
  original_unit_price?: number
  /** (original − final unit price) × quantity */
  promo_discount?: number
  discount_percent?: number
  promo_type?: 'flash_sale' | 'promotion' | null
  promotion_source?: 'seller' | 'admin' | null
  /** Added during a promotion that has ended: normal price applies now */
  promo_ended?: boolean
  promo_ended_price?: number | null
  /** The seller's coupon applied to this line (promoted lines are skipped, never stacked) */
  coupon_applied?: boolean
  /** "Sur commande" line: made after the order */
  is_made_to_order?: boolean
  preparation_days?: number | null
}

export type PaymentMethodSwitches = Record<'cod' | 'card' | 'd17' | 'wallet', boolean>

/** What the order costs — computed by the server, only displayed here. */
export interface CheckoutQuote {
  parcels: QuoteParcel[]
  subtotal: number
  discount_amount: number
  delivery_fee: number
  /** Sum of the parcels' multi-item discounts (deducted from total) */
  multi_item_discount?: number
  total: number
  /** Σ promotion savings (already deducted from subtotal; display only) */
  promo_savings?: number
  /** Saved by quantity offers (subtotal is before it) */
  offer_discount?: number
  offers?: import('@/lib/offers').OfferBlock[]
  /** promo_savings + coupon discounts */
  total_savings?: number
  /** Names of items whose promotion ended while in the cart */
  promo_ended?: string[]
  parcel_count: number
  pack_price_changed: boolean
  payment_methods: PaymentMethodSwitches
}

export interface QuotePayload {
  item_ids?: number[]
  coupon_codes?: string[]
  // buy now
  product_id?: number
  variant_id?: number | null
  quantity?: number
  /** Buy now in several colors / sizes */
  pieces?: { variant_id: number | null; quantity: number }[]
  coupon_code?: string
  /** Guest: the delivery phone, for coupons limited "once per customer". */
  phone?: string
}

export interface CheckoutResponse {
  success: boolean
  message: string
  order_number: string
  order_id: number
  total: number
  discount_amount?: number
  delivery_fee?: number
  multi_item_discount?: number
  parcels?: QuoteParcel[]
  needs_payment?: boolean
  // Guest checkout (no account)
  is_guest?: boolean
  tracking_token?: string
  phone?: string
  email?: string | null
  /** An account already uses this e-mail / phone: suggest logging in. */
  has_account?: boolean
}

// ─── Cart API ─────────────────────────────────────────────────────────────────

export const cartApi = {
  get: () =>
    request<CartResponse>('GET', '/cart'),

  add: (productId: number, quantity = 1, variantId?: number | null) =>
    request<{ success: boolean; message: string; data: CartItem }>('POST', '/cart', {
      product_id: productId,
      quantity,
      ...(variantId != null ? { variant_id: variantId } : {}),
    }),

  addPack: (
    packId: number,
    selections: { pack_item_id: number; variant_id: number | null }[]
  ) =>
    request<{ success: boolean; message: string; data: CartItem }>('POST', '/cart', {
      pack_id: packId,
      pack_selections: selections,
    }),

  update: (cartItemId: number, quantity: number) =>
    request<{ success: boolean; data: CartItem }>('PUT', `/cart/${cartItemId}`, { quantity }),

  remove: (cartItemId: number) =>
    request<{ success: boolean; message: string }>('DELETE', `/cart/${cartItemId}`),

  clear: () =>
    request<{ success: boolean; message: string }>('DELETE', '/cart'),
  /** Per-shop multi-item discount and totals for the selected rows only. */
  summary: (itemIds: number[]) =>
    request<{ success: boolean; data: CartSummary }>('POST', '/cart/summary', { item_ids: itemIds }),

  /** Right after login: this browser's guest cart becomes the account's cart. */
  merge: async (): Promise<CartResponse | null> => {
    const token = getToken()
    const cartToken = getCartToken()
    if (!token || !cartToken) return null
    const res = await fetch(`${API_BASE}/cart/merge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${token}`, [CART_HEADER]: cartToken },
    })
    if (!res.ok) throw Object.assign(new Error('merge failed'), { status: res.status })
    return res.json()
  },
}

// ─── Favorites API ────────────────────────────────────────────────────────────

export const favoritesApi = {
  get: () =>
    request<{ success: boolean; data: FavoriteItem[] }>('GET', '/favorites'),

  add: (productId: number, variantId?: number | null) =>
    request<{ success: boolean; favorited: boolean; data: FavoriteItem | null }>('POST', '/favorites', {
      product_id: productId,
      ...(variantId != null ? { variant_id: variantId } : {}),
    }),

  remove: (productId: number, variantId?: number | null) =>
    request<{ success: boolean; favorited: boolean }>('DELETE', `/favorites/${productId}`, {
      ...(variantId != null ? { variant_id: variantId } : {}),
    }),

  check: (productId: number, variantId?: number | null) =>
    request<{ success: boolean; favorited: boolean }>(
      'GET',
      `/favorites/check/${productId}${variantId != null ? `?variant_id=${variantId}` : ''}`
    ),
}

// ─── Checkout API ─────────────────────────────────────────────────────────────

export const checkoutApi = {
  /**
   * Per-parcel price of the cart (or of one product for buy-now).
   * POST /api/checkout/quote
   */
  quote: (payload: QuotePayload) =>
    request<{ success: boolean; data: CheckoutQuote }>('POST', '/checkout/quote', payload),

  /**
   * Cart-based checkout — unchanged.
   * POST /api/checkout
   */
  place: (payload: CheckoutPayload) =>
    request<CheckoutResponse>('POST', '/checkout', payload),

  /**
   * Buy Now — direct single-item order, bypasses cart entirely.
   * POST /api/checkout/buy-now
   */
  buyNow: (payload: BuyNowPayload) =>
    request<CheckoutResponse>('POST', '/checkout/buy-now', payload),

  /** Lines left in the cart (after a guest order: drop the token when 0). */
  cartCount: async (): Promise<number> =>
    (await request<CartResponse>('GET', '/cart')).data.count,
}

export const walletApi = {
  getBalance: () =>
    request<{ success: boolean; data: { balance: number } }>('GET', '/wallet/balance'),

  getTransactions: () =>
    request<{ success: boolean; data: any }>('GET', '/wallet/transactions'),
}

// Add Stripe payment API
export const paymentApi = {
  createStripeIntent: (orderId: number) =>
    request<{ success: boolean; client_secret: string; intent_id: string }>(
      'POST', '/payment/stripe/create-intent', { order_id: orderId }
    ),
}