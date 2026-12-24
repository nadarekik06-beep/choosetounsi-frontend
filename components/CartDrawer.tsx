'use client'

/**
 * components/CartDrawer.tsx
 *
 * CHANGES vs previous version:
 *   - Added PackCartRow component for pack bundle entries
 *   - index() render loop now checks item.is_pack to choose which row to render
 *   - ALL existing CartRow logic is completely unchanged
 *   - CartItem type extended with pack fields (is_pack, pack_id, pack_slug)
 */
import MadeToOrderLine from '@/app/components/delivery/MadeToOrderLine'
import { parcelPreparation } from '@/lib/deliveryEstimate'
import { useEffect, useRef, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  X, ShoppingCart, Trash2, Plus, Minus,
  ArrowRight, Package, Package2, CheckSquare, Square,
  Tag,
} from 'lucide-react'
import { useCart } from '@/context/CartContext'
import { cartApi, type CartItem as BaseCartItem, type CartSummary } from '@/lib/shopApi'
import { ShopSavings, FreeDeliveryValue } from '@/app/components/cart/ShopSavings'
import FreeDeliveryBadge from '@/app/components/product/FreeDeliveryBadge'
import AdStrip from '@/components/ads/AdStrip'
import { useTranslations } from 'next-intl'
import { useFormat } from '@/lib/i18n/useFormat'
import CartOffer from '@/components/offers/CartOffer'
import type { OfferBlock } from '@/lib/offers'
import ProductPrice, { ProductPromoBadges } from '@/app/components/promotions/ProductPrice'

import BrandLoader from '@/components/brand/BrandLoader'
import { STORAGE_URL } from '@/lib/constants'
// ─── Extend CartItem with sponsored + pack fields ─────────────────────────────
type CartItem = BaseCartItem & {
  is_pack?: boolean
  pack_id?: number | null
  pack_slug?: string | null
  pack_selections?: { pack_item_id: number; variant_id: number | null }[]
}

const SELECTED_ITEMS_KEY = 'ct_selected_items'


function resolveImg(path: string | null | undefined): string | null {
  if (!path) return null
  if (path.startsWith('http')) return path
  return `${STORAGE_URL}/${path.replace(/^\/storage\//, '').replace(/^\//, '')}`
}

function usePrice() {
  const { price } = useFormat()
  return (n: number) => price(n, { maximumFractionDigits: 3 })
}

// ─── Regular product row (COMPLETELY UNCHANGED) ───────────────────────────────

