'use client'

/**
 * Seller → Exchanges: the item to prepare, the item that comes back, the
 * client's reason and photos, the progress, the slip. Preparing is only
 * possible once Choose'Tounsi confirmed (the server enforces it).
 */

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useTheme } from '../SellerShell'
import { ink } from '@/app/seller/ink'
import { useFormat } from '@/lib/i18n/useFormat'
import BrandLoader from '@/components/brand/BrandLoader'
import { sellerExchangeApi, type SellerExchange, type SellerExchangeList } from '@/lib/sellerExchangeApi'

const RED = '#db142e'
const GREEN = '#198f41'
const STAGES = ['', 'requested', 'approved', 'preparing', 'shipped', 'exchanged', 'returned_to_seller', 'completed', 'exchange_failed', 'rejected', 'cancelled']
const STAGE_COLOR: Record<string, string> = {
  requested: '#f59e0b', approved: '#3b82f6', preparing: '#06b6d4', shipped: '#6366f1', exchanged: '#14b8a6',
  returned_to_seller: '#10b981', completed: '#10b981', exchange_failed: '#ef4444', rejected: '#ef4444', cancelled: '#94a3b8',
}

function useColors() {
  const { dark } = useTheme()
  return {
    dark,
    card: dark ? 'rgba(255,255,255,0.04)' : '#fff',
    border: dark ? 'rgba(255,255,255,0.09)' : '#e5e7eb',
    text: dark ? '#f1f5f9' : '#0f172a',
    muted: dark ? '#9ca3af' : '#475569',
  }
}

function Item({ title, label, image, qty }: { title: string; label: string; image: string | null; qty: number }) {
  const c = useColors()
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}>
      {image
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={image} alt={label} style={{ width: 56, height: 56, objectFit: 'contain', borderRadius: 10, background: '#f5f5f5', flexShrink: 0 }} />
        : <span aria-hidden style={{ width: 56, height: 56, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', background: c.border, flexShrink: 0 }}>📦</span>}
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: c.muted }}>{title}</p>
        <p style={{ margin: '2px 0 0', fontSize: 13, fontWeight: 800, color: c.text, overflowWrap: 'anywhere' }}>{label} × {qty}</p>
      </div>
    </div>
  )
}

function StageBadge({ stage }: { stage: string }) {
  const t = useTranslations('seller.exchanges')
  const { dark } = useTheme()
  const color = STAGE_COLOR[stage] ?? '#94a3b8'
  return <span style={{ alignSelf: 'flex-start', fontSize: 11, fontWeight: 800, padding: '4px 10px', borderRadius: 999, color: ink(color, dark), background: `${color}1c`, whiteSpace: 'nowrap' }}>{t(`stage.${stage}`)}</span>
}

