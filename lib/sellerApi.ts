'use client'
import { API_BASE, STORAGE_URL } from '@/lib/constants'

/**
 * lib/sellerApi.ts
 * Seller-side API calls.
 *
 * CHANGES vs previous version:
 *   1. Added `restockApi` — direct stock updates (no admin approval)
 *   2. (removed) product update requests — sellers now edit live products directly
 *   3. color_images key typed as string (was already done, kept)
 *   4. ProductPayload: occasions (array, sent as occasions[]) + multi-pack fields
 *   5. buildFormData updated: occasions, is_pack / pack_quantity / pack_contents, variant_images
 *
 * Everything else is IDENTICAL to the original.
 */


export function storageUrl(path: string | null | undefined): string | null {
  if (!path) return null
  if (path.startsWith('http')) return path
  const clean = path.replace(/^\/storage\//, '').replace(/^\//, '')
  return `${STORAGE_URL}/${clean}`
}

function getToken(): string | null {
  if (typeof window === 'undefined') return null

  const candidates = [
    'ct_auth_token',
    'auth_token',
    'token',
    'access_token',
  ]

  for (const key of candidates) {
    const val = localStorage.getItem(key) ?? sessionStorage.getItem(key)
    if (val) return val
  }

  return null
}

function authHeaders(): Record<string, string> {
  const token = getToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

// ─── Errors ───────────────────────────────────────────────────────────────────
// Every failed call rejects with an Error carrying `response: { data, status }`.
// status 0 = the API could not be reached (server down, timeout, CORS);
// data is {} when the server answered with something that is not JSON (PHP fatal page, proxy).

function apiError(message: string, status: number, data: any = {}): Error {
  const err: any = new Error(message)
  err.response = { data, status }
  return err
}

export function isNetworkError(err: unknown): boolean {
  return (err as any)?.response?.status === 0
}

async function send<T>(path: string, init: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, init)
  } catch {
    throw apiError('Network error', 0)
  }

  const text = await res.text().catch(() => '')
  let json: any = null
  try { json = text ? JSON.parse(text) : {} } catch { /* non-JSON body */ }

  if (!res.ok) {
    throw apiError(json?.message ?? `Request failed (HTTP ${res.status})`, res.status, json ?? {})
  }
  if (json === null) {
    throw apiError(`Invalid server response (HTTP ${res.status})`, res.status)
  }
  return json
}

// ─── JSON request (GET, DELETE, PATCH, POST) ──────────────────────────────────

function jsonRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
  return send<T>(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...authHeaders(),
    },
    body: body != null ? JSON.stringify(body) : undefined,
  })
}

// ─── Upload with progress (fetch can't report upload progress) ────────────────

