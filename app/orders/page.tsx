'use client'

/**
 * FILE: app/orders/page.tsx  ← REPLACE
 *
 * FIX: Review popup now auto-triggers on page load.
 *
 * ROOT CAUSE OF BUG:
 *   The ReviewSubmitModal was only opened when the user clicked "Rate Product".
 *   The ReviewPrompt records (created by createReviewPrompts() when delivery
 *   guy marks delivered) were never fetched or used to auto-open the popup.
 *
 *   The fetchReviewed() function fetched /client/reviews/eligible but did
 *   nothing with the response — it was dead code.
 *
 * THE FIX:
 *   1. On page load, fetch /api/client/reviews/prompts (pending prompts)
 *   2. If any undismissed prompts exist → auto-open ReviewSubmitModal
 *      for the first one immediately
 *   3. After user submits or dismisses → move to next pending prompt
 *   4. dismissPrompt() calls POST /reviews/prompts/{id}/dismiss so the
 *      popup doesn't reappear on next page visit
 *
 * All existing UI (tracker, order cards, complaint button) is preserved.
 */

import { useEffect, useState, useCallback, useRef, useSyncExternalStore } from 'react'
import Link from 'next/link'
import {
  ShoppingBag, ChevronRight, ChevronDown, ChevronUp,
  Package, Clock, CheckCircle, XCircle,
  Truck, RotateCcw, Store, Star, MapPin,
} from 'lucide-react'
import { isAuthenticated, subscribeAuth } from '@/lib/auth'
import { useRouter, useSearchParams } from 'next/navigation'
import ComplaintModal from '@/app/components/ComplaintModal'
import { ReturnStatusBadge } from '@/app/components/returns/ReturnTracking'
import ReviewSubmitModal from '@/app/components/reviews/ReviewSubmitModal'
import { useTranslations } from 'next-intl'
import { useStatusLabel } from '@/lib/i18n/useStatusLabel'
import { useFormat } from '@/lib/i18n/useFormat'
import { useWilayaLabel } from '@/lib/i18n/wilayas'
import BrandLoader from '@/components/brand/BrandLoader'
import { usePageLoading } from '@/components/brand/NavigationLoader'
import { API_BASE, STORAGE_URL } from '@/lib/constants'
import MadeToOrderLine from '@/app/components/delivery/MadeToOrderLine'
import { longestPreparation } from '@/lib/deliveryEstimate'
import GuestOrdersHub from '@/components/guest/GuestOrdersHub'
import GuestOrdersLinkOffer from '@/components/guest/GuestOrdersLinkOffer'

const RED          = '#db142e'
const GREEN        = '#198f41'

