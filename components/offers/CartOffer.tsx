'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { useFormat } from '@/lib/i18n/useFormat'
import type { OfferBlock } from '@/lib/offers'
import OfferCards from './OfferCards'
import PieceSheet from './PieceSheet'

/**
 * The offer under its product's line. Drawer (`short`): one line suggesting one
 * more piece. Checkout: the compact quantity cards, then one line per piece.
 * Colors and sizes are chosen in the piece sheet, like on the product page.
 * `units`: variant id (0 = none) of each piece now in the cart.
 */
export default function CartOffer({ block, units, onUnits, short = false }: {
  block: OfferBlock
  units: number[]
  onUnits: (units: number[]) => Promise<void>
  short?: boolean
}) {
  const t = useTranslations('offers')
  const { price } = useFormat()
  const fmt = (n: number) => price(n, { maximumFractionDigits: 3 })
  const [busy, setBusy] = useState(false)
  const [sheet, setSheet] = useState<{ quantity: number; openAt?: number } | null>(null)
  const last = units[units.length - 1] ?? 0
  // With one color / size there is nothing to choose
  const needsChoice = block.variants.length > 1

  const apply = async (next: number[]) => {
    setBusy(true)
    try { await onUnits(next) } finally { setBusy(false) }
  }
  const setQuantity = (n: number) => {
    if (needsChoice && n > units.length) { setSheet({ quantity: n }); return }
    const next = units.slice(0, n)
    while (next.length < n) next.push(last)
    apply(next)
  }

  const picker = sheet && (
    <PieceSheet slug={block.product_slug} units={units} quantity={sheet.quantity} openAt={sheet.openAt}
      onConfirm={apply} onClose={() => setSheet(null)} />
  )

  if (short) {
    const next = block.next
    if (!next) return null
    const text = next.add_amount > 0
      ? t('addPiece', { n: next.quantity, amount: fmt(next.add_amount) })
      : t('addPieceFree', { n: next.quantity })
    // Never added by itself: with colors / sizes the tap opens the choice first
    return (
      <div style={{ padding: '0 0 10px' }}>
        <button type="button" disabled={busy} onClick={() => (needsChoice ? setSheet({ quantity: next.quantity }) : apply([...units, last]))}
          style={{ width: '100%', minHeight: 40, padding: '8px 12px', borderRadius: 10, border: '1.5px dashed #db142e', background: 'rgba(219,20,46,0.04)', color: '#db142e', fontSize: 13, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'start', opacity: busy ? 0.6 : 1 }}>
          + {text}
        </button>
        {picker}
      </div>
    )
  }

  return (
    <div style={{ paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <p style={{ margin: 0, fontSize: 12.5, fontWeight: 800, color: '#0f172a' }}>{t('title')}</p>
      <OfferCards cards={block.cards} selected={units.length} onSelect={setQuantity} compact busy={busy} />
      {needsChoice && units.length > 1 && units.map((unit, i) => (
        <button key={i} type="button" disabled={busy} onClick={() => setSheet({ quantity: units.length, openAt: i })}
          style={{ minHeight: 44, display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderRadius: 10, border: '1.5px solid #e5e7eb', background: '#fff', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, color: '#0f172a', textAlign: 'start' }}>
          <span style={{ fontWeight: 800, flexShrink: 0 }}>{t('piece', { n: i + 1 })}</span>
          <span dir="auto" style={{ flex: 1, minWidth: 0, fontWeight: 600 }}>{block.variants.find(v => v.id === unit)?.label ?? t('toChoose')}</span>
          <span style={{ fontWeight: 800, color: '#db142e', textDecoration: 'underline', flexShrink: 0 }}>{t('modify')}</span>
        </button>
      ))}
      {picker}
    </div>
  )
}
