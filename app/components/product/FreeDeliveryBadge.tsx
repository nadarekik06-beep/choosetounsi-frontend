'use client'

/**
 * The delivery of one product or pack, from the server's flags (never computed here):
 *
 *   free_delivery true    green "Livraison gratuite" truck badge
 *   free_delivery false   grey "+ X DT livraison" (delivery_charge: charged
 *                         once per shop parcel at checkout)
 *   absent                nothing: "free" is only shown when the server says so
 *
 * Shown on product cards and near the price on product and pack pages.
 */

import { useTranslations } from 'next-intl'
import { useFormat } from '@/lib/i18n/useFormat'

export const FREE_DELIVERY_GREEN = '#198f41'
const CHARGE_GREY = '#475569'

export default function FreeDeliveryBadge({ size = 'sm', free, charge, style }: {
  /** sm: product cards · md: product / pack page, near the price */
  size?: 'sm' | 'md'
  /** The payload's free_delivery */
  free?: boolean | null
  /** The payload's delivery_charge (separate delivery only) */
  charge?: number | string | null
  style?: React.CSSProperties
}) {
  const t = useTranslations('productCard')
  const { price } = useFormat()
  const md = size === 'md'
  const charged = free === false
  if (charged ? !(Number(charge) > 0) : free !== true) return null
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: md ? 6 : 4, maxWidth: '100%',
      color: charged ? CHARGE_GREY : FREE_DELIVERY_GREEN, fontWeight: charged ? 700 : 800, fontSize: md ? 12.5 : 10.5, lineHeight: 1.3,
      background: md ? (charged ? '#f8fafc' : 'rgba(25,143,65,0.08)') : 'transparent',
      border: md ? `1px solid ${charged ? '#e2e8f0' : 'rgba(25,143,65,0.25)'}` : 'none',
      borderRadius: 8, padding: md ? '5px 12px' : 0, whiteSpace: 'nowrap', ...style,
    }}>
      <svg width={md ? 15 : 12} height={md ? 15 : 12} fill="none" stroke="currentColor" strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
        <rect x="1" y="3" width="15" height="13" rx="1" />
        <path d="M16 8h4l3 5v3h-7V8z" />
        <circle cx="5.5" cy="18.5" r="2.5" />
        <circle cx="18.5" cy="18.5" r="2.5" />
      </svg>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {charged ? t('deliveryCharge', { amount: price(Number(charge), { maximumFractionDigits: 3 }) }) : t('freeDelivery')}
      </span>
    </span>
  )
}