function getToken(): string | null {
  if (typeof window === 'undefined') return null
  return localStorage.getItem('ct_auth_token') ?? localStorage.getItem('auth_token') ?? null
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface OrderItem {
  id: number
  product_id: number
  variant_id: number | null
  variant_label: string | null
  product_name: string
  quantity: number
  unit_price: number
  total: number
  /** Quantity offer applied to this line (total is after it) */
  offer_label?: string | null
  offer_discount?: number
  /** Made to order when bought (preparation time frozen on the line) */
  is_made_to_order?: boolean
  preparation_days?: number | null
  resolved_image_url?: string | null
  seller_order_id?: number | null
  seller_order_status?: string | null
  seller_order_payment?: string | null
  product?: { slug: string; primary_image_url?: string | null }
  is_returned?: boolean
  ordered_quantity?: number            // as bought (quantity = kept after refunded returns)
  returned_quantity?: number
  return_state?: 'returned' | 'partially_returned' | null
  /** The admin's exchange window is still open on this line */
  exchange_open?: boolean
  /** Smart exchange of this line, when there is one */
  exchange?: import('@/types/exchange').ExchangeMarker | null
}

interface OrderReturn {
  id: number
  reference: string | null
  status: string
  resolution_type?: 'return_refund' | 'exchange' | null
  refund_amount: number
  refund_method: string | null
  refund_reference: string | null
  refunded_at: string | null
  created_at: string
}

interface DeliveryTracking {
  assigned_at:  string | null
  picked_up_at: string | null
  delivered_at: string | null
  delivery_guy: string | null
}

interface SellerGroup {
  seller_order_id: number
  status: string
  display_status?: string              // partially_returned when part of it came back
  payment_status: string
  subtotal: number
  coupon_code?: string | null
  discount_amount?: number
  /** What the buyer pays for this shop's parcel (displayed prices − coupon − multi-item discount) */
  total?: number
  multi_item_discount?: number
  items: OrderItem[]
  tracking?: DeliveryTracking
  /** Where this shop's parcel is at the courier (orders.delivery.stages.*) */
  delivery?: { stage: string; tracking_ref: string | null; updated_at: string | null }
}

interface Order {
  id: number
  order_number: string
  status: string
  display_status?: string
  returns?: OrderReturn[]
  payment_status: string
  subtotal?: number            // items before coupon
  discount_amount?: number     // seller coupons, 0 when none
  coupon_codes?: string[]
  shipping_fee?: number
  total_amount: number         // subtotal − discount + shipping (what the customer pays); 0 when cancelled
  amount_due?: number
  is_cancelled?: boolean       // nothing to pay: original_amounts are history only
  original_amounts?: { subtotal: number; discount_amount: number; shipping_fee: number; total: number; multi_item_discount?: number }
  /** Saved by ordering several items from the same shop (orders with delivery included in the prices) */
  multi_item_discount?: number
  free_delivery?: boolean
  wilaya: string | null
  address: string | null
  phone: string | null
  notes: string | null
  created_at: string
  items: OrderItem[]
  seller_groups?: SellerGroup[]
}

interface ReviewedMap { [orderItemId: number]: boolean }

// ── Review prompt shape from /api/client/reviews/prompts ─────────────────────
interface ReviewPrompt {
  id: number              // review_prompts.id (used to dismiss)
  order_item_id: number
  product_id: number
  product_name: string
  product_image: string | null
  variant_label: string | null
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function useOrderFormat() {
  const f = useFormat()
  return {
    ...f,
    fmt:     (n: number) => f.price(n, { maximumFractionDigits: 3 }),
    fmtDate: (iso: string | null | undefined) => (iso ? f.date(iso, 'datetime') : ''),
  }
}

function resolveImg(path: string | null | undefined): string | null {
  if (!path) return null
  if (path.startsWith('http')) return path
  return `${STORAGE_URL}/${path.replace(/^\/storage\//, '').replace(/^\//, '')}`
}

// ─── Status config ────────────────────────────────────────────────────────────
// Labels come from messages: orderStatus.<status>

const STATUS_CONFIG: Record<string, { color: string; bg: string; icon: React.ReactNode }> = {
  pending:          { color: '#f59e0b', bg: 'rgba(245,158,11,0.1)',  icon: <Clock size={11} /> },
  processing:       { color: '#3b82f6', bg: 'rgba(59,130,246,0.1)',  icon: <RotateCcw size={11} /> },
  confirmed:        { color: '#3b82f6', bg: 'rgba(59,130,246,0.1)',  icon: <CheckCircle size={11} /> },
  handed_to_courier: { color: '#6366f1', bg: 'rgba(99,102,241,0.1)', icon: <Package size={11} /> },
  out_for_delivery: { color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)',  icon: <Truck size={11} /> },
  refused:          { color: '#f97316', bg: 'rgba(249,115,22,0.1)',  icon: <XCircle size={11} /> },
  returned_to_seller: { color: '#f97316', bg: 'rgba(249,115,22,0.1)', icon: <XCircle size={11} /> },
  completed:        { color: '#10b981', bg: 'rgba(16,185,129,0.1)',  icon: <CheckCircle size={11} /> },
  delivered:        { color: '#14b8a6', bg: 'rgba(20,184,166,0.1)',  icon: <Truck size={11} /> },
  cancelled:        { color: '#ef4444', bg: 'rgba(239,68,68,0.1)',   icon: <XCircle size={11} /> },
  refunded:         { color: '#a855f7', bg: 'rgba(168,85,247,0.1)',  icon: <RotateCcw size={11} /> },
  partially_returned: { color: '#d946ef', bg: 'rgba(217,70,239,0.1)', icon: <RotateCcw size={11} /> },
}

function StatusBadge({ status }: { status: string }) {
  const label = useStatusLabel()
  // Never a raw code: unknown statuses fall back to a neutral label
  const cfg = { label: label(status) === status ? label('pending') : label(status), ...(STATUS_CONFIG[status] ?? { color: '#94a3b8', bg: 'rgba(148,163,184,0.1)', icon: null }) }
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      fontSize: 11, fontWeight: 800, padding: '3px 10px', borderRadius: 999,
      background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.color}30`,
    }}>
      {cfg.icon} {cfg.label}
    </span>
  )
}

// ─── Order Tracker ────────────────────────────────────────────────────────────

function OrderTracker({ order, group }: { order: Order; group: SellerGroup }) {
  const t = useTranslations('orders')
  const { fmtDate, isRtl } = useOrderFormat()
  const wilayaLabel = useWilayaLabel()
  const status   = group.status
  const tracking = group.tracking

  const isCancelled = status === 'cancelled'
  const isRefunded  = status === 'refunded'
  const isRefused   = status === 'refused' || status === 'returned_to_seller'

  const statusRank: Record<string, number> = {
    pending: 0, processing: 1, confirmed: 1, handed_to_courier: 2, out_for_delivery: 2, completed: 2, delivered: 3, refunded: 4, cancelled: -1,
  }
  const currentRank = statusRank[status] ?? 0

  const steps = [
    {
      key: 'placed', label: t('track.placed'),
      sublabel: fmtDate(order.created_at),
      icon: <ShoppingBag size={16} />,
      isCompleted: true, isActive: currentRank === 0,
    },
    {
      key: 'processing', label: t('track.accepted'),
      sublabel: currentRank >= 1 ? t('track.sellerConfirmed') : t('track.waitingSeller'),
      icon: <Package size={16} />,
      isCompleted: currentRank >= 1, isActive: currentRank === 1,
    },
    {
      key: 'out_for_delivery', label: t('track.onTheWay'),
      sublabel: tracking?.picked_up_at
        ? fmtDate(tracking.picked_up_at) + (tracking.delivery_guy ? ` · ${tracking.delivery_guy}` : '')
        : currentRank >= 2 ? t('track.inTransit') : t('track.expected'),
      icon: <Truck size={16} />,
      isCompleted: currentRank >= 2, isActive: currentRank === 2,
    },
    {
      key: 'delivered', label: t('track.delivered'),
      sublabel: tracking?.delivered_at ? fmtDate(tracking.delivered_at) : currentRank >= 3 ? t('track.confirmed') : t('track.expected'),
      icon: <CheckCircle size={16} />,
      isCompleted: currentRank >= 3, isActive: status === 'delivered',
    },
  ]

  if (isRefused) {
    return (
      <div style={{
        margin: '12px 20px 16px', background: 'rgba(249,115,22,0.06)', border: '1px solid rgba(249,115,22,0.2)',
        borderRadius: 12, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10,
      }}>
        <div style={{ width: 32, height: 32, borderRadius: 8, flexShrink: 0, background: 'rgba(249,115,22,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f97316' }}>
          <XCircle size={16} />
        </div>
        <div>
          <p style={{ fontSize: 13, fontWeight: 800, color: '#f97316', margin: 0 }}>{t('track.refusedTitle')}</p>
          <p style={{ fontSize: 11, color: '#94a3b8', margin: '2px 0 0' }}>{t('track.refusedBody')}</p>
          {group.delivery?.stage && <p style={{ fontSize: 11, color: '#64748b', margin: '4px 0 0', fontWeight: 700 }}>{t(`delivery.stages.${group.delivery.stage}`)}</p>}
        </div>
      </div>
    )
  }

  if (isCancelled || isRefunded) {
    return (
      <div style={{
        margin: '12px 20px 16px',
        background: isCancelled ? 'rgba(239,68,68,0.06)' : 'rgba(168,85,247,0.06)',
        border: `1px solid ${isCancelled ? 'rgba(239,68,68,0.2)' : 'rgba(168,85,247,0.2)'}`,
        borderRadius: 12, padding: '12px 16px',
        display: 'flex', alignItems: 'center', gap: 10,
      }}>
        <div style={{
          width: 32, height: 32, borderRadius: 8, flexShrink: 0,
          background: isCancelled ? 'rgba(239,68,68,0.12)' : 'rgba(168,85,247,0.12)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: isCancelled ? '#ef4444' : '#a855f7',
        }}>
          {isCancelled ? <XCircle size={16} /> : <RotateCcw size={16} />}
        </div>
        <div>
          <p style={{ fontSize: 13, fontWeight: 800, color: isCancelled ? '#ef4444' : '#a855f7', margin: 0 }}>
            {isCancelled ? t('track.cancelledTitle') : t('track.refundedTitle')}
          </p>
          <p style={{ fontSize: 11, color: '#94a3b8', margin: '2px 0 0' }}>
            {isCancelled ? t('track.cancelledBody') : t('track.refundedBody')}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div style={{ margin: '12px 20px 16px' }}>
      <div style={{ background: '#fafafa', border: '1px solid #f1f5f9', borderRadius: 14, padding: '20px 16px 16px', position: 'relative' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', position: 'relative' }}>
          <div style={{ position: 'absolute', top: 20, insetInline: '12.5%', height: 2, background: '#e5e7eb', zIndex: 0 }} />
          <div style={{
            position: 'absolute', top: 20, insetInlineStart: '12.5%',
            width: `${Math.min(100, (currentRank / (steps.length - 1)) * 100)}%`,
            height: 2, background: `linear-gradient(${isRtl ? 270 : 90}deg, ${GREEN}, ${RED})`, zIndex: 1, transition: 'width 0.5s ease',
          }} />
          {steps.map((step) => (
            <div key={step.key} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'relative', zIndex: 2 }}>
              <div style={{
                width: 40, height: 40, borderRadius: '50%',
                background: step.isCompleted ? (step.isActive ? RED : GREEN) : '#fff',
                border: step.isCompleted ? `2px solid ${step.isActive ? RED : GREEN}` : '2px solid #e5e7eb',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: step.isCompleted ? '#fff' : '#d1d5db',
                transition: 'all 0.3s ease',
                boxShadow: step.isActive ? `0 0 0 4px ${RED}20` : step.isCompleted ? `0 0 0 3px ${GREEN}15` : 'none',
              }}>
                {step.isCompleted && !step.isActive ? <CheckCircle size={18} strokeWidth={2.5} /> : step.icon}
              </div>
              <p style={{ fontSize: 11, fontWeight: step.isActive || step.isCompleted ? 800 : 600, color: step.isActive ? RED : step.isCompleted ? '#374151' : '#94a3b8', margin: '8px 0 3px', textAlign: 'center', lineHeight: 1.3 }}>
                {step.label}
              </p>
              <p style={{ fontSize: 10, color: '#94a3b8', fontWeight: 500, margin: 0, textAlign: 'center', lineHeight: 1.4, maxWidth: 90, wordBreak: 'break-word' }}>
                {step.sublabel}
              </p>
            </div>
          ))}
        </div>

        {/* Courier status of this shop's parcel */}
        {group.delivery?.stage && !['pending', 'cancelled'].includes(group.delivery.stage) && (
          <div style={{ marginTop: 14, padding: '9px 12px', background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11.5, fontWeight: 800, color: '#374151', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Truck size={12} color="#64748b" /> {t('delivery.label')}: {t(`delivery.stages.${group.delivery.stage}`)}
            </span>
            {group.delivery.tracking_ref && (
              <span style={{ fontSize: 10.5, color: '#64748b' }}>
                {t('delivery.ref')} <span dir="ltr" style={{ fontFamily: 'monospace', fontWeight: 800, color: '#0f172a' }}>{group.delivery.tracking_ref}</span>
              </span>
            )}
          </div>
        )}

        {tracking?.delivery_guy && status === 'out_for_delivery' && (
          <div style={{ marginTop: 16, padding: '10px 14px', background: 'rgba(139,92,246,0.06)', border: '1px solid rgba(139,92,246,0.2)', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 28, height: 28, borderRadius: 7, background: 'rgba(139,92,246,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8b5cf6', flexShrink: 0 }}>
              <Truck size={13} />
            </div>
            <div>
              <p style={{ fontSize: 11, fontWeight: 800, color: '#8b5cf6', margin: 0 }}>🚴 {t('track.driverOnWay', { name: tracking.delivery_guy })}</p>
              {tracking.picked_up_at && <p style={{ fontSize: 10, color: '#94a3b8', margin: '2px 0 0' }}>{t('track.pickedUp', { date: fmtDate(tracking.picked_up_at) })}</p>}
            </div>
          </div>
        )}

        {(order.wilaya || order.address) && (
          <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#64748b' }}>
            <MapPin size={12} color="#94a3b8" />
            <span>{[order.wilaya ? wilayaLabel(order.wilaya) : null, order.address].filter(Boolean).join(' — ')}</span>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Item Row ─────────────────────────────────────────────────────────────────

function ItemRow({ item, groupStatus, orderedAt, parcelDays, reviewed, onRate, onExchange }: {
  item: OrderItem; groupStatus: string; orderedAt: string; parcelDays: number | null; reviewed: boolean; onRate: (item: OrderItem) => void; onExchange: (item: OrderItem) => void
}) {
  const t = useTranslations('orders')
  const tx = useTranslations('exchange')
  const { fmt } = useOrderFormat()
  // As bought (order snapshot); null → placeholder, never the product's cover (may be another color)
  const img         = item.resolved_image_url ?? null
  const to = useTranslations('offers')
  const isDelivered = groupStatus === 'delivered'
  const isReturned  = item.return_state === 'returned' || !!item.is_returned   // every unit came back
  const ordered     = item.ordered_quantity ?? item.quantity
  const returnedQty = item.returned_quantity ?? 0
 
  return (
    <div style={{
      display: 'flex', gap: 12,
      padding: '12px 0',
      borderBottom: '1px solid #f8fafc',
      alignItems: 'center',
      flexWrap: 'wrap',
      // ← NEW: red tint for returned items
      background: isReturned ? 'rgba(219,20,46,0.03)' : 'transparent',
      marginInline: isReturned ? -8 : 0,
      paddingInline: isReturned ? 8 : 0,
      borderRadius: isReturned ? 8 : 0,
      borderInlineStart: isReturned ? '3px solid #db142e' : 'none',
    }}>
      {/* Product image */}
      <div style={{
        width: 56, height: 56, borderRadius: 10, overflow: 'hidden',
        background: '#f8fafc', border: '1px solid #f1f5f9', flexShrink: 0,
        opacity: isReturned ? 0.6 : 1,
      }}>
        {img
          ? <img src={img} alt={item.product_name} style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#f5f5f5' }} />
          : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Package size={18} color="#e2e8f0" />
            </div>
        }
      </div>
 
      {/* Name + variant */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{
          fontSize: 13, fontWeight: 700,
          color: isReturned ? '#94a3b8' : '#0f172a',  // ← greyed out when returned
          margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          textDecoration: isReturned ? 'line-through' : 'none',  // ← strikethrough
        }}>
          {item.product?.slug
            ? <a href={`/products/${item.product.slug}`} style={{ color: 'inherit', textDecoration: 'inherit' }}>{item.product_name}</a>
            : item.product_name}
        </p>
        {item.variant_label && (
          <span style={{
            display: 'inline-block', marginTop: 3, fontSize: 11, fontWeight: 700,
            color: '#6366f1', background: 'rgba(99,102,241,0.08)',
            border: '1px solid rgba(99,102,241,0.2)', padding: '1px 8px', borderRadius: 4,
          }}>
            {item.variant_label}
          </span>
        )}
        <p style={{ fontSize: 11, color: '#94a3b8', margin: '3px 0 0' }}>
          {/* An offer line is not "quantity × price": it shows its stored total */}
          {item.offer_discount ? <>× {ordered}</> : <>{ordered} × {fmt(item.unit_price)}</>}
          {item.return_state === 'partially_returned' && (
            <span style={{ marginInlineStart: 8, fontWeight: 800, color: '#d946ef' }}>↩ {t('returnedQty', { count: returnedQty })}</span>
          )}
        </p>
        {!!item.offer_discount && (
          <p style={{ fontSize: 11.5, fontWeight: 800, color: '#198f41', margin: '3px 0 0' }}>
            {to('offerLine')} <span dir="auto">({item.offer_label})</span> −{fmt(item.offer_discount)}
          </p>
        )}
        <MadeToOrderLine line={item} parcelDays={parcelDays} orderedAt={orderedAt}
          showEstimate={!['delivered', 'cancelled', 'refunded', 'refused', 'returned_to_seller', 'partially_returned'].includes(groupStatus)} />
        {item.exchange ? (
          <a href={`/complaints?id=${item.exchange.complaint_id}`} style={{ display: 'inline-block', marginTop: 4, fontSize: 11.5, fontWeight: 800, color: item.exchange.exchanged ? '#198f41' : '#1d4ed8', textDecoration: 'none' }}>
            🔁 {tx(`marker.${item.exchange.exchanged ? 'exchanged' : 'pending'}`, { ref: item.exchange.reference })}
          </a>
        ) : isDelivered && !isReturned && item.exchange_open && (
          <button type="button" onClick={() => onExchange(item)}
            style={{ marginTop: 6, minHeight: 36, padding: '6px 12px', borderRadius: 8, border: '1.5px solid rgba(219,20,46,0.3)', background: '#fff', color: '#db142e', fontSize: 12, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}>
            🔁 {tx('itemButton')}
          </button>
        )}
      </div>
 
      {/* Price + action */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
        <span style={{
          fontSize: 14, fontWeight: 800,
          color: isReturned ? '#94a3b8' : '#0f172a',
          textDecoration: isReturned ? 'line-through' : 'none',
        }}>
          {fmt(item.offer_discount ? Number(item.total) : Number(item.unit_price) * ordered)}
        </span>
 
        {/* ← NEW: Returned badge — shown instead of Rate/Reviewed */}
        {isReturned ? (
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            fontSize: 11, fontWeight: 800,
            color: '#db142e',
            background: 'rgba(219,20,46,0.08)',
            border: '1px solid rgba(219,20,46,0.25)',
            padding: '4px 10px', borderRadius: 999,
          }}>
            ↩ {t('returned')}
          </span>
        ) : isDelivered ? (
          reviewed ? (
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 4,
              fontSize: 11, fontWeight: 700, color: '#10b981',
              background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)',
              padding: '4px 10px', borderRadius: 999,
            }}>
              <CheckCircle size={11} /> {t('reviewed')}
            </span>
          ) : (
            <button
              onClick={() => onRate(item)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 5,
                fontSize: 12, fontWeight: 800, color: '#fff',
                background: 'linear-gradient(135deg,#f59e0b,#d97706)',
                border: 'none', borderRadius: 999, padding: '5px 12px',
                cursor: 'pointer', boxShadow: '0 2px 8px rgba(245,158,11,0.35)',
                transition: 'all 0.15s', fontFamily: 'inherit',
              }}
              onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 4px 14px rgba(245,158,11,0.45)' }}
              onMouseLeave={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 2px 8px rgba(245,158,11,0.35)' }}
            >
              <Star size={12} fill="#fff" stroke="none" /> {t('rateProduct')}
            </button>
          )
        ) : null}
      </div>
    </div>
  )
}
// ─── Seller Group Section ─────────────────────────────────────────────────────

function SellerGroupSection({ group, showSeparator, reviewedMap, onRate, order, onExchange }: {
  group: SellerGroup; showSeparator: boolean; reviewedMap: ReviewedMap; onRate: (item: OrderItem) => void; order: Order; onExchange: (item: OrderItem) => void
}) {
  const t = useTranslations('orders')
  const { fmt, isRtl } = useOrderFormat()
  const pendingReviews = group.items.filter(i => group.status === 'delivered' && !reviewedMap[i.id]).length
  return (
    <div style={{ borderTop: showSeparator ? '1px dashed #e5e7eb' : '1px solid #f1f5f9' }}>
      {showSeparator && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 20px', background: `linear-gradient(${isRtl ? 270 : 90}deg,#fafafa,#f1f5f9)`, borderBottom: '1px solid #f1f5f9' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Store size={12} color="#64748b" />
            <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>{t('sellerN', { id: group.seller_order_id })}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {pendingReviews > 0 && (
              <span style={{ fontSize: 10, fontWeight: 800, color: '#f59e0b', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.25)', padding: '2px 8px', borderRadius: 999 }}>
                ⭐ {t('toReview', { count: pendingReviews })}
              </span>
            )}
            <StatusBadge status={group.display_status ?? group.status} />
            {Number(group.discount_amount ?? 0) > 0 && (
              <span style={{ fontSize: 10, fontWeight: 800, color: '#16a34a', background: 'rgba(22,163,74,0.08)', border: '1px solid rgba(22,163,74,0.2)', padding: '2px 8px', borderRadius: 999 }}>
                −{fmt(Number(group.discount_amount))}{group.coupon_code ? ` (${group.coupon_code})` : ''}
              </span>
            )}
            <span style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textDecoration: group.status === 'cancelled' ? 'line-through' : undefined }}>{fmt(group.total != null ? Number(group.total) : Number(group.subtotal) - Number(group.discount_amount ?? 0))}</span>
          </div>
        </div>
      )}
      <OrderTracker order={order} group={group} />
      <div style={{ padding: '2px 20px' }}>
        {group.items.map(item => (
          <ItemRow key={item.id} item={item} groupStatus={group.status} orderedAt={order.created_at} parcelDays={longestPreparation(group.items)} reviewed={!!reviewedMap[item.id]} onRate={onRate} onExchange={onExchange} />
        ))}
      </div>
    </div>
  )
}

