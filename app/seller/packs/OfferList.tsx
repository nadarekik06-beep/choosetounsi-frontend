'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Edit2, Trash2, Pause, Play } from 'lucide-react'
import { offersApi, type OfferRow } from '@/lib/sellerApi'
import { useFormat } from '@/lib/i18n/useFormat'
import { Thumb } from '@/app/seller/components/wizard/fields'

const STATUS_COLOR: Record<OfferRow['status'], string> = {
  active: '#198f41', scheduled: '#2563eb', ended: '#64748b', paused: '#b45309', disabled: '#b91c1c',
}

/** The seller's quantity offers: status, units sold, edit, pause, delete. */
export default function OfferList({ offers, dark, onEdit, onChanged }: {
  offers: OfferRow[]
  dark: boolean
  onEdit: (offer: OfferRow) => void
  onChanged: (message: string, ok?: boolean) => void
}) {
  const t = useTranslations('seller.offers')
  const { price } = useFormat()
  const [busy, setBusy] = useState<number | null>(null)
  const cardBg = dark ? '#161b27' : '#fff'
  const border = dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'
  const textMain = dark ? '#fff' : '#111'
  const textMuted = dark ? 'rgba(255,255,255,0.55)' : '#5b6472'

  const run = async (id: number, action: () => Promise<unknown>, done: string) => {
    setBusy(id)
    try { await action(); onChanged(done) } catch (err: any) {
      onChanged(Object.values<string[]>(err?.response?.data?.errors ?? {})[0]?.[0] ?? err?.message ?? '', false)
    } finally { setBusy(null) }
  }
  const button: React.CSSProperties = {
    flex: 1, minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10,
    border: `1px solid ${border}`, background: 'transparent', color: textMain, fontWeight: 800, fontSize: 12.5, cursor: 'pointer', fontFamily: 'inherit',
  }

  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 14 }}>
      {offers.map(o => (
        <li key={o.id} style={{ background: cardBg, border: `1px solid ${border}`, borderRadius: 16, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <Thumb src={o.product?.image_url} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <p dir="auto" style={{ margin: 0, fontSize: 14, fontWeight: 900, color: textMain, overflowWrap: 'anywhere' }}>{o.product?.name ?? '—'}</p>
              <p style={{ margin: '2px 0 0', fontSize: 13, fontWeight: 800, color: '#db142e' }}>{o.label}</p>
              {o.product && <p style={{ margin: '2px 0 0', fontSize: 12, color: textMuted }}>{price(o.product.price, { minimumFractionDigits: 3, maximumFractionDigits: 3 })}</p>}
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 12, color: textMuted }}>
            <span style={{ fontWeight: 800, color: '#fff', background: STATUS_COLOR[o.status], borderRadius: 99, padding: '3px 10px' }}>{t(`status.${o.status}`)}</span>
            <span>{t('sold', { count: o.units_sold })}</span>
            {o.created_by === 'admin' && <span>· {t('byAdmin')}</span>}
            {o.product && !o.product.is_live && <span style={{ color: '#b45309', fontWeight: 700 }}>· {t('productNotLive')}</span>}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" style={button} disabled={busy === o.id} onClick={() => onEdit(o)}><Edit2 size={13} /> {t('edit')}</button>
            {o.status !== 'disabled' && (
              <button type="button" style={button} disabled={busy === o.id}
                onClick={() => run(o.id, () => offersApi.toggle(o.id), t('saved'))}>
                {o.is_active ? <><Pause size={13} /> {t('pause')}</> : <><Play size={13} /> {t('resume')}</>}
              </button>
            )}
            <button type="button" style={{ ...button, color: '#dc2626' }} disabled={busy === o.id}
              onClick={() => { if (confirm(t('confirmDelete'))) run(o.id, () => offersApi.delete(o.id), t('deleted')) }}>
              <Trash2 size={13} /> {t('delete')}
            </button>
          </div>
        </li>
      ))}
    </ul>
  )
}
