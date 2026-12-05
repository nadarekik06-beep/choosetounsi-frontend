'use client'

/**
 * CommissionPreview
 *
 * Live commission calculator — reused across:
 *   - ProductModal  (normal products)
 *   - PackModal     (pass packPrice, set label="Pack Commission")
 *   - PromotionModal (pass effectivePrice per product)
 *
 * ONLY CHANGE from original:
 *   - Added optional `label` prop (default: "per unit sold")
 *   - Added optional `priceLabel` prop (shown in the fee breakdown line)
 *   - No logic changes — CommissionService is the single source of truth.
 *
 * Usage:
 *   // Normal product
 *   <CommissionPreview price={form.price} />
 *
 *   // Pack
 *   <CommissionPreview price={packPrice} label="per pack sold" priceLabel="pack price" />
 *
 *   // After discount (promotion)
 *   <CommissionPreview price={effectivePrice} label="after discount" priceLabel="discounted price" />
 */

import { useEffect, useState, useRef } from 'react'
import { TrendingUp, TrendingDown, ArrowUpRight, Flame, Crown } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useFormat } from '@/lib/i18n/useFormat'

import BrandLoader from '@/components/brand/BrandLoader'
import { API_BASE } from '@/lib/constants'
import { warmInk } from '@/app/seller/ink'
interface CommissionData {
  unit_price:             number
  total_price:            number
  commission_percentage:  number
  commission_amount:      number
  seller_amount:          number
  plan_used:              string
  base_rate:              number
  plan_reduction:         number
  saved_with_plan:        number
  /** Admin special commission live on this product (never carries the admin's note) */
  special_offer?: {
    type: 'fixed_rate' | 'reduction_points'
    value: number
    rate: number
    normal_rate: number
    ends_at: string | null
  } | null
  /** Pack mode (/seller/commission/pack-preview): the pack's lines, each at its own product's rate */
  lines?: Array<{ product_id: number; product_name: string; rate: number; override_id: number | null }>
  special_offer_in_pack?: boolean
  upgrade_suggestions: Array<{
    plan:              string
    plan_name:         string
    monthly_cost:      number
    saved_per_sale:    number
    new_rate:          number
    new_seller_amount: number
    message:           string
  }>
}


function getToken(): string | null {
  if (typeof window === 'undefined') return null
  return localStorage.getItem('ct_auth_token') ?? null
}

const PLAN_ICONS: Record<string, React.ElementType> = {
  red:   Flame,
  black: Crown,
}

const PLAN_COLORS: Record<string, string> = {
  free:  '#198f41',
  red:   '#db142e',
  black: '#f59e0b',
}

const PLAN_LABELS: Record<string, string> = {
  free:  'Green Pepper',
  red:   'Red Pepper',
  black: 'Black Pepper',
}

interface CommissionPreviewProps {
  price:       string | number
  quantity?:   number
  /** Shown in the card header where it previously said "per unit sold" */
  label?:      string
  /** Shown in the breakdown line: "X% of {priceLabel}" */
  priceLabel?: string
  /** An existing product of the seller: its live special commission (if any) applies to the preview */
  productId?:  number | null
  /** Pack form: the pack's items. The backend previews exactly what checkout will charge the pack. */
  packItems?:  Array<{ product_id: number; quantity: number; variant_id?: number | null }>
}