// ─── Returns of the order ─────────────────────────────────────────────────────

function OrderReturns({ returns }: { returns: OrderReturn[] }) {
  const t  = useTranslations('returns')
  const { fmt } = useOrderFormat()
  return (
    <div style={{ padding: '12px 20px', borderTop: '1px solid #f1f5f9', background: '#fcfcfd' }}>
      <p style={{ fontSize: 11, color: '#94a3b8', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', margin: '0 0 8px' }}>
        ↩ {t('orderReturns')}
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {returns.map(r => (
          <a key={r.id} href={`/complaints?id=${r.id}`} style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap',
            padding: '9px 12px', borderRadius: 10, border: '1px solid #e5e7eb', background: '#fff', textDecoration: 'none',
          }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12.5, fontWeight: 800, color: '#0f172a', fontFamily: 'monospace' }} dir="ltr">{r.reference ?? `#${r.id}`}</span>
              <ReturnStatusBadge status={r.status} resolution={r.resolution_type} />
            </span>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>
              {r.resolution_type === 'exchange' && Number(r.refund_amount) === 0
                ? ''
                : r.status === 'refunded'
                ? t('refundedWith', { amount: fmt(Number(r.refund_amount)), method: r.refund_method ? t(`methods.${r.refund_method}`) : '' })
                : `${t('refund.expected')}: ${fmt(Number(r.refund_amount))}`}
              <span style={{ color: RED, marginInlineStart: 8 }}>{t('track')} →</span>
            </span>
          </a>
        ))}
      </div>
    </div>
  )
}