function Detail({ id, onChanged, onClose }: { id: number; onChanged: () => void; onClose: () => void }) {
  const t = useTranslations('seller.exchanges')
  const types = useTranslations('complaints.types')
  const fmt = useFormat()
  const locale = useLocale()
  const c = useColors()
  const [x, setX] = useState<SellerExchange | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')
  const [askProblem, setAskProblem] = useState(false)
  const money = (v: number) => fmt.price(v, { minimumFractionDigits: 3, maximumFractionDigits: 3 })

  const load = useCallback(() => {
    sellerExchangeApi.get(id).then(r => setX(r.data)).catch(e => setError(e.message))
  }, [id])
  useEffect(() => { load() }, [load, locale])

  const run = async (key: string, action: () => Promise<{ message: string | null; data: SellerExchange }>) => {
    setBusy(key); setError(''); setMessage('')
    try {
      const r = await action()
      setX(r.data); setMessage(r.message ?? ''); setAskProblem(false); setProblem(''); onChanged()
    } catch (e) { setError((e as Error).message) } finally { setBusy('') }
  }

  const slip = async () => {
    setBusy('slip'); setError('')
    try {
      const url = URL.createObjectURL(await sellerExchangeApi.slip(id))
      const a = document.createElement('a')
      a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (e) { setError((e as Error).message) } finally { setBusy('') }
  }

  const button = (primary: boolean, color = RED): React.CSSProperties => ({
    minHeight: 44, padding: '10px 16px', borderRadius: 11, fontSize: 13, fontWeight: 800, fontFamily: 'inherit', cursor: busy ? 'wait' : 'pointer',
    border: primary ? 'none' : `1.5px solid ${c.border}`, background: primary ? color : 'transparent', color: primary ? '#fff' : c.text,
  })
  const box: React.CSSProperties = { border: `1px solid ${c.border}`, borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }
  const small: React.CSSProperties = { margin: 0, fontSize: 12.5, color: c.muted, lineHeight: 1.55 }

  return (
    <div role="dialog" aria-modal="true" aria-label={x?.reference ?? t('title')} onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.55)', display: 'flex', justifyContent: 'flex-end' }}>
      <div onClick={e => e.stopPropagation()} style={{ width: 'min(520px, 100%)', height: '100%', overflowY: 'auto', background: c.dark ? '#111318' : '#fff', padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <p style={{ margin: 0, fontSize: 17, fontWeight: 900, color: c.text }} dir="ltr">{x?.reference ?? '…'}</p>
            {x && <p style={small}>{t('orderN', { number: x.order_number ?? x.order_id })} · {fmt.date(x.created_at, 'medium')}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label={t('close')} style={{ ...button(false), width: 44, padding: 0 }}>✕</button>
        </div>
        {error && <p role="alert" style={{ ...small, color: ink('#ef4444', c.dark), fontWeight: 700 }}>{error}</p>}
        {message && <p role="status" style={{ ...small, color: ink('#10b981', c.dark), fontWeight: 700 }}>{message}</p>}
        {!x ? <BrandLoader variant="inline" size={18} /> : (
          <>
            <StageBadge stage={x.stage} />
            <p style={{ ...small, color: c.text, fontWeight: 700 }}>{t(`next.${x.stage}`)}</p>
            <div style={box}>
              <Item title={t('toPrepare')} label={x.new_item.label} image={x.new_item.image_url} qty={x.quantity} />
              {x.new_item.same_item && <p style={small}>{t('sameItem')}</p>}
              <Item title={t('comesBack')} label={x.old_item.label} image={x.old_item.image_url} qty={x.quantity} />
            </div>
            <div style={box}>
              <p style={{ ...small, color: c.text }}><strong>{t('reason')}</strong> {types.has(x.complaint_type) ? types(x.complaint_type) : x.complaint_type}{x.reason_type === 'seller_fault' ? ` · ${t('sellerFault')}` : ''}</p>
              <p style={small}>{x.description}</p>
              <p style={small}>{x.client_name}{x.wilaya ? ` · ${x.wilaya}` : ''}</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {x.image_urls?.map(u => (
                  <a key={u} href={u} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={u} alt={t('photo')} style={{ width: 90, height: 80, objectFit: 'cover', borderRadius: 9 }} />
                  </a>
                ))}
              </div>
              {x.rejection_reason && <p style={{ ...small, color: ink('#ef4444', c.dark) }}>{x.rejection_reason}</p>}
              {x.problem_note && <p style={{ ...small, color: ink('#f59e0b', c.dark) }}><strong>{t('yourReport')}</strong> {x.problem_note}</p>}
              {x.tracking && <p style={small}>{t('tracking')}: <bdi dir="ltr" style={{ fontWeight: 800 }}>{x.tracking}</bdi>{x.carrier_status ? ` · ${x.carrier_status}` : ''}</p>}
            </div>
            {x.money && (x.money.price_difference > 0 || x.money.charge > 0) && (
              <div style={box}>
                {x.money.price_difference > 0 && (
                  <>
                    <p style={small}>{t('money.difference', { amount: money(x.money.price_difference) })}</p>
                    <p style={small}>{t('money.commission', { rate: x.money.commission_rate, amount: money(x.money.commission) })}</p>
                    <p style={{ ...small, color: ink('#10b981', c.dark), fontWeight: 800 }}>{t(x.money.booked ? 'money.credited' : 'money.creditLater', { amount: money(x.money.credit) })}</p>
                  </>
                )}
                {x.money.charge > 0 && <p style={{ ...small, color: ink('#ef4444', c.dark) }}>{t('money.charge', { amount: money(x.money.charge) })}</p>}
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {x.can_prepare && <button type="button" disabled={!!busy} style={button(true, GREEN)} onClick={() => { if (window.confirm(t('prepareConfirm'))) run('prepared', () => sellerExchangeApi.prepared(id)) }}>{busy === 'prepared' ? '…' : t('markPrepared')}</button>}
              {x.can_confirm_return && (
                <>
                  <button type="button" disabled={!!busy} style={button(true, GREEN)} onClick={() => run('ok', () => sellerExchangeApi.returned(id, x.complaint_type === 'damaged_product' ? undefined : 'resaleable'))}>{t(x.complaint_type === 'damaged_product' ? 'receivedDefective' : 'receivedGood')}</button>
                  {x.complaint_type !== 'damaged_product' && <button type="button" disabled={!!busy} style={button(false)} onClick={() => run('bad', () => sellerExchangeApi.returned(id, 'damaged'))}>{t('receivedDamaged')}</button>}
                </>
              )}
              {x.slip_available && <button type="button" disabled={!!busy} style={button(false)} onClick={slip}>🖨 {t('slip')}</button>}
              {x.can_report_problem && <button type="button" disabled={!!busy} style={button(false)} onClick={() => setAskProblem(v => !v)}>{t('reportProblem')}</button>}
            </div>
            {askProblem && (
              <div style={box}>
                <textarea rows={3} maxLength={500} value={problem} onChange={e => setProblem(e.target.value)} aria-label={t('reportProblem')} placeholder={t('problemPlaceholder')}
                  style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 10, border: `1px solid ${c.border}`, background: 'transparent', color: c.text, fontFamily: 'inherit' }} />
                <button type="button" disabled={!!busy || problem.trim().length < 5} style={{ ...button(true), opacity: problem.trim().length < 5 ? 0.5 : 1 }} onClick={() => run('problem', () => sellerExchangeApi.problem(id, problem.trim()))}>{t('send')}</button>
              </div>
            )}
            <div style={box}>
              <p style={{ ...small, fontWeight: 800, color: c.text }}>{t('history')}</p>
              {x.timeline?.map((e, i) => (
                <p key={i} style={small}>{fmt.date(e.at, { dateStyle: 'short', timeStyle: 'short' })} · <strong>{t.has(`event.${e.status}`) ? t(`event.${e.status}`) : e.status}</strong>{e.note ? ` — ${e.note}` : ''}</p>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Exchanges() {
  const t = useTranslations('seller.exchanges')
  const fmt = useFormat()
  const locale = useLocale()
  const c = useColors()
  const params = useSearchParams()
  const [stage, setStage] = useState('')
  const [page, setPage] = useState(1)
  const [list, setList] = useState<SellerExchangeList | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<number | null>(Number(params.get('id')) || null)

  const load = useCallback(() => {
    sellerExchangeApi.list(stage, page).then(r => { setList(r); setError('') }).catch(e => setError(e.message))
  }, [stage, page])
  useEffect(() => { load() }, [load, locale])

  // A notification link while already on the page
  const linked = Number(params.get('id')) || null
  const [seen, setSeen] = useState(linked)
  if (linked !== seen) { setSeen(linked); setOpen(linked) }

  const rows = list?.data.data ?? []

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900, color: c.text }}>{t('title')}</h1>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: c.muted }}>{t('subtitle')}</p>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
        {([['to_prepare', 'approved', '#3b82f6'], ['to_confirm', 'exchanged', '#14b8a6'], ['waiting', 'requested', '#f59e0b']] as const).map(([key, target, color]) => (
          <button key={key} type="button" aria-pressed={stage === target} onClick={() => { setStage(s => (s === target ? '' : target)); setPage(1) }}
            style={{ textAlign: 'start', padding: 14, borderRadius: 14, border: `1.5px solid ${stage === target ? color : c.border}`, background: c.card, cursor: 'pointer', fontFamily: 'inherit' }}>
            <span style={{ display: 'block', fontSize: 11, fontWeight: 800, color: c.muted, textTransform: 'uppercase' }}>{t(`counts.${key}`)}</span>
            <span style={{ fontSize: 22, fontWeight: 900, color: ink(color, c.dark) }}>{list?.counts[key] ?? '–'}</span>
          </button>
        ))}
      </div>
      <select value={stage} aria-label={t('filter')} onChange={e => { setStage(e.target.value); setPage(1) }}
        style={{ minHeight: 44, maxWidth: 280, padding: '8px 12px', borderRadius: 10, border: `1px solid ${c.border}`, background: c.dark ? '#111318' : '#fff', color: c.text, fontFamily: 'inherit' }}>
        {STAGES.map(s => <option key={s} value={s}>{s ? t(`stage.${s}`) : t('all')}</option>)}
      </select>
      {error && <p role="alert" style={{ color: ink('#ef4444', c.dark), fontWeight: 700, fontSize: 13 }}>{error}</p>}
      {!list && !error ? <BrandLoader variant="inline" size={18} />
        : rows.length === 0 ? <p style={{ padding: 24, textAlign: 'center', border: `1px dashed ${c.border}`, borderRadius: 14, color: c.muted, fontSize: 13 }}>{t('empty')}</p>
        : rows.map(x => (
          <button key={x.id} type="button" onClick={() => setOpen(x.id)}
            style={{ textAlign: 'start', padding: 14, borderRadius: 14, border: `1px solid ${c.border}`, background: c.card, cursor: 'pointer', fontFamily: 'inherit', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 13, fontWeight: 900, color: c.text }}><bdi dir="ltr">{x.reference}</bdi> · {t('orderN', { number: x.order_number ?? x.order_id })}</span>
              <StageBadge stage={x.stage} />
            </span>
            <span style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
              <Item title={t('toPrepare')} label={x.new_item.label} image={x.new_item.image_url} qty={x.quantity} />
              <Item title={t('comesBack')} label={x.old_item.label} image={x.old_item.image_url} qty={x.quantity} />
            </span>
            <span style={{ fontSize: 11.5, color: c.muted }}>{fmt.date(x.created_at, 'medium')}</span>
          </button>
        ))}
      {list && list.data.last_page > 1 && (
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', alignItems: 'center' }}>
          <button type="button" disabled={page <= 1} onClick={() => setPage(p => p - 1)} aria-label={t('previous')} style={{ minWidth: 44, minHeight: 44 }}><span className="rtl-flip" aria-hidden>‹</span></button>
          <span style={{ color: c.muted, fontSize: 13 }}>{page} / {list.data.last_page}</span>
          <button type="button" disabled={page >= list.data.last_page} onClick={() => setPage(p => p + 1)} aria-label={t('next_page')} style={{ minWidth: 44, minHeight: 44 }}><span className="rtl-flip" aria-hidden>›</span></button>
        </div>
      )}
      {open && <Detail key={open} id={open} onChanged={load} onClose={() => setOpen(null)} />}
    </div>
  )
}

export default function SellerExchangesPage() {
  return <Suspense><Exchanges /></Suspense>
}
