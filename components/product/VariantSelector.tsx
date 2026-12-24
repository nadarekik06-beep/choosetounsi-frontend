'use client'

/** Color photos / swatches and size buttons: the product page and each piece of a quantity offer. */

import { Check } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { sortSizeOptions } from '@/lib/sizes'
import { isSizeAxis, type ColorOption, type PickerAxis } from '@/lib/variantSelection'

const CSS_TEXT = `
        /* Color swatches: big tiles, the variant photo fills them */
        .pd-swatch{position:relative;width:60px;height:60px;padding:0;border-radius:14px;border:1.5px solid #e5e7eb;background:#fff;cursor:pointer;transition:border-color .15s,box-shadow .15s;flex-shrink:0}
        .pd-swatch__fill{position:absolute;inset:4px;border-radius:10px;overflow:hidden;display:flex;background:#f5f5f5;pointer-events:none}
        .pd-swatch__fill img{width:100%;height:100%;object-fit:contain}
        .pd-swatch:hover:not(:disabled){border-color:#94a3b8}
        .pd-swatch.is-on{border-color:#db142e;box-shadow:0 0 0 1.5px #db142e}
        .pd-swatch:disabled{cursor:not-allowed;opacity:.4}
        /* On screen in the gallery but NOT chosen: grey dashed outline (chosen = red + check) */
        .pd-swatch.is-preview{border-color:#64748b;border-style:dashed}
        .pd-preview-note{font-size:12.5px;color:#64748b;font-weight:600;margin:8px 0 0;line-height:1.45}
        .pd-swatch__check{position:absolute;top:-7px;inset-inline-end:-7px;width:20px;height:20px;border-radius:50%;background:#db142e;color:#fff;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.2)}
        .pd-size{min-height:44px;min-width:52px;padding:0 16px;border-radius:10px;border:1.5px solid #e5e7eb;background:#fff;color:#0f172a;font-size:14px;font-weight:600;cursor:pointer;font-family:inherit;transition:border-color .15s,box-shadow .15s}
        .pd-size:hover:not(:disabled){border-color:#94a3b8}
        .pd-size.is-on{border-color:#db142e;box-shadow:0 0 0 1.5px #db142e;background:rgba(219,20,46,.06);color:#db142e;font-weight:800}
        .pd-size:disabled{background:#f1f5f9;color:#b6bfcc;border-color:#f1f5f9;text-decoration:line-through;cursor:not-allowed}
        .pd-swatch:focus-visible,.pd-size:focus-visible{outline:2px solid #0f172a;outline-offset:3px}
        .pd-axis{scroll-margin:120px}
        .pd-axis--missing{outline:2px solid #db142e;outline-offset:6px;border-radius:12px}
        @keyframes pdShake0{0%,100%{transform:none}20%,60%{transform:translateX(-6px)}40%,80%{transform:translateX(6px)}}
        @keyframes pdShake1{0%,100%{transform:none}20%,60%{transform:translateX(-6px)}40%,80%{transform:translateX(6px)}}
        @media(prefers-reduced-motion:reduce){.pd-axis--missing{animation:none!important}}
`

// ─── VariantSelector ──────────────────────────────────────────────────────────