// ─── Order Card ───────────────────────────────────────────────────────────────

function OrderCard({ order, reviewedMap, onRate, onReviewed, focused = false }: {
  order: Order; reviewedMap: ReviewedMap
  /** Opened from a link (/orders?order=ID): start expanded and scroll into view. */
  focused?: boolean
  onRate: (item: OrderItem, orderItemId: number) => void
  onReviewed: (orderItemId: number) => void
}) {
  const t  = useTranslations('orders')
  const tc = useTranslations('common')
  const tm = useTranslations('multiItem')
  const format = useOrderFormat()
  const { fmt } = format
  const [expanded,      setExpanded]      = useState(focused)
  const [complaintOpen, setComplaintOpen] = useState(false)
  const [exchangeItem, setExchangeItem] = useState<number | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (focused) cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [focused])

  const date = format.date(order.created_at, 'medium')

  const sellerGroups: SellerGroup[] = (order.seller_groups && order.seller_groups.length > 0)
    ? order.seller_groups
    : [{ seller_order_id: 0, status: order.status, display_status: order.display_status, payment_status: order.payment_status, subtotal: order.total_amount, items: order.items, tracking: undefined }]

  const isMultiSeller = sellerGroups.length > 1

 const canComplain = sellerGroups.some(g =>
  ['delivered'].includes(g.status)
) || ['delivered'].includes(order.status)
  const totalPendingReviews = sellerGroups
    .filter(g => g.status === 'delivered')
    .flatMap(g => g.items)
    .filter(i => !reviewedMap[i.id]).length

  // Whole order returned → "Returned (Refunded)"; part of it → "Partially returned"
  const groupStatus  = (g: SellerGroup) => g.display_status ?? g.status
  const headerStatus = order.display_status && ['refunded', 'partially_returned'].includes(order.display_status)
    ? order.display_status
    : isMultiSeller
      ? (sellerGroups.every(g => groupStatus(g) === groupStatus(sellerGroups[0])) ? groupStatus(sellerGroups[0]) : 'mixed')
      : groupStatus(sellerGroups[0])

  return (
    <>
      <div ref={cardRef} style={{
        scrollMarginTop: 90,
        background: '#fff', borderRadius: 16,
        border: totalPendingReviews > 0 ? '1.5px solid rgba(245,158,11,0.3)' : '1px solid #f1f5f9',
        overflow: 'hidden', marginBottom: 14,
        boxShadow: totalPendingReviews > 0 ? '0 2px 12px rgba(245,158,11,0.08)' : 'none',
      }}>
        {totalPendingReviews > 0 && !expanded && (
          <div onClick={() => setExpanded(true)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 20px', cursor: 'pointer', background: 'linear-gradient(90deg,rgba(245,158,11,0.08),rgba(245,158,11,0.03))', borderBottom: '1px solid rgba(245,158,11,0.15)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 16 }}>⭐</span>
              <span style={{ fontSize: 12, fontWeight: 800, color: '#92400e' }}>
                {t('pendingReviews', { count: totalPendingReviews })}
              </span>
            </div>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#fff', background: 'linear-gradient(135deg,#f59e0b,#d97706)', padding: '4px 12px', borderRadius: 999, boxShadow: '0 2px 6px rgba(245,158,11,0.3)' }}>
              {t('rateNow')}
            </span>
          </div>
        )}

        <div style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <div>
              <p style={{ fontSize: 12, color: '#94a3b8', fontWeight: 600, margin: '0 0 2px' }}>{t('order')}</p>
              <p style={{ fontSize: 14, fontWeight: 900, color: '#0f172a', margin: 0, fontFamily: 'monospace' }}>{order.order_number}</p>
            </div>
            <div>
              <p style={{ fontSize: 12, color: '#94a3b8', fontWeight: 600, margin: '0 0 2px' }}>{t('date')}</p>
              <p style={{ fontSize: 13, fontWeight: 700, color: '#374151', margin: 0 }}>{date}</p>
            </div>
            <div>
              <p style={{ fontSize: 12, color: '#94a3b8', fontWeight: 600, margin: '0 0 2px' }}>{tc('total')}</p>
              {order.is_cancelled ? (
                <p style={{ fontSize: 15, fontWeight: 900, color: '#64748b', margin: 0 }}>
                  {fmt(0)}
                  {!!order.original_amounts?.total && (
                    <span style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', textDecoration: 'line-through', marginInlineStart: 6 }}>{fmt(order.original_amounts.total)}</span>
                  )}
                </p>
              ) : (
                <p style={{ fontSize: 15, fontWeight: 900, color: RED, margin: 0 }}>{fmt(order.total_amount)}</p>
              )}
            </div>
            {headerStatus === 'mixed' ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 800, padding: '3px 10px', borderRadius: 999, background: 'rgba(99,102,241,0.08)', color: '#6366f1', border: '1px solid rgba(99,102,241,0.25)' }}>
                <Store size={10} /> {t('multipleStatuses')}
              </span>
            ) : <StatusBadge status={headerStatus} />}
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {canComplain && (
              <button onClick={() => setComplaintOpen(true)} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: RED, background: 'rgba(220,38,38,0.06)', border: '1.5px solid rgba(220,38,38,0.25)', borderRadius: 8, padding: '6px 12px', cursor: 'pointer', fontFamily: 'inherit', transition: 'background 0.15s' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'rgba(220,38,38,0.12)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'rgba(220,38,38,0.06)')}>
                🚨 {t('reportIssue')}
              </button>
            )}
            <button onClick={() => setExpanded(e => !e)} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#64748b', background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 8, padding: '6px 12px', cursor: 'pointer', fontFamily: 'inherit' }}>
              {expanded ? <><ChevronUp size={13} /> {t('hide')}</> : <><ChevronDown size={13} /> {t('details')}</>}
            </button>
          </div>
        </div>

        {expanded && (
          <div style={{ borderTop: '1px solid #f1f5f9' }}>
            {sellerGroups.map((group, idx) => (
              <SellerGroupSection key={group.seller_order_id || idx} group={group} showSeparator={isMultiSeller} reviewedMap={reviewedMap} onRate={(item) => onRate(item, item.id)} order={order} onExchange={item => { setExchangeItem(item.id); setComplaintOpen(true) }} />
            ))}
            {!!order.returns?.length && <OrderReturns returns={order.returns} />}
            <div style={{ padding: '10px 20px 14px', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, borderTop: '1px solid #f1f5f9' }}>
              {order.is_cancelled && order.original_amounts ? (
                <>
                  {/* Checkout amounts kept as history, struck through */}
                  <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#94a3b8', fontWeight: 600, textDecoration: 'line-through' }}>
                    <span>{t('subtotal')}</span><span>{fmt(order.original_amounts.subtotal)}</span>
                  </div>
                  {order.original_amounts.discount_amount > 0 && (
                    <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#94a3b8', fontWeight: 600, textDecoration: 'line-through' }}>
                      <span>{t('coupon', { codes: '' })}</span><span>−{fmt(order.original_amounts.discount_amount)}</span>
                    </div>
                  )}
                  {Number(order.original_amounts.multi_item_discount ?? 0) > 0 && (
                    <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#94a3b8', fontWeight: 600, textDecoration: 'line-through' }}>
                      <span>{tm('discountLine')}</span><span>−{fmt(Number(order.original_amounts.multi_item_discount))}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#94a3b8', fontWeight: 600, textDecoration: 'line-through' }}>
                    <span>{t('shipping')}</span><span>{order.original_amounts.shipping_fee > 0 ? fmt(order.original_amounts.shipping_fee) : tm('deliveryFree')}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#94a3b8', fontWeight: 600, textDecoration: 'line-through' }}>
                    <span>{t('orderTotal')}</span><span>{fmt(order.original_amounts.total)}</span>
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#ef4444', marginTop: 4 }}>{t('cancelledNoPayment')}</div>
                </>
              ) : order.subtotal !== undefined && (
                <>
                  <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#64748b', fontWeight: 600 }}>
                    <span>{t('subtotal')}</span><span>{fmt(Number(order.subtotal))}</span>
                  </div>
                  {Number(order.discount_amount ?? 0) > 0 && (
                    <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#16a34a', fontWeight: 700 }}>
                      <span>{t('coupon', { codes: order.coupon_codes?.length ? ` (${order.coupon_codes.join(', ')})` : '' })}</span>
                      <span>−{fmt(Number(order.discount_amount))}</span>
                    </div>
                  )}
                  {Number(order.multi_item_discount ?? 0) > 0 && (
                    <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#198f41', fontWeight: 700 }}>
                      <span>{tm('discountLine')}</span><span>−{fmt(Number(order.multi_item_discount))}</span>
                    </div>
                  )}
                  {/* Orders placed before delivery was included keep their real delivery amount */}
                  <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#64748b', fontWeight: 600 }}>
                    <span>{t('shipping')}</span>
                    {Number(order.shipping_fee ?? 0) > 0
                      ? <span>{fmt(Number(order.shipping_fee))}</span>
                      : <span style={{ color: '#198f41', fontWeight: 800 }}>{tm('deliveryFree')}</span>}
                  </div>
                </>
              )}
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: '#64748b', fontWeight: 700 }}>{order.is_cancelled ? t('amountDue') : t('orderTotal')}</span>
                <span style={{ fontSize: 18, fontWeight: 900, color: order.is_cancelled ? '#0f172a' : RED }}>{fmt(order.total_amount)}</span>
              </div>
            </div>
          </div>
        )}
      </div>

