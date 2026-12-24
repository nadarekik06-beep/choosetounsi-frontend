'use client'

/**
 * "Offre quantité": the same product, several pieces. Three steps with the pack
 * wizard's chrome: product, offer, preview. No name, text or image to write.
 * Every amount shown comes from the server preview (nothing is computed here).
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useFormat } from '@/lib/i18n/useFormat'
import { holdLocaleRemount } from '@/lib/i18n/localeRemount'
import { packsApi, offersApi, type OfferInput, type OfferPreviewRow, type OfferRow } from '@/lib/sellerApi'
import WizardShell, { type WizardStep } from '@/app/seller/components/wizard/WizardShell'
import ProductPickStep, { toWizProduct, type WizProduct } from '@/app/seller/components/wizard/ProductPickStep'
import { Field, SectionLabel, Thumb, Notice, BRAND } from '@/app/seller/components/wizard/fields'
import OfferCards from '@/components/offers/OfferCards'
import { DEFAULT_PARCEL_SIZE } from '@/lib/parcelSize'

type Preset = OfferInput['preset']
const PRESETS: Preset[] = ['second_discount', 'third_free', 'quantity_price']
const SIZES = ['S', 'L', 'XL']
const PRICE_FORMAT = /^\d+(\.\d{1,3})?$/

/** ISO instant → "YYYY-MM-DDTHH:mm" in Tunis, for datetime-local */
const tunisLocal = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Tunis', dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso)).replace(' ', 'T') : ''

