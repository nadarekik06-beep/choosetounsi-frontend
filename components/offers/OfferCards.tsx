'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { useFormat } from '@/lib/i18n/useFormat'
import type { OfferCard } from '@/lib/offers'

/**
 * One selectable card per quantity. `compact` (checkout): small cards in rows.
 * Past four cards the rest is folded; the best offer and the chosen one stay.
 */
export default function OfferCards({ cards, selected, onSelect, compact = false, busy = false }: {
  cards: OfferCard[]
  selected: number
  onSelect: (quantity: number) => void
  compact?: boolean
  busy?: boolean
}) {
  const t = useTranslations('offers')
  const { price } = useFormat()
  const fmt = (n: number) => price(n, { maximumFractionDigits: 3 })
  const [all, setAll] = useState(false)
  const shown = all ? cards : cards.filter((c, i) => i < 4 || c.best || c.quantity === selected)

  return (
    <div>
    <div role="radiogroup" aria-label={t('title')} style={{
      display: 'grid', gap: compact ? 6 : 10, opacity: busy ? 0.6 : 1,
      gridTemplateColumns: compact ? 'repeat(auto-fill, minmax(92px, 1fr))' : '1fr',
      // room for the "best offer" tag of the first row
      paddingTop: 9,
    }}>
      {shown.map(c => {
        const on = c.quantity === selected
        return (
          <button key={c.quantity} type="button" role="radio" aria-checked={on}
            disabled={busy || !c.available} onClick={() => onSelect(c.quantity)}
            style={{
              position: 'relative', fontFamily: 'inherit', textAlign: compact ? 'center' : 'start', minWidth: 0,
              display: 'flex', flexDirection: compact ? 'column' : 'row', alignItems: 'center', justifyContent: 'space-between', gap: compact ? 2 : 12,
              padding: compact ? '9px 4px' : '12px 14px', minHeight: compact ? 62 : 68, borderRadius: 14,
              border: `2px solid ${on ? '#db142e' : '#e5e7eb'}`, background: on ? 'rgba(219,20,46,0.04)' : '#fff',
              cursor: c.available ? 'pointer' : 'not-allowed', opacity: c.available ? 1 : 0.5,
            }}>
            {c.best && (
              <span style={{ position: 'absolute', top: -9, insetInlineEnd: compact ? 4 : 12, background: '#db142e', color: '#fff', fontSize: compact ? 9.5 : 11, fontWeight: 800, padding: '2px 8px', borderRadius: 20, whiteSpace: 'nowrap' }}>
                {t('best')}
              </span>
            )}
            <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              {!compact && (
                <span aria-hidden="true" style={{ width: 20, height: 20, flexShrink: 0, borderRadius: '50%', border: `2px solid ${on ? '#db142e' : '#cbd5e1'}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {on && <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#db142e' }} />}
                </span>
              )}
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                <span style={{ fontSize: compact ? 12.5 : 16, fontWeight: 800, color: '#0f172a' }}>{t('pieces', { count: c.quantity })}</span>
                {!compact && c.quantity > 1 && !c.from && <span style={{ fontSize: 12.5, color: '#64748b', fontWeight: 600 }}>{t('perPiece', { price: fmt(c.per_piece) })}</span>}
                {!c.available && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 700 }}>{t('noStock')}</span>}
              </span>
            </span>
            <span style={{ display: 'flex', flexDirection: 'column', alignItems: compact ? 'center' : 'flex-end', gap: 2, flexShrink: 0 }}>
              <span style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                {!compact && !c.from && c.normal_total !== null && <span style={{ fontSize: 13, color: '#94a3b8', textDecoration: 'line-through' }}>{fmt(c.normal_total)}</span>}
                <span style={{ fontSize: compact ? (c.from ? 12 : 14) : (c.from ? 16 : 19), fontWeight: 900, color: '#0f172a', whiteSpace: compact ? 'normal' : 'nowrap' }}>
                  {c.from ? t('from', { price: fmt(c.total) }) : fmt(c.total)}
                </span>
              </span>
              {!c.from && c.savings > 0 && (
                <span style={{ fontSize: compact ? 10.5 : 12.5, fontWeight: 800, color: '#198f41' }}>{t('save', { amount: fmt(c.savings) })}</span>
              )}
            </span>
          </button>
        )
      })}
    </div>
    {shown.length < cards.length && (
      <button type="button" onClick={() => setAll(true)}
        style={{ marginTop: 8, minHeight: 44, width: '100%', borderRadius: 12, border: '1.5px solid #e5e7eb', background: '#fff', color: '#334155', fontSize: 14, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}>
        {t('moreQuantities')}
      </button>
    )}
    </div>
  )
}
