'use client'

/**
 * The exchange of one delivered item, account and guest alike (only `api`
 * differs): 1. the item, quantity and reason → 2. replacements from the same
 * shop → 3. the summary (difference, fee, total), proof photos, condition,
 * confirmation. The server decides what is offered and checks it all again.
 */

import { useEffect, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { complaintApi, type BuyerComplaintClient } from '@/lib/complaintApi'
import { holdLocaleRemount } from '@/lib/i18n/localeRemount'
import { useFormat } from '@/lib/i18n/useFormat'
import ProofPhotosInput from '@/app/components/returns/ProofPhotosInput'
import SuggestionCard, { EXACT } from '@/app/components/exchange/SuggestionCard'
import ExchangeProgress, { ExchangeLine, ExchangeThumb } from '@/app/components/exchange/ExchangeProgress'
import BrandLoader from '@/components/brand/BrandLoader'
import type { BuyerComplaint } from '@/types/complaint'
import type { ExchangeCard, ExchangeItems, ExchangeOption, ExchangeQuote, ExchangeSuggestions } from '@/types/exchange'

const RED = '#db142e'
const GREEN = '#198f41'
const MIN_CHARS = 20

type ApiError = Error & { response?: { data?: { message?: string; code?: string; errors?: Record<string, string[]> } } }

export interface ExchangeFlowProps {
  orderId: number
  /** Preselected line (opened from an item of an order) */
  itemId?: number | null
  api?: BuyerComplaintClient
  /** Told once the request is filed; the confirmation screen stays until dismissed */
  onSubmitted?: (created: BuyerComplaint) => void
  /** Offered when nothing fits and a refund is possible */
  onRefund?: () => void
}

export default function ExchangeFlow({ orderId, itemId = null, api = complaintApi, onSubmitted, onRefund }: ExchangeFlowProps) {
  const t = useTranslations('exchange')
  const fmt = useFormat()
  const locale = useLocale()
  const money = (v: number) => fmt.price(v, EXACT)
  // A long form: switching language must not throw it away
  useEffect(() => holdLocaleRemount(), [])

  const [info, setInfo] = useState<ExchangeItems | null>(null)
  const [loadError, setLoadError] = useState('')
  const [line, setLine] = useState<number | null>(itemId)
  const [quantity, setQuantity] = useState(1)
  const [reason, setReason] = useState('')
  const [step, setStep] = useState<'item' | 'choose' | 'summary' | 'done'>('item')

  const [data, setData] = useState<ExchangeSuggestions | null>(null)
  const [others, setOthers] = useState<ExchangeCard[]>([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<number | null>(null)
  const [page, setPage] = useState(1)
  const [loadedKey, setLoadedKey] = useState('')
  const [picking, setPicking] = useState(false)
  const [refresh, setRefresh] = useState(0)

  const [quote, setQuote] = useState<ExchangeQuote | null>(null)
  const [description, setDescription] = useState('')
  const [photos, setPhotos] = useState<File[]>([])
  const [unused, setUnused] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [sending, setSending] = useState(false)
  const [created, setCreated] = useState<BuyerComplaint | null>(null)

  const top = useRef<HTMLDivElement>(null)
  const go = (next: typeof step) => { setStep(next); setTimeout(() => top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 30) }

  useEffect(() => {
    let stale = false
    api.exchange.items(orderId)
      .then(r => {
        if (stale) return
        setInfo(r.data)
        setLoadError('')
        const eligible = r.data.items.filter(i => i.eligible)
        setLine(current => current ?? (eligible.length === 1 ? eligible[0].order_item_id : null))
      })
      .catch((e: ApiError) => { if (!stale) setLoadError(e.response?.data?.message ?? t('loadFailed')) })
    return () => { stale = true }
  }, [api, orderId, locale, t, refresh])

  const item = info?.items.find(i => i.order_item_id === line) ?? null
  const choice = { order_id: orderId, order_item_id: line ?? 0, quantity, complaint_type: reason }

  // Replacements: reloaded on every filter; the search waits for a pause in typing
  const requestKey = JSON.stringify([line, quantity, reason, search.trim(), category, page, locale, refresh])
  const loading = picking || (step === 'choose' && loadedKey !== requestKey)
  useEffect(() => {
    if (step !== 'choose' || !line) return
    let stale = false
    const timer = setTimeout(() => {
      api.exchange.suggestions({ ...choice, search: search.trim(), category_id: category, page })
        .then(r => {
          if (stale) return
          setData(r.data)
          setOthers(prev => (page === 1 ? r.data.others.data : [...prev, ...r.data.others.data]))
        })
        .catch((e: ApiError) => { if (!stale) setError(e.response?.data?.message ?? t('loadFailed')) })
        .finally(() => { if (!stale) setLoadedKey(requestKey) })
    }, search ? 350 : 0)
    return () => { stale = true; clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, requestKey, api, orderId])

  const startChoosing = () => {
    setError(''); setData(null); setOthers([]); setPage(1); setSearch(''); setCategory(null); setLoadedKey('')
    go('choose')
  }

  const pick = async (card: ExchangeCard, option: ExchangeOption) => {
    setError(''); setPicking(true)
    try {
      const r = await api.exchange.quote({ order_id: orderId, order_item_id: line!, quantity, complaint_type: reason, new_product_id: card.product_id, new_variant_id: option.variant_id })
      setQuote(r.data)
      go('summary')
    } catch (e) {
      setError((e as ApiError).response?.data?.message ?? t('loadFailed'))
      setPage(1); setRefresh(n => n + 1)
    } finally {
      setPicking(false)
    }
  }

  const check = () => {
    const e: Record<string, string> = {}
    if (description.trim().length < MIN_CHARS) e.description = t('errors.description', { count: MIN_CHARS })
    if (photos.length < (info?.min_photos ?? 1)) e.photos = t('errors.photos', { count: info?.min_photos ?? 1 })
    if (!unused) e.unused = t('errors.unused')
    setErrors(e)
    if (Object.keys(e).length === 0) setConfirming(true)
    else setTimeout(() => document.querySelector('[data-ex-error="true"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 40)
  }

  const submit = async () => {
    if (!quote) return
    setSending(true); setError('')
    try {
      const r = await api.exchange.submit({
        ...choice, new_product_id: quote.new.product_id, new_variant_id: quote.new.variant_id,
        expected_total: quote.total_to_pay, description: description.trim(), item_unused_confirmed: unused, images: photos,
      })
      setCreated(r.data); setConfirming(false); go('done'); onSubmitted?.(r.data)
    } catch (e) {
      const res = (e as ApiError).response?.data
      setConfirming(false)
      setError(res?.message ?? Object.values(res?.errors ?? {})[0]?.[0] ?? t('errors.submit'))
      // Stock or price moved meanwhile: back to a fresh list
      if (res?.code && ['price_changed', 'out_of_stock', 'unavailable'].includes(res.code)) {
        setQuote(null); setData(null); setOthers([]); setPage(1); setRefresh(n => n + 1); go('choose')
      }
    } finally {
      setSending(false)
    }
  }

  // ── UI ──────────────────────────────────────────────────────────────────
  const card: React.CSSProperties = { background: '#fff', border: '1px solid #e5e7eb', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }
  const title: React.CSSProperties = { margin: 0, fontSize: 14, fontWeight: 900, color: '#0f172a' }
  const primary = (disabled = false): React.CSSProperties => ({ minHeight: 48, padding: '12px 18px', borderRadius: 12, border: 'none', background: disabled ? '#e5e7eb' : RED, color: disabled ? '#475569' : '#fff', fontSize: 14, fontWeight: 900, fontFamily: 'inherit', cursor: disabled ? 'not-allowed' : 'pointer' })
  const ghost: React.CSSProperties = { minHeight: 44, padding: '10px 16px', borderRadius: 11, border: '1.5px solid #cbd5e1', background: '#fff', color: '#334155', fontSize: 13, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer' }
  const input: React.CSSProperties = { width: '100%', boxSizing: 'border-box', minHeight: 44, padding: '10px 12px', borderRadius: 10, border: '1.5px solid #cbd5e1', background: '#f8fafc', fontSize: 14, fontFamily: 'inherit', color: '#0f172a' }
  const err = (k: string) => errors[k] ? <span role="alert" style={{ fontSize: 12, color: RED, fontWeight: 700 }}>{errors[k]}</span> : null
  const skeleton = (
    <div role="status" aria-label={t('loading')} className="ex-grid">
      {[0, 1, 2, 3].map(i => <div key={i} className="ex-skeleton" style={{ height: 250, borderRadius: 14 }} />)}
    </div>
  )

  if (loadError) return <p role="alert" style={{ ...card, color: RED, fontWeight: 700, fontSize: 13 }}>{loadError}</p>
  if (!info) return <div style={{ ...card, flexDirection: 'row', alignItems: 'center', fontSize: 13, color: '#64748b' }}><BrandLoader variant="inline" size={16} /> {t('loading')}</div>
  if (!info.enabled) return <p style={{ ...card, fontSize: 13, color: '#475569' }}>{t('disabled')}</p>

  return (
    <div ref={top} style={{ display: 'flex', flexDirection: 'column', gap: 12, scrollMarginTop: 90 }}>
      <style>{`
        .ex-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; list-style: none; margin: 0; padding: 0 }
        @media (min-width: 640px) { .ex-grid { grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)) } }
        .ex-skeleton { background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%); background-size: 200% 100%; animation: ex-shine 1.2s infinite }
        @keyframes ex-shine { to { background-position: -200% 0 } }
        .ex-flow button:focus-visible, .ex-flow select:focus-visible, .ex-flow input:focus-visible, .ex-flow textarea:focus-visible { outline: 3px solid #0f172a; outline-offset: 2px }
      `}</style>
      <div className="ex-flow" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {error && <div role="alert" style={{ padding: '11px 14px', background: 'rgba(219,20,46,0.06)', border: '1.5px solid rgba(219,20,46,0.25)', borderRadius: 10, color: RED, fontSize: 13, fontWeight: 700 }}>{error}</div>}

        {step === 'item' && (
          <>
            <section style={card}>
              <p style={title}>{t('whichItem')}</p>
              {info.items.map(i => (
                <label key={i.order_item_id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: 10, minHeight: 64, borderRadius: 12, border: `2px solid ${line === i.order_item_id ? RED : '#e5e7eb'}`, opacity: i.eligible ? 1 : 0.65, cursor: i.eligible ? 'pointer' : 'not-allowed' }}>
                  <input type="radio" name={`ex-item-${orderId}`} checked={line === i.order_item_id} disabled={!i.eligible} onChange={() => { setLine(i.order_item_id); setQuantity(1) }} />
                  <ExchangeThumb src={i.image_url} alt={i.name} />
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 13, fontWeight: 800, color: '#0f172a' }}>{i.name}{i.variant ? ` · ${i.variant}` : ''}</span>
                    <span style={{ display: 'block', fontSize: 12, color: '#475569' }}>{t('paid', { price: money(i.paid_unit_price) })} × {i.quantity}</span>
                    {!i.eligible && <span style={{ display: 'block', fontSize: 12, color: '#b45309', fontWeight: 700 }}>{i.reason}</span>}
                    {i.exchange && <a href={`/complaints?id=${i.exchange.complaint_id}`} style={{ fontSize: 12, color: RED, fontWeight: 800 }}>{t(`marker.${i.exchange.exchanged ? 'exchanged' : 'pending'}`, { ref: i.exchange.reference })}</a>}
                  </span>
                </label>
              ))}
              {item && item.max_quantity > 1 && (
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 13, fontWeight: 800, color: '#0f172a' }}>
                  {t('quantity')}
                  <select value={quantity} onChange={e => setQuantity(Number(e.target.value))} style={{ ...input, width: 100 }}>
                    {Array.from({ length: item.max_quantity }, (_, n) => n + 1).map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              )}
            </section>
            <section style={card}>
              <p style={title}>{t('why')}</p>
              {([['seller_fault', info.reasons.seller_fault], ['client', info.reasons.client]] as const).map(([group, list]) => (
                <fieldset key={group} style={{ border: 0, margin: 0, padding: 0 }}>
                  <legend style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>{t(`group.${group}`)}</legend>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
                    {list.map(r => (
                      <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)}
                        style={{ minHeight: 48, padding: '8px 10px', borderRadius: 11, fontFamily: 'inherit', fontSize: 12.5, fontWeight: 800, textAlign: 'start', cursor: 'pointer', border: `1.5px solid ${reason === r ? RED : '#e5e7eb'}`, background: reason === r ? 'rgba(219,20,46,0.07)' : '#f8fafc', color: reason === r ? RED : '#334155' }}>
                        {t(`reasons.${r}`)}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ))}
            </section>
            <button type="button" disabled={!item?.eligible || !reason} onClick={startChoosing} style={primary(!item?.eligible || !reason)}>{t('seeReplacements')}</button>
          </>
        )}

        {step === 'choose' && (
          <>
            <button type="button" onClick={() => { setError(''); go('item') }} style={{ ...ghost, alignSelf: 'flex-start' }}><span className="rtl-flip" aria-hidden>←</span> {t('back')}</button>
            {!data ? skeleton : (
              <>
                <section style={card}>
                  <ExchangeLine title={t('oldItem')} image={data.item.image_url} name={`${data.item.name}${data.item.variant ? ` · ${data.item.variant}` : ''}`} detail={`${t('paid', { price: money(data.item.paid_unit_price) })} × ${data.item.quantity}`} />
                  <p style={{ margin: 0, fontSize: 12.5, color: '#475569' }}>{data.fee_waived ? t('feeWaivedHint') : t('feeHint', { fee: money(data.exchange_fee) })}</p>
                </section>

                {data.empty_reason ? (
                  <section style={{ ...card, textAlign: 'center', alignItems: 'center' }}>
                    <span aria-hidden style={{ fontSize: 34 }}>🔍</span>
                    <p style={title}>{t('empty.title')}</p>
                    <p style={{ margin: 0, fontSize: 13, color: '#475569', lineHeight: 1.6 }}>{t(`empty.${data.empty_reason}`)}</p>
                    {onRefund && data.refund_possible && <button type="button" onClick={onRefund} style={primary()}>{t('empty.refund')}</button>}
                    <p style={{ margin: 0, fontSize: 12.5, color: '#475569' }}>{t('empty.contact')}</p>
                  </section>
                ) : (
                  <>
                    {data.same_product.length > 0 && (
                      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <h3 style={title}>{t('sameProductTitle')}</h3>
                        <ul className="ex-grid">{data.same_product.map(c => <SuggestionCard key={c.product_id} card={c} busy={loading} onChoose={pick} />)}</ul>
                      </section>
                    )}
                    <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <h3 style={title}>{t('othersTitle')}</h3>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <input type="search" value={search} aria-label={t('search')} placeholder={t('search')} onChange={e => { setSearch(e.target.value); setPage(1) }} style={{ ...input, flex: '1 1 160px', width: 'auto' }} />
                        {data.categories.length > 1 && (
                          <select value={category ?? ''} aria-label={t('category')} onChange={e => { setCategory(e.target.value ? Number(e.target.value) : null); setPage(1) }} style={{ ...input, flex: '1 1 140px', width: 'auto' }}>
                            <option value="">{t('allCategories')}</option>
                            {data.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                        )}
                      </div>
                      {loading && page === 1 ? skeleton : others.length === 0
                        ? <p style={{ ...card, margin: 0, fontSize: 13, color: '#475569' }}>{search || category ? t('noMatch') : t('noOthers')}</p>
                        : <ul className="ex-grid">{others.map(c => <SuggestionCard key={c.product_id} card={c} busy={loading} onChoose={pick} />)}</ul>}
                      {data.others.has_more && <button type="button" disabled={loading} onClick={() => setPage(p => p + 1)} style={ghost}>{loading ? t('loading') : t('loadMore')}</button>}
                    </section>
                  </>
                )}
              </>
            )}
          </>
        )}

        {step === 'summary' && quote && (
          <>
            <button type="button" onClick={() => go('choose')} style={{ ...ghost, alignSelf: 'flex-start' }}><span className="rtl-flip" aria-hidden>←</span> {t('changeChoice')}</button>
            <section style={card}>
              <p style={title}>{t('summary')}</p>
              <ExchangeLine title={t('oldItem')} image={quote.old.image_url} name={`${quote.old.name}${quote.old.variant ? ` · ${quote.old.variant}` : ''}`} detail={`${money(quote.old.unit_price)} × ${quote.quantity}`} />
              <ExchangeLine title={t('newItem')} image={quote.new.image_url} name={`${quote.new.name}${quote.new.variant ? ` · ${quote.new.variant}` : ''}`} detail={`${money(quote.new.unit_price)} × ${quote.quantity}`} />
              {quote.new.preparation_days ? <p style={{ margin: 0, fontSize: 12, color: '#6d28d9', fontWeight: 700 }}>{t('madeToOrder', { days: quote.new.preparation_days })}</p> : null}
              <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: '1fr auto', rowGap: 6, fontSize: 13.5, color: '#334155', borderTop: '1px dashed #cbd5e1', paddingTop: 10 }}>
                <dt>{t('difference')}</dt><dd style={{ margin: 0, fontWeight: 800 }}>{money(quote.price_difference)}</dd>
                <dt>{t('fee')}</dt><dd style={{ margin: 0, fontWeight: 800 }}>{money(quote.exchange_fee)}</dd>
                <dt style={{ fontWeight: 900, color: '#0f172a' }}>{t('totalOnDelivery')}</dt>
                <dd style={{ margin: 0, fontWeight: 900, color: RED, fontSize: 17 }}>{money(quote.total_to_pay)}</dd>
              </dl>
            </section>
            <section style={card}>
              <p style={title}>{t('how.title')}</p>
              <ol style={{ margin: 0, paddingInlineStart: 20, listStyle: 'decimal', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: '#334155', lineHeight: 1.55 }}>
                <li>{t('how.confirm')}</li><li>{t('how.deliver')}</li><li>{t('how.pay')}</li>
              </ol>
            </section>
            <section style={card} data-ex-error={errors.description || errors.photos ? 'true' : undefined}>
              <label style={{ ...title, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {t('describe')}
                <textarea rows={4} maxLength={2000} value={description} placeholder={t('describePlaceholder')} onChange={e => setDescription(e.target.value)} style={{ ...input, resize: 'vertical', fontWeight: 400, lineHeight: 1.6 }} />
              </label>
              {err('description')}
              <p style={title}>{t('photos')}</p>
              <ProofPhotosInput files={photos} min={info.min_photos > 1 ? info.min_photos : undefined} max={info.max_photos} onChange={setPhotos} onError={m => setErrors(p => (m ? { ...p, photos: m } : p))} error={errors.photos} />
              <label data-ex-error={errors.unused ? 'true' : undefined} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', minHeight: 44, fontSize: 13, fontWeight: 700, color: '#0f172a', cursor: 'pointer' }}>
                <input type="checkbox" required checked={unused} onChange={e => setUnused(e.target.checked)} style={{ width: 20, height: 20, flexShrink: 0, accentColor: GREEN }} />
                {t('unused')}
              </label>
              {err('unused')}
            </section>
            <div style={{ position: 'sticky', bottom: 0, zIndex: 10003, background: '#fff', borderTop: '1px solid #e5e7eb', padding: '10px 0 calc(10px + env(safe-area-inset-bottom))', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 800, color: '#0f172a' }}>{t('totalBar')} <span style={{ color: RED, fontSize: 17, fontWeight: 900 }}>{money(quote.total_to_pay)}</span></p>
              <button type="button" onClick={check} style={{ ...primary(), flex: '1 1 160px' }}>{t('confirm')}</button>
            </div>
          </>
        )}

        {confirming && quote && (
          <div role="dialog" aria-modal="true" aria-labelledby="ex-confirm-title" style={{ position: 'fixed', inset: 0, zIndex: 10004, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
            <div style={{ ...card, width: '100%', maxWidth: 380 }}>
              <p id="ex-confirm-title" style={{ ...title, fontSize: 16 }}>{t('confirmTitle')}</p>
              <p style={{ margin: 0, fontSize: 13.5, color: '#334155', lineHeight: 1.6 }}>{t('confirmBody', { item: `${quote.new.name}${quote.new.variant ? ` · ${quote.new.variant}` : ''}`, total: money(quote.total_to_pay) })}</p>
              <button type="button" autoFocus onClick={submit} disabled={sending} style={primary(sending)}>{sending ? t('sending') : t('confirmYes')}</button>
              <button type="button" onClick={() => setConfirming(false)} disabled={sending} style={ghost}>{t('confirmNo')}</button>
            </div>
          </div>
        )}

        {step === 'done' && created && (
          <section role="status" style={{ ...card, gap: 14 }}>
            <p style={{ margin: 0, fontSize: 17, fontWeight: 900, color: GREEN }}>✓ {t('done.title')}</p>
            <p style={{ margin: 0, fontSize: 13, color: '#334155', lineHeight: 1.6 }}>{t('done.body', { ref: created.reference ?? '' })}</p>
            {created.exchange && <ExchangeProgress exchange={created.exchange} />}
          </section>
        )}
      </div>
    </div>
  )
}