<ComplaintModal
  orderId={order.id}
  orderNumber={order.order_number}
  orderStatuses={sellerGroups.map(g => g.status)}
  isOpen={complaintOpen}
  exchangeItemId={exchangeItem}
  onClose={() => { setComplaintOpen(false); setExchangeItem(null) }}
/>    </>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

function AccountOrdersPage() {
  const t       = useTranslations('orders')
  const tc      = useTranslations('common')
  const router  = useRouter()
  const [orders,      setOrders]      = useState<Order[]>([])
  const [loading,     setLoading]     = useState(true)
  // holds the navigation loader until the first load is done
  usePageLoading(loading)
  const [error,       setError]       = useState(false)
  const [reviewedMap, setReviewedMap] = useState<ReviewedMap>({})
  // /orders?order=ID (profile page, notification bell, e-mails) opens that order —
  // also when the bell navigates here while the page is already open.
  const searchParams = useSearchParams()
  const focusId = Number(searchParams.get('order')) || null

  // ── Review popup state ────────────────────────────────────────────────────
  // pendingPrompts: queue of prompts fetched from /api/client/reviews/prompts
  // currentPrompt:  the prompt currently being shown in the modal (or null)
  const [pendingPrompts, setPendingPrompts] = useState<ReviewPrompt[]>([])
  const [currentPrompt,  setCurrentPrompt]  = useState<{
    orderItemId:  number
    productName:  string
    productImage: string | null
    variantLabel: string | null
    promptId:     number   // needed to dismiss
  } | null>(null)

  // ── Fetch orders ──────────────────────────────────────────────────────────
  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const token = getToken()
      const res   = await fetch(`${API_BASE}/client/orders`, {
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      })
      if (!res.ok) throw new Error()
      const json = await res.json()
      const raw  = json.data?.data ?? json.data ?? []
      setOrders(Array.isArray(raw) ? raw : [])
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  // ── Fetch pending review prompts and auto-open popup ──────────────────────
  //
  // This is the core fix. On page load:
  //   1. GET /api/client/reviews/prompts → returns array of ReviewPrompt
  //   2. Store the queue in pendingPrompts
  //   3. Immediately open the modal for the first one
  //
  // The backend creates ReviewPrompt rows when:
  //   - Seller marks order as delivered (SellerOrderController::createReviewPrompts)
  //   - Delivery guy marks delivered (DeliveryController::createReviewPrompts — added in our fix)
  //
  const fetchPendingPrompts = useCallback(async () => {
    try {
      const token = getToken()
      if (!token) return

      const res  = await fetch(`${API_BASE}/client/reviews/prompts`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      })
      const json = await res.json()

      if (!json.success || !Array.isArray(json.data) || json.data.length === 0) return

      const prompts: ReviewPrompt[] = json.data.map((p: ReviewPrompt & { prompt_id?: number }) => ({ ...p, id: p.prompt_id ?? p.id }))

      // Store the full queue
      setPendingPrompts(prompts)

      // Auto-open the first prompt immediately
      const first = prompts[0]
      setCurrentPrompt({
        orderItemId:  first.order_item_id,
        productName:  first.product_name,
        productImage: first.product_image ?? resolveImg(null),
        variantLabel: first.variant_label ?? null,
        promptId:     first.id,
      })
    } catch {
      // Non-critical — popup simply won't show if this fails
    }
  }, [])

  useEffect(() => {
    if (!isAuthenticated()) { router.push('/auth/login?redirect=/orders'); return }
    fetchOrders()
    fetchPendingPrompts()  // ← fetch prompts on page load
  }, [fetchOrders, fetchPendingPrompts, router])

  // ── Manual rate button (from "Rate Product" in item row) ─────────────────
  const handleRate = useCallback((item: OrderItem, orderItemId: number) => {
    const img = item.resolved_image_url ?? null
    setCurrentPrompt({
      orderItemId,
      productName:  item.product_name,
      productImage: img,
      variantLabel: item.variant_label,
      promptId:     0,  // 0 = manually triggered, no prompt to dismiss
    })
  }, [])

  // ── After review submitted — mark reviewed, advance to next prompt ─────────
  const handleReviewSuccess = useCallback(() => {
    if (!currentPrompt) return

    // Mark this item as reviewed in the UI
    setReviewedMap(prev => ({ ...prev, [currentPrompt.orderItemId]: true }))

    // Dismiss the prompt so it doesn't reappear
    if (currentPrompt.promptId > 0) {
      const token = getToken()
      fetch(`${API_BASE}/client/reviews/prompts/${currentPrompt.promptId}/dismiss`, {
        method:  'POST',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      }).catch(() => {})  // non-critical
    }

    // Advance to next prompt in the queue
    const remaining = pendingPrompts.filter(p => p.order_item_id !== currentPrompt.orderItemId)
    setPendingPrompts(remaining)

    if (remaining.length > 0) {
      const next = remaining[0]
      setCurrentPrompt({
        orderItemId:  next.order_item_id,
        productName:  next.product_name,
        productImage: next.product_image ?? null,
        variantLabel: next.variant_label ?? null,
        promptId:     next.id,
      })
    } else {
      setCurrentPrompt(null)
    }
  }, [currentPrompt, pendingPrompts])

  // ── User closes the modal without reviewing ───────────────────────────────
  const handleModalClose = useCallback(() => {
    if (!currentPrompt) return

    // Dismiss the current prompt so it doesn't reappear on next visit
    if (currentPrompt.promptId > 0) {
      const token = getToken()
      fetch(`${API_BASE}/client/reviews/prompts/${currentPrompt.promptId}/dismiss`, {
        method:  'POST',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      }).catch(() => {})
    }

    // Advance to next in queue (or close if none left)
    const remaining = pendingPrompts.filter(p => p.order_item_id !== currentPrompt.orderItemId)
    setPendingPrompts(remaining)

    if (remaining.length > 0) {
      const next = remaining[0]
      setCurrentPrompt({
        orderItemId:  next.order_item_id,
        productName:  next.product_name,
        productImage: next.product_image ?? null,
        variantLabel: next.variant_label ?? null,
        promptId:     next.id,
      })
    } else {
      setCurrentPrompt(null)
    }
  }, [currentPrompt, pendingPrompts])

  return (
    <>
      <style>{`
        @keyframes spin   { to { transform: rotate(360deg); } }
        @keyframes fadeUp { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:none; } }
      `}</style>

      <div style={{ minHeight: '100vh', background: '#f9fafb', fontFamily: "var(--ct-barlow), sans-serif" }}>
        <div style={{ background: '#fff', borderBottom: '1px solid #f1f5f9' }}>
          <nav aria-label={t('breadcrumb')} style={{ maxWidth: 860, margin: '0 auto', padding: '10px 24px', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#94a3b8' }}>
            <Link href="/" style={{ color: '#94a3b8', textDecoration: 'none' }}>{tc('home')}</Link>
            <ChevronRight size={11} />
            <Link href="/profile" style={{ color: '#94a3b8', textDecoration: 'none' }}>{t('account')}</Link>
            <ChevronRight size={11} />
            <span style={{ color: '#374151', fontWeight: 600 }}>{t('breadcrumbOrders')}</span>
          </nav>
        </div>

        <div style={{ maxWidth: 860, margin: '0 auto', padding: '28px 24px 60px', animation: 'fadeUp 0.4s ease both' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: 'rgba(220,38,38,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ShoppingBag size={18} color={RED} />
            </div>
            <div>
              <h1 style={{ fontSize: 20, fontWeight: 900, color: '#0f172a', margin: 0 }}>{t('title')}</h1>
              {!loading && !error && (
                <p style={{ fontSize: 12, color: '#94a3b8', margin: 0, fontWeight: 500 }}>{t('count', { count: orders.length })}</p>
              )}
            </div>
          </div>

          {loading && <BrandLoader variant="section" label={t('loading')} minHeight={240} />}

          {error && (
            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, padding: '16px 20px', color: RED, fontSize: 13, fontWeight: 600 }}>
              {t('loadFailed')}
            </div>
          )}

          {!loading && !error && orders.length === 0 && (
            <div style={{ textAlign: 'center', padding: '60px 0' }}>
              <ShoppingBag size={40} color="#e2e8f0" style={{ margin: '0 auto 16px' }} />
              <p style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', margin: '0 0 6px' }}>{t('emptyTitle')}</p>
              <p style={{ fontSize: 13, color: '#94a3b8', margin: '0 0 20px' }}>{t('emptyBody')}</p>
              <Link href="/shop" style={{ padding: '10px 24px', background: `linear-gradient(135deg,${RED},#b91c1c)`, color: '#fff', fontWeight: 800, fontSize: 13, borderRadius: 10, textDecoration: 'none', boxShadow: '0 4px 14px rgba(220,38,38,0.3)' }}>
                {t('startShopping')}
              </Link>
            </div>
          )}

          {!loading && !error && orders.map(order => (
            <OrderCard
              // remounts (opened) when a notification focuses it while the page is open
              key={order.id === focusId ? `${order.id}-focused` : order.id}
              order={order}
              focused={order.id === focusId}
              reviewedMap={reviewedMap}
              onRate={handleRate}
              onReviewed={(id) => setReviewedMap(prev => ({ ...prev, [id]: true }))}
            />
          ))}
        </div>
      </div>

      {/* ── Review Modal ─────────────────────────────────────────────────────── */}
      {/* Auto-opens when currentPrompt is set (from pendingPrompts on page load  */}
      {/* OR when user manually clicks "Rate Product" button)                     */}
      {currentPrompt && (
        <ReviewSubmitModal
          orderItemId={currentPrompt.orderItemId}
          productName={currentPrompt.productName}
          productImage={currentPrompt.productImage}
          variantLabel={currentPrompt.variantLabel}
          onClose={handleModalClose}
          onSuccess={handleReviewSuccess}
        />
      )}
    </>
  )
}

/**
 * /orders — signed in: the account's orders (unchanged), plus an offer to add
 * guest orders saved on this phone. Not signed in: never a login wall — the
 * orders saved on this phone, the number + phone lookup and an optional account.
 */
export default function OrdersPage() {
  // Server render: 'pending' (no token there); the browser then picks account / guest
  const mode = useSyncExternalStore(subscribeAuth, () => (isAuthenticated() ? 'account' : 'guest'), () => 'pending' as const)

  if (mode === 'pending') {
    return <div style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><BrandLoader variant="section" /></div>
  }
  if (mode === 'guest') return <GuestOrdersHub />
  return (
    <>
      {/* Added orders appear in the list below once it reloads (after the confirmation is read) */}
      <GuestOrdersLinkOffer onLinked={() => { setTimeout(() => window.location.reload(), 1800) }} />
      <AccountOrdersPage />
    </>
  )
}
