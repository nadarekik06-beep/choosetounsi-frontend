// ─── Dashboard ────────────────────────────────────────────────────────────────

export interface SellerSummary {
  total_revenue: number;
  total_orders: number;
  pending_orders: number;
  total_products: number;
  active_products: number;
  pending_product_approvals: number;
  revenue_this_month: number;
  revenue_last_month: number;
  revenue_growth: number;
}

export interface MonthlyDataPoint {
  month: string;
  revenue: number;
  orders: number;
}

export interface TopClient {
  id: number;
  name: string;
  state: string | null;
  total_revenue: number;
  total_orders: number;
}

export interface TopWilaya {
  wilaya: string;
  revenue: number;
  orders: number;
}

export interface TopProduct {
  /** Made to order: never out of / low on stock */
  is_made_to_order?: boolean;
  id: number;
  name: string;
  slug: string;
  sku: string | null;
  price: number;
  stock: number;
  is_active: boolean;
  is_approved: boolean;
  primary_image_url: string | null;
  category_name: string | null;
  total_sales: number;
  total_revenue: number;
  total_orders: number;
  views: number;
}

export type OrderStatusDistribution = Record<string, number>;

export interface RecentOrder {
  id: number;
  user_id: number;
  order_number: string;
  total_amount: number;        // this seller's part; 0 when cancelled
  is_cancelled?: boolean;
  original_total?: number;     // history only (struck through when cancelled)
  status: OrderStatus;
  payment_status: PaymentStatus;
  created_at: string;
  user?: { id: number; name: string };
}

export interface DashboardData {
  summary: SellerSummary;
  charts: { monthly_revenue: MonthlyDataPoint[] };
  order_status_distribution: OrderStatusDistribution;
  top_clients: TopClient[];
  top_wilayas: TopWilaya[];
  top_products: TopProduct[];
  recent_orders: RecentOrder[];
}

// ─── Products ─────────────────────────────────────────────────────────────────

export interface Category {
  id: number;
  name: string;
}

export interface ProductImage {
  id: number;
  url?: string;
  image_path: string;
  is_primary: boolean;
  order: number;
}

export interface Product {
  /** Made to order: never out of / low on stock */
  is_made_to_order?: boolean;
  preparation_days?: number | null;
  id: number;
  seller_id: number;
  category_id: number;
  category?: Category;
  name: string;
  slug?: string;
  sku?: string;
  description: string | null;
  short_description?: string | null;
  price: number;
  stock: number;
  is_approved: boolean;
  rejection_reason?: string | null;
  is_active: boolean;
  images?: ProductImage[];
  primary_image_url?: string | null;
  views?: number;
  created_at: string;
  /** Per-product low-stock threshold; null = shop default */
  low_stock_threshold?: number | null;
  shop_low_stock_threshold?: number;
  stock_breakdown?: StockBreakdown;
}

/** out = 0 · low = at/below the alert threshold · inactive = variant switched off */
export type StockState = 'ok' | 'low' | 'out' | 'inactive';

export interface StockBreakdownVariant {
  id: number;
  label: string;
  options: { attribute: string | null; value: string; color_hex: string | null }[];
  stock: number;
  /** Only when it differs from the base price */
  price: number | null;
  sku: string | null;
  is_active: boolean;
  state: StockState;
}

/** GET /api/seller/products/{id} → stock_breakdown (total = active variants) */
export interface StockBreakdown {
  has_variants: boolean;
  total: number;
  state: StockState;
  threshold: number;
  threshold_source: 'product' | 'shop';
  low_count: number;
  out_count: number;
  inactive_count: number;
  variants: StockBreakdownVariant[];
}

export interface ProductStats {
  total: number;
  active: number;
  inactive: number;
  approved: number;
  pending_approval: number;
  total_stock: number;
  out_of_stock: number;
}

// ─── Orders ───────────────────────────────────────────────────────────────────

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'handed_to_courier'
  | 'out_for_delivery'
  | 'completed'             // legacy
  | 'cancelled'
  | 'delivered'
  | 'refused'               // refused at the door, on its way back
  | 'returned_to_seller'    // refused parcel back at the seller (stock released)
  | 'refunded';            // whole sub-order returned ("Returned (Refunded)")

/** Statuses a seller may set (backend ParcelStatus::SELLER_TARGETS). The API sends allowed_next per parcel. */
/** Moves a seller may make: confirming an order is admin-only (backend ParcelStatus). */
export type SellerNextStatus = 'handed_to_courier' | 'cancelled';
/** status, or 'partially_returned' when part of the sub-order came back */
export type OrderDisplayStatus = OrderStatus | 'partially_returned';
export type PaymentStatus = 'unpaid' | 'paid' | 'refunded';

export type PaymentMethod = 'cod' | 'card' | 'd17' | 'wallet';

/**
 * PRIVACY UPDATE: email intentionally removed.
 * Sellers only see customer name — email is private customer data
 * and is stripped server-side in SellerOrderController.
 */
export interface Customer {
  id?: number;
  name: string;
  // email: INTENTIONALLY OMITTED
  state?: string | null;
  /** Ordered without an account (guest checkout) */
  is_guest?: boolean;
}

