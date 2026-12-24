'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import ProductImage from '@/app/components/product/ProductImage'
import Link from 'next/link'
import { Heart, ShoppingBag, X, Check } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useFormat } from '@/lib/i18n/useFormat'
import useBuyBox, { type BuyProduct } from '@/components/product/useBuyBox'
import BuyChoices from '@/components/product/BuyChoices'
import BuyBar from '@/components/product/BuyBar'
import { useCart } from '@/context/CartContext'
import { API_BASE } from '@/lib/constants'
import { currentLocale } from '@/lib/i18n/clientLocale'
import ProductPrice, { type PricedProduct } from '@/app/components/promotions/ProductPrice'
import DeliveryEstimateBox from '@/app/components/delivery/DeliveryEstimateBox'
import MadeToOrderBlock from '@/app/components/delivery/MadeToOrderBlock'
import { isSoldOut } from '@/lib/madeToOrder'
import { Stars, TierBadge, asTier } from './primitives'

interface QuickProduct extends PricedProduct, BuyProduct {
  id: number
  name: string
  slug: string
  stock: number
  color_images?: Record<string, string[]>
  short_description?: string | null
  description?: string | null
  primary_image_url?: string | null
  images?: { url: string }[]
  category?: { name: string } | null
  seller?: { id: number; business_name?: string | null; name?: string } | null
  promo_type?: 'flash_sale' | 'promotion' | null
  /** "Sur commande": business days to make it (null for regular products) */
  is_made_to_order?: boolean
  preparation_days?: number | null
}

/** What the card already knows, shown instantly while the full product loads. */
export interface QuickSeed {
  slug: string
  name: string
  image: string | null
  plan?: string | null
  rating?: number | null
  reviews?: number
}

// null outside a QuickViewProvider: cards then hide their quick-view button
const QuickViewCtx = createContext<((seed: QuickSeed) => void) | null>(null)
export const useQuickView = () => useContext(QuickViewCtx)

/** Renders the modal inside the page wrapper (fonts, tokens) and hands cards an opener. */
export function QuickViewProvider({ children }: { children: ReactNode }) {
  const [seed, setSeed] = useState<QuickSeed | null>(null)
  const opener = useRef<HTMLElement | null>(null)
  const open = useCallback((s: QuickSeed) => {
    opener.current = document.activeElement as HTMLElement | null
    setSeed(s)
  }, [])
  const close = useCallback(() => {
    setSeed(null)
    opener.current?.focus?.()
  }, [])
  return (
    <QuickViewCtx.Provider value={open}>
      {children}
      {seed && <QuickViewModal seed={seed} onClose={close} />}
    </QuickViewCtx.Provider>
  )
}