const firstError = (err: any): string =>
  Object.values<string[]>(err?.response?.data?.errors ?? {})[0]?.[0] ?? err?.message ?? ''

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
  const { price: money, currency } = useFormat()
  const fmt = (n: number) => money(n, { minimumFractionDigits: 3, maximumFractionDigits: 3 })
  useEffect(() => holdLocaleRemount(), [])

  const startProduct = offer?.product?.id ?? productId ?? null
  const [stepIdx, setStepIdx] = useState(startProduct ? 1 : 0)
  const [maxStep, setMaxStep] = useState(offer ? 2 : startProduct ? 1 : 0)
  const bodyRef = useRef<HTMLDivElement>(null)
  const goTo = (i: number) => { setStepIdx(i); setMaxStep(m => Math.max(m, i)) }

  const [products, setProducts] = useState<WizProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [chosen, setChosen] = useState<number | null>(startProduct)
  useEffect(() => {
    packsApi.getAllSellerProducts()
      .then(res => setProducts((res.data ?? []).map(toWizProduct)))
      .catch(() => setProducts([]))
      .finally(() => setLoading(false))
  }, [])
  const product = products.find(p => p.id === chosen) ?? null

  const tierOf = (q: number) => offer?.tiers.find(x => x.quantity === q)
  const [preset, setPreset] = useState<Preset>(offer?.preset ?? 'second_discount')
  const [percent, setPercent] = useState(offer?.preset === 'second_discount' ? String(offer.tiers[0]?.value ?? 50) : '50')
  const [totals, setTotals] = useState<Record<number, string>>(() => Object.fromEntries(
    [2, 3, 4].map(q => [q, offer?.preset === 'quantity_price' && tierOf(q) ? String(tierOf(q)!.value) : ''])))
  const [sizes, setSizes] = useState<Record<number, string>>(() => Object.fromEntries(
    [2, 3, 4].map(q => [q, tierOf(q)?.parcel_size ?? ''])))
  const [startsAt, setStartsAt] = useState(tunisLocal(offer?.starts_at))
  const [endsAt, setEndsAt] = useState(tunisLocal(offer?.ends_at))
  const [isActive, setIsActive] = useState(offer?.is_active ?? true)

  const quantities = preset === 'second_discount' ? [2] : preset === 'third_free' ? [3]
    : [2, 3, 4].filter(q => totals[q]?.trim())
  const valuesOk = preset === 'second_discount' ? Number(percent) > 0 && Number(percent) <= 99
    : preset === 'third_free' ? true
    : quantities.length > 0 && quantities.every(q => PRICE_FORMAT.test(totals[q].trim()))

  const input: OfferInput | null = useMemo(() => !chosen || !valuesOk ? null : {
    product_id: chosen,
    preset,
    ...(preset === 'second_discount' ? { percent: Number(percent) } : {}),
    tiers: quantities.map(q => ({
      quantity: q,
      ...(preset === 'quantity_price' ? { value: totals[q].trim() } : {}),
      ...(sizes[q] ? { parcel_size: sizes[q] } : {}),
    })),
    starts_at: startsAt || null,
    ends_at: endsAt || null,
    is_active: isActive,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, valuesOk, preset, percent, totals, sizes, startsAt, endsAt, isActive])

  // ── Live preview: what buyers pay and what the seller receives ──────────────
  const [rows, setRows] = useState<OfferPreviewRow[] | null>(null)
  const [previewError, setPreviewError] = useState('')
  const previewKey = input ? JSON.stringify([input.product_id, input.preset, input.percent, input.tiers]) : ''
  useEffect(() => {
    setRows(null); setPreviewError('')
    if (!input) return
    let stale = false
    const timer = setTimeout(() => {
      offersApi.preview(input)
        .then(res => { if (!stale) setRows(res.data) })
        .catch(err => { if (!stale) setPreviewError(firstError(err)) })
    }, 350)
    return () => { stale = true; clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey])

  const [picked, setPicked] = useState(1)
  const [saving, setSaving] = useState(false)
  const [apiError, setApiError] = useState('')
  const publish = async () => {
    if (!input) return
    setSaving(true); setApiError('')
    try {
      await (offer ? offersApi.update(offer.id, input) : offersApi.create(input))
      onSaved(offer ? t('saved') : t('published'))
    } catch (err) {
      setApiError(firstError(err))
      setSaving(false)
    }
  }

  const visible = (rows ?? []).filter(r => !r.hidden)
  const productOk = !!chosen
  const offerOk = !!input && !!rows && !previewError && visible.length > 1
  const steps: WizardStep[] = [{ key: 'product', label: t('steps.product') }, { key: 'offer', label: t('steps.offer') }, { key: 'preview', label: t('steps.preview') }]
  const canNext = stepIdx === 0 ? productOk : offerOk
  const nextHint = stepIdx === 0 ? t('pickProduct') : previewError || (rows && visible.length < 2 ? t('nothingCheaper') : t('fillOffer'))

  const productSize = product?.parcel_size || DEFAULT_PARCEL_SIZE
  const bigger = SIZES.slice(SIZES.indexOf(productSize) + 1)

  /** "Les N pièces tiennent dans le même colis ?" */
  const parcelQuestion = (q: number) => bigger.length === 0 ? null : (
    <div key={q} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#0f172a' }}>{t('sameParcel', { count: q })}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {['', ...bigger].map(size => {
          const on = (sizes[q] ?? '') === size
          return (
            <button key={size || 'same'} type="button" className="of-pick" aria-pressed={on} onClick={() => setSizes(s => ({ ...s, [q]: size }))}
              style={{ minHeight: 44, padding: '0 16px', borderRadius: 12, border: `1.5px solid ${on ? BRAND : '#e5e7eb'}`, background: on ? 'rgba(219,20,46,0.06)' : '#fff', color: on ? BRAND : '#475569', fontWeight: 800, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>
              {size ? t('noSize', { size }) : t('yes')}
            </button>
          )
        })}
      </div>
    </div>
  )

  const amounts = (
    <div aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {previewError && <Notice tone="error">{previewError}</Notice>}
      {(rows ?? []).filter(r => r.quantity > 1).map(r => (
        <div key={r.quantity} style={{ border: '1px solid #e5e7eb', borderRadius: 12, padding: '10px 12px', fontSize: 13, color: '#475569', display: 'flex', flexDirection: 'column', gap: 4, opacity: r.hidden ? 0.7 : 1 }}>
          <strong style={{ color: '#0f172a', fontSize: 14 }}>{t('pieces', { count: r.quantity })}</strong>
          <Line label={t('clientPays')} value={fmt(r.total)} />
          <Line label={t('afterDiscount')} value={fmt(r.products_total)} />
          <Line label={t('commission')} value={`−${fmt(r.commission)}`} />
          <Line label={t('youReceive')} value={fmt(r.you_receive)} strong />
          {r.hidden && <span style={{ fontSize: 12, fontWeight: 700, color: '#92400e' }}>{t('hiddenTier')}</span>}
        </div>
      ))}
    </div>
  )

  return (
    <WizardShell
      titleId="offer-wizard" title={offer ? t('editTitle') : t('createTitle')} subtitle={t('choiceOfferHint')}
      steps={steps} stepIdx={stepIdx} maxStep={maxStep} onStep={goTo} onClose={onClose} apiError={apiError}
      canNext={canNext} nextHint={nextHint} onBack={() => goTo(stepIdx - 1)}
      onNext={() => (stepIdx < 2 ? goTo(stepIdx + 1) : publish())}
      nextLabel={stepIdx < 2 ? t('next') : offer ? t('save') : t('publish')} saving={saving} bodyRef={bodyRef}>
      {/* The dashboard turns every hovered button green: a tapped choice must stay readable */}
      <style>{`.of-pick:hover, .wz [role="radio"]:hover { background-color: #fef2f2 !important; color: #0f172a !important; border-color: #db142e !important }`}</style>
      {stepIdx === 0 && (
        <ProductPickStep
          products={products} loading={loading} selectedIds={chosen ? [chosen] : []} selectedCount={chosen ? 1 : 0}
          onToggle={(p, on) => setChosen(on ? p.id : null)}
          rowNote={p => (taken.includes(p.id) && p.id !== offer?.product?.id
            ? <span style={{ fontSize: 11.5, fontWeight: 700, color: '#92400e' }}>{t('hasOffer')}</span> : null)} />
      )}

      {stepIdx === 1 && (
        <>
          {product && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Thumb src={product.primary_image_url} />
              <span style={{ minWidth: 0, fontSize: 13.5, fontWeight: 800, color: '#0f172a' }}>{product.name}<br /><span style={{ fontWeight: 700, color: '#64748b' }}>{fmt(product.price)}</span></span>
            </div>
          )}
          <SectionLabel>{t('choosePreset')}</SectionLabel>
          <div role="radiogroup" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {PRESETS.map(p => (
              <button key={p} type="button" className="of-pick" role="radio" aria-checked={preset === p} onClick={() => setPreset(p)}
                style={{ minHeight: 56, textAlign: 'start', padding: '10px 14px', borderRadius: 14, border: `1.5px solid ${preset === p ? BRAND : '#e5e7eb'}`, background: preset === p ? 'rgba(219,20,46,0.05)' : '#fff', cursor: 'pointer', fontFamily: 'inherit' }}>
                <span style={{ display: 'block', fontSize: 14, fontWeight: 900, color: '#0f172a' }}>{t(`presets.${p}.title`)}</span>
                <span style={{ display: 'block', fontSize: 12, color: '#64748b' }}>{t(`presets.${p}.hint`)}</span>
              </button>
            ))}
          </div>

          {preset === 'second_discount' && (
            <Field label={t('percent')} htmlFor="of-percent">
              <input id="of-percent" className="wz-input" inputMode="numeric" value={percent}
                onChange={e => setPercent(e.target.value.replace(/[^\d]/g, '').slice(0, 2))} />
            </Field>
          )}
          {preset === 'quantity_price' && [2, 3, 4].map(q => (
            <Field key={q} label={t('totalFor', { count: q, currency })} htmlFor={`of-t${q}`} hint={q > 2 ? t('optional') : undefined}>
              <input id={`of-t${q}`} className="wz-input" inputMode="decimal" value={totals[q]}
                onChange={e => setTotals(v => ({ ...v, [q]: e.target.value.replace(',', '.') }))} />
            </Field>
          ))}

          {quantities.map(parcelQuestion)}

          <details>
            <summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer', fontSize: 13, fontWeight: 800, color: '#475569' }}>{t('dates')}</summary>
            <div className="wz-two">
              <Field label={t('startsAt')} htmlFor="of-start">
                <input id="of-start" type="datetime-local" className="wz-input" value={startsAt} onChange={e => setStartsAt(e.target.value)} />
              </Field>
              <Field label={t('endsAt')} htmlFor="of-end">
                <input id="of-end" type="datetime-local" className="wz-input" value={endsAt} onChange={e => setEndsAt(e.target.value)} />
              </Field>
            </div>
          </details>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 14, fontWeight: 800, color: '#0f172a', cursor: 'pointer' }}>
            <input type="checkbox" checked={isActive} onChange={e => setIsActive(e.target.checked)} style={{ width: 22, height: 22, accentColor: BRAND }} />
            {t('activeLabel')}
          </label>
          {amounts}
        </>
      )}

      {stepIdx === 2 && rows && (
        <>
          <SectionLabel>{t('buyersSee')}</SectionLabel>
          <p style={{ margin: 0, fontSize: 15, fontWeight: 900, color: '#0f172a' }}>{t('blockTitle')}</p>
          <OfferCards cards={visible} selected={picked} onSelect={setPicked} />
          <SectionLabel>{t('yourSide')}</SectionLabel>
          {amounts}
        </>
      )}
    </WizardShell>
  )
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <span style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontWeight: strong ? 900 : 600, color: strong ? '#198f41' : undefined }}>
      <span>{label}</span><span style={{ whiteSpace: 'nowrap' }}>{value}</span>
    </span>
  )
}
