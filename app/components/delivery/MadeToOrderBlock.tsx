'use client'

/**
 * Made-to-order explanation near the price (product page + quick view): what it means, the three
 * steps, and the estimated delivery dates (lib/deliveryEstimate.ts). Nothing internal is shown
 * (courier, fees, pickup delays).
 */

import { Hammer, Home, Package } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { formatDeliveryDate } from '@/lib/deliveryEstimate'
import MadeToOrderBadge from './MadeToOrderBadge'
import { useDeliveryEstimate, useSavedCity } from './useDeliveryEstimate'

export default function MadeToOrderBlock({ preparationDays, compact = false }: {
  preparationDays: number | null | undefined
  /** Quick view: tighter paddings */
  compact?: boolean
}) {
  const t = useTranslations('deliveryEstimate')
  const locale = useLocale()
  const days = Number(preparationDays) > 0 ? Number(preparationDays) : 0
  const live = useDeliveryEstimate(days)
  const city = useSavedCity()

  let headline: string | null = null
  if (live) {
    const { deliveryMin, deliveryMax } = live.estimate
    const from = formatDeliveryDate(deliveryMin, locale)
    const to = formatDeliveryDate(deliveryMax, locale)
    headline = deliveryMin === deliveryMax
      ? (city ? t('estimatedSingleCity', { date: from, city }) : t('estimatedSingle', { date: from }))
      : (city ? t('estimatedRangeCity', { from, to, city }) : t('estimatedRange', { from, to }))
  }

  const steps = [
    { key: 'prep', Icon: Hammer, label: t('stepPrep'), sub: days ? t('days', { days }) : null },
    { key: 'pickup', Icon: Package, label: t('stepPickup'), sub: null },
    { key: 'home', Icon: Home, label: t('stepDelivery'), sub: null },
  ]

  return (
    <section style={{ border: '1px solid #e2e8f0', borderRadius: 14, background: '#f8fafc', padding: compact ? 12 : 14, minWidth: 0 }}>
      <MadeToOrderBadge />
      <p style={{ margin: '8px 0 3px', fontSize: compact ? 14 : 15, fontWeight: 900, color: '#0f172a', lineHeight: 1.35 }}>{t('blockTitle')}</p>
      <p style={{ margin: 0, fontSize: compact ? 12 : 13, fontWeight: 600, color: '#475569', lineHeight: 1.55 }}>
        {days ? t('blockExplain', { days }) : t('blockExplainNoDays')}
      </p>

      <ol style={{ listStyle: 'none', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', margin: '12px 0', padding: 0 }}>
        {steps.map(({ key, Icon, label, sub }, i) => (
          <li key={key} style={{ position: 'relative', textAlign: 'center', padding: '0 3px', minWidth: 0 }}>
            {/* Connector to the previous step; logical property, so it follows the reading direction */}
            {i > 0 && <span aria-hidden="true" style={{ position: 'absolute', top: 16, insetInlineEnd: 'calc(50% + 20px)', width: 'calc(100% - 40px)', height: 2, background: '#cbd5e1' }} />}
            <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 34, height: 34, borderRadius: '50%', background: '#fff', border: '2px solid #198f41', color: '#198f41' }}>
              <Icon size={16} aria-hidden="true" />
            </span>
            <span style={{ display: 'block', marginTop: 5, fontSize: 11.5, fontWeight: 800, color: '#0f172a', lineHeight: 1.3, overflowWrap: 'anywhere' }}>{label}</span>
            {sub && <span style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#64748b' }}>{sub}</span>}
          </li>
        ))}
      </ol>

      <p aria-live="polite" style={{ margin: 0, minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '9px 12px', borderRadius: 10, background: '#ecfdf3', border: '1px solid #a7f3c0', color: '#14532d', fontSize: compact ? 13 : 14.5, fontWeight: 900, lineHeight: 1.4 }}>
        {headline}
      </p>
      <p style={{ margin: '8px 0 0', textAlign: 'center', fontSize: 12, fontWeight: 600, color: '#64748b', lineHeight: 1.5 }}>
        {t('reassure')} · {t('cod')}
      </p>
    </section>
  )
}
