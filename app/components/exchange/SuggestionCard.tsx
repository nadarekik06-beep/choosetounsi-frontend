'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { useFormat } from '@/lib/i18n/useFormat'
import type { ExchangeCard, ExchangeOption } from '@/types/exchange'

const RED = '#db142e'
const GREEN = '#198f41'

/** DT with 3 decimals, as the exchange amounts are collected in cash. */
export const EXACT = { minimumFractionDigits: 3, maximumFractionDigits: 3 } as const

/** One replacement: photo, name, in-stock variants, price and what it adds. */
export default function SuggestionCard({ card, busy, onChoose }: {
  card: ExchangeCard
  busy: boolean
  onChoose: (card: ExchangeCard, option: ExchangeOption) => void
}) {
  const t = useTranslations('exchange')
  const fmt = useFormat()
  const selectable = card.options.filter(o => o.selectable)
  const [picked, setPicked] = useState<number | null>(selectable.length === 1 ? selectable[0].variant_id : null)
  const option = card.has_variants ? card.options.find(o => o.variant_id === picked) ?? null : card.options[0]
  const shown = option ?? selectable.reduce((a, b) => (b.difference < a.difference ? b : a), selectable[0])
  const money = (v: number) => fmt.price(v, EXACT)

  const badge = (text: string, color: string, bg: string) => (
    <span style={{ fontSize: 11, fontWeight: 800, color, background: bg, padding: '3px 8px', borderRadius: 999 }}>{text}</span>
  )

  return (
    <li style={{ display: 'flex', flexDirection: 'column', background: '#fff', border: '1px solid #e5e7eb', borderRadius: 14, overflow: 'hidden', minWidth: 0 }}>
      <div style={{ aspectRatio: '1 / 1', background: '#f5f5f5' }}>
        {card.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={card.image_url} alt={card.name} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
        ) : <div aria-hidden style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32 }}>📦</div>}
      </div>
      <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 7, flex: 1 }}>
        <p style={{ margin: 0, fontSize: 12.5, fontWeight: 800, color: '#0f172a', lineHeight: 1.35, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{card.name}</p>
        <p style={{ margin: 0, fontSize: 15, fontWeight: 900, color: RED }}>{money(shown.price)}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {shown.same_item && badge(t('sameItem'), '#1d4ed8', '#eff4ff')}
          {shown.difference > 0 ? badge(`+${money(shown.difference)}`, '#92400e', '#fef3c7') : badge(t('samePrice'), GREEN, 'rgba(25,143,65,0.1)')}
          {option && option.selectable && !card.made_to_order && (option.stock <= 3
            ? badge(t('onlyLeft', { count: option.stock }), '#b45309', 'rgba(245,158,11,0.12)')
            : badge(t('inStock'), GREEN, 'rgba(25,143,65,0.1)'))}
          {card.made_to_order && badge(t('madeToOrder', { days: card.preparation_days ?? 0 }), '#6d28d9', 'rgba(109,40,217,0.08)')}
        </div>
        {card.has_variants && (
          <select aria-label={t('chooseVariantFor', { name: card.name })} value={picked ?? ''}
            onChange={e => setPicked(e.target.value ? Number(e.target.value) : null)}
            style={{ width: '100%', minHeight: 44, padding: '8px 10px', borderRadius: 10, border: '1.5px solid #cbd5e1', background: '#f8fafc', fontSize: 13, fontFamily: 'inherit', color: '#0f172a' }}>
            <option value="">{t('chooseVariant')}</option>
            {card.options.map(o => (
              <option key={o.variant_id ?? 0} value={o.variant_id ?? ''} disabled={!o.selectable}>
                {o.label || card.name}
                {o.selectable ? (o.same_item ? ` · ${t('sameItem')}` : '') : ` · ${t(o.unavailable === 'lower_price' ? 'lowerPrice' : 'outOfStock')}`}
              </option>
            ))}
          </select>
        )}
        <button type="button" disabled={busy || !option?.selectable} onClick={() => option && onChoose(card, option)}
          style={{
            marginTop: 'auto', minHeight: 46, borderRadius: 11, border: 'none', fontFamily: 'inherit', fontSize: 13, fontWeight: 900,
            background: option?.selectable ? RED : '#e5e7eb', color: option?.selectable ? '#fff' : '#475569',
            cursor: busy || !option?.selectable ? 'not-allowed' : 'pointer',
          }}>
          {option?.selectable ? t('choose') : t('chooseVariantFirst')}
        </button>
      </div>
    </li>
  )
}