function CartRow({
  item,
  parcelDays,
  isSelected,
  onToggle,
}: {
  item: CartItem
  parcelDays: number | null
  isSelected: boolean
  onToggle: (id: number) => void
}) {
  const t   = useTranslations('cartDrawer')
  const fmt = usePrice()
  const { updateItem, removeItem, cartLoading, loadingItemId } = useCart()
  const imgSrc = resolveImg(item.image_url)
  const itemBusy = loadingItemId === item.id
  const variantEntries = item.variant_options ? Object.values(item.variant_options) : []
  const atStockLimit = item.quantity >= item.stock

  return (
    <div style={{
      display: 'flex', gap: 10, padding: '14px 0',
      borderBottom: '1px solid #f1f5f9',
      opacity: isSelected ? 1 : 0.45,
      transition: 'opacity 0.15s',
    }}>
      <button
        onClick={() => onToggle(item.id)}
        title={isSelected ? t('deselectItem') : t('selectItem')}
        aria-label={isSelected ? t('deselectItem') : t('selectItem')}
        aria-pressed={isSelected}
        style={{
          background: 'none', border: 'none', padding: '0 2px',
          cursor: 'pointer', flexShrink: 0, alignSelf: 'flex-start',
          marginTop: 2,
          color: isSelected ? '#dc2626' : '#cbd5e1',
          transition: 'color 0.15s',
        }}
      >
        {isSelected ? <CheckSquare size={17} /> : <Square size={17} />}
      </button>

      <div style={{
        width: 68, height: 68, flexShrink: 0,
        borderRadius: 10, overflow: 'hidden',
        background: '#f8fafc', border: '1px solid #f1f5f9',
        position: 'relative',
      }}>
        {imgSrc
          ? <img src={imgSrc} alt={item.name} style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#f5f5f5' }} />
          : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Package size={20} color="#e2e8f0" />
            </div>
        }
        {!item.is_pack && (
          <ProductPromoBadges product={item} size="sm" style={{ top: 3, insetInlineStart: 3 }} />
        )}
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 1 }}>
          <Link
            href={`/products/${item.slug}`}
            style={{
              fontSize: 13, fontWeight: 700, color: '#0f172a',
              textDecoration: 'none', lineHeight: 1.3,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              flex: 1, minWidth: 0,
            }}
          >
            {item.name}
          </Link>
        </div>

        
                {item.variant_label && (
                  <p style={{ fontSize: 11, color: '#64748b', margin: '3px 0 0', fontWeight: 500 }}>
                    {item.variant_label}
                  </p>
                )}

        {variantEntries.length > 0 && (
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
            {variantEntries.map((opt, i) =>
              opt.color_hex ? (
                <span key={i} title={opt.value} style={{
                  display: 'inline-block', width: 12, height: 12,
                  borderRadius: '50%', background: opt.color_hex,
                  border: '1px solid rgba(0,0,0,0.12)', flexShrink: 0,
                }} />
              ) : (
                <span key={i} style={{
                  fontSize: 10, color: '#94a3b8', background: '#f1f5f9',
                  padding: '1px 6px', borderRadius: 4, fontWeight: 600,
                }}>
                  {opt.value}
                </span>
              )
            )}
          </div>
        )}

        <MadeToOrderLine line={item} parcelDays={parcelDays} />

        {atStockLimit && (
          <p style={{ fontSize: 10, color: '#d97706', fontWeight: 700, margin: '4px 0 0', display: 'flex', alignItems: 'center', gap: 3 }}>
            {t('maxQuantity', { count: item.stock })}
          </p>
        )}

        {item.promo_ended && (
          <p role="status" style={{ fontSize: 11, color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '5px 8px', margin: '6px 0 0', fontWeight: 600, lineHeight: 1.35 }}>
            {t('promoEnded', { price: fmt(item.promo_ended_price ?? 0) })}
          </p>
        )}

        {item.free_delivery === false && (
          <FreeDeliveryBadge free={false} charge={item.delivery_charge} style={{ marginTop: 4 }} />
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
          <ProductPrice product={item} size="md" />
          <div style={{
            display: 'flex', alignItems: 'center', gap: 0,
            border: '1px solid #e5e7eb', borderRadius: 8, overflow: 'hidden',
          }}>
            <button
              onClick={() => item.quantity > 1 ? updateItem(item.id, item.quantity - 1) : removeItem(item.id)}
              disabled={itemBusy}
              aria-label={t('decrease')}
              style={{ width: 28, height: 28, border: 'none', background: '#f8fafc', cursor: itemBusy ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: itemBusy ? '#cbd5e1' : '#374151', transition: 'background 0.15s' }}
            >
              <Minus size={11} />
            </button>
            <span style={{ width: 32, textAlign: 'center', fontSize: 13, fontWeight: 700, color: '#111', borderInlineStart: '1px solid #e5e7eb', borderInlineEnd: '1px solid #e5e7eb', lineHeight: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', height: 28 }}>
              {itemBusy
                ? <BrandLoader variant="inline" size={12} style={{ color: '#dc2626' }} />
                : item.quantity
              }
            </span>
            <button
              onClick={() => updateItem(item.id, item.quantity + 1)}
              disabled={itemBusy || atStockLimit}
              title={atStockLimit ? t('onlyInStock', { count: item.stock }) : t('increase')}
              aria-label={t('increase')}
              style={{ width: 28, height: 28, border: 'none', background: '#f8fafc', cursor: (itemBusy || atStockLimit) ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: (itemBusy || atStockLimit) ? '#e5e7eb' : '#374151', transition: 'background 0.15s' }}
            >
              <Plus size={11} />
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
          <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 500 }}>
            {item.quantity} × {fmt(item.price)} = <strong style={{ color: '#374151' }}>{fmt(item.line_total)}</strong>
            {(item.line_savings ?? 0) > 0.0005 && (
              <span style={{ display: 'block', color: '#db142e', fontWeight: 700, marginTop: 2 }}>
                {t('youSave', { amount: fmt(item.line_savings!) })}
              </span>
            )}
          </span>
          <button
            onClick={() => removeItem(item.id)}
            disabled={itemBusy}
            aria-label={t('removeItem')}
            title={t('removeItem')}
            style={{ background: 'none', border: 'none', cursor: itemBusy ? 'not-allowed' : 'pointer', color: '#ef4444', padding: '2px 4px', borderRadius: 4, opacity: itemBusy ? 0.3 : 0.7, transition: 'opacity 0.15s' }}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Pack bundle row (NEW) ────────────────────────────────────────────────────

function PackCartRow({
  item,
  parcelDays,
  isSelected,
  onToggle,
}: {
  item: CartItem
  parcelDays: number | null
  isSelected: boolean
  onToggle: (id: number) => void
}) {
  const t   = useTranslations('cartDrawer')
  const fmt = usePrice()
  const { removeItem, loadingItemId } = useCart()
  const imgSrc   = resolveImg(item.image_url)
  const itemBusy = loadingItemId === item.id

  return (
    <div style={{
      display: 'flex', gap: 10, padding: '14px 0',
      borderBottom: '1px solid #f1f5f9',
      opacity: isSelected ? 1 : 0.45,
      transition: 'opacity 0.15s',
    }}>
      {/* Checkbox */}
      <button
        onClick={() => onToggle(item.id)}
        aria-label={isSelected ? t('deselectItem') : t('selectItem')}
        aria-pressed={isSelected}
        style={{
          background: 'none', border: 'none', padding: '0 2px',
          cursor: 'pointer', flexShrink: 0, alignSelf: 'flex-start',
          marginTop: 2,
          color: isSelected ? '#dc2626' : '#cbd5e1',
          transition: 'color 0.15s',
        }}
      >
        {isSelected ? <CheckSquare size={17} /> : <Square size={17} />}
      </button>

      {/* Image */}
      <div style={{
        width: 68, height: 68, flexShrink: 0,
        borderRadius: 10, overflow: 'hidden',
        background: 'linear-gradient(135deg,rgba(219,20,46,0.06),rgba(219,20,46,0.02))',
        border: '1.5px solid rgba(219,20,46,0.15)',
        position: 'relative',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {imgSrc
          ? <img src={imgSrc} alt={item.name} style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#f5f5f5' }} />
          : <Package2 size={24} color="rgba(219,20,46,0.4)" />
        }
        {/* Bundle badge on thumbnail */}
        <div style={{
          position: 'absolute', bottom: 3, insetInlineStart: 3,
          background: '#db142e', borderRadius: 4,
          padding: '1px 4px',
          display: 'flex', alignItems: 'center', gap: 2,
        }}>
          <Tag size={7} color="#fff" />
          <span style={{ fontSize: 7, fontWeight: 900, color: '#fff', lineHeight: 1 }}>{t('bundleBadge')}</span>
        </div>
      </div>

      {/* Info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
          <Link
            href={`/deals/${item.pack_slug ?? ''}`}
            style={{
              fontSize: 13, fontWeight: 700, color: '#0f172a',
              textDecoration: 'none', lineHeight: 1.3,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              flex: 1, minWidth: 0,
            }}
          >
            {item.name}
          </Link>
        </div>

        {/* "Bundle deal" sub-label */}
        <p style={{
          fontSize: 10, fontWeight: 700, color: '#db142e',
          background: 'rgba(219,20,46,0.07)',
          border: '1px solid rgba(219,20,46,0.15)',
          display: 'inline-flex', alignItems: 'center', gap: 3,
          padding: '1px 7px', borderRadius: 999,
          margin: '0 0 6px',
        }}>
          <Package2 size={9} /> {t('bundleDeal')}
        </p>

        <MadeToOrderLine line={item} parcelDays={parcelDays} />

        {/* Price row */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
          <span style={{ fontSize: 14, fontWeight: 800, color: '#dc2626' }}>
            {fmt(item.price)}
          </span>
          {/* Packs are always qty 1 — no +/- controls needed */}
          <span style={{
            fontSize: 11, fontWeight: 700, color: '#64748b',
            background: '#f1f5f9', border: '1px solid #e5e7eb',
            padding: '2px 8px', borderRadius: 6,
          }}>
            × 1
          </span>
        </div>

        {/* Total + remove */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
          <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 500 }}>
            {t.rich('bundlePrice', { amount: fmt(item.line_total), b: chunks => <strong style={{ color: '#374151' }}>{chunks}</strong> })}
          </span>
          <button
            onClick={() => removeItem(item.id)}
            disabled={itemBusy}
            aria-label={t('removeItem')}
            title={t('removeItem')}
            style={{
              background: 'none', border: 'none',
              cursor: itemBusy ? 'not-allowed' : 'pointer',
              color: '#ef4444', padding: '2px 4px', borderRadius: 4,
              opacity: itemBusy ? 0.3 : 0.7, transition: 'opacity 0.15s',
            }}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Drawer ───────────────────────────────────────────────────────────────────

export default function CartDrawer() {
  const router = useRouter()
  const t      = useTranslations('cartDrawer')
  const format = useFormat()
  const fmt    = usePrice()
  // Drawer lives on the inline-end edge: right in LTR, left in RTL.
  const hidden = format.isRtl ? 'translateX(-100%)' : 'translateX(100%)'
  const tm     = useTranslations('multiItem')
  const { items, count, subtotal, summary: cartSummary, removedPacks, drawerOpen, closeDrawer, clearCart, cartLoading, offers, setProductUnits } = useCart()
  const to = useTranslations('offers')
  const overlayRef = useRef<HTMLDivElement>(null)

  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set())

  useEffect(() => {
    if (cartLoading) return
    setSelectedIds(prev => {
      const next = new Set<number>()
      items.forEach(item => {
        if (!prev.size || prev.has(item.id)) next.add(item.id)
      })
      return next
    })
  }, [items, cartLoading])

  const allSelected  = items.length > 0 && selectedIds.size === items.length
  const noneSelected = selectedIds.size === 0

  const toggleAll = useCallback(() => {
    if (allSelected) setSelectedIds(new Set())
    else setSelectedIds(new Set(items.map(i => i.id)))
  }, [allSelected, items])

  const toggleItem = useCallback((id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  // Totals and per-shop discount always come from the server: the whole cart's
  // summary rides with the cart, a partial selection asks for its own.
  const partial = selectedIds.size > 0 && selectedIds.size < items.length
  const selectionKey = partial ? [...selectedIds].sort((a, b) => a - b).join(',') : ''
  const cartKey = items.map(i => `${i.id}:${i.quantity}`).join(',')
  const [selectionSummary, setSelectionSummary] = useState<{ key: string; data: CartSummary } | null>(null)
  useEffect(() => {
    if (!selectionKey) return
    let stale = false
    const key = `${selectionKey}|${cartKey}`
    cartApi.summary(selectionKey.split(',').map(Number))
      .then(res => { if (!stale) setSelectionSummary({ key, data: res.data }) })
      .catch(() => { if (!stale) setSelectionSummary(null) })
    return () => { stale = true }
  }, [selectionKey, cartKey])
  const summary: CartSummary | null = partial
    ? (selectionSummary?.key === `${selectionKey}|${cartKey}` ? selectionSummary.data : null)
    : cartSummary
  // The shop's message goes under its last row in the list
  const shopNoteAfter = new Map<number, CartSummary['shops'][number]>()
  for (const shop of summary?.shops ?? []) {
    const last = [...items].reverse().find(i => shop.item_ids.includes(i.id))
    if (last && !shopNoteAfter.has(last.id)) shopNoteAfter.set(last.id, shop)
  }

  // Some shop charges delivery apart: the rows are grouped by shop, each under its name
  const charging = cartSummary?.free_delivery === false
  const shopIndex = (id: number) => {
    const i = cartSummary?.shops.findIndex(s => s.item_ids.includes(id)) ?? -1
    return i < 0 ? Number.MAX_SAFE_INTEGER : i
  }
  const listed = charging ? [...items].sort((a, b) => shopIndex(a.id) - shopIndex(b.id)) : items
  const shopTitleBefore = new Map<number, string>()
  if (charging) {
    listed.forEach((item, i) => {
      const at = shopIndex(item.id)
      if (at !== Number.MAX_SAFE_INTEGER && (i === 0 || shopIndex(listed[i - 1].id) !== at)) {
        shopTitleBefore.set(item.id, cartSummary!.shops[at].seller_name)
      }
    })
  }
  if (charging) {
    shopNoteAfter.clear()
    for (const shop of summary?.shops ?? []) {
      const last = [...listed].reverse().find(i => shop.item_ids.includes(i.id))
      if (last && !shopNoteAfter.has(last.id)) shopNoteAfter.set(last.id, shop)
    }
  }
  // The footer's total line: whenever it differs from the subtotal
  const showTotal = !!summary && (summary.multi_item_discount > 0.0005 || summary.free_delivery === false || (summary.offer_discount ?? 0) > 0.0005)

  // Quantity offers: each one under the last listed row of its product
  const offerAfter = new Map<number, OfferBlock>()
  for (const block of offers) {
    const last = [...listed].reverse().find(i => !(i as CartItem).is_pack && i.product_id === block.product_id)
    if (last) offerAfter.set(last.id, block)
  }
  const unitsOf = (productId: number) => (items as CartItem[])
    .filter(i => !i.is_pack && i.product_id === productId)
    .flatMap(i => Array<number>(i.quantity).fill(i.variant_id ?? 0))
  // Pieces added from here are ordered too: rows they create join the selection
  const setUnits = async (productId: number, units: number[]) => {
    const added = await setProductUnits(productId, units)
    if (added.length) setSelectedIds(prev => new Set([...prev, ...added]))
  }

  // "Sur commande": each shop's parcel (server grouping) of the rows being ordered; a deselected
  // row is shown as if it were added back to them
  const parcelDaysOf = (item: CartItem) => {
    const rows = (items as CartItem[]).filter(i => selectedIds.has(i.id) || i.id === item.id)
    const groups = cartSummary?.shops.length
      ? cartSummary.shops.map(s => rows.filter(r => s.item_ids.includes(r.id)))
      : [...new Set(rows.map(r => r.seller_id ?? null))].map(seller => rows.filter(r => (r.seller_id ?? null) === seller))
    return parcelPreparation(groups, r => r.id === item.id)
  }

  const selectedItems    = items.filter(i => selectedIds.has(i.id))
  const selectedSubtotal = selectedItems.reduce((sum, i) => sum + i.line_total, 0)
  const selectedSavings  = (selectedIds.size > 0 ? selectedItems : items).reduce((sum, i) => sum + (i.line_savings ?? 0), 0)
  const selectedCount    = selectedItems.reduce((sum, i) => sum + i.quantity, 0)

  const handleCheckout = useCallback(() => {
    if (noneSelected) return
    sessionStorage.setItem(SELECTED_ITEMS_KEY, JSON.stringify([...selectedIds]))
    closeDrawer()
    router.push('/checkout')
  }, [selectedIds, noneSelected, closeDrawer, router])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') closeDrawer() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [closeDrawer])

  useEffect(() => {
    document.body.style.overflow = drawerOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [drawerOpen])

  return (
    <>
      <style>{`
        @keyframes fadeIn  { from { opacity: 0 } to { opacity: 1 } }
        @keyframes spin    { to   { transform: rotate(360deg) } }
        .cb-btn:hover { color: #dc2626 !important; }
      `}</style>

      {drawerOpen && (
        <div data-ct-modal=""
          ref={overlayRef}
          onClick={closeDrawer}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
            zIndex: 9998, animation: 'fadeIn 0.2s ease',
          }}
        />
      )}

      <div style={{
        position: 'fixed', top: 0, insetInlineEnd: 0, bottom: 0,
        width: '100%', maxWidth: 420,
        background: '#fff',
        boxShadow: `${format.isRtl ? 8 : -8}px 0 32px rgba(0,0,0,0.12)`,
        zIndex: 9999,
        display: 'flex', flexDirection: 'column',
        transform: drawerOpen ? 'translateX(0)' : hidden,
        visibility: drawerOpen ? 'visible' : 'hidden',
        transition: `transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), visibility 0s linear ${drawerOpen ? '0s' : '0.3s'}`,
        fontFamily: "var(--ct-barlow), sans-serif",
      }} role="dialog" aria-modal="true" aria-label={t('title')} aria-hidden={!drawerOpen}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid #f1f5f9', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgba(220,38,38,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ShoppingCart size={16} color="#dc2626" />
            </div>
            <div>
              <h2 style={{ fontSize: 15, fontWeight: 900, color: '#0f172a', margin: 0 }}>{t('title')}</h2>
              <p style={{ fontSize: 11, color: '#94a3b8', margin: 0, fontWeight: 500 }}>
                {t('itemCount', { count })}
              </p>
            </div>
          </div>
          <button
            onClick={closeDrawer}
            aria-label={t('close')}
            style={{ width: 32, height: 32, borderRadius: 8, border: '1px solid #f1f5f9', background: '#f8fafc', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Select-all bar */}
        {items.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 20px', borderBottom: '1px solid #f1f5f9', background: '#f8fafc', flexShrink: 0 }}>
            <button
              onClick={toggleAll}
              className="cb-btn"
              style={{ display: 'flex', alignItems: 'center', gap: 7, background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: 'inherit', color: allSelected ? '#dc2626' : '#64748b', fontSize: 12, fontWeight: 700, transition: 'color 0.15s' }}
            >
              {allSelected ? <CheckSquare size={16} /> : <Square size={16} />}
              {allSelected ? t('deselectAll') : t('selectAll')}
            </button>
            <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>
              {noneSelected ? t('noneSelected') : selectedIds.size === items.length ? t('allSelected') : t('someSelected', { selected: selectedIds.size, total: items.length })}
            </span>
          </div>
        )}

        {/* Items list */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 20px' }}>
          {removedPacks.map(name => (
            <p key={name} role="status" style={{ fontSize: 13, fontWeight: 700, color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: '10px 12px', margin: '12px 0 0' }}>
              {t('packRemoved', { name })}
            </p>
          ))}
          {items.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0' }}>
              <ShoppingCart size={40} color="#e2e8f0" style={{ margin: '0 auto 16px' }} />
              <p style={{ fontSize: 14, fontWeight: 700, color: '#94a3b8', margin: '0 0 6px' }}>{t('emptyTitle')}</p>
              <p style={{ fontSize: 12, color: '#cbd5e1', margin: '0 0 20px' }}>{t('emptySubtitle')}</p>
              <button
                onClick={closeDrawer}
                style={{ fontSize: 13, fontWeight: 700, color: '#dc2626', background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.2)', borderRadius: 8, padding: '8px 18px', cursor: 'pointer', fontFamily: 'inherit' }}
              >
                {t('continueShopping')}
              </button>
            </div>
          ) : (
            <>
              {listed.map(item => (
                <div key={(item as CartItem).is_pack ? `pack-${item.id}` : `${item.id}-${item.variant_id ?? 'base'}`}>
                  {shopTitleBefore.has(item.id) && (
                    <p dir="auto" style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#64748b', margin: '12px 0 0' }}>
                      {shopTitleBefore.get(item.id) || tm('thisShop')}
                    </p>
                  )}
                  {/* Route to the correct row component based on is_pack flag */}
                  {(item as CartItem).is_pack
                    ? (
                      <PackCartRow
                        item={item as CartItem}
                        parcelDays={parcelDaysOf(item as CartItem)}
                        isSelected={selectedIds.has(item.id)}
                        onToggle={toggleItem}
                      />
                    ) : (
                      <CartRow
                        item={item as CartItem}
                        parcelDays={parcelDaysOf(item as CartItem)}
                        isSelected={selectedIds.has(item.id)}
                        onToggle={toggleItem}
                      />
                    )}
                  {offerAfter.has(item.id) && (
                    <CartOffer short block={offerAfter.get(item.id)!} units={unitsOf(offerAfter.get(item.id)!.product_id)}
                      onUnits={next => setUnits(offerAfter.get(item.id)!.product_id, next)} />
                  )}
                  {shopNoteAfter.has(item.id) && <ShopSavings shop={shopNoteAfter.get(item.id)!} style={{ margin: '8px 0 10px' }} />}
                </div>
              ))}

              {/* Paid cross-sell, complementary to what's in the cart */}
              <AdStrip
                placement="cart_cross_sell"
                title="cartTitle"
                layout="row"
                query={{ cartProductIds: items.map(i => i.product_id).filter((id): id is number => !!id) }}
                onNavigate={closeDrawer}
              />

              {items.length > 1 && (
                <button
                  onClick={clearCart}
                  disabled={cartLoading}
                  style={{ width: '100%', marginTop: 8, marginBottom: 4, padding: '8px', border: '1px solid #fee2e2', background: '#fff', color: '#ef4444', fontSize: 12, fontWeight: 700, borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit', opacity: cartLoading ? 0.5 : 1 }}
                >
                  {t('clearAll')}
                </button>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div style={{ borderTop: '1px solid #f1f5f9', padding: '16px 20px', flexShrink: 0, background: '#fff' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>
                {selectedIds.size > 0 && selectedIds.size < items.length
                  ? t('selectedSubtotal', { selected: selectedCount, count })
                  : t('subtotal', { count })
                }
              </span>
              <span style={{ fontSize: showTotal ? 14 : 18, fontWeight: 900, color: showTotal ? '#0f172a' : '#dc2626' }}>
                {fmt(selectedIds.size > 0 ? selectedSubtotal : subtotal)}
              </span>
            </div>
            {summary && (summary.offer_discount ?? 0) > 0.0005 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span style={{ fontSize: 12, color: '#198f41', fontWeight: 700 }}>{to('offerLine')}</span>
                <span style={{ fontSize: 13, color: '#198f41', fontWeight: 800 }}>−{fmt(summary.offer_discount ?? 0)}</span>
              </div>
            )}
            {summary && summary.multi_item_discount > 0.0005 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span style={{ fontSize: 12, color: '#198f41', fontWeight: 700 }}>{tm('discountLine')}</span>
                <span style={{ fontSize: 13, color: '#198f41', fontWeight: 800 }}>−{fmt(summary.multi_item_discount)}</span>
              </div>
            )}
            {summary?.free_delivery === false ? (
              // One delivery line per shop: free, or its fee
              summary.shops.map(shop => (
                <div key={shop.seller_id ?? 'platform'} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <span dir="auto" style={{ fontSize: 12, color: '#64748b', fontWeight: 600, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {tm('deliveryShop', { shop: shop.seller_name || tm('thisShop') })}
                  </span>
                  {shop.free_delivery === false
                    ? <span style={{ fontSize: 12, fontWeight: 800, color: '#0f172a', flexShrink: 0 }}>{fmt(shop.delivery_fee ?? 0)}</span>
                    : <FreeDeliveryValue small />}
                </div>
              ))
            ) : (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>{tm('deliveryLabel')}</span>
                {/* While the selection is being priced, never promise a free delivery */}
                {!summary && charging ? <span style={{ fontSize: 12, color: '#94a3b8' }}>…</span> : <FreeDeliveryValue small />}
              </div>
            )}
            {showTotal && summary && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6, paddingTop: 6, borderTop: '1px dashed #e5e7eb' }}>
                <span style={{ fontSize: 13, color: '#0f172a', fontWeight: 800 }}>{tm('total')}</span>
                <span style={{ fontSize: 18, fontWeight: 900, color: '#dc2626' }}>{fmt(summary.total)}</span>
              </div>
            )}
            {selectedSavings > 0.0005 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: 12, color: '#db142e', fontWeight: 700 }}>{t('totalSavings')}</span>
                <span style={{ fontSize: 13, color: '#db142e', fontWeight: 800 }}>−{fmt(selectedSavings)}</span>
              </div>
            )}
            {selectedIds.size > 0 && selectedIds.size < items.length && (
              <div style={{ marginBottom: 12, padding: '8px 12px', background: 'rgba(220,38,38,0.05)', border: '1px solid rgba(220,38,38,0.15)', borderRadius: 8, fontSize: 11, color: '#b91c1c', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckSquare size={12} />
                {t('onlySelectedCheckout', { count: selectedIds.size })}
              </div>
            )}

            <button
              onClick={handleCheckout}
              disabled={noneSelected}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                width: '100%', padding: '14px 0',
                background: noneSelected ? '#e5e7eb' : 'linear-gradient(135deg,#dc2626,#b91c1c)',
                color: noneSelected ? '#9ca3af' : '#fff',
                fontWeight: 800, fontSize: 14, border: 'none',
                borderRadius: 12, cursor: noneSelected ? 'not-allowed' : 'pointer',
                fontFamily: 'inherit',
                boxShadow: noneSelected ? 'none' : '0 6px 20px rgba(220,38,38,0.3)',
                transition: 'all 0.2s',
              }}
            >
              {noneSelected ? t('selectToCheckout') : <>{t('checkout')} <ArrowRight size={16} /></>}
            </button>

            <button
              onClick={closeDrawer}
              style={{ width: '100%', marginTop: 10, padding: '10px 0', border: '1px solid #e5e7eb', background: '#fff', color: '#374151', fontSize: 13, fontWeight: 700, borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit' }}
            >
              {t('continueShopping')}
            </button>
          </div>
        )}
      </div>
    </>
  )
}