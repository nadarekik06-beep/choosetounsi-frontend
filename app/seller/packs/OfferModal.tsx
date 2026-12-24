'use client'

/**
 * "Offre quantité" on one short screen: the product, the total price typed for
 * 2 to 7 pieces, the parcel question, Publier. Every amount shown comes from
 * the server (nothing is computed here), including the shortcut prices.
 */

import { useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { useFormat } from '@/lib/i18n/useFormat'
import { holdLocaleRemount } from '@/lib/i18n/localeRemount'
import { packsApi, offersApi, type OfferFormData, type OfferInput, type OfferPreviewRow, type OfferRow } from '@/lib/sellerApi'
import WizardShell from '@/app/seller/components/wizard/WizardShell'
import { toWizProduct, type WizProduct } from '@/app/seller/components/wizard/ProductPickStep'
import { Thumb, Notice, BRAND, inputStyle } from '@/app/seller/components/wizard/fields'

/** ISO instant → "YYYY-MM-DDTHH:mm" in Tunis, for datetime-local */
const tunisLocal = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Tunis', dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso)).replace(' ', 'T') : ''

/** Digits and one decimal separator (comma or point), 3 decimals at most. */
const typed = (v: string) => v.replace(/[^\d.,]/g, '').match(/^\d*([.,]\d{0,3})?/)?.[0] ?? ''
const sent = (v: string) => v.trim().replace(',', '.').replace(/\.$/, '')
/** "52.500" from the server → "52,5" in a field */
const shown = (v: string | undefined, locale: string) => {
  const s = (v ?? '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
  return locale === 'en' ? s : s.replace('.', ',')
}

/** Quantities an offer can cover; 2 and 3 are always on screen. */
const QUANTITIES = [2, 3, 4, 5, 6, 7]

type Errors = Record<string, string>
const errorsOf = (err: any): Errors => {
  const list = Object.entries<string[]>(err?.response?.data?.errors ?? {})
  return list.length ? Object.fromEntries(list.map(([k, v]) => [k, v[0]])) : { form: err?.message ?? '' }
}

export default function OfferModal({ offer, productId, taken, onClose, onSaved }: {
  offer: OfferRow | null
  /** Opened from a product ("Créer une offre") */
  productId?: number | null
  /** Products that already have an offer */
  taken: number[]
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const t = useTranslations('seller.offers')
  const locale = useLocale()
  const { price } = useFormat()
  const money = (n: number | string) => price(Number(n), { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 3, maximumFractionDigits: 3 })
  useEffect(() => holdLocaleRemount(), [])

  // ── Product ────────────────────────────────────────────────────────────────
  const [products, setProducts] = useState<WizProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [chosen, setChosen] = useState<number | null>(offer?.product?.id ?? productId ?? null)
  useEffect(() => {
    packsApi.getAllSellerProducts()
      .then(res => setProducts((res.data ?? []).map(toWizProduct)))
      .catch(() => setProducts([]))
      .finally(() => setLoading(false))
  }, [])
  const product = products.find(p => p.id === chosen) ?? null

  // ── What the server says about this product ────────────────────────────────
  const [data, setData] = useState<OfferFormData | null>(null)
  const [totals, setTotals] = useState<Record<number, string>>({})
  // Lines added under 2 and 3 (an existing offer's lines are there already)
  const [added, setAdded] = useState<number[]>(() => (offer?.tiers ?? []).map(x => x.quantity).filter(q => q > 3))
  const [percent, setPercent] = useState(offer?.preset === 'second_discount' ? String(offer.tiers[0]?.value ?? '') : '')
  // null = not answered: "yes" is assumed for 2 and 3 pieces only
  const [parcelAnswer, setParcelAnswer] = useState<boolean | null>(
    offer?.tiers.some(x => x.parcel_size) ? false : offer?.tiers.some(x => x.quantity > 3) ? true : null)
  const [sizes, setSizes] = useState<Record<number, string>>(() => Object.fromEntries(
    (offer?.tiers ?? []).map(x => [x.quantity, x.parcel_size ?? ''])))
  const [startsAt, setStartsAt] = useState(tunisLocal(offer?.starts_at))
  const [endsAt, setEndsAt] = useState(tunisLocal(offer?.ends_at))
  const [dated, setDated] = useState(!!(offer?.starts_at || offer?.ends_at))
  const [loadError, setLoadError] = useState('')
  useEffect(() => {
    setData(null); setLoadError('')
    if (!chosen) return
    let stale = false
    offersApi.form({ product_id: chosen, ...(offer ? { offer_id: offer.id } : {}) })
      .then(res => {
        if (stale) return
        setData(res.data)
        setTotals(Object.fromEntries(QUANTITIES.map(q => [q, shown(res.data.current[q], locale)])))
      })
      .catch(err => { if (!stale) setLoadError(Object.values(errorsOf(err))[0]) })
    return () => { stale = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen])

  // ── What will be saved ─────────────────────────────────────────────────────
  // An old percentage offer stays one until a price is really changed
  const untouched = !!offer && offer.preset !== 'quantity_price' && !!data
    && QUANTITIES.every(q => sent(totals[q] ?? '') === sent(shown(data.current[q], locale)))
  let shape: Pick<OfferInput, 'preset' | 'percent'> & { quantities: number[] } | null = null
  if (data?.prices_differ) {
    if (percent) shape = { preset: 'second_discount', percent: Number(percent), quantities: [2] }
    else if (offer?.preset === 'third_free') shape = { preset: 'third_free', quantities: [3] }
  } else if (data) {
    const filled = QUANTITIES.filter(q => sent(totals[q] ?? ''))
    if (untouched) shape = { preset: offer!.preset, ...(offer!.preset === 'second_discount' ? { percent: offer!.tiers[0].value } : {}), quantities: offer!.tiers.map(x => x.quantity) }
    else if (filled.length) shape = { preset: 'quantity_price', quantities: filled }
  }
  // From 4 pieces the parcel is often bigger: the answer must be given
  const askParcel = !!data && data.bigger_sizes.length > 0
  const sameParcel = parcelAnswer ?? ((shape?.quantities ?? []).some(q => q > 3) ? null : true)
  const input: OfferInput | null = !chosen || !shape ? null : {
    product_id: chosen,
    preset: shape.preset,
    ...(shape.percent !== undefined ? { percent: shape.percent } : {}),
    tiers: shape.quantities.map(q => ({
      quantity: q,
      ...(shape!.preset === 'quantity_price' ? { value: sent(totals[q]) } : {}),
      ...(sameParcel === false && sizes[q] ? { parcel_size: sizes[q] } : {}),
    })),
    starts_at: (dated && startsAt) || null,
    ends_at: (dated && endsAt) || null,
  }

  // ── Live result ────────────────────────────────────────────────────────────
  const [rows, setRows] = useState<OfferPreviewRow[] | null>(null)
  const [errors, setErrors] = useState<Errors>({})
  const key = input ? JSON.stringify(input) : ''
  useEffect(() => {
    setRows(null); setErrors({})
    if (!input) return
    let stale = false
    const timer = setTimeout(() => {
      offersApi.preview(input)
        .then(res => { if (!stale) setRows(res.data) })
        .catch(err => { if (!stale) setErrors(errorsOf(err)) })
    }, 350)
    return () => { stale = true; clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const [saving, setSaving] = useState(false)
  const publish = async () => {
    if (!input) return
    setSaving(true)
    try {
      await (offer ? offersApi.update(offer.id, input) : offersApi.create(input))
      onSaved(offer ? t('saved') : t('published'))
    } catch (err) {
      setErrors(errorsOf(err))
      setSaving(false)
    }
  }

  const results = (rows ?? []).filter(r => r.quantity > 1)
  const unanswered = askParcel && sameParcel === null
  const canPublish = !!input && !!rows && !unanswered && results.some(r => !r.hidden)
  const hint = !chosen ? t('pickProduct') : !input ? t('needPrice') : unanswered ? t('answerParcel') : rows && !canPublish ? t('nothingCheaper') : null
  // Errors shown under their own field; the others above the button
  const placed = [...QUANTITIES.map(q => `tiers.${q}`), 'percent', 'ends_at']
  const otherError = loadError || Object.entries(errors).find(([k]) => !placed.includes(k))?.[1] || ''

  const priceRows = [...new Set([2, 3, ...added])].sort((a, b) => a - b)
  const nextQuantity = QUANTITIES.find(q => !priceRows.includes(q))
  const removeRow = (q: number) => {
    setAdded(list => list.filter(x => x !== q))
    setTotals(v => ({ ...v, [q]: '' }))
  }
  const listed = products.filter(p => p.name.toLowerCase().includes(search.trim().toLowerCase()))

  const choice = (on: boolean): React.CSSProperties => ({
    minHeight: 48, padding: '0 20px', borderRadius: 12, border: `1.5px solid ${on ? BRAND : '#e5e7eb'}`,
    background: on ? 'rgba(219,20,46,0.06)' : '#fff', color: on ? BRAND : '#334155', fontWeight: 800, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit',
  })
  const link: React.CSSProperties = {
    alignSelf: 'flex-start', minHeight: 44, border: 'none', background: 'none', padding: 0, cursor: 'pointer',
    color: '#475569', fontSize: 13.5, fontWeight: 800, textDecoration: 'underline', fontFamily: 'inherit',
  }
  const label: React.CSSProperties = { fontSize: 16, fontWeight: 900, color: '#0f172a', whiteSpace: 'nowrap', minWidth: 86 }
  const fieldError = (k: string) => errors[k]
    ? <p role="alert" style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#b91c1c', lineHeight: 1.4 }}>{errors[k]}</p> : null

  return (
    <WizardShell
      titleId="offer-form" title={offer ? t('editTitle') : t('createTitle')} subtitle={t('choiceOfferHint')} width={520}
      steps={[{ key: 'offer', label: t('createTitle') }]} stepIdx={0} maxStep={0} onStep={() => {}} onClose={onClose}
      apiError={otherError} canNext={canPublish} nextHint={hint} onBack={onClose} onNext={publish}
      nextLabel={offer ? t('save') : t('publish')} saving={saving}>
      {/* The dashboard turns every hovered button green: a tapped choice must stay readable */}
      <style>{`.of-pick:hover { background-color: #fef2f2 !important; color: #0f172a !important; border-color: #db142e !important }`}</style>

      {/* Product */}
      {chosen ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Thumb src={product?.primary_image_url ?? offer?.product?.image_url} size={64} />
          <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
            <span dir="auto" style={{ display: 'block', fontSize: 14.5, fontWeight: 900, color: '#0f172a' }}>{product?.name ?? offer?.product?.name}</span>
            {data && <span style={{ fontSize: 14, fontWeight: 800, color: BRAND }}>{money(data.unit_price)}</span>}
          </span>
          {!offer && <button type="button" style={link} onClick={() => { setChosen(null); setPercent(''); setSizes({}); setAdded([]) }}>{t('change')}</button>}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p style={{ margin: 0, fontSize: 14, fontWeight: 900, color: '#0f172a' }}>{t('pickProduct')}</p>
          <input className="wz-input" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t('search')} aria-label={t('search')} />
          {loading && <p style={{ margin: 0, color: '#64748b' }}>…</p>}
          {listed.map(p => (
            <button key={p.id} type="button" className="of-pick" onClick={() => setChosen(p.id)}
              style={{ ...choice(false), display: 'flex', alignItems: 'center', gap: 12, padding: 8, textAlign: 'start', flexShrink: 0 }}>
              <Thumb src={p.primary_image_url} />
              <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <span dir="auto" style={{ display: 'block', color: '#0f172a' }}>{p.name}</span>
                <span style={{ color: '#64748b' }}>{money(p.price)}</span>
                {taken.includes(p.id) && <span style={{ display: 'block', fontSize: 12, color: '#92400e' }}>{t('hasOffer')}</span>}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Prices */}
      {data && !data.prices_differ && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 48 }}>
            <span style={label}>{t('pieces', { count: 1 })}</span>
            <span style={{ fontSize: 16, fontWeight: 800, color: '#64748b' }}>{money(data.unit_price)} <span style={{ fontSize: 12 }}>({t('normalPrice')})</span></span>
          </div>
          {priceRows.map(q => (
            <div key={q} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <label htmlFor={`of-t${q}`} style={label}>{t('pieces', { count: q })}</label>
                <input id={`of-t${q}`} className="wz-input" inputMode="decimal" autoComplete="off" value={totals[q] ?? ''}
                  onChange={e => setTotals(v => ({ ...v, [q]: typed(e.target.value) }))}
                  style={{ ...inputStyle(!!errors[`tiers.${q}`]), fontSize: 18, fontWeight: 800, maxWidth: 160, minHeight: 52 }} />
                <span style={{ fontSize: 14, fontWeight: 800, color: '#64748b' }}>{t('dt')}</span>
                {q > 3 && (
                  <button type="button" className="of-pick" onClick={() => removeRow(q)} aria-label={t('removeQuantity', { count: q })} title={t('removeQuantity', { count: q })}
                    style={{ ...choice(false), marginInlineStart: 'auto', width: 44, minHeight: 44, padding: 0, flexShrink: 0 }}>×</button>
                )}
              </div>
              {fieldError(`tiers.${q}`)}
            </div>
          ))}
          {nextQuantity && (
            <button type="button" className="of-pick" onClick={() => setAdded(list => [...list, nextQuantity])}
              style={{ ...choice(false), borderStyle: 'dashed', color: BRAND }}>+ {t('addQuantity')}</button>
          )}
          <p style={{ margin: 0, fontSize: 12.5, color: '#64748b', lineHeight: 1.45 }}>{t('totalHelp')}</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {([2, 3] as const).map(q => (
              <button key={q} type="button" className="of-pick" style={{ ...choice(false), minHeight: 44, fontSize: 13 }}
                onClick={() => setTotals(v => ({ ...v, [q]: shown(data.shortcuts[q], locale) }))}>
                {t(q === 2 ? 'shortcutSecond' : 'shortcutThird')}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Variants with different prices: a fixed total is not possible */}
      {data?.prices_differ && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label htmlFor="of-percent" style={{ fontSize: 15, fontWeight: 900, color: '#0f172a' }}>{t('percent')}</label>
          <input id="of-percent" className="wz-input" inputMode="numeric" value={percent}
            onChange={e => setPercent(e.target.value.replace(/\D/g, '').slice(0, 2))} style={{ fontSize: 18, fontWeight: 800, maxWidth: 160 }} />
          {fieldError('percent')}
          <p style={{ margin: 0, fontSize: 12.5, color: '#64748b', lineHeight: 1.45 }}>{t('percentHelp')}</p>
          {offer?.preset === 'third_free' && !percent && <Notice tone="info">{t('keepThird')}</Notice>}
        </div>
      )}

      {/* Parcel */}
      {data && data.bigger_sizes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p style={{ margin: 0, fontSize: 14, fontWeight: 900, color: '#0f172a' }}>{t('sameParcel')}</p>
          <div style={{ display: 'flex', gap: 8 }}>
            {[true, false].map(yes => (
              <button key={String(yes)} type="button" className="of-pick" aria-pressed={sameParcel === yes} style={choice(sameParcel === yes)}
                onClick={() => setParcelAnswer(yes)}>{t(yes ? 'yes' : 'no')}</button>
            ))}
          </div>
          {sameParcel === false && (shape?.quantities ?? []).map(q => (
            <div key={q} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={label}>{t('pieces', { count: q })}</span>
              {['', ...data.bigger_sizes].map(size => (
                <button key={size || 'same'} type="button" className="of-pick" aria-pressed={(sizes[q] ?? '') === size}
                  style={{ ...choice((sizes[q] ?? '') === size), minHeight: 44, padding: '0 14px', fontSize: 13 }}
                  onClick={() => setSizes(s => ({ ...s, [q]: size }))}>
                  {size ? t('size', { size }) : t('sameSize')}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Dates */}
      {data && (dated ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="wz-two">
            <label style={{ fontSize: 12.5, fontWeight: 800, color: '#475569' }}>{t('startsAt')}
              <input type="datetime-local" className="wz-input" value={startsAt} onChange={e => setStartsAt(e.target.value)} />
            </label>
            <label style={{ fontSize: 12.5, fontWeight: 800, color: '#475569' }}>{t('endsAt')}
              <input type="datetime-local" className="wz-input" value={endsAt} onChange={e => setEndsAt(e.target.value)} />
            </label>
          </div>
          {fieldError('ends_at')}
          <button type="button" style={link} onClick={() => { setDated(false); setStartsAt(''); setEndsAt('') }}>{t('removeDates')}</button>
        </div>
      ) : (
        <button type="button" style={link} onClick={() => setDated(true)}>{t('addDates')}</button>
      ))}

      {/* Result */}
      <div aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {results.map(r => (
          <div key={r.quantity} style={{ border: '1.5px solid rgba(25,143,65,0.35)', background: 'rgba(25,143,65,0.05)', borderRadius: 14, padding: '12px 14px', fontSize: 14.5, color: '#0f172a', lineHeight: 1.6 }}>
            {t.rich('result', { count: r.quantity, client: money(r.client_pays), you: money(r.you_receive), b: chunks => <strong style={{ whiteSpace: 'nowrap' }}>{chunks}</strong> })}
            <span style={{ display: 'block', fontSize: 12, color: '#64748b' }}>{t('deliveryIncluded')}</span>
            {r.hidden && <span style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: '#92400e' }}>{t('hiddenTier')}</span>}
          </div>
        ))}
      </div>
    </WizardShell>
  )
}
