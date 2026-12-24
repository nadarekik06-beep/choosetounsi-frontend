'use client'

import { useTranslations } from 'next-intl'
import type { OfferVariant } from '@/lib/offers'

/** One compact line per piece to choose its color / size (only for products with variants). */
export default function PieceRows({ units, variants, onChange, busy = false }: {
  units: number[]
  variants: OfferVariant[]
  onChange: (index: number, variantId: number) => void
  busy?: boolean
}) {
  const t = useTranslations('offers')
  if (!variants.length || units.length < 2) return null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {units.map((unit, i) => (
        <label key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ width: 64, flexShrink: 0, fontSize: 13, fontWeight: 800, color: '#374151' }}>{t('piece', { n: i + 1 })}</span>
          <select value={unit || ''} disabled={busy} onChange={e => onChange(i, Number(e.target.value))}
            style={{ flex: '1 1 0', width: 0, minWidth: 0, height: 44, borderRadius: 10, border: '1.5px solid #e5e7eb', background: '#fff', padding: '0 10px', fontSize: 16, fontWeight: 600, color: '#0f172a', fontFamily: 'inherit' }}>
            {!unit && <option value="" disabled>{t('choose')}</option>}
            {variants.map(v => <option key={v.id} value={v.id} disabled={v.stock < 1 && v.id !== unit}>{v.label}</option>)}
          </select>
        </label>
      ))}
    </div>
  )
}
