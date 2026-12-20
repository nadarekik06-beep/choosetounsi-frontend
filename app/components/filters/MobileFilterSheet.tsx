'use client'

/**
 * Filter bottom sheet for phones/tablets (category page). Edits a DRAFT: nothing changes on the page until
 * "Show N products". N is the live count from the API for the draft (debounced 300ms, stale requests aborted).
 * Sections: gender (gendered categories), price (slider + number inputs), availability, occasion, attributes.
 */

import { useEffect, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Check } from 'lucide-react'
import BottomSheet, { afterSheetClosed } from '@/components/sheets/BottomSheet'
import { useFormat } from '@/lib/i18n/useFormat'
import { API_BASE } from '@/lib/constants'
import { OCCASIONS, DEFAULT_OCCASION, useOccasionCategories } from '@/lib/occasions'
import { sortSizeOptions } from '@/lib/sizes'
import { useFilterAttributes } from '@/lib/useFilterAttributes'
import { DEFAULT_FILTERS, appendFilterParams, hasActiveFilters, type F } from './ProductFilterSidebar'
import './mobile-filters.css'

type G = '' | 'women' | 'men'
const PRICE_MAX = 1000
const PRICE_STEP = 10
const OCCASION_FILTERS = OCCASIONS.filter(o => o.value !== DEFAULT_OCCASION)

interface Props {
  open: boolean; onClose: () => void
  f: F; setF: (v: F) => void
  gender?: { value: G; onChange: (g: G) => void }
  catSlug: string; subSlug: string; concept: string
  /** products matching the applied filters (shown until the first recount) */
  total: number
}

export default function MobileFilterSheet(props: Props) {
  // Mounted only while open: the draft always starts from what is applied
  return props.open ? <Sheet {...props} /> : null
}