export default function CommissionPreview({
  price,
  quantity   = 1,
  label,
  priceLabel,
  productId  = null,
  packItems,
}: CommissionPreviewProps) {
  const t = useTranslations('seller.commission')
  const { price: fmt, currency, number, date } = useFormat()
  const dateText = (iso: string) => date(iso)
  const packKey = packItems ? packItems.map(i => `${i.product_id}x${i.quantity}:${i.variant_id ?? ''}`).join(',') : ''
  const dt = (n: number) => fmt(n, { minimumFractionDigits: 3, maximumFractionDigits: 3 })
  const bare = (n: number) => fmt(n, { minimumFractionDigits: 3, maximumFractionDigits: 3, bare: true })
  const [data,    setData]    = useState<CommissionData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState(false)
  const timerRef              = useRef<ReturnType<typeof setTimeout> | null>(null)

  const numericPrice = parseFloat(String(price))

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current)

    if (!numericPrice || numericPrice <= 0 || isNaN(numericPrice)) {
      setData(null)
      setError(false)
      return
    }

    timerRef.current = setTimeout(async () => {
      setLoading(true)
      setError(false)
      try {
        const token = getToken()
        // Pack form → what checkout charges the pack; anything else → the product/price preview.
        // The numbers always come from the backend: nothing is calculated in the browser.
        const isPack = !!packItems && packItems.length > 0
        const res = await fetch(`${API_BASE}/seller/commission/${isPack ? 'pack-preview' : 'calculate'}`, {
          method:  'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept:         'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(isPack
            ? { pack_price: numericPrice, quantity: 1, items: packItems }
            : { price: numericPrice, quantity, ...(productId ? { product_id: productId } : {}) }),
        })
        const json = await res.json()
        if (json.success) {
          setData(isPack ? { ...json.data, special_offer_in_pack: !!json.data.special_offer, special_offer: null } : json.data)
        } else {
          setError(true)
        }
      } catch {
        setError(true)
      } finally {
        setLoading(false)
      }
    }, 400)

    return () => { if (timerRef.current) clearTimeout(timerRef.current) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numericPrice, quantity, productId, packKey])

  if (!numericPrice || numericPrice <= 0) return null

  if (loading) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', gap: 6,
        marginTop: 8, padding: '8px 12px',
        background: '#f8fafc', borderRadius: 10,
        border: '1px solid #e5e7eb',
      }}>
        <BrandLoader variant="inline" size={12} style={{ color: '#5b6472', flexShrink: 0 }} />
        <span style={{ fontSize: 11, color: '#5b6472', fontWeight: 500 }}>
          {t('calculating')}
        </span>
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      </div>
    )
  }

  if (error || !data) return null

  const planColor = PLAN_COLORS[data.plan_used] ?? '#198f41'
  const planLabel = PLAN_LABELS[data.plan_used] ?? data.plan_used
  // The price description in the breakdown line
  const priceLine = priceLabel
    ? t('priceLineLabel', { pct: number(data.commission_percentage), price: dt(data.unit_price), label: priceLabel })
    : t('priceLine', { pct: number(data.commission_percentage), price: dt(data.unit_price) })

  return (
    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>

      {/* ── Main breakdown card ── */}
      <div style={{
        borderRadius: 12,
        border: '1.5px solid #e5e7eb',
        overflow: 'hidden',
        background: '#fdfdfd',
      }}>

        {/* Plan badge header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '7px 12px',
          background: `${planColor}0d`,
          borderBottom: '1px solid #f0f0f0',
        }}>
          <span style={{
            fontSize: 10, fontWeight: 800, color: warmInk(planColor),
            textTransform: 'uppercase', letterSpacing: '0.08em',
            display: 'flex', alignItems: 'center', gap: 4,
          }}>
            <span style={{
              display: 'inline-block', width: 6, height: 6,
              borderRadius: '50%', background: planColor,
            }} />
            {planLabel}
          </span>
          <span style={{ fontSize: 10, color: '#5b6472', fontWeight: 500 }}>
            {label ?? t('perUnit')}
          </span>
        </div>

        {/* Two rows: fee / earnings */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>

          {/* Marketplace fee */}
          <div style={{ padding: '10px 12px', borderInlineEnd: '1px solid #f0f0f0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 3 }}>
              <TrendingDown size={11} color="#ef4444" />
              <span style={{ fontSize: 9, fontWeight: 800, color: '#5b6472', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                {t('fee')}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: 16, fontWeight: 900, color: '#b91c1c', lineHeight: 1 }}>
              {bare(data.commission_amount)}
              <span style={{ fontSize: 10, fontWeight: 600, color: '#5b6472', marginInlineStart: 3 }}>{currency}</span>
            </p>
            <p style={{ margin: '2px 0 0', fontSize: 10, color: '#5b6472', fontWeight: 500 }}>
              {priceLine}
            </p>
          </div>

          {/* Seller earnings */}
          <div style={{ padding: '10px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 3 }}>
              <TrendingUp size={11} color="#10b981" />
              <span style={{ fontSize: 9, fontWeight: 800, color: '#5b6472', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                {t('earnings')}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: 16, fontWeight: 900, color: '#047857', lineHeight: 1 }}>
              {bare(data.seller_amount)}
              <span style={{ fontSize: 10, fontWeight: 600, color: '#5b6472', marginInlineStart: 3 }}>{currency}</span>
            </p>
            <p style={{ margin: '2px 0 0', fontSize: 10, color: '#5b6472', fontWeight: 500 }}>
              {t('afterFee')}
            </p>
          </div>
        </div>

        {/* Admin special commission on this product: the rate above already includes it */}
        {data.special_offer && (
          <div style={{
            padding: '7px 12px', borderTop: '1px solid #f0f0f0', background: '#db142e08',
            display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap',
          }}>
            <span style={{ fontSize: 10, fontWeight: 800, color: '#db142e', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              {t('specialOffer')}
            </span>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#374151' }}>
              {t('specialLine', { rate: number(data.special_offer.rate), normal: number(data.special_offer.normal_rate) })}
              {data.special_offer.ends_at ? ` · ${t('specialUntil', { date: dateText(data.special_offer.ends_at) })}` : ''}
            </span>
          </div>
        )}

        {/* Pack: each line at its own product's rate (one of them has a special commission) */}
        {data.special_offer_in_pack && data.lines && (
          <div style={{ padding: '7px 12px', borderTop: '1px solid #f0f0f0', background: '#db142e08' }}>
            <p style={{ margin: '0 0 3px', fontSize: 10, fontWeight: 800, color: '#db142e', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              {t('packTitle')}
            </p>
            {data.lines.map(l => (
              <p key={l.product_id} style={{ margin: 0, fontSize: 11, fontWeight: l.override_id ? 800 : 500, color: l.override_id ? '#db142e' : '#5b6472' }}>
                {t('packLine', { name: l.product_name, rate: number(l.rate) })}
              </p>
            ))}
            <p style={{ margin: '3px 0 0', fontSize: 10, color: '#5b6472' }}>{t('specialPacks')}</p>
          </div>
        )}

        {/* "You saved X TND with [Plan]" — only for paid plans, and not when a special commission sets the rate */}
        {!data.special_offer && data.plan_reduction > 0 && data.saved_with_plan > 0 && (
          <div style={{
            padding: '7px 12px',
            borderTop: '1px solid #f0f0f0',
            background: `${planColor}08`,
            display: 'flex', alignItems: 'center', gap: 6,
          }}>
            <span style={{ fontSize: 15 }}>🎉</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: warmInk(planColor) }}>
              {t('saved', { amount: dt(data.saved_with_plan), plan: planLabel })}
            </span>
            <span style={{ fontSize: 10, color: '#5b6472', fontWeight: 500 }}>
              {t('vsFree', { from: number(data.base_rate), to: number(data.commission_percentage) })}
            </span>
          </div>
        )}
      </div>

      {/* ── Upgrade nudges (only for free plan) ── */}
      {!data.special_offer && data.upgrade_suggestions.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {data.upgrade_suggestions.map(suggestion => {
            const Icon  = PLAN_ICONS[suggestion.plan] ?? Flame
            const color = PLAN_COLORS[suggestion.plan] ?? '#db142e'

            return (
              <a
                key={suggestion.plan}
                href="/become-a-vendor"
                style={{ textDecoration: 'none' }}
              >
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '8px 12px', borderRadius: 10,
                  border: `1px solid ${color}25`,
                  background: `${color}06`,
                  cursor: 'pointer',
                  transition: 'background 0.15s',
                }}>
                  <div style={{
                    width: 24, height: 24, borderRadius: 7, flexShrink: 0,
                    background: `${color}15`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <Icon size={12} color={color} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, fontSize: 11, fontWeight: 800, color: '#374151' }}>
                      {t('upgradeTo', { plan: suggestion.plan_name })}
                      <span style={{ fontWeight: 500, color: '#5b6472' }}>
                        {' '}{t('perMonth', { amount: fmt(suggestion.monthly_cost, { minimumFractionDigits: 0 }) })}
                      </span>
                    </p>
                    <p style={{ margin: '1px 0 0', fontSize: 10, color: '#5b6472', fontWeight: 500 }}>
                      {t.rich('upgradeLine', {
                        rate: number(suggestion.new_rate),
                        earn: dt(suggestion.new_seller_amount),
                        save: dt(suggestion.saved_per_sale),
                        hl: (chunks) => <span style={{ color, fontWeight: 700 }}>{chunks}</span>,
                      })}
                    </p>
                  </div>
                  <ArrowUpRight size={12} color={color} className="rtl-flip" style={{ flexShrink: 0 }} />
                </div>
              </a>
            )
          })}
        </div>
      )}
    </div>
  )
}