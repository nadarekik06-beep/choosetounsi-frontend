'use client'

/**
 * Made-to-order mark of one line (cart, checkout, orders, tracking): badge + estimated delivery.
 * Without `orderedAt` the estimate is counted from now; with it, from the day the order was placed.
 * The estimate is the PARCEL's (`parcelDays`, lib/deliveryEstimate.ts parcelPreparation): a normal line
 * shipped with a made-to-order one shows it too, without the badge. Renders nothing in a parcel with no
 * made-to-order line, so it can sit on every line.
 */

import { useEffect, useState } from 'react'
import { Clock } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { estimateDelivery, estimateFromOrderDate, formatDeliveryDate, longestPreparation, type DeliveryEstimate, type DeliveryTimeSettings } from '@/lib/deliveryEstimate'
import { loadDeliveryTimeSettings } from '@/lib/deliveryTimeApi'
import MadeToOrderBadge from './MadeToOrderBadge'

export interface MadeToOrderFields {
  is_made_to_order?: boolean | null
  preparation_days?: number | null
}

/** "Livraison estimée …", computed after mount (clock + settings), null until then. */
function useEstimateText(preparationDays: number | null, orderedAt?: string | null): string | null {
  const t = useTranslations('deliveryEstimate')
  const locale = useLocale()
  const [estimate, setEstimate] = useState<DeliveryEstimate | null>(null)
  useEffect(() => {
    let alive = true
    if (preparationDays === null) return
    loadDeliveryTimeSettings().then(s => {
      if (!alive) return
      setEstimate(orderedAt === undefined ? estimateDelivery(new Date(), preparationDays, s) : estimateFromOrderDate(orderedAt, preparationDays, s))
    })
    return () => { alive = false }
  }, [preparationDays, orderedAt])
  if (preparationDays === null || !estimate) return null
  const from = formatDeliveryDate(estimate.deliveryMin, locale)
  const to = formatDeliveryDate(estimate.deliveryMax, locale)
  return estimate.deliveryMin === estimate.deliveryMax ? t('estimatedSingle', { date: from }) : t('estimatedRange', { from, to })
}

const textStyle = { margin: '3px 0 0', fontSize: 11.5, fontWeight: 700, color: '#166534', lineHeight: 1.4 } as const

export default function MadeToOrderLine({ line, parcelDays, orderedAt, showEstimate = true }: {
  line: MadeToOrderFields
  /** Longest preparation in this line's shop parcel, null when the parcel has no made-to-order line */
  parcelDays: number | null
  orderedAt?: string | null
  /** Off once the order is delivered or cancelled: an estimate would be meaningless */
  showEstimate?: boolean
}) {
  const text = useEstimateText(showEstimate ? parcelDays : null, orderedAt)
  if (!line.is_made_to_order && !text) return null
  return (
    <div style={{ marginTop: 5, minWidth: 0 }}>
      {line.is_made_to_order && <MadeToOrderBadge />}
      {text && <p style={textStyle}>{text}</p>}
    </div>
  )
}

/** One shop's parcel, as the confirmation screen receives it. */
export interface MadeToOrderParcel {
  seller_name?: string | null
  lines?: MadeToOrderFields[]
}

/**
 * One notice for a whole cart / order that holds made-to-order lines (never blocking). One shop = one
 * date range. Several shops = several parcels: it points at the estimate shown on each line, or, with
 * `listParcels` (confirmation screen, which has no lines), gives each shop's own range.
 */
export function MadeToOrderNotice({ lines, shops = 1, parcels, listParcels = false, orderedAt }: {
  lines?: ReadonlyArray<MadeToOrderFields>
  shops?: number
  parcels?: ReadonlyArray<MadeToOrderParcel>
  listParcels?: boolean
  orderedAt?: string | null
}) {
  const t = useTranslations('deliveryEstimate')
  const locale = useLocale()
  const all = parcels ? parcels.flatMap(p => p.lines ?? []) : lines ?? []
  const shopCount = parcels ? parcels.length : shops
  const days = longestPreparation(all)
  const [settings, setSettings] = useState<DeliveryTimeSettings | null>(null)
  useEffect(() => {
    let alive = true
    if (days === null) return
    loadDeliveryTimeSettings().then(s => { if (alive) setSettings(s) })
    return () => { alive = false }
  }, [days])
  if (days === null || !settings) return null

  const estimateFor = (n: number) => orderedAt === undefined ? estimateDelivery(new Date(), n, settings) : estimateFromOrderDate(orderedAt, n, settings)
  const sentence = (n: number) => {
    const e = estimateFor(n)
    if (!e) return null
    const from = formatDeliveryDate(e.deliveryMin, locale)
    const to = formatDeliveryDate(e.deliveryMax, locale)
    return e.deliveryMin === e.deliveryMax ? t('estimatedSingle', { date: from }) : t('estimatedRange', { from, to })
  }
  const whole = estimateFor(days)
  if (!whole) return null
  const from = formatDeliveryDate(whole.deliveryMin, locale)
  const to = formatDeliveryDate(whole.deliveryMax, locale)
  const perParcel = shopCount > 1 && listParcels && parcels
    ? parcels.map(p => ({ name: p.seller_name, days: longestPreparation(p.lines) })).filter((p): p is { name: string | null | undefined; days: number } => p.days !== null)
    : null
  const message = perParcel ? t('cartNoticeParcels')
    : shopCount > 1 ? t('cartNoticePerLine')
    : whole.deliveryMin === whole.deliveryMax ? t('cartNoticeSingle', { date: from }) : t('cartNoticeRange', { from, to })
  return (
    <div role="status" style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '9px 12px', borderRadius: 10, background: '#ecfdf3', border: '1px solid #a7f3c0', color: '#14532d', fontSize: 12.5, fontWeight: 700, lineHeight: 1.45, textAlign: 'start' }}>
      <Clock size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
      <div style={{ minWidth: 0 }}>
        <span>{message}</span>
        {perParcel?.map((p, i) => (
          <p key={i} style={{ margin: '4px 0 0' }}><bdi>{p.name}</bdi> — {sentence(p.days)}</p>
        ))}
      </div>
    </div>
  )
}