function Sheet({ onClose, f, setF, gender, catSlug, subSlug, concept, total }: Props) {
  const t = useTranslations('filters')
  const tm = useTranslations('mega')
  const to = useTranslations('occasions')
  const fmt = useFormat()
  const whole = (v: number) => fmt.price(String(v), { minimumFractionDigits: 0, maximumFractionDigits: 0 })

  const [d, setD] = useState<F>(() => ({ ...f }))
  const [g, setG] = useState<G>(gender?.value ?? '')
  const upd = (p: Partial<F>) => setD(cur => ({ ...cur, ...p }))

  const { attrs, loading: attrsLoading } = useFilterAttributes(catSlug, subSlug)
  const shownAttrs = gender ? attrs.filter(a => a.slug !== 'gender') : attrs
  const occasionCategories = useOccasionCategories()
  const showOccasions = !catSlug || !!occasionCategories?.includes(catSlug)

  // Live count -------------------------------------------------------------
  const key = useMemo(() => JSON.stringify([d.pMin, d.pMax, d.inStock, d.isPack, d.occasions, d.attrs, g]), [d, g])
  const [count, setCount] = useState<{ key: string; total: number | null }>(() => ({ key, total }))
  useEffect(() => {
    const ac = new AbortController()
    const id = window.setTimeout(async () => {
      try {
        const qp = new URLSearchParams({ page: '1', per_page: '1', category_slug: catSlug })
        if (subSlug) qp.set('subcategory_slug', subSlug)
        if (concept) qp.set('concept', concept)
        if (g) qp.set('gender', g)
        appendFilterParams(qp, d)
        const r = await fetch(`${API_BASE}/products?${qp}`, { headers: { Accept: 'application/json' }, signal: ac.signal })
        if (!r.ok) throw new Error(String(r.status))
        const j = await r.json()
        setCount({ key, total: Number(j.data?.total ?? 0) })
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setCount({ key, total: null })   // unknown: still allow applying
      }
    }, 300)
    return () => { window.clearTimeout(id); ac.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` captures every draft value the request uses
  }, [key, catSlug, subSlug, concept])
  const counting = count.key !== key
  const n = count.total

  // Price ------------------------------------------------------------------
  const lo = Math.min(PRICE_MAX, Math.max(0, Number(d.pMin) || 0))
  const hi = d.pMax === '' ? PRICE_MAX : Math.min(PRICE_MAX, Math.max(0, Number(d.pMax) || 0))
  const setLo = (v: number) => upd({ pMin: v <= 0 ? '' : String(Math.min(v, hi)) })
  const setHi = (v: number) => upd({ pMax: v >= PRICE_MAX ? '' : String(Math.max(v, lo)) })

  const togA = (slug: string, id: number, single: boolean) => {
    const c = d.attrs[slug] ?? []
    const next = c.includes(id) ? c.filter(x => x !== id) : single ? [id] : [...c, id]
    upd({ attrs: { ...d.attrs, [slug]: next } })
  }
  const togO = (o: string) => upd({ occasions: d.occasions.includes(o) ? d.occasions.filter(x => x !== o) : [...d.occasions, o] })

  const dirty = hasActiveFilters(d) || !!g
  const reset = () => { setD({ ...DEFAULT_FILTERS, sort: f.sort, q: f.q }); setG('') }
  const apply = () => {
    const next: F = { ...d, q: f.q, sort: f.sort }
    const genderChanged = !!gender && g !== gender.value
    onClose()
    afterSheetClosed(() => { setF(next); if (genderChanged) gender?.onChange(g) })
  }

  const label = counting ? t('counting') : n === 0 ? t('noMatch') : n === null ? t('showResults') : t('showProducts', { count: n })

  return (
    <BottomSheet
      open onClose={onClose} title={t('title')}
      footer={<>
        <button type="button" className="mf-reset" onClick={reset} disabled={!dirty}>{t('reset')}</button>
        <button type="button" className="mf-apply" onClick={apply} disabled={!counting && n === 0} aria-busy={counting || undefined}>{label}</button>
      </>}
    >
      {gender && (
        <section className="mf-sec" aria-labelledby="mf-gender">
          <h3 id="mf-gender" className="mf-h">{t('gender')}</h3>
          <div className="mf-seg" role="group" aria-labelledby="mf-gender">
            {(['', 'women', 'men'] as G[]).map(v => (
              <button key={v || 'all'} type="button" aria-pressed={g === v} onClick={() => setG(v)}>{v ? tm(v) : t('genderAll')}</button>
            ))}
          </div>
        </section>
      )}

      <section className="mf-sec" aria-labelledby="mf-price">
        <h3 id="mf-price" className="mf-h">{t('priceRange')}</h3>
        <div className="mf-price">
          <label>{t('min')}
            <input type="number" inputMode="numeric" min={0} placeholder="0" aria-label={t('minPrice')} value={d.pMin} onChange={e => upd({ pMin: e.target.value })} />
          </label>
          <span className="mf-price-dash" aria-hidden="true">–</span>
          <label>{t('max')}
            <input type="number" inputMode="numeric" min={0} placeholder={String(PRICE_MAX)} aria-label={t('maxPrice')} value={d.pMax} onChange={e => upd({ pMax: e.target.value })} />
          </label>
        </div>
        <div className="mf-slider">
          <div className="mf-slider-track"><div className="mf-slider-fill" style={{ insetInlineStart: `${(lo / PRICE_MAX) * 100}%`, insetInlineEnd: `${100 - (hi / PRICE_MAX) * 100}%` }} /></div>
          <input type="range" min={0} max={PRICE_MAX} step={PRICE_STEP} value={lo} aria-label={t('minPrice')} aria-valuetext={whole(lo)} onChange={e => setLo(Number(e.target.value))} />
          <input type="range" min={0} max={PRICE_MAX} step={PRICE_STEP} value={hi} aria-label={t('maxPrice')} aria-valuetext={hi >= PRICE_MAX ? `${whole(PRICE_MAX)}+` : whole(hi)} onChange={e => setHi(Number(e.target.value))} />
        </div>
      </section>

      <section className="mf-sec" aria-labelledby="mf-avail">
        <h3 id="mf-avail" className="mf-h">{t('availability')}</h3>
        <button type="button" role="switch" aria-checked={d.inStock} className="mf-switch" onClick={() => upd({ inStock: !d.inStock })}>
          <span>{t('inStockOnly')}</span><span className="mf-tgl" aria-hidden="true" />
        </button>
        <button type="button" role="switch" aria-checked={d.isPack} className="mf-switch" onClick={() => upd({ isPack: !d.isPack })}>
          <span>{t('multiPacks')}</span><span className="mf-tgl" aria-hidden="true" />
        </button>
      </section>

      {showOccasions && (
        <section className="mf-sec" aria-labelledby="mf-occ">
          <h3 id="mf-occ" className="mf-h">{t('occasion')}{d.occasions.length > 0 && <span className="mf-badge">{d.occasions.length}</span>}</h3>
          <div className="mf-chips">
            {OCCASION_FILTERS.map(o => (
              <button key={o.value} type="button" className="mf-chip" aria-pressed={d.occasions.includes(o.value)} onClick={() => togO(o.value)}>
                <span aria-hidden="true">{o.emoji}</span> {to(o.value)}
              </button>
            ))}
          </div>
        </section>
      )}

      {attrsLoading && <section className="mf-sec" aria-hidden="true"><div className="mf-skel" style={{ width: '45%' }} /><div className="mf-skel" /></section>}
      {!attrsLoading && shownAttrs.map(a => {
        const sel = d.attrs[a.slug] ?? []
        const options = sortSizeOptions(a, a.options)
        return (
          <section key={a.id} className="mf-sec" aria-labelledby={`mf-a-${a.id}`}>
            <h3 id={`mf-a-${a.id}`} className="mf-h">{a.name}{sel.length > 0 && <span className="mf-badge">{sel.length}</span>}</h3>
            {a.type === 'color' ? (
              <div className="mf-chips">{a.options.map(o => (
                <button key={o.id} type="button" className="mf-sw" aria-label={o.value} aria-pressed={sel.includes(o.id)}
                  style={{ '--c': o.color_hex ?? '#ccc' } as React.CSSProperties} onClick={() => togA(a.slug, o.id, false)}>
                  {sel.includes(o.id) && <Check size={18} strokeWidth={3} style={{ filter: 'drop-shadow(0 0 2px rgba(0,0,0,.7))' }} aria-hidden="true" />}
                </button>
              ))}</div>
            ) : (
              <div className="mf-chips">{options.map(o => (
                <button key={o.id} type="button" className="mf-chip" aria-pressed={sel.includes(o.id)} onClick={() => togA(a.slug, o.id, a.type !== 'multiselect')}>{o.value}</button>
              ))}</div>
            )}
          </section>
        )
      })}
    </BottomSheet>
  )
}