function uploadRequest<T>(path: string, data: FormData, onProgress?: (percent: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${API_BASE}${path}`)
    xhr.setRequestHeader('Accept', 'application/json')
    Object.entries(authHeaders()).forEach(([k, v]) => xhr.setRequestHeader(k, v))
    if (onProgress) {
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)) }
    }
    xhr.onload = () => {
      let json: any = {}
      try { json = JSON.parse(xhr.responseText) } catch { /* non-JSON error page */ }
      if (xhr.status >= 200 && xhr.status < 300) return resolve(json)
      reject(apiError(json.message ?? `Request failed (HTTP ${xhr.status})`, xhr.status, json))
    }
    xhr.onerror = () => reject(apiError('Network error', 0))
    xhr.ontimeout = () => reject(apiError('Network error', 0))
    xhr.send(data)
  })
}

// ─── FormData request (POST/PUT with file uploads) ────────────────────────────

function formRequest<T>(method: string, path: string, data: FormData): Promise<T> {
  return send<T>(path, {
    method,
    headers: {
      Accept: 'application/json',
      ...authHeaders(),
    },
    body: data,
  })
}

// ─── FormData builder ─────────────────────────────────────────────────────────

function buildFormData(payload: ProductPayload, isUpdate = false): FormData {
  const fd = new FormData()

  if (isUpdate) fd.append('_method', 'PUT')

  // ── Scalar fields ──────────────────────────────────────────────────────────
  const scalars: string[] = [
    'name', 'slug', 'sku', 'description', 'short_description',
    'price', 'stock', 'category_id', 'subcategory_id',
    // Intigo parcel size: required on create, kept as is on update when omitted
    'parcel_size',
  ]
  scalars.forEach(key => {
    const val = (payload as Record<string, any>)[key]
    if (val !== undefined && val !== null && val !== '') {
      fd.append(key, String(val))
    }
  })

  // Low-stock threshold override: sent even when empty ('' = use the shop default)
  if (payload.low_stock_threshold !== undefined) {
    fd.append('low_stock_threshold', payload.low_stock_threshold === null ? '' : String(payload.low_stock_threshold))
  }

  // ── Season / Occasion (omitted → backend keeps the stored value, or all_season) ──
  if (payload.occasions) {
    payload.occasions.forEach(o => fd.append('occasions[]', o))
  }

  // ── Boolean fields ─────────────────────────────────────────────────────────
  fd.append('is_active', payload.is_active === false ? '0' : '1')

  if (payload.is_pack !== undefined) {
    fd.append('is_pack', payload.is_pack ? '1' : '0')
    // Sent even when empty so the backend validates (and clears) them with is_pack
    fd.append('pack_quantity', payload.is_pack ? String(payload.pack_quantity ?? '') : '')
    fd.append('pack_contents', payload.is_pack ? (payload.pack_contents ?? '') : '')
  }

  // "Sur commande": business days to make the product. The server forces preparation_days to null when off.
  if (payload.is_made_to_order !== undefined) {
    fd.append('is_made_to_order', payload.is_made_to_order ? '1' : '0')
    if (payload.is_made_to_order && payload.preparation_days) fd.append('preparation_days', String(payload.preparation_days))
  }

  // ── Images ─────────────────────────────────────────────────────────────────
  if (payload.images?.length) {
    payload.images.forEach((file, i) => fd.append(`images[${i}]`, file))
  }

  if (payload.delete_image_ids?.length) {
    payload.delete_image_ids.forEach((id, i) =>
      fd.append(`delete_image_ids[${i}]`, String(id))
    )
  }

  // ── Attributes ─────────────────────────────────────────────────────────────
  if (payload.attributes) {
    Object.entries(payload.attributes).forEach(([slug, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        fd.append(`attributes[${slug}]`, String(val))
      }
    })
  }

  // ── Variants ───────────────────────────────────────────────────────────────
  if (payload.variants?.length) {
    payload.variants.forEach((variant, i) => {
      if (variant.id != null) fd.append(`variants[${i}][id]`, String(variant.id))
      variant.option_ids.forEach((optId, j) =>
        fd.append(`variants[${i}][option_ids][${j}]`, String(optId))
      )
      fd.append(`variants[${i}][stock]`,     String(variant.stock ?? 0))
      fd.append(`variants[${i}][is_active]`, variant.is_active === false ? '0' : '1')
      if (variant.price_override != null && variant.price_override !== '') {
        fd.append(`variants[${i}][price_override]`, String(variant.price_override))
      }
      if (variant.sku) fd.append(`variants[${i}][sku]`, variant.sku)
    })
  }

  // Multicolore description: sent even when empty, so clearing it reaches the backend
  if (typeof payload.multicolor_label === 'string') {
    fd.append('multicolor_label', payload.multicolor_label)
  }

  // ── Color group images ─────────────────────────────────────────────────────
  // The '|' → '_' replacement is the existing fix for the Laravel key parsing bug.
  if (payload.color_images) {
    Object.entries(payload.color_images).forEach(([groupKey, files]) => {
      if (!Array.isArray(files)) return
      files.forEach((file, j) => {
        fd.append(`color_images[${groupKey.replace(/\|/g, '_')}][${j}]`, file)
      })
    })
  }

  // ── Image manifest: ordered gallery + color groups, new files under uploads[key]
  if (payload.image_manifest) {
    fd.append('image_manifest', payload.image_manifest)
    Object.entries(payload.uploads ?? {}).forEach(([key, file]) => fd.append(`uploads[${key}]`, file, file.name))
  }

  return fd
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Category {
  id: number
  name: string
  slug: string
  subcategories?: Subcategory[]
}

export interface Subcategory {
  id: number
  name: string
  slug: string
  category_id: number
}

export interface VariantPayload {
  id?: number
  option_ids: number[]
  stock: number
  price_override?: number | string | null
  sku?: string
  is_active?: boolean
}

export interface ProductPayload {
  name: string
  slug?: string
  sku?: string
  description?: string
  short_description?: string
  price: number | string
  stock: number | string
  /** Low-stock alert threshold for this product; null = shop default */
  low_stock_threshold?: number | null
  category_id: number | string
  subcategory_id?: number | string | null
  is_active?: boolean
  is_pack?: boolean | number
  pack_quantity?: number | string
  pack_contents?: string
  occasions?: string[]
  parcel_size?: '' | 'S' | 'L' | 'XL'
  /** Made to order ("Sur commande"): preparation_days = business days (1–30), only when is_made_to_order */
  is_made_to_order?: boolean
  preparation_days?: number | null
  images?: File[]
  delete_image_ids?: number[]
  attributes?: Record<string, string>
  variants?: VariantPayload[]
  color_images?: Record<string, File[]>
  /** JSON: { gallery: Item[], color_groups: { color_option_ids, items: Item[] }[] }, Item = {id} | {upload, replaces?} */
  image_manifest?: string
  uploads?: Record<string, File>
  /** Description of the Multicolore color ("Noir / Blanc"), max 40 characters */
  multicolor_label?: string
  [key: string]: any
}

export interface SubcategoryAttributesResponse {
  variant_attributes: import('@/types/Attributes').Attribute[]
  info_attributes:    import('@/types/Attributes').Attribute[]
}

// ─── Categories API ───────────────────────────────────────────────────────────

export const categoriesApi = {
  getAll: () =>
    jsonRequest<{ data: Category[] }>('GET', '/categories'),

  getSubcategories: (categorySlug: string) =>
    jsonRequest<{ data: Subcategory[] }>('GET', `/categories/${categorySlug}/subcategories`),

  getSubcategoryAttributes: (subcategoryId: number) =>
    jsonRequest<{ data: SubcategoryAttributesResponse }>('GET', `/subcategories/${subcategoryId}/attributes`),
}

// ─── Seller Dashboard API ─────────────────────────────────────────────────────

export const dashboardApi = {
  get: () =>       jsonRequest<any>('GET', '/seller/dashboard'),
  getOverview: () => jsonRequest<any>('GET', '/seller/dashboard'),
  stats: () =>     jsonRequest<any>('GET', '/seller/products/stats'),
}


// ─── Special commissions (admin incentives on my products) ────────────────────

/** A live or scheduled admin special commission on one of the seller's products. Never carries the admin's note. */
export interface ProductCommissionOffer {
  product_id: number
  type: 'fixed_rate' | 'reduction_points'
  value: number
  /** The rate at the product's current price (backend-computed) */
  rate: number
  starts_at: string | null
  ends_at: string | null
  status: 'active' | 'scheduled' | string
}

export const commissionOffersApi = {
  list: () => jsonRequest<{ success: boolean; data: ProductCommissionOffer[] }>('GET', '/seller/commission/offers'),
}


// ─── Seller Orders API ────────────────────────────────────────────────────────

export const ordersApi = {
  getAll: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== '')
        .map(([k, v]) => [k, String(v)])
    ).toString()
    return jsonRequest<any>('GET', `/seller/orders${qs ? `?${qs}` : ''}`)
  },
  get:         (id: number) => jsonRequest<any>('GET',   `/seller/orders/${id}`),
  getOne:      (id: number) => jsonRequest<any>('GET',   `/seller/orders/${id}`),
  updateStatus: (id: number, status: string) =>
    jsonRequest<any>('PATCH', `/seller/orders/${id}/status`, { status }),
  updatePayment: (id: number, payment_status: string) =>
    jsonRequest<any>('PATCH', `/seller/orders/${id}/payment`, { payment_status }),
  /** POST /api/seller/orders/{id}/prepared — packed, waiting for the courier (stops WhatsApp reminders) */
  markPrepared: (id: number) =>
    jsonRequest<{ success: boolean; message?: string; data: { id: number; prepared_at: string | null; delivery?: import('@/types/seller').ParcelDelivery } }>('POST', `/seller/orders/${id}/prepared`),
}

// ─── Intigo bordereau (PDF) ───────────────────────────────────────────────────
// Fetched with the seller's token (never a bare link): the PDF comes back as a Blob.

async function pdfRequest(method: string, path: string, body?: unknown): Promise<{ blob: Blob; headers: Headers }> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        Accept: 'application/pdf, application/json',
        ...(body != null ? { 'Content-Type': 'application/json' } : {}),
        ...authHeaders(),
      },
      body: body != null ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw apiError('Network error', 0)
  }
  if (!res.ok || !(res.headers.get('Content-Type') ?? '').includes('application/pdf')) {
    const json = await res.json().catch(() => ({}))
    throw apiError(json?.message ?? `Request failed (HTTP ${res.status})`, res.status, json)
  }
  return { blob: await res.blob(), headers: res.headers }
}

const idList = (v: string | null) => (v ? v.split(',').map(Number).filter(Boolean) : [])

export const bordereauApi = {
  /** GET /api/seller/orders/{id}/bordereau */
  one: (sellerOrderId: number) =>
    pdfRequest('GET', `/seller/orders/${sellerOrderId}/bordereau`).then(r => r.blob),
  /** POST /api/seller/bordereaux/bulk: one merged PDF + which orders were printed / skipped */
  bulk: (sellerOrderIds: number[]) =>
    pdfRequest('POST', '/seller/bordereaux/bulk', { ids: sellerOrderIds }).then(r => ({
      blob: r.blob,
      printed: idList(r.headers.get('X-Bordereaux-Printed')),
      skipped: idList(r.headers.get('X-Bordereaux-Skipped')),
    })),
}

// ─── Seller Products API ──────────────────────────────────────────────────────

export const productsApi = {
  getAll: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== '')
        .map(([k, v]) => [k, String(v)])
    ).toString()
    return jsonRequest<any>('GET', `/seller/products${qs ? `?${qs}` : ''}`)
  },
  getOne:   (id: number)                    => jsonRequest<any>('GET',    `/seller/products/${id}`),
  create:   (payload: ProductPayload, onProgress?: (percent: number) => void) =>
    uploadRequest<any>('/seller/products', buildFormData(payload, false), onProgress),
  update:   (id: number, payload: ProductPayload, onProgress?: (percent: number) => void) =>
    uploadRequest<any>(`/seller/products/${id}`, buildFormData(payload, true), onProgress),
  delete:   (id: number)                    => jsonRequest<any>('DELETE', `/seller/products/${id}`),
  setPrimaryImage: (productId: number, imageId: number) =>
    jsonRequest<any>('PATCH', `/seller/products/${productId}/images/${imageId}/primary`),
  deleteImage: (productId: number, imageId: number) =>
    jsonRequest<any>('DELETE', `/seller/products/${productId}/images/${imageId}`),
  stats: () => jsonRequest<any>('GET', '/seller/products/stats'),
}

// ─── Restock API (direct, no admin approval) ──────────────────────────────────

export interface SimpleRestockPayload {
  stock: number
}

export interface VariantRestockPayload {
  variants: Array<{
    /** Existing variant ID (required for update) */
    id?: number
    stock: number
    /** For new variants only */
    option_ids?: number[]
    price_override?: number | null
    sku?: string
    is_active?: boolean
  }>
}

export type RestockPayload = SimpleRestockPayload | VariantRestockPayload

export interface RestockResponse {
  success: boolean
  message: string
  data: {
    id:            number
    stock:         number
    is_active:     boolean
    has_variants:  boolean
    variant_stock?: number
    variants?:     Array<{ id: number; label: string; stock: number }>
  }
}

export interface QuickStockResponse {
  success: boolean
  data: {
    id: number
    stock: number
    has_variants: boolean
    variant_stock: number | null
    variants: Array<{ id: number; stock: number; is_active: boolean }>
  }
}

export const quickStockApi = {
  /** PATCH /api/seller/products/{id}/stock — stock only, applies at once, no admin validation */
  update: (productId: number, payload: { stock: number } | { variants: Array<{ variant_id: number; stock: number }> }) =>
    jsonRequest<QuickStockResponse>('PATCH', `/seller/products/${productId}/stock`, payload),
}

export const restockApi = {
  /**
   * POST /api/seller/products/{id}/restock
   * Direct stock update — NO admin approval required.
   * Only stock fields are written; structural changes are ignored server-side.
   */
  restock: (productId: number, payload: RestockPayload): Promise<RestockResponse> =>
    jsonRequest<RestockResponse>('POST', `/seller/products/${productId}/restock`, payload),
}

// ─── Default fetch-based API export ──────────────────────────────────────────

const api = {
  get:    <T = any>(path: string)             => jsonRequest<T>('GET',    path),
  post:   <T = any>(path: string, body?: any) => jsonRequest<T>('POST',   path, body),
  put:    <T = any>(path: string, body?: any) => jsonRequest<T>('PUT',    path, body),
  patch:  <T = any>(path: string, body?: any) => jsonRequest<T>('PATCH',  path, body),
  delete: <T = any>(path: string)             => jsonRequest<T>('DELETE', path),
}

// ─── Packs API ────────────────────────────────────────────────────────────────

export interface PackItemPayload {
  product_id: number
  allowed_variant_ids?: number[] | null  // null = all variants
  quantity: number
}

export interface PackPayload {
  name: string
  description?: string
  short_description?: string
  pack_price: number | string
  is_active?: boolean
  items: PackItemPayload[]
  image?: File | null
}

function buildPackFormData(payload: PackPayload, isUpdate = false): FormData {
  const fd = new FormData()
  if (isUpdate) fd.append('_method', 'PUT')

  fd.append('name',       payload.name)
  fd.append('pack_price', String(payload.pack_price))
  fd.append('is_active',  payload.is_active === false ? '0' : '1')

  if (payload.description)       fd.append('description',       payload.description)
  if (payload.short_description) fd.append('short_description', payload.short_description)
  if (payload.image)             fd.append('image',             payload.image)

  payload.items.forEach((item, i) => {
    fd.append(`items[${i}][product_id]`, String(item.product_id))
    fd.append(`items[${i}][quantity]`,   String(item.quantity))
    if (item.allowed_variant_ids != null) {
      item.allowed_variant_ids.forEach((vid, j) => {
        fd.append(`items[${i}][allowed_variant_ids][${j}]`, String(vid))
      })
    }
  })

  return fd
}

// ─── Quantity offers ("Offre quantité") ───────────────────────────────────────

export interface OfferInput {
  product_id: number
  preset: 'second_discount' | 'third_free' | 'quantity_price'
  percent?: number
  tiers?: { quantity: number; value?: string; parcel_size?: string }[]
  /** Tunis wall time, "YYYY-MM-DDTHH:mm" */
  starts_at?: string | null
  ends_at?: string | null
  is_active?: boolean
}

export interface OfferRow {
  id: number
  preset: OfferInput['preset']
  label: string
  status: 'active' | 'scheduled' | 'ended' | 'paused' | 'disabled'
  is_active: boolean
  starts_at: string | null
  ends_at: string | null
  created_by: 'seller' | 'admin'
  units_sold: number
  tiers: { quantity: number; type: 'percent_unit' | 'total_price'; value: number; parcel_size: string | null }[]
  product: { id: number; name: string; price: number; image_url: string | null; is_live: boolean } | null
}

/** What the offer form shows for one product: every amount is the server's */
export interface OfferFormData {
  unit_price: string
  /** Variants with different prices: only a percentage is possible */
  prices_differ: boolean
  shortcuts: Record<number, string>
  /** An existing offer's totals in DT, by quantity */
  current: Record<number, string>
  bigger_sizes: string[]
}

/** One quantity of a draft offer, priced by the server */
export interface OfferPreviewRow {
  quantity: number
  total: number
  /** The whole amount at the door, delivery included */
  client_pays: number
  normal_total: number | null
  savings: number
  per_piece: number
  products_total: number
  commission: number
  you_receive: number
  /** Not cheaper than what buyers already get: they will not see it */
  hidden: boolean
  available: boolean
  best: boolean
}

export const offersApi = {
  list: (page = 1) => jsonRequest<{ data: { data: OfferRow[]; last_page: number } }>('GET', `/seller/offers?per_page=50&page=${page}`),
  form: (input: { product_id: number; offer_id?: number }) => jsonRequest<{ data: OfferFormData }>('POST', '/seller/offers/form', input),
  preview: (input: OfferInput) => jsonRequest<{ data: OfferPreviewRow[] }>('POST', '/seller/offers/preview', input),
  create: (input: OfferInput) => jsonRequest<{ data: OfferRow }>('POST', '/seller/offers', input),
  update: (id: number, input: OfferInput) => jsonRequest<{ data: OfferRow }>('PUT', `/seller/offers/${id}`, input),
  toggle: (id: number) => jsonRequest<{ data: OfferRow }>('PATCH', `/seller/offers/${id}/toggle`),
  delete: (id: number) => jsonRequest<{ success: boolean }>('DELETE', `/seller/offers/${id}`),
}

export const packsApi = {
  getAll: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== '')
        .map(([k, v]) => [k, String(v)])
    ).toString()
    return jsonRequest<any>('GET', `/seller/packs${qs ? `?${qs}` : ''}`)
  },

  getOne:  (id: number) => jsonRequest<any>('GET', `/seller/packs/${id}`),
  stats:   ()           => jsonRequest<any>('GET', '/seller/packs/stats'),

  /** Products picker — seller's own approved products with variants */
  getSellerProducts: (search = '') =>
    jsonRequest<any>('GET', `/seller/packs/products${search ? `?search=${encodeURIComponent(search)}` : ''}`),

  /** Wizards: every product of the seller, inactive / pending ones included and flagged (shown greyed out) */
  getAllSellerProducts: () => jsonRequest<any>('GET', '/seller/packs/products?all=1'),

  /** Read-only: a draft pack's prices as buyers see them (nothing saved) */
  preview: (pack_price: number, items: { product_id: number; quantity: number }[]) =>
    jsonRequest<any>('POST', '/seller/packs/preview', { pack_price, items }),

  create: (payload: PackPayload) =>
    formRequest<any>('POST', '/seller/packs', buildPackFormData(payload, false)),

  update: (id: number, payload: PackPayload) =>
    formRequest<any>('POST', `/seller/packs/${id}`, buildPackFormData(payload, true)),

  delete: (id: number) => jsonRequest<any>('DELETE', `/seller/packs/${id}`),
}

export const invoiceApi = {
  /**
   * GET /api/seller/orders/{id}/invoice
   * Returns enriched invoice data: seller info, customer, items, totals.
   */
  get: (sellerOrderId: number) =>
    jsonRequest<any>('GET', `/seller/orders/${sellerOrderId}/invoice`),
}

export const storeProfileApi = {
  /** GET /api/seller/store-profile — current branding for the settings page */
  get: () => jsonRequest<any>('GET', '/seller/store-profile'),

  /** POST /api/seller/store-profile/cover-photo */
  updateCoverPhoto: (file: File) => {
    const fd = new FormData()
    fd.append('cover_photo', file)
    return formRequest<any>('POST', '/seller/store-profile/cover-photo', fd)
  },

  /** POST /api/seller/store-profile/logo — square image (cropped in the browser, re-encoded server-side) */
  updateLogo: (file: Blob, locale: string) => {
    const fd = new FormData()
    fd.append('logo', file, file instanceof File ? file.name : 'logo.webp')
    return send<StoreProfileResponse>('/seller/store-profile/logo', {
      method: 'POST', headers: { Accept: 'application/json', 'Accept-Language': locale, ...authHeaders() }, body: fd,
    })
  },

  /** PUT /api/seller/store-profile/description — plain text, line breaks kept, 2000 characters max */
  updateDescription: (business_description: string, locale: string) =>
    send<StoreProfileResponse>('/seller/store-profile/description', {
      method: 'PUT', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'Accept-Language': locale, ...authHeaders() },
      body: JSON.stringify({ business_description }),
    }),

  /** PUT /api/seller/store-profile/categories — activity categories from the platform list (max 5) */
  updateCategories: (categories: string[], locale: string) =>
    send<StoreProfileResponse>('/seller/store-profile/categories', {
      method: 'PUT', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'Accept-Language': locale, ...authHeaders() },
      body: JSON.stringify({ categories }),
    }),

  /** GET /api/seller/pickup-address — where the courier collects parcels (+ missing fields) */
  getPickup: () => jsonRequest<any>('GET', '/seller/pickup-address'),

  /** PUT /api/seller/pickup-address — pickup fields only, no re-review (admin re-validates the address) */
  updatePickup: (data: PickupAddressInput) => jsonRequest<any>('PUT', '/seller/pickup-address', data),

  /** GET /api/seller/stock-alerts — low-stock alert settings of the shop */
  getStockAlerts: () => jsonRequest<{ success: boolean; data: StockAlertSettings }>('GET', '/seller/stock-alerts'),

  /** PUT /api/seller/stock-alerts */
  updateStockAlerts: (data: StockAlertSettingsInput) =>
    jsonRequest<{ success: boolean; message?: string; data: StockAlertSettings }>('PUT', '/seller/stock-alerts', data),

  /** GET /api/seller/whatsapp — number CHOOSE'Tounsi messages about confirmed orders */
  getWhatsApp: () => jsonRequest<{ success: boolean; data: WhatsAppSettings }>('GET', '/seller/whatsapp'),

  /** PUT /api/seller/whatsapp — any Tunisian mobile format ("22 345 678", "+216…", "00216…") */
  updateWhatsApp: (data: { whatsapp_number: string; language: WhatsAppLanguage }) =>
    jsonRequest<{ success: boolean; message?: string; data: WhatsAppSettings }>('PUT', '/seller/whatsapp', data),
}

export interface StoreProfileData {
  business_name: string | null
  logo: string | null
  business_description: string | null
  /** stored (English) platform category names */
  business_categories: string[]
}

export interface StoreProfileResponse {
  success: boolean
  changed?: boolean
  message?: string
  data: StoreProfileData
}

export type WhatsAppLanguage = 'fr' | 'ar'

export interface WhatsAppSettings {
  /** "216XXXXXXXX" or null when not set */
  whatsapp_number: string | null
  /** "+216 22 345 678" */
  display_number:  string | null
  language:        WhatsAppLanguage
  /** Where messages go while no WhatsApp number is set (account / shop phone) */
  fallback_phone:  string | null
  /** CHOOSE'Tounsi's business WhatsApp, "+216 57 252 576" */
  business_number: string
}

export type StockAlertChannel = 'in_app' | 'in_app_email'

export interface StockAlertSettingsInput {
  enabled:   boolean
  threshold: number
  channel:   StockAlertChannel
}

export interface StockAlertSettings extends StockAlertSettingsInput {
  has_email:    boolean
  /** minutes: crossings within this window are grouped into one alert */
  group_window: number
}

/** Body of PUT /api/seller/pickup-address (lib/pickupAddress.ts pickupPayload()). */
export type PickupAddressInput = Record<string, string | number | null>

/**
 * Receipt (proof of payment) of one of the seller's own settlements. The file is private:
 * it is fetched with the auth token and shown from a temporary blob URL.
 */
export async function fetchSettlementProofBlob(batchId: number): Promise<Blob> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}/seller/earnings/settlement/${batchId}/proof`, { headers: { ...authHeaders() } })
  } catch {
    throw apiError('Network error', 0)
  }
  if (!res.ok) throw apiError(`Request failed (HTTP ${res.status})`, res.status)
  return res.blob()
}

export default api