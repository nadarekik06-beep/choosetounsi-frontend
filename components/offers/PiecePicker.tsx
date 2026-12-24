'use client'

/**
 * One block per piece of a quantity offer, with the same color and size
 * selectors as an ordinary product. One block is open at a time; a finished
 * piece closes to one line. The parent owns the selections (already settled
 * against the stock).
 */

import { Check } from 'lucide-react'
import { useTranslations } from 'next-intl'
import VariantSelector from '@/components/product/VariantSelector'
import {
  isSizeAxis, optionAvailable, optionKey, settlePieces, takenBy, variantFor,
  type ColorOption, type PickerAxis, type PickerVariant, type Selection,
} from '@/lib/variantSelection'

/** 'auto' = the first piece still to finish */
export type OpenPiece = number | 'auto' | null

export default function PiecePicker({
  axes, variants, colorImages, fallbackImage, madeToOrder, pieces, onChange, open, onOpen, flagged, onColorPick,
}: {
  axes: PickerAxis[]
  variants: PickerVariant[]
  colorImages?: Record<string, string[]>
  fallbackImage?: string | null
  madeToOrder: boolean
  pieces: Selection[]
  onChange: (pieces: Selection[]) => void
  open: OpenPiece
  onOpen: (open: OpenPiece) => void
  /** The piece the buyer still has to finish (after tapping Buy / Add to cart) */
  flagged: number | null
  onColorPick?: (colorKey: string) => void
}) {
  const t = useTranslations('offers')
  const done = pieces.map(p => !!variantFor(axes, variants, p))
  const firstMissing = done.indexOf(false)
  const openIndex = open === 'auto' ? firstMissing : open
  const first = variantFor(axes, variants, pieces[0] ?? {})
  const canRepeat = !!first && pieces.some((p, i) => i > 0 && variantFor(axes, variants, p)?.id !== first.id)

  const select = (i: number, slug: string, value: string) => {
    const piece = { ...pieces[i], [slug]: value }
    onChange(pieces.map((p, k) => (k === i ? piece : p)))
    // A finished piece closes and the next one opens by itself
    onOpen(variantFor(axes, variants, piece) ? 'auto' : i)
    if (axes.find(a => a.slug === slug)?.type === 'color') onColorPick?.(value)
  }

  const chosen = (piece: Selection) => axes.map(axis => {
    const option = axis.options.find(o => optionKey(axis, o) === piece[axis.slug])
    return { axis, option }
  })

  const thumb = (piece: Selection) => {
    const color = chosen(piece).find(c => c.axis.type === 'color')
    return (color?.option as ColorOption | undefined)?.primary_image
      ?? (color ? colorImages?.[piece[color.axis.slug]]?.[0] : undefined)
      ?? fallbackImage
  }

  const missingText = (i: number) => {
    const axis = axes.find(a => pieces[i][a.slug] === undefined) ?? axes[0]
    if (axis?.type === 'color') return t('chooseColorOf', { n: i + 1 })
    return axis && isSizeAxis(axis) ? t('chooseSizeOf', { n: i + 1 }) : t('chooseOptionOf', { n: i + 1, option: axis?.name ?? '' })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <p aria-live="polite" style={{ margin: 0, fontSize: 14, fontWeight: 800, color: done.every(Boolean) ? '#198f41' : '#0f172a' }}>
        {t('progress', { done: done.filter(Boolean).length, total: pieces.length })}
      </p>

      {pieces.map((piece, i) => {
        const isOpen = i === openIndex
        const wrong = flagged === i && !done[i]
        const taken = takenBy(axes, variants, pieces, i)
        return (
          <div key={i} data-piece={i} style={{ scrollMargin: 120, borderRadius: 14, background: '#fff', border: `1.5px solid ${wrong ? '#db142e' : isOpen ? '#0f172a' : '#e5e7eb'}` }}>
            {isOpen ? (
              <div style={{ padding: 14 }}>
                <p style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 900, color: '#0f172a' }}>{t('piece', { n: i + 1 })}</p>
                <VariantSelector axes={axes} selectedOptions={piece} missingAxes={[]} shakeKey={0}
                  onSelect={(slug, value) => select(i, slug, value)}
                  isOptionAvailable={(slug, value) => optionAvailable(axes, variants, piece, madeToOrder, slug, value, taken)} />
                {wrong && <p role="alert" style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#db142e' }}>{missingText(i)}</p>}
              </div>
            ) : (
              <button type="button" onClick={() => onOpen(i)} aria-expanded={false}
                style={{ width: '100%', minHeight: 60, display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'start', color: '#0f172a' }}>
                {done[i] ? (
                  <>
                    {thumb(piece) && <img src={thumb(piece)!} alt="" style={{ width: 44, height: 44, borderRadius: 9, objectFit: 'contain', background: '#f5f5f5', flexShrink: 0 }} />}
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 12, fontWeight: 800, color: '#64748b' }}>{t('piece', { n: i + 1 })}</span>
                      <span dir="auto" style={{ display: 'block', fontSize: 14, fontWeight: 800 }}>{chosen(piece).map(c => c.option?.value).join(' · ')}</span>
                    </span>
                    <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: '50%', background: '#198f41', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Check size={13} strokeWidth={3.5} /></span>
                    <span style={{ fontSize: 13, fontWeight: 800, color: '#db142e', textDecoration: 'underline', flexShrink: 0 }}>{t('modify')}</span>
                  </>
                ) : (
                  <>
                    <span style={{ flex: 1, fontSize: 14.5, fontWeight: 900 }}>{t('piece', { n: i + 1 })}</span>
                    <span style={{ fontSize: 13, fontWeight: 800, color: wrong ? '#db142e' : '#64748b' }}>{t('toChoose')}</span>
                  </>
                )}
              </button>
            )}

            {i === 0 && canRepeat && (
              <div style={{ padding: '0 12px 12px' }}>
                <button type="button" onClick={() => { onChange(settlePieces(axes, variants, pieces.map(() => ({ ...pieces[0] })), madeToOrder)); onOpen('auto') }}
                  style={{ width: '100%', minHeight: 48, borderRadius: 12, border: '1.5px dashed #db142e', background: 'rgba(219,20,46,0.05)', color: '#db142e', fontSize: 14, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}>
                  {t('sameForAll')}
                </button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** Bring a piece block into view (after it has been opened). */
export function scrollToPiece(index: number, root: ParentNode = document) {
  setTimeout(() => root.querySelector(`[data-piece="${index}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60)
}
