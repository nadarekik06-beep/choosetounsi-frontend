'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { useFormat } from '@/lib/i18n/useFormat'
import type { OfferBlock } from '@/lib/offers'
import OfferCards from './OfferCards'
import PieceRows from './PieceRows'

/**
 * The offer under its product's line. Drawer (`short`): one line suggesting one
 * more piece. Checkout: the compact quantity cards, then a choice per piece.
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
  const [picking, setPicking] = useState(false)
  const last = units[units.length - 1] ?? 0
  const [extra, setExtra] = useState<number | null>(null)
  const chosen = extra ?? last

  const apply = async (next: number[]) => {
    setBusy(true)
    try { await onUnits(next); setPicking(false); setExtra(null) } finally { setBusy(false) }
  }
  const setQuantity = (n: number) => {
    const next = units.slice(0, n)
    while (next.length < n) next.push(last)
    apply(next)
  }

  if (short) {
    const next = block.next
    if (!next) return null
    const text = next.add_amount > 0
      ? t('addPiece', { n: next.quantity, amount: fmt(next.add_amount) })
      : t('addPieceFree', { n: next.quantity })
    // Never added by itself: with colors / sizes the tap opens the choice first
    const needsChoice = block.variants.length > 1
    return (
      <div style={{ padding: '0 0 10px' }}>
        <button type="button" disabled={busy} onClick={() => (needsChoice ? setPicking(p => !p) : apply([...units, last]))}
          aria-expanded={needsChoice ? picking : undefined}
          style={{ width: '100%', minHeight: 40, padding: '8px 12px', borderRadius: 10, border: '1.5px dashed #db142e', background: 'rgba(219,20,46,0.04)', color: '#db142e', fontSize: 13, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'start', opacity: busy ? 0.6 : 1 }}>
          + {text}
        </button>
        {picking && (
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <select value={chosen} onChange={e => setExtra(Number(e.target.value))} aria-label={t('choose')}
              style={{ flex: '1 1 0', width: 0, minWidth: 0, height: 44, borderRadius: 10, border: '1.5px solid #e5e7eb', background: '#fff', padding: '0 10px', fontSize: 16, fontFamily: 'inherit' }}>
              {block.variants.map(v => <option key={v.id} value={v.id} disabled={v.stock < 1}>{v.label}</option>)}
            </select>
            <button type="button" disabled={busy} onClick={() => apply([...units, chosen])}
              style={{ height: 44, padding: '0 18px', borderRadius: 10, border: 'none', background: '#db142e', color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>
              {t('add')}
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div style={{ paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <p style={{ margin: 0, fontSize: 12.5, fontWeight: 800, color: '#0f172a' }}>{t('title')}</p>
      <OfferCards cards={block.cards} selected={units.length} onSelect={setQuantity} compact busy={busy} />
      <PieceRows units={units} variants={block.variants} busy={busy}
        onChange={(i, id) => apply(units.map((u, k) => (k === i ? id : u)))} />
    </div>
  )
}
