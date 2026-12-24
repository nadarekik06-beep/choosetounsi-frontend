'use client'

/** Offer cards, then color / size (or one block per piece), then the quantity. */

import { Minus, Plus } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useFormat } from '@/lib/i18n/useFormat'
import OfferCards from '@/components/offers/OfferCards'
import PiecePicker from '@/components/offers/PiecePicker'
import VariantSelector from './VariantSelector'
import type { BuyBox, BuyProduct } from './useBuyBox'

export default function BuyChoices({ box, product, fallbackImage, colorImages, onColorPick, previewColorKey }: {
  box: BuyBox
  product: BuyProduct
  fallbackImage: string | null
  colorImages: Record<string, string[]>
  /** The tapped color, to show its photo */
  onColorPick?: (colorKey: string) => void
  previewColorKey?: string | null
}) {
  const t = useTranslations('product')
  const tc = useTranslations('common')
  const to = useTranslations('offers')
  const { price } = useFormat()
  const axes = product.selectable_axes ?? []
  const variants = product.variants ?? []
  const colorSlug = axes.find(a => a.type === 'color')?.slug
  const { offer, quantity, stock } = box
  const onCard = !!offer && offer.cards.some(c => c.quantity === quantity)
  const maxCard = offer ? Math.max(...offer.cards.map(c => c.quantity)) : 0

  const selectors = product.has_variants && !box.pieceMode ? (
    <VariantSelector
      axes={axes}
      selectedOptions={box.selectedOptions}
      // The ONLY place the selection changes: an explicit tap on a swatch / size
      onSelect={(axisSlug, value) => {
        box.select(axisSlug, value)
        if (axisSlug === colorSlug) onColorPick?.(value)
      }}
      isOptionAvailable={box.isOptionAvailable}
      missingAxes={box.missingAxes}
      shakeKey={box.shakeKey}
      previewColorKey={previewColorKey}
    />
  ) : null

  return (
    <>
      {offer && (
        <div style={{ marginBottom: 14 }}>
          <p style={{ fontSize: 15, fontWeight: 900, color: '#0f172a', margin: '0 0 4px' }}>{to('title')}</p>
          <OfferCards compact cards={offer.cards} selected={quantity} onSelect={n => { box.setOtherQuantity(false); box.setQuantity(n) }} />
          {!onCard && offer.selection && offer.quantity === quantity && (
            <p style={{ margin: '10px 0 0', fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
              {to('pieces', { count: quantity })} : {offer.selection.from ? to('from', { price: price(offer.selection.total) }) : price(offer.selection.total)}
              {!offer.selection.from && offer.selection.savings > 0 && <span style={{ color: '#198f41', marginInlineStart: 8 }}>{to('save', { amount: price(offer.selection.savings) })}</span>}
            </p>
          )}
          {!box.otherQuantity && onCard && (
            <button type="button" onClick={() => { box.setOtherQuantity(true); box.setQuantity(Math.min(stock, maxCard + 1)) }}
              style={{ marginTop: 4, minHeight: 40, background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13.5, fontWeight: 800, color: '#db142e', textDecoration: 'underline', textUnderlineOffset: 3 }}>
              {to('otherQuantity')}
            </button>
          )}
        </div>
      )}
      {/* The cards are on their way: keep their room so the choices do not jump */}
      {box.offerPending && <div style={{ minHeight: 120 }} aria-hidden="true" />}

      {(offer || box.offerPending) && selectors}
      {box.pieceMode && (
        <div style={{ marginBottom: 18 }}>
          <PiecePicker axes={axes} variants={variants} colorImages={colorImages} fallbackImage={fallbackImage}
            madeToOrder={box.madeToOrder} pieces={box.pieces} onChange={box.setPieces} open={box.openPiece} onOpen={box.setOpenPiece} flagged={box.flaggedPiece}
            onColorPick={value => onColorPick?.(value)} />
        </div>
      )}
      {!offer && !box.offerPending && selectors}

      {!box.offerPending && (!offer || box.otherQuantity || !onCard) && (
        <div style={{ marginBottom: 18, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#64748b' }}>{tc('quantity')}</span>
          <div style={{ display: 'flex', alignItems: 'center', border: '1.5px solid #e5e7eb', borderRadius: 12, overflow: 'hidden', background: '#fff' }}>
            <button type="button" className="qty-btn" onClick={() => box.setQuantity(quantity - 1)} aria-label={t('decrease')}
              style={{ width: 46, height: 46, border: 'none', background: '#f8fafc', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#374151' }}>
              <Minus size={16} />
            </button>
            <span style={{ width: 48, textAlign: 'center', fontWeight: 800, fontSize: 17, color: '#111', lineHeight: '46px' }} aria-live="polite">{quantity}</span>
            <button type="button" className="qty-btn" onClick={() => box.setQuantity(Math.min(stock, quantity + 1))} disabled={quantity >= stock} aria-label={t('increase')}
              style={{ width: 46, height: 46, border: 'none', background: '#f8fafc', cursor: quantity >= stock ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: quantity >= stock ? '#cbd5e1' : '#374151' }}>
              <Plus size={16} />
            </button>
          </div>
        </div>
      )}
    </>
  )
}