export default function VariantSelector({
  axes, selectedOptions, onSelect, isOptionAvailable, missingAxes, shakeKey, previewColorKey,
}: {
  axes: PickerAxis[]
  selectedOptions: Record<string, string>
  onSelect: (axisSlug: string, value: string) => void
  isOptionAvailable: (axisSlug: string, value: string) => boolean
  /** Axes the buyer must still pick (after tapping Buy / Add to cart) */
  missingAxes: string[]
  /** Changes on every failed tap so the shake replays */
  shakeKey: number
  /** Color of the gallery photo on screen: display only (soft outline + reminder line) */
  previewColorKey?: string | null
}) {
  const t = useTranslations('product')
  if (axes.length === 0) return null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, marginBottom: 20 }}>
      <style>{CSS_TEXT}</style>
      {axes.map(axis => {
        const isColor  = axis.type === 'color'
        const selKey   = selectedOptions[axis.slug]
        const selName  = selKey === undefined ? null
          : isColor
            ? (axis.options as ColorOption[]).find(o => (o.group_key ?? String(o.id)) === selKey)?.value ?? null
            : axis.options.find(o => String(o.id) === selKey)?.value ?? null
        const missing  = missingAxes.includes(axis.slug)
        return (
          <div
            key={axis.slug}
            data-axis={axis.slug}
            className={missing ? 'pd-axis pd-axis--missing' : 'pd-axis'}
            // key on the wrapper's animation: a new shakeKey replays the shake
            style={missing ? { animation: `pdShake${shakeKey % 2} 0.45s ease` } : undefined}
          >
            <p style={{ fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#64748b', margin: '0 0 10px', display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
              <span>{t('axisLabel', { axis: axis.name })}</span>
              {selName ? (
                <span style={{ color: '#0f172a', textTransform: 'none', letterSpacing: 0, fontSize: 14, fontWeight: 800 }}>{selName}</span>
              ) : (
                <span style={{ color: missing ? '#db142e' : '#94a3b8', textTransform: 'none', letterSpacing: 0, fontSize: 13, fontWeight: 600 }}>
                  {isColor ? t('colorHint') : t('optionHint')}
                </span>
              )}
            </p>

            {isColor ? (
              <div role="radiogroup" aria-label={axis.name} style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                {(axis.options as ColorOption[]).map(opt => {
                  const selectionKey = opt.group_key ?? String(opt.id)
                  const chosen       = selKey === selectionKey
                  const available    = isOptionAvailable(axis.slug, selectionKey)
                  const swatches     = opt.swatches ?? [{ id: opt.id, value: opt.value, color_hex: opt.color_hex }]
                  // Shown in the gallery but not chosen: soft dashed outline, no check, not red
                  const previewed    = !chosen && previewColorKey === selectionKey
                  return (
                    <button
                      key={`${axis.slug}-${selectionKey}`}
                      type="button"
                      role="radio"
                      aria-checked={chosen}
                      aria-label={available ? opt.value : `${opt.value} — ${t('unavailable')}`}
                      title={opt.value}
                      disabled={!available}
                      onClick={() => onSelect(axis.slug, selectionKey)}
                      className={`pd-swatch${chosen ? ' is-on' : ''}${previewed ? ' is-preview' : ''}`}
                    >
                      <span className="pd-swatch__fill">
                        {opt.primary_image ? (
                          <img src={opt.primary_image} alt="" />
                        ) : swatches.length > 1 ? (
                          swatches.slice(0, 2).map(s => <span key={s.id} style={{ flex: 1, background: s.color_hex ?? '#e5e7eb' }} />)
                        ) : (
                          <span style={{ flex: 1, background: opt.color_hex ?? '#e5e7eb' }} />
                        )}
                      </span>
                      {!available && (
                        <svg viewBox="0 0 60 60" preserveAspectRatio="none" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
                          <line x1="6" y1="54" x2="54" y2="6" stroke="#94a3b8" strokeWidth="2" />
                        </svg>
                      )}
                      {chosen && (
                        <span className="pd-swatch__check" aria-hidden="true">
                          <Check size={12} strokeWidth={3.5} />
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            ) : (
              <div role="radiogroup" aria-label={axis.name} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {sortSizeOptions(axis, axis.options).map(opt => {
                  const selectionKey = String(opt.id)
                  const chosen       = selKey === selectionKey
                  const available    = isOptionAvailable(axis.slug, selectionKey)
                  return (
                    <button
                      key={`${axis.slug}-${opt.id}`}
                      type="button"
                      role="radio"
                      aria-checked={chosen}
                      aria-label={available ? opt.value : `${opt.value} — ${t('unavailable')}`}
                      disabled={!available}
                      onClick={() => onSelect(axis.slug, selectionKey)}
                      className={`pd-size${chosen ? ' is-on' : ''}`}
                    >
                      {opt.value}
                    </button>
                  )
                })}
              </div>
            )}

            {/* The gallery shows another color than the one chosen: say what is being bought.
                (Nothing chosen yet: the "Choose a color" hint above already says it.) */}
            {isColor && selName && previewColorKey && previewColorKey !== selKey
              && (axis.options as ColorOption[]).some(o => (o.group_key ?? String(o.id)) === previewColorKey) && (
              <p className="pd-preview-note" data-testid="preview-note">
                {t('galleryChosenColor', { color: selName })}
              </p>
            )}

            {missing && (
              <p role="alert" style={{ fontSize: 12.5, color: '#db142e', fontWeight: 700, margin: '8px 0 0' }}>
                {isColor ? t('pickColor') : isSizeAxis(axis) ? t('pickSize') : t('selectOptions', { options: axis.name })}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
