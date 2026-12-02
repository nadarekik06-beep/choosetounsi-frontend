'use client'

import { useTranslations } from 'next-intl'
import { useFormat } from '@/lib/i18n/useFormat'
import type { ExchangeView } from '@/types/exchange'
import { EXACT } from '@/app/components/exchange/SuggestionCard'

const GREEN = '#198f41'
const RED = '#db142e'

export function ExchangeThumb({ src, alt }: { src: string | null; alt: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} style={{ width: 52, height: 52, borderRadius: 10, objectFit: 'contain', background: '#f5f5f5', border: '1px solid #e5e7eb', flexShrink: 0 }} />
  ) : <span aria-hidden style={{ width: 52, height: 52, borderRadius: 10, background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>📦</span>
}

export function ExchangeLine({ title, image, name, detail }: { title: string; image: string | null; name: string; detail: string }) {
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}>
      <ExchangeThumb src={image} alt={name} />
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{title}</p>
        <p style={{ margin: '2px 0 0', fontSize: 13, fontWeight: 800, color: '#0f172a', overflowWrap: 'anywhere' }}>{name}</p>
        <p style={{ margin: '1px 0 0', fontSize: 12, color: '#475569' }}>{detail}</p>
      </div>
    </div>
  )
}

/** Requested → Confirmed → Being prepared → On the way → Exchanged, with the amount to pay. */
export default function ExchangeProgress({ exchange }: { exchange: ExchangeView }) {
  const t = useTranslations('exchange')
  const fmt = useFormat()
  const money = (v: number) => fmt.price(v, EXACT)
  const stopped = exchange.stage === 'rejected' || exchange.stage === 'cancelled'
  const paid = ['exchanged', 'returned_to_seller', 'completed'].includes(exchange.stage)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <ol aria-label={t('progress')} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {exchange.tracker.map((s, i) => {
          const bad = s.status === 'exchange_failed' || s.status === 'rejected'
          const color = bad ? RED : s.done ? GREEN : s.current ? '#0ea5e9' : '#cbd5e1'
          return (
            <li key={`${s.key}-${i}`} aria-current={s.current ? 'step' : undefined} style={{ display: 'flex', gap: 12, position: 'relative', paddingBottom: i < exchange.tracker.length - 1 ? 14 : 0 }}>
              {i < exchange.tracker.length - 1 && <span aria-hidden style={{ position: 'absolute', insetInlineStart: 9, top: 20, bottom: 0, width: 2, background: s.done ? GREEN : '#e5e7eb' }} />}
              <span aria-hidden style={{ width: 20, height: 20, borderRadius: '50%', flexShrink: 0, zIndex: 1, background: s.done && !bad ? GREEN : '#fff', border: `2px solid ${color}`, color: bad ? RED : '#fff', fontSize: 11, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {bad ? '!' : s.done ? '✓' : ''}
              </span>
              <div>
                <p style={{ margin: 0, fontSize: 13, fontWeight: s.current ? 900 : 700, color: s.done || s.current ? '#0f172a' : '#64748b' }}>{t(`steps.${s.status}`)}</p>
                {s.at && <p style={{ margin: '1px 0 0', fontSize: 11, color: '#64748b' }}>{fmt.date(s.at, 'long')}</p>}
              </div>
            </li>
          )
        })}
      </ol>

      {exchange.rejection_reason && (
        <p role="status" style={{ margin: 0, padding: '10px 12px', borderRadius: 10, background: 'rgba(219,20,46,0.06)', border: '1px solid rgba(219,20,46,0.2)', fontSize: 13, color: '#0f172a' }}>
          <strong>{t('reasonShown')}</strong> {exchange.rejection_reason}
        </p>
      )}
      {exchange.stage === 'exchange_failed' && <p role="status" style={{ margin: 0, fontSize: 13, color: '#475569' }}>{t('failedNote')}</p>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12, borderRadius: 12, border: '1px solid #e5e7eb', background: '#fff' }}>
        <ExchangeLine title={t('oldItem')} image={exchange.old.image_url} name={exchange.old.name} detail={`${money(exchange.old.unit_price)} × ${exchange.quantity}`} />
        <ExchangeLine title={t('newItem')} image={exchange.new.image_url} name={exchange.new.name} detail={`${money(exchange.new.unit_price)} × ${exchange.quantity}`} />
        {exchange.new.preparation_days ? <p style={{ margin: 0, fontSize: 12, color: '#6d28d9', fontWeight: 700 }}>{t('madeToOrder', { days: exchange.new.preparation_days })}</p> : null}
        {!stopped && (
          <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: '1fr auto', rowGap: 4, fontSize: 13, color: '#334155', borderTop: '1px dashed #e5e7eb', paddingTop: 10 }}>
            <dt>{t('difference')}</dt><dd style={{ margin: 0, fontWeight: 700 }}>{money(exchange.price_difference)}</dd>
            <dt>{t('fee')}</dt><dd style={{ margin: 0, fontWeight: 700 }}>{money(exchange.exchange_fee)}</dd>
            <dt style={{ fontWeight: 900, color: '#0f172a' }}>{t(paid ? 'totalPaid' : 'totalToPay')}</dt>
            <dd style={{ margin: 0, fontWeight: 900, color: RED, fontSize: 15 }}>{money(exchange.total_to_pay)}</dd>
          </dl>
        )}
      </div>
    </div>
  )
}
