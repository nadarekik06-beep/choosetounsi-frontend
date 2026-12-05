'use client'

/**
 * "Sur commande" pill: the one made-to-order mark of the storefront (cards, cart, checkout, orders).
 * Neutral ink colour, so it never reads as a promotion (red) or "new" (green).
 * Stacking order on product images, top-start corner: promo / flash -X% first, page badges
 * (TOP 3, NEW, official) next, made-to-order last. Sponsored cards carry no label.
 */

import { Clock } from 'lucide-react'
import { useTranslations } from 'next-intl'

export default function MadeToOrderBadge({ size = 'sm', className = '' }: { size?: 'sm' | 'md'; className?: string }) {
  const t = useTranslations('deliveryEstimate')
  const md = size === 'md'
  return (
    <span className={className} style={{
      display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: '100%', whiteSpace: 'nowrap',
      padding: md ? '4px 11px' : '3px 8px', borderRadius: 999, background: '#1f2937', color: '#fff',
      fontSize: md ? 12 : 10, fontWeight: 800, lineHeight: 1.35, boxShadow: '0 1px 3px rgba(17,17,17,.25)',
    }}>
      <Clock size={md ? 13 : 11} aria-hidden="true" style={{ flexShrink: 0 }} />
      {t('madeToOrder')}
    </span>
  )
}
