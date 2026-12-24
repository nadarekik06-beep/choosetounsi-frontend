'use client'

/**
 * The piece picker over the cart drawer or the checkout: a bottom sheet on
 * phones. It is a layer on top of the page, so what was typed underneath stays.
 */

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { API_BASE } from '@/lib/constants'
import BrandLoader from '@/components/brand/BrandLoader'
import PiecePicker, { scrollToPiece, type OpenPiece } from './PiecePicker'
import { selectionOf, settlePieces, singleOptions, variantFor, type PickerAxis, type PickerVariant, type Selection } from '@/lib/variantSelection'

interface SheetProduct {
  selectable_axes: PickerAxis[]
  variants: PickerVariant[]
  color_images?: Record<string, string[]>
  primary_image_url?: string | null
  is_made_to_order?: boolean
}

export default function PieceSheet({ slug, units, quantity, openAt, onConfirm, onClose }: {
  slug: string
  /** Variant ids of the pieces already chosen */
  units: number[]
  /** Pieces wanted: the new ones start empty */
  quantity: number
  /** Piece to open (default: the first one still to choose) */
  openAt?: number
  onConfirm: (units: number[]) => Promise<void>
  onClose: () => void
}) {
  const t = useTranslations('offers')
  const locale = useLocale()
  const [product, setProduct] = useState<SheetProduct | null>(null)
  const [failed, setFailed] = useState(false)
  const [pieces, setPieces] = useState<Selection[]>([])
  const [open, setOpen] = useState<OpenPiece>(openAt ?? 'auto')
  const [flagged, setFlagged] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const body = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const ctl = new AbortController()
    fetch(`${API_BASE}/products/${encodeURIComponent(slug)}`, { headers: { Accept: 'application/json', 'Accept-Language': locale }, signal: ctl.signal })
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(json => {
        const p: SheetProduct = json.data
        setProduct(p)
        setPieces(Array.from({ length: quantity }, (_, i) => {
          const v = p.variants.find(x => x.id === units[i])
          return v ? selectionOf(p.selectable_axes, v) : singleOptions(p.selectable_axes)
        }))
      })
      .catch(e => { if (e?.name !== 'AbortError') setFailed(true) })
    return () => ctl.abort()
    // Read once: the sheet keeps its own choice until it is confirmed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug])

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [])

  const madeToOrder = !!product?.is_made_to_order
  const shown = product ? settlePieces(product.selectable_axes, product.variants, pieces, madeToOrder) : []

  const confirm = async () => {
    if (!product) return
    const ids = shown.map(p => variantFor(product.selectable_axes, product.variants, p)?.id ?? 0)
    const missing = ids.indexOf(0)
    if (missing >= 0) {
      setFlagged(missing); setOpen(missing); scrollToPiece(missing, body.current ?? document)
      return
    }
    setBusy(true)
    try { await onConfirm(ids); onClose() } finally { setBusy(false) }
  }

  return createPortal(
    <div data-ct-modal="" className="ct-piece-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <style>{`
        .ct-piece-overlay{position:fixed;inset:0;z-index:10000;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px;font-family:var(--ct-barlow),sans-serif}
        .ct-piece-panel{width:100%;max-width:460px;max-height:90vh;max-height:90dvh;display:flex;flex-direction:column;background:#f9fafb;border-radius:18px;overflow:hidden}
        @media(max-width:640px){.ct-piece-overlay{align-items:flex-end;padding:0}.ct-piece-panel{max-width:none;border-radius:20px 20px 0 0}}
      `}</style>
      <div className="ct-piece-panel" role="dialog" aria-modal="true" aria-label={t('choosePieces')}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 14px', background: '#fff', borderBottom: '1px solid #f1f5f9' }}>
          <strong style={{ fontSize: 17, color: '#0f172a' }}>{t('choosePieces')}</strong>
          <button type="button" onClick={onClose} aria-label={t('close')}
            style={{ width: 44, height: 44, borderRadius: '50%', border: 'none', background: '#f1f5f9', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div ref={body} style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 14 }}>
          {failed && <p role="alert" style={{ margin: 0, fontWeight: 700, color: '#b91c1c' }}>{t('loadError')}</p>}
          {!product && !failed && <BrandLoader variant="section" />}
          {product && (
            <PiecePicker axes={product.selectable_axes} variants={product.variants} colorImages={product.color_images}
              fallbackImage={product.primary_image_url} madeToOrder={madeToOrder} pieces={shown}
              onChange={setPieces} open={open} onOpen={setOpen} flagged={flagged} />
          )}
        </div>
        <div style={{ padding: '10px 14px calc(10px + env(safe-area-inset-bottom))', background: '#fff', borderTop: '1px solid #f1f5f9' }}>
          <button type="button" onClick={confirm} disabled={!product || busy}
            style={{ width: '100%', minHeight: 52, borderRadius: 12, border: 'none', background: '#db142e', color: '#fff', fontSize: 16, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit', opacity: !product || busy ? 0.6 : 1 }}>
            {t('confirm')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