function QuickViewModal({ seed, onClose }: { seed: QuickSeed; onClose: () => void }) {
  const t  = useTranslations('shopPage.quickView')
  const tc = useTranslations('shopPage.card')
  const tp = useTranslations('productCard')
  const to = useTranslations('offers')
  const tpd = useTranslations('product')
  const { price } = useFormat()
  const { isFavorited, toggleFavorite } = useCart()
  const [product, setProduct] = useState<QuickProduct | null>(null)
  const [failed, setFailed] = useState(false)
  const [active, setActive] = useState(0)
  const dialog = useRef<HTMLDivElement>(null)
  const box = useBuyBox(product, { scope: () => dialog.current })

  useEffect(() => {
    const ctrl = new AbortController()
    fetch(`${API_BASE}/products/${encodeURIComponent(seed.slug)}`, {
      headers: { Accept: 'application/json', 'Accept-Language': currentLocale() },
      signal: ctrl.signal,
    })
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(j => setProduct(j.data))
      .catch(e => { if (e?.name !== 'AbortError') setFailed(true) })
    return () => ctrl.abort()
  }, [seed.slug])

  // Escape closes, Tab stays inside, body doesn't scroll behind
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return }
      if (e.key !== 'Tab' || !dialog.current) return
      const items = dialog.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')
      if (!items.length) return
      const first = items[0], last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])

  const madeToOrder = !!product?.is_made_to_order

  const images = (() => {
    const out: string[] = []
    const push = (u?: string | null) => { if (u && !out.includes(u)) out.push(u) }
    push(product?.primary_image_url ?? seed.image)
    product?.images?.forEach(i => push(i.url))
    Object.values(product?.color_images ?? {}).forEach(list => list.forEach(push))
    return out
  })()
  const variants = product?.variants ?? []
  const promo = !!product?.promo_type
  const selected = box.selectedVariant as { price?: number | string; effective_price?: number; original_price?: number } | undefined
  const variantPrices = variants.map(v => Number(promo && v.effective_price != null ? v.effective_price : v.price))
  const fromPrice = product?.offer_badge && !selected && new Set(variantPrices).size > 1 ? Math.min(...variantPrices) : null
  const selectedPrice = selected ? Number(promo && selected.effective_price != null ? selected.effective_price : selected.price) : null
  const unitPrice = fromPrice ?? selectedPrice ?? Number(product?.final_price ?? product?.effective_price ?? product?.price ?? 0)
  const soldOut = product ? isSoldOut(product) || box.outOfStock : false
  const fav = product ? isFavorited(product.id, box.selectedVariant?.id ?? null) : false
  const tier = asTier(seed.plan)
  const shopName = product?.seller?.business_name || product?.seller?.name

  // The tapped color's first photo
  const showColor = (key: string) => {
    const first = product?.color_images?.[key]?.[0]
    if (!first) return
    const i = images.indexOf(first)
    if (i >= 0) setActive(i)
  }

  const add = async () => {
    if (!product || box.adding || soldOut) return
    if (await box.addToBasket()) setTimeout(onClose, 700)
  }

  return (
    <div className="sp-qv-backdrop" data-ct-modal="" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={dialog} className="sp-qv" role="dialog" aria-modal="true" aria-labelledby="sp-qv-title">
        <button type="button" className="sp-qv__close" onClick={onClose} aria-label={t('close')} data-autofocus>
          <X size={18} aria-hidden="true" />
        </button>

        <div className="sp-qv__head">
          <h2 id="sp-qv-title" className="sp-qv__name">{product?.name ?? seed.name}</h2>
          {(shopName || tier) && (
            <p className="sp-qv__seller">
              {t('soldBy')}{' '}
              {product?.seller?.id ? <Link href={`/sellers/${product.seller.id}`}>{shopName}</Link> : <b>{shopName}</b>}
              {tier && <TierBadge tier={tier} />}
            </p>
          )}
        </div>

        <div className="sp-qv__gallery">
          <div className="sp-qv__main">
            {images[active] ? (
              <ProductImage src={images[active]} alt={seed.name} fill sizes="(min-width: 760px) 440px, 100vw" priority />
            ) : <div className="sp-card__ph" />}
          </div>
          {images.length > 1 && (
            <div className="sp-qv__thumbs">
              {images.map((src, i) => (
                <button key={src} type="button" className="sp-qv__thumb" aria-current={i === active}
                  aria-label={t('image', { index: i + 1, total: images.length })} onClick={() => setActive(i)}>
                  <ProductImage src={src} alt="" fill sizes="56px" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="sp-qv__info">
          <Stars rating={seed.rating} count={seed.reviews}
            label={seed.rating ? tc('rating', { rating: seed.rating.toFixed(1), count: seed.reviews ?? 0 }) : undefined} />

          {failed && <p className="sp-qv__note" role="alert">{t('loadError')}</p>}
          {!product && !failed && (
            <div className="sp-qv__skel" aria-hidden="true" style={{ padding: 0 }}>
              <div className="sp-shimmer" style={{ height: 26, width: '40%', borderRadius: 8 }} />
              <div className="sp-shimmer" style={{ height: 12, width: '95%', borderRadius: 6 }} />
              <div className="sp-shimmer" style={{ height: 12, width: '80%', borderRadius: 6 }} />
            </div>
          )}

          {product && (
            <>
              {fromPrice !== null
                ? <p style={{ margin: 0, fontSize: 22, fontWeight: 900, color: '#0f172a' }}>{to('from', { price: price(fromPrice) })}</p>
                : <ProductPrice product={selected ? { ...product, price: selectedPrice!, final_price: selectedPrice!, effective_price: selectedPrice!, original_price: Number(selected.original_price ?? selected.price) } : product} size="lg" pack />}
              <BuyChoices box={box} product={product} colorImages={product.color_images ?? {}} fallbackImage={images[0] ?? null} onColorPick={showColor} />
              {!box.isOwnProduct && (
                <div className="sp-qv__actions">
                  <button type="button" className="sp-btn sp-btn--ghost" onClick={add} disabled={soldOut || box.adding}>
                    {box.added ? <Check size={16} aria-hidden="true" /> : <ShoppingBag size={16} aria-hidden="true" />}
                    {box.added ? tc('added') : tp('addToCart')}
                  </button>
                  <button type="button" className={`sp-qv__fav${fav ? ' is-on' : ''}`} aria-pressed={fav}
                    aria-label={fav ? tc('removeFavorite') : tp('wishlist')} onClick={() => toggleFavorite(product.id, box.selectedVariant?.id ?? null)}>
                    <Heart size={18} fill={fav ? 'currentColor' : 'none'} aria-hidden="true" />
                  </button>
                </div>
              )}
              {box.isOwnProduct && <p className="sp-qv__note">{tpd('ownProduct')}</p>}
              {!madeToOrder && <p className={`sp-qv__stock${soldOut ? ' is-out' : ''}`}>{soldOut ? tp('soldOut') : t('inStock')}</p>}
              {(product.short_description || product.description) && (
                <p className="sp-qv__desc">{product.short_description || product.description}</p>
              )}
              <div style={{ marginTop: 12 }}>
                {madeToOrder
                  ? <MadeToOrderBlock preparationDays={product.preparation_days} compact />
                  : <DeliveryEstimateBox compact />}
              </div>
            </>
          )}

          <Link href={`/products/${seed.slug}`} className="sp-qv__more">{t('viewDetails')}</Link>
        </div>

        {product && !box.isOwnProduct && <BuyBar box={box} unitPrice={unitPrice} unitFrom={fromPrice !== null} className="sp-qv__bar" />}
      </div>
    </div>
  )
}
