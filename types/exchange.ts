/** Smart exchange payloads (client side). Every price and rule comes from the API. */

export type ExchangeStage =
  | 'requested' | 'approved' | 'rejected' | 'cancelled' | 'preparing' | 'shipped'
  | 'exchanged' | 'returned_to_seller' | 'completed' | 'exchange_failed'

export interface ExchangeMarker {
  complaint_id: number
  reference: string
  stage: ExchangeStage
  exchanged: boolean
  quantity: number
  new_label: string | null
}

/** Public rules in force (GET /api/exchange-info). */
export interface ExchangeInfo {
  enabled: boolean
  window_hours: number
  exchange_fee: number
  waive_fee_seller_fault: boolean
  refund_window_hours: number
  min_photos: number
  max_photos: number
}

/** An order with something exchangeable now (the general form's list). */
export interface ExchangeableOrder {
  id: number
  order_number: string
  delivered_at: string
  hours_left: number
}

export interface ExchangeItem {
  order_item_id: number
  name: string
  variant: string | null
  image_url: string | null
  quantity: number
  paid_unit_price: number
  eligible: boolean
  reason: string | null
  reason_code: string | null
  max_quantity: number
  window_ends_at: string | null
  exchange: ExchangeMarker | null
}

export interface ExchangeItems {
  enabled: boolean
  order_id: number
  order_number: string
  window_hours: number
  exchange_fee: number
  waive_fee_seller_fault: boolean
  reasons: { client: string[]; seller_fault: string[] }
  min_photos: number
  max_photos: number
  items: ExchangeItem[]
}

export interface ExchangeChoice {
  order_id: number
  order_item_id: number
  quantity: number
  complaint_type: string
}

export interface ExchangeOption {
  variant_id: number | null
  label: string | null
  stock: number
  price: number
  difference: number
  selectable: boolean
  unavailable: 'out_of_stock' | 'lower_price' | null
  same_item: boolean
}

export interface ExchangeCard {
  product_id: number
  slug: string
  name: string
  image_url: string | null
  category_id: number | null
  made_to_order: boolean
  preparation_days: number | null
  has_variants: boolean
  min_difference: number
  options: ExchangeOption[]
}

export interface ExchangeSuggestions {
  item: { order_item_id: number; name: string; variant: string | null; image_url: string | null; paid_unit_price: number; quantity: number }
  same_product: ExchangeCard[]
  others: { data: ExchangeCard[]; total: number; page: number; has_more: boolean }
  categories: { id: number; name: string }[]
  empty_reason: 'nothing_eligible' | 'seller_unavailable' | null
  exchange_fee: number
  fee_waived: boolean
  refund_possible: boolean
}

export interface ExchangeQuote {
  quantity: number
  old: { name: string; variant: string | null; image_url: string | null; unit_price: number }
  new: { product_id: number; variant_id: number | null; name: string; variant: string | null; image_url: string | null; unit_price: number; same_item: boolean; preparation_days: number | null }
  price_difference: number
  exchange_fee: number
  fee_waived: boolean
  total_to_pay: number
}

export interface ExchangeSubmit extends ExchangeChoice {
  new_product_id: number
  new_variant_id: number | null
  expected_total: number
  description: string
  item_unused_confirmed: boolean
  images: File[]
}

/** The exchange as the client follows it (BuyerComplaint.exchange). */
export interface ExchangeView {
  stage: ExchangeStage
  quantity: number
  old: { name: string; image_url: string | null; unit_price: number }
  new: { name: string; image_url: string | null; unit_price: number; same_item: boolean; preparation_days: number | null }
  price_difference: number
  exchange_fee: number
  fee_waived: boolean
  total_to_pay: number
  rejection_reason: string | null
  can_cancel: boolean
  tracker: { key: string; status: string; at: string | null; done: boolean; current: boolean }[]
}