export interface Order {
  id: number;
  user_id: number | null;       // null: guest order (no account)
  user?: Customer | null;
  /** Guest checkout: badge + the name typed at checkout */
  is_guest?: boolean;
  customer_name?: string | null;
  order_number: string;
  total_amount: number;        // 0 when cancelled
  is_cancelled?: boolean;
  original_total?: number;     // history only (struck through when cancelled)
  status: OrderStatus;
  display_status?: OrderDisplayStatus;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod | null;
  wilaya: string | null;
  created_at: string;
  items_count?: number;   // this seller's line items only
  /** Delivery request at the courier (Intigo) */
  /** Seller clicked "prepared" (status stays confirmed until the courier picks it up) */
  prepared_at?: string | null;
  delivery?: ParcelDelivery;
}

/** The parcel's delivery request: nid = the reference to write on the package. */
export interface ParcelDelivery {
  state: 'sent' | 'pending' | 'failed' | 'cancelled' | null;
  nid: string | null;
  status_code: number | null;
  status_label: string | null;
  parcel_size: 'S' | 'L' | 'XL';
  /** Intigo bordereau: enabled = feature on for sellers; available = printable now. */
  bordereau?: ParcelBordereau;
}

export interface ParcelBordereau {
  /** Intigo API source flag (manual uploads ignore it) */
  enabled?: boolean;
  /** A PDF is there to print (uploaded by Choose'Tounsi, or Intigo's) */
  available: boolean;
  source?: 'manual' | 'intigo' | null;
  uploaded_at?: string | null;
  /** Choose'Tounsi replaced an earlier file */
  is_update?: boolean;
  first_printed_at: string | null;
  last_printed_at: string | null;
  print_count: number;
}

/**
 * A single attribute on a variant, e.g. { slug: 'color', label: 'Color', value: 'Red', color_hex: '#ff0000' }
 */
export interface VariantAttribute {
  slug: string;
  label: string;
  value: string;
  color_hex: string | null;
}

/**
 * UPDATED: OrderItem now includes variant details for the seller.
 * All variant fields are nullable for backward compat with
 * items that have no variant (simple products).
 */
export interface OrderItem {
  /** Quantity offer frozen on the line (total is already after it) */
  offer_label?: string | null
  offer_discount?: number | null
  exchange?: import('./exchange').ExchangeMarker | null;
  id: number;
  /** Discount that priced the line (frozen at checkout); null on older orders */
  discount_type?: 'promotion' | 'flash_sale' | 'pack' | 'coupon' | 'none' | null;
  applied_discount_amount?: number;
  funded_by?: 'seller' | 'platform' | null;
  platform_funded_amount?: number;
  product_id: number;
  product_name: string;
  /** "Sur commande": display only (preparation time in business days) */
  is_made_to_order?: boolean;
  preparation_days?: number | null;
  unit_price: number;
  quantity: number;
  price: number;
  total: number;
  discount_amount?: number;   // this line's share of the seller coupon (0 when none)
  net_total?: number;         // total − discount_amount (commission base)

  // Variant fields (null for simple products)
  variant_id: number | null;
  variant_label: string | null;
  variant_attributes: VariantAttribute[];   // [{ slug, label, value, color_hex }]
  variant_image_url: string | null;
  // ── Commission snapshot fields (null for legacy orders) ──────────────
  has_commission: boolean;
  commission_percentage: number | null;  // e.g. 12 (stored as %)
  commission_amount: number | null;      // platform fee in TND
  seller_amount: number | null;          // what seller receives in TND
  plan_used: 'free' | 'red' | 'black' | null;
  /** An admin special commission set this line's rate when the order was placed (snapshot) */
  special_offer?: boolean;
  is_returned?: boolean
  // Refunded returns take their units off the line: quantity = kept
  item_status?: 'returned' | 'partially_returned' | null
  ordered_quantity?: number
  returned_quantity?: number
  returned_amount?: number
}
// ── Commission summary for the order detail modal ────────────────────────────
export interface OrderCommissionSummary {
  has_commission: boolean;
  total_gross: number;
  total_discount?: number;                 // seller coupon, 0 when none
  total_net?: number;                      // total_gross − total_discount (commission base)
  total_commission_amount: number | null;  // null for legacy orders
  total_seller_net: number | null;         // null for legacy orders
  shipping_paid_by_seller?: number;        // free-shipping orders: agency cost the seller pays
  net_after_shipping?: number | null;      // total_seller_net − shipping_paid_by_seller
  total_platform_funded?: number;          // Choose'Tounsi-funded promotion discounts added to the payout
}

export interface OrderDetail {
  order: Order & {
    customer: Customer; allowed_next?: SellerNextStatus[];
    /** Marked prepared (packed, waiting for the courier): CHOOSE'Tounsi's WhatsApp reminders stop */
    prepared_at?: string | null; can_mark_prepared?: boolean; awaiting_admin_confirmation?: boolean;
  };
  items: OrderItem[];
  seller_subtotal: number;
  discount_amount?: number;
  coupon_code?: string | null;
  coupon_type?: 'percentage' | 'fixed' | null;
  coupon_value?: number | null;
  seller_total?: number;      // seller_subtotal − discount_amount; 0 when cancelled
  original_total?: number;    // seller_subtotal − discount_amount, history only
  is_cancelled?: boolean;
  commission: OrderCommissionSummary;
}

export interface OrderStats {
  total: number;
  pending: number;
  confirmed: number;
  completed: number;
  cancelled: number;
  delivered: number;
  out_for_delivery: number;
}

// ─── Pagination ───────────────────────────────────────────────────────────────

export interface PaginatedResponse<T> {
  data: T[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from: number;
  to: number;
}

// ─── API wrapper ──────────────────────────────────────────────────────────────

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}