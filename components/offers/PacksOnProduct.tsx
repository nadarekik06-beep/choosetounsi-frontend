'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Package } from 'lucide-react'
import { useFormat } from '@/lib/i18n/useFormat'
import type { PackOnProduct } from '@/lib/offers'

/** "Disponible aussi en pack", below the main buttons. */
export default function PacksOnProduct({ packs }: { packs: PackOnProduct[] }) {
  const t = useTranslations('offers')
  const { price } = useFormat()
  const fmt = (n: number) => price(n, { maximumFractionDigits: 3 })
  if (!packs.length) return null

  return (
    <section style={{ marginBottom: 24 }}>
      <h2 style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', margin: '0 0 10px' }}>{t('alsoInPack')}</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {packs.map(p => (
          <Link key={p.id} href={`/packs/${p.slug}`} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, border: '1.5px solid #e5e7eb', background: '#fff', textDecoration: 'none' }}>
            <span style={{ width: 64, height: 64, flexShrink: 0, borderRadius: 10, overflow: 'hidden', background: '#f5f5f5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {p.image_url ? <img src={p.image_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <Package size={24} color="#cbd5e1" />}
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span dir="auto" style={{ display: 'block', fontSize: 14, fontWeight: 800, color: '#0f172a' }}>{p.name}</span>
              <span dir="auto" style={{ display: 'block', fontSize: 12, color: '#64748b', lineHeight: 1.4 }}>
                {p.products.map(i => (i.quantity > 1 ? `${i.quantity} × ${i.name}` : i.name)).join(' + ')}
              </span>
              <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
                <span style={{ fontSize: 16, fontWeight: 900, color: '#db142e' }}>{fmt(p.pack_price)}</span>
                {p.savings > 0 && <span style={{ fontSize: 12, fontWeight: 800, color: '#198f41' }}>{t('save', { amount: fmt(p.savings) })}</span>}
              </span>
            </span>
            <span style={{ fontSize: 12.5, fontWeight: 800, color: '#db142e', flexShrink: 0 }}>{t('seePack')}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}
