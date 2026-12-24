'use client'

import { useEffect, useState, useRef, useMemo } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import {
  Heart, ShoppingCart, ChevronRight, Star, Shield, Truck,
  Share2, CheckCircle,
} from 'lucide-react'
import ProductGallery, { type GalleryFocusRequest } from '@/app/components/product/gallery/ProductGallery'
import { buildGallerySlides, type GalleryColor } from '@/app/components/product/gallery/gallerySlides'
import { useCart } from '@/context/CartContext'
import { trackView } from '@/lib/tracking'
import type { ProductVariant, SelectableAxis } from '@/lib/shopApi'
import ProductRecommendations from 'app/components/ProductRecommendations'
import AdStrip from '@/components/ads/AdStrip'
import CountdownTimer from '@/app/components/promotions/CountdownTimer'
import ProductPrice, { DiscountBadge, promoPricing, type PricedProduct } from '@/app/components/promotions/ProductPrice'
import FreeDeliveryBadge from '@/app/components/product/FreeDeliveryBadge'
import DeliveryEstimateBox from '@/app/components/delivery/DeliveryEstimateBox'
import MadeToOrderBlock from '@/app/components/delivery/MadeToOrderBlock'
import MadeToOrderBadge from '@/app/components/delivery/MadeToOrderBadge'
import ProductReviewsSection from '@/app/components/reviews/ProductReviewsSection';
import { useTranslations } from 'next-intl'
import useBuyBox from '@/components/product/useBuyBox'
import BuyChoices from '@/components/product/BuyChoices'
import BuyBar, { useTotalLabel } from '@/components/product/BuyBar'
import type { ColorOption } from '@/lib/variantSelection'
import PacksOnProduct from '@/components/offers/PacksOnProduct'
import type { PackOnProduct } from '@/lib/offers'
import { useFormat } from '@/lib/i18n/useFormat'
import BrandLoader from '@/components/brand/BrandLoader'
import { usePageLoading } from '@/components/brand/NavigationLoader'
import { API_BASE, STORAGE_URL } from '@/lib/constants'

function resolveImg(path: string | null | undefined): string | null {
  if (!path) return null
  if (path.startsWith('http')) return path
  return `${STORAGE_URL}/${path.replace(/^\/storage\//, '').replace(/^\//, '')}`
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface ProductImage {
  id: number; image_path: string; is_primary: boolean; url?: string
  variant_id?: number | null; color_option_id?: number | null
}

interface AttributeData {
  slug: string; name: string; type: string; value: any; label: string
}

interface ActivePromotion {
  id: number
  type: 'flash_sale' | 'discount'
  name: string
  discount_type: 'percentage' | 'fixed'
  discount_value: number
  discount_label: string
  ends_at: string
  flash_stock_remaining: number | null
  is_flash_sale: boolean
}

interface Product {
  /** Set by the API when the product has a live quantity offer */
  offer_badge?: string | null
  in_packs?: PackOnProduct[]
  id: number; name: string; slug: string; description: string | null
  short_description: string | null; price: string | number; stock: number
  sku: string | null; views: number; is_approved: boolean; is_active: boolean
  avg_rating?: number | null; reviews_count?: number | null
  featured: boolean; primary_image_url: string | null; images: ProductImage[]
  category: { id: number; name: string; slug: string } | null
  subcategory: { id: number; name: string; slug: string } | null
  is_platform_product?: boolean
  /** Exchange-first policy line (null while the policy is off): 'exchange_easy' | 'defect_only' */
  returns_mode?: 'exchange_easy' | 'defect_only' | null
  seller: { id: number; name: string; email: string; business_name?: string; avatar?: string | null } | null
  attribute_data?: Record<string, AttributeData>
  has_variants: boolean
  effective_price?: number
  /** Crossed-out price when discounted: the current price (product or variant) */
  original_price?: number
  discount_amount?: number
  promotion?: ActivePromotion | null
  variants: (ProductVariant & {
    color_option_id?: number | null
    color_group_key?: string | null
    effective_price?: number
    original_price?: number
    image_urls: string[]
    primary_image_url?: string | null
  })[]
  selectable_axes: (SelectableAxis & {
    options: (ColorOption | SelectableAxis['options'][0] & {
      primary_image?: string | null
      ids?: number[]
      group_key?: string
      swatches?: { id: number; value: string; color_hex?: string | null }[]
    })[]
  })[]
  color_images: Record<string, string[]>
  is_free_delivery?: boolean
  free_delivery?: boolean
  delivery_charge?: number
  /** "Sur commande": business days to make it (null for regular products) */
  is_made_to_order?: boolean
  preparation_days?: number | null
  // Multi-pack: pack_quantity is null for packs saved before it existed
  is_pack?: boolean
  pack_quantity?: number | null
  pack_contents?: string | null
  occasions?: string[]
}

// ─── Attribute Display ────────────────────────────────────────────────────────

function AttributeRow({ attr }: { attr: AttributeData }) {
  const tc = useTranslations('common')
  if (attr.type === 'color') {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderBottom: '1px solid #f8fafc' }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', minWidth: 100, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{attr.name}</span>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {attr.label.split(', ').map((color, i) => (
            <span key={i} style={{ fontSize: 12, fontWeight: 600, color: '#374151', background: '#f8fafc', padding: '2px 8px', borderRadius: 999, border: '1px solid #e5e7eb' }}>{color}</span>
          ))}
        </div>
      </div>
    )
  }
  if (attr.type === 'boolean') {
    return (
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #f8fafc' }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{attr.name}</span>
        <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 9px', borderRadius: 999, background: attr.value ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)', color: attr.value ? '#10b981' : '#ef4444' }}>
          {attr.value ? tc('yes') : tc('no')}
        </span>
      </div>
    )
  }
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #f8fafc' }}>
      <span style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{attr.name}</span>
      <span style={{ fontSize: 13, fontWeight: 700, color: '#111' }}>{attr.label || '—'}</span>
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ProductDetailPage() {
  const td     = useTranslations('deliveryEstimate')
  const t      = useTranslations('product')
  const tc     = useTranslations('common')
  const to     = useTranslations('offers')
  const format = useFormat()
  const params = useParams()
  const slug   = params?.slug as string

  const { isFavorited, toggleFavorite } = useCart()

  const [product,         setProduct]         = useState<Product | null>(null)
  const [loading,         setLoading]         = useState(true)
  // holds the navigation loader until the first load is done
  usePageLoading(loading)
  const [error,           setError]           = useState(false)
  const [tab,             setTab]             = useState<'description' | 'details' | 'attributes'>('description')
  const [activePromotion, setActivePromotion] = useState<ActivePromotion | null>(null)
  const [sellerImgErr,    setSellerImgErr]    = useState(false)
  // ?qty=3 and ?color=<option id>: the quantity tapped in the popup, the color a photo search matched
  const [arrival, setArrival] = useState({ quantity: 1, color: 0 })

  // The name is cut at 2 lines on phones; "see more" only when something is hidden
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [titleOpen, setTitleOpen] = useState(false)
  const [titleCut,  setTitleCut]  = useState(false)

  // ── Gallery state: kept apart from the selection on purpose ──────────────────
  // The selected variant changes ONLY when the buyer taps a swatch or a size. The
  // gallery never receives a setter; it gets a one-way "show this color" request
  // (galleryFocus) and reports back only which color is ON SCREEN (previewColorKey),
  // for display hints. Never derive the selection from the gallery: a buyer who chose
  // Noir and swipes onto a white photo still buys Noir.
  const [galleryLeadColor, setGalleryLeadColor] = useState<string | undefined>(undefined)
  const [galleryFocus,     setGalleryFocus]     = useState<GalleryFocusRequest | null>(null)
  const [previewColorKey,  setPreviewColorKey]  = useState<string | null>(null)

  useEffect(() => {
    if (!slug) return
    setLoading(true)
    setTitleOpen(false)
    setGalleryLeadColor(undefined)
    setGalleryFocus(null)
    setPreviewColorKey(null)
    setActivePromotion(null)
    fetch(`${API_BASE}/products/${slug}`, { headers: { Accept: 'application/json' } })
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(json => {
        const prod: Product = json.data
        const query = new URLSearchParams(window.location.search)
        const qty = Math.floor(Number(query.get('qty')))
        const color = Number(query.get('color'))
        setArrival({ quantity: qty >= 1 && qty <= 100 ? qty : 1, color })
        setProduct(prod)
        trackView(prod.id)
        if (prod.promotion) setActivePromotion(prod.promotion)
        // The color selected on arrival leads the gallery order
        const colorAx = prod.has_variants ? prod.selectable_axes?.find(a => a.type === 'color') : undefined
        if (colorAx) {
          const options = colorAx.options as ColorOption[]
          const o = options.find(o => !!color && (o.id === color || o.ids?.includes(color))) ?? (options.length === 1 ? options[0] : undefined)
          setGalleryLeadColor(o ? o.group_key ?? String(o.id) : undefined)
        }
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [slug])

  // Phones: the chat button appears once the buyer scrolls (see globals.css)
  useEffect(() => {
    const onScroll = () => document.body.classList.toggle('pd-at-top', window.scrollY < 120)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); document.body.classList.remove('pd-at-top') }
  }, [])

  const box = useBuyBox(product, { initialQuantity: arrival.quantity, initialColor: arrival.color })
  const { selectedVariant, madeToOrder, isOwnProduct, outOfStock, stock } = box

  useEffect(() => {
    const el = titleRef.current
    // A hidden line is a full line: tall Arabic letters overflow the box by a few pixels
    if (el) setTitleCut(el.scrollHeight > el.clientHeight + 12)
  }, [product?.name])

  const axes      = product?.selectable_axes ?? []
  const variants  = product?.variants ?? []
  const colorAxis = axes.find(a => a.type === 'color')
  const selectedColorKey = colorAxis ? box.selectedOptions[colorAxis.slug] : undefined

  // One gallery with every photo: each color's set (swatch order, sizes share a color's
  // photos) + the general photos. Built once per product, so tapping a swatch scrolls to
  // that color instead of reshuffling the photos under the buyer's finger.
  const gallerySlides = useMemo(() => {
    if (!product) return []
    const colorAx = product.has_variants ? product.selectable_axes?.find(a => a.type === 'color') : undefined
    const colors: GalleryColor[] = colorAx
      ? (colorAx.options as ColorOption[]).map(o => {
          const key = o.group_key ?? String(o.id)
          return { key, label: o.value, images: product.color_images?.[key] ?? product.color_images?.[String(o.id)] ?? [] }
        })
      : []
    const general = product.images
      .filter(i => !i.color_option_id && !i.variant_id)
      .map(i => resolveImg(i.url ?? i.image_path))
      .filter(Boolean) as string[]
    const slides = buildGallerySlides(colors, general, galleryLeadColor)
    if (slides.length > 0) return slides
    const primary = resolveImg(product.primary_image_url)
    return primary ? [{ src: primary, colorKey: null, colorLabel: null }] : []
  }, [product, galleryLeadColor])

  // Same prices as cart/checkout: the promotion applies to the selected variant too,
  // and the crossed-out price is the current price (product or variant).
  const effectivePrice = selectedVariant
    ? (activePromotion && selectedVariant.effective_price != null ? selectedVariant.effective_price : selectedVariant.price)
    : (activePromotion && product?.effective_price != null)
      ? product.effective_price
      : (product?.price ?? 0)

  const originalPrice = selectedVariant
    ? Number((selectedVariant as { original_price?: number }).original_price ?? selectedVariant.price)
    : Number(product?.original_price ?? product?.price ?? 0)

  // The selected line (variant or product) as the shared price/badge components read it
  const linePrice: PricedProduct = {
    price:          effectivePrice as number,
    final_price:    effectivePrice as number,
    original_price: originalPrice,
    promo_type:     activePromotion ? (activePromotion.is_flash_sale ? 'flash_sale' : 'promotion') : null,
    // Server's -X% for this exact line (same number as cards, cart and checkout)
    discount_percent: activePromotion
      ? ((selectedVariant as { discount_percent?: number | null } | undefined)?.discount_percent
          ?? (product as { discount_percent?: number | null } | null)?.discount_percent ?? null)
      : null,
    is_pack:        product?.is_pack ?? false,
    pack_quantity:  product?.pack_quantity ?? null,
  }
  const discount = promoPricing(linePrice)

  const variantPrices = variants.map(v => Number(activePromotion && v.effective_price != null ? v.effective_price : v.price))
  const fromPrice = !!product?.offer_badge && !selectedVariant && new Set(variantPrices).size > 1 ? Math.min(...variantPrices) : null
  const unitPrice = fromPrice ?? Number(effectivePrice)
  const total = useTotalLabel(box, unitPrice, fromPrice !== null)

  const lowStock  = stock > 0 && stock <= 10
  const favorited = product ? isFavorited(product.id, selectedVariant?.id ?? null) : false
  const handleToggleFavorite = () => { if (product) toggleFavorite(product.id, selectedVariant?.id ?? null) }

  const attrEntries   = product?.attribute_data ? Object.values(product.attribute_data) : []
  const hasAttributes = attrEntries.length > 0

  if (loading) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f9fafb' }}>
      <BrandLoader variant="section" label={t('loading')} />
    </div>
  )

  if (error || !product) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f9fafb' }}>
      <div style={{ textAlign: 'center' }}>
        <p style={{ fontSize: 18, fontWeight: 800, color: '#111', margin: '0 0 8px' }}>{t('notFound')}</p>
        <Link href="/shop" style={{ color: '#dc2626', fontWeight: 700, fontSize: 14 }}>{t('backToShop')}</Link>
      </div>
    </div>
  )

  const roundButton: React.CSSProperties = { width: 40, height: 40, flexShrink: 0, borderRadius: '50%', border: '1px solid #e5e7eb', background: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }
  const sellerName = product.is_platform_product ? "CHOOSE'Tounsi" : (product.seller?.business_name ?? product.seller?.name ?? '')

  const breadcrumb = (className: string) => (
    <nav className={className} aria-label={t('breadcrumb')} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: '#94a3b8', flexWrap: 'wrap' }}>
      <Link href="/" style={{ color: '#64748b', textDecoration: 'none' }}>{tc('home')}</Link>
      <ChevronRight size={11} className="rtl-flip" />
      <Link href="/shop" style={{ color: '#64748b', textDecoration: 'none' }}>{t('shop')}</Link>
      {product.category && (
        <>
          <ChevronRight size={11} className="rtl-flip" />
          <Link href={`/category/${product.category.slug}`} style={{ color: '#64748b', textDecoration: 'none' }}>{product.category.name}</Link>
        </>
      )}
      <ChevronRight size={11} className="rtl-flip" />
      <span style={{ color: '#374151', fontWeight: 600 }}>{product.name}</span>
    </nav>
  )

  return (
    <>
      <style>{`
        @keyframes spin{to{transform:rotate(360deg)}}
        .tab-btn:hover{color:#dc2626!important}
        .qty-btn:hover:not(:disabled){background:#dc2626!important;color:#fff!important}
        .trust-item{display:flex;align-items:flex-start;gap:10px;padding:12px 16px;border-bottom:1px solid #f1f5f9}
        .trust-item:last-child{border-bottom:none}
        .pd-buybtn:hover:not(:disabled){filter:brightness(0.94)}
        .pd-grid{max-width:1280px;margin:0 auto;padding:20px 24px 48px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-areas:"media head" "media buy";grid-template-rows:auto 1fr;column-gap:32px;align-items:start}
        .pd-head{grid-area:head;min-width:0}
        .pd-media{grid-area:media;min-width:0}
        .pd-buy{grid-area:buy;min-width:0}
        .pd-title{font-size:24px;font-weight:900;color:#0f172a;margin:0;line-height:1.22}
        .pd-crumbs--low{display:none!important}
        .buy-bar{display:none}
        @media(min-width:901px){.pd-media .pg-frame{aspect-ratio:auto;height:min(calc(100svh - 150px),760px);min-height:420px}}
        @media(max-width:900px){
          .pd-grid{grid-template-columns:minmax(0,1fr);grid-template-areas:"head" "media" "buy";grid-template-rows:none;row-gap:10px;padding:10px 14px 24px}
          .pd-crumbs--top{display:none}
          .pd-crumbs--low{display:flex!important;margin-top:18px}
          .pd-title{font-size:19px}
          .pd-title--cut{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
          .pd-store-link{display:none!important}
          /* The photo leaves room for the price and the first offers; the whole product stays in view */
          .pd-media .pg-frame{aspect-ratio:auto;height:clamp(220px,40svh,460px)}
          .pd-media .pg-dots{margin-top:8px}
        }
        /* Phones: total + Order stuck to the bottom */
        @media(max-width:768px){
          .pd-order,.pd-total{display:none!important}
          .pd-sticky{display:flex;position:fixed;inset-inline:0;bottom:0;z-index:900;background:#fff;border-top:1px solid #e5e7eb;box-shadow:0 -6px 20px rgba(15,23,42,.08);padding:8px 14px calc(8px + env(safe-area-inset-bottom));gap:14px;align-items:center}
        }
      `}</style>

      <div style={{ minHeight: '100vh', background: '#f9fafb', fontFamily: "var(--ct-barlow), sans-serif" }}>
        <div className="pd-crumbs--top" style={{ background: '#fff', borderBottom: '1px solid #f1f5f9' }}>
          <div style={{ maxWidth: 1280, margin: '0 auto', padding: '10px 24px' }}>{breadcrumb('')}</div>
        </div>

        <div className="pd-grid">
          {/* ── Name and seller: above the photo on phones ── */}
          <header className="pd-head">
            <h1 ref={titleRef} className={`pd-title${titleOpen ? '' : ' pd-title--cut'}`} dir="auto">{product.name}</h1>
            {(titleCut || titleOpen) && (
              <button type="button" onClick={() => setTitleOpen(o => !o)}
                style={{ background: 'none', border: 'none', padding: '2px 0', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 800, color: '#db142e' }}>
                {titleOpen ? t('seeLess') : t('seeMore')}
              </button>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
              <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg,#dc2626,#7f1d1d)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 12, fontWeight: 800, overflow: 'hidden', flexShrink: 0 }}>
                {product.is_platform_product
                  ? <img src="/logo.png" alt={tc('logoAlt')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : product.seller?.avatar && !sellerImgErr
                    ? <img src={product.seller.avatar} alt="" onError={() => setSellerImgErr(true)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : sellerName.charAt(0).toUpperCase()}
              </div>
              <span style={{ display: 'flex', alignItems: 'baseline', gap: 5, minWidth: 0, fontSize: 13, fontWeight: 700, color: '#475569' }}>
                <span style={{ whiteSpace: 'nowrap' }}>{t('soldBy')}</span>
                {!product.is_platform_product && product.seller ? (
                  <Link href={`/sellers/${product.seller.id}`} title={t('visitStore')}
                    style={{ color: '#dc2626', fontWeight: 900, textDecoration: 'underline', textUnderlineOffset: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {sellerName}
                  </Link>
                ) : <span style={{ color: '#dc2626', fontWeight: 900 }}>{sellerName}</span>}
              </span>
              <span style={{ fontSize: 10.5, fontWeight: 800, background: 'rgba(220,38,38,0.08)', color: '#dc2626', border: '1px solid rgba(220,38,38,0.2)', padding: '1px 7px', borderRadius: 999, whiteSpace: 'nowrap' }}>
                {product.is_platform_product ? t('official') : t('verified')}
              </span>
              {!product.is_platform_product && product.seller && (
                <Link className="pd-store-link" href={`/sellers/${product.seller.id}`} style={{ display: 'flex', alignItems: 'center', gap: 2, fontSize: 12, fontWeight: 800, color: '#dc2626', textDecoration: 'none', whiteSpace: 'nowrap' }}>
                  {t('visitStore')} <ChevronRight size={12} className="rtl-flip" />
                </Link>
              )}
              <span style={{ display: 'flex', gap: 6, marginInlineStart: 'auto' }}>
                <button type="button" onClick={() => navigator.share?.({ title: product.name, url: window.location.href })} aria-label={tc('share')} title={tc('share')} style={roundButton}>
                  <Share2 size={16} />
                </button>
                <button type="button" onClick={handleToggleFavorite} aria-label={favorited ? t('removeFavorite') : t('addFavorite')} aria-pressed={favorited}
                  style={{ ...roundButton, border: `1.5px solid ${favorited ? '#dc2626' : '#e5e7eb'}` }}>
                  <Heart size={16} fill={favorited ? '#dc2626' : 'none'} stroke={favorited ? '#dc2626' : '#94a3b8'} />
                </button>
              </span>
            </div>
          </header>

          {/* One-way: selection → gallery (selectedColorKey, galleryFocus). No setter goes in. */}
          <div className="pd-media">
            <ProductGallery key={product.id} slides={gallerySlides} productName={product.name}
              selectedColorKey={selectedColorKey}
              focusRequest={galleryFocus}
              onPreviewChange={setPreviewColorKey} />
          </div>

          <div className="pd-buy">
            {/* Price */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              {fromPrice !== null
                ? <span style={{ fontSize: 28, fontWeight: 900, color: '#0f172a' }}>{to('from', { price: format.price(fromPrice) })}</span>
                : <ProductPrice product={linePrice} size="xl" pack style={{ gap: 10 }} />}
              {discount.hasDiscount && fromPrice === null && <DiscountBadge percent={discount.percent} />}
              {(selectedVariant as { price_override?: unknown } | undefined)?.price_override != null && !activePromotion && (
                <span style={{ fontSize: 12, color: '#94a3b8' }}>{t('variantPrice')}</span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', margin: '4px 0 10px', fontSize: 12.5, fontWeight: 700 }}>
              {(product.reviews_count ?? 0) > 0 && product.avg_rating != null ? (
                <a href="#reviews" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#64748b', textDecoration: 'none' }}>
                  <Star size={13} fill="#f59e0b" stroke="#f59e0b" />
                  {t('ratingReviews', { rating: format.number(product.avg_rating, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), count: product.reviews_count ?? 0 })}
                </a>
              ) : <span style={{ color: '#94a3b8' }}>{t('noReviews')}</span>}
              {madeToOrder
                ? <MadeToOrderBadge />
                : <span style={{ color: outOfStock ? '#dc2626' : lowStock ? '#d97706' : '#198f41' }}>
                    {outOfStock ? tc('outOfStock') : lowStock ? t('lowStock', { count: stock }) : t('inStock', { count: stock })}
                  </span>}
            </div>
            {product.is_pack && product.pack_contents && (
              <p style={{ fontSize: 13, color: '#374151', margin: '0 0 10px' }}>
                <span style={{ fontWeight: 700 }}>{t('packContents')}:</span> {product.pack_contents}
              </p>
            )}

            {activePromotion && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12, padding: '8px 12px', background: 'rgba(219,20,46,0.06)', border: '1px solid rgba(219,20,46,0.18)', borderRadius: 10 }}>
                <span style={{ fontSize: 12.5, fontWeight: 800, color: '#334155' }}>{activePromotion.is_flash_sale ? '⚡' : '🏷️'} {activePromotion.name}</span>
                {activePromotion.is_flash_sale && (
                  <>
                    <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>{t('endsIn')}</span>
                    <CountdownTimer endsAt={activePromotion.ends_at} compact onExpire={() => setActivePromotion(null)} />
                  </>
                )}
                {activePromotion.flash_stock_remaining !== null && (
                  <span style={{ fontSize: 11.5, color: '#dc2626', fontWeight: 800, marginInlineStart: 'auto' }}>
                    {t('flashStockLeft', { count: activePromotion.flash_stock_remaining })}
                  </span>
                )}
              </div>
            )}

            <BuyChoices box={box} product={product} colorImages={product.color_images} fallbackImage={resolveImg(product.primary_image_url)}
              previewColorKey={previewColorKey}
              // variant → gallery: show the tapped color's first photo
              onColorPick={value => setGalleryFocus(f => ({ colorKey: value, nonce: (f?.nonce ?? 0) + 1 }))} />

            {isOwnProduct ? (
              <div style={{ minHeight: 52, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(99,102,241,0.06)', border: '2px dashed rgba(99,102,241,0.35)', borderRadius: 12, color: '#6366f1', fontWeight: 800, fontSize: 13, marginBottom: 20 }}>
                {t('ownProduct')}
              </div>
            ) : (
              <>
                <p className="pd-total" style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', margin: '0 0 8px' }}>
                  <span style={{ fontSize: 14, fontWeight: 800, color: '#64748b' }}>{tc('total')}</span>
                  <span style={{ fontSize: 22, fontWeight: 900, color: '#0f172a' }} aria-live="polite">{total}</span>
                  <span style={{ fontSize: 12.5, fontWeight: 800, color: '#198f41', marginInlineStart: 'auto' }}>{t('codNote')}</span>
                </p>
                <div className="pd-actions" style={{ display: 'flex', gap: 10, marginBottom: 20, alignItems: 'center' }}>
                  <button type="button" className="pd-buybtn pd-order" onClick={box.order} disabled={outOfStock || box.ordering}
                    style={{ flex: 1.3, height: 54, background: outOfStock ? '#e5e7eb' : '#db142e', color: outOfStock ? '#64748b' : '#fff', border: 'none', borderRadius: 14, cursor: outOfStock ? 'not-allowed' : 'pointer', fontWeight: 900, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontFamily: 'inherit' }}>
                    {box.ordering ? <BrandLoader variant="inline" size={18} /> : outOfStock ? tc('outOfStock') : t('order')}
                  </button>
                  <button type="button" className="pd-buybtn" onClick={box.addToBasket} disabled={outOfStock || box.adding}
                    style={{ flex: 1, height: 54, background: box.added ? 'rgba(16,185,129,0.08)' : '#fff', color: outOfStock ? '#94a3b8' : box.added ? '#059669' : '#db142e', border: `2px solid ${outOfStock ? '#e5e7eb' : box.added ? '#10b981' : '#db142e'}`, borderRadius: 14, cursor: outOfStock ? 'not-allowed' : 'pointer', fontWeight: 900, fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontFamily: 'inherit' }}>
                    {box.adding ? <BrandLoader variant="inline" size={18} style={{ color: '#db142e' }} /> : box.added ? <><CheckCircle size={18} />{tc('added')}</> : <><ShoppingCart size={18} />{outOfStock ? tc('outOfStock') : tc('addToCart')}</>}
                  </button>
                </div>
              </>
            )}

            {/* ── Below the buttons: delivery, returns, packs, description, details ── */}
            <div style={{ marginBottom: 16 }}>
              {madeToOrder ? <MadeToOrderBlock preparationDays={product.preparation_days} /> : <DeliveryEstimateBox />}
              {/* Only the "free delivery" badge; a separate delivery fee is shown in the cart and at checkout */}
              {product.free_delivery && <div style={{ marginTop: 8 }}><FreeDeliveryBadge size="md" free /></div>}
              {product.returns_mode === 'defect_only' && (
                <p style={{ margin: '8px 0 0', fontSize: 12.5, fontWeight: 700, color: '#b45309', lineHeight: 1.45 }}>
                  🔁 {t('returnsDefectOnly')}
                </p>
              )}
            </div>

            <PacksOnProduct packs={product.in_packs ?? []} />

            {product.short_description && (
              <p style={{ fontSize: 14, color: '#64748b', lineHeight: 1.6, margin: '0 0 16px', fontWeight: 500 }}>{product.short_description}</p>
            )}

            <div style={{ background: '#fff', borderRadius: 16, border: '1px solid #f1f5f9', overflow: 'hidden', marginBottom: 20 }}>
              {[
                {
                  icon: <Truck size={18} color="#10b981" />,
                  // "Free" only for a product whose delivery really is free
                  title: product.free_delivery === false ? t('trustDelivery') : t('freeDelivery'),
                  desc: product.free_delivery === false ? t('trustDeliveryFeesDesc') : t('trustFreeDeliveryDesc'),
                },
                { icon: <Shield size={18} color="#f59e0b" />,      title: t('trustPayment'),  desc: t('trustPaymentDesc') },
                { icon: <CheckCircle size={18} color="#dc2626" />, title: t('trustSeller'),   desc: t('trustSellerDesc') },
              ].map(({ icon, title, desc }) => (
                <div key={title} className="trust-item">
                  <div style={{ flexShrink: 0, marginTop: 1 }}>{icon}</div>
                  <div>
                    <p style={{ fontWeight: 800, fontSize: 13, color: '#111', margin: '0 0 2px' }}>{title}</p>
                    <p style={{ fontSize: 12, color: '#64748b', margin: 0, fontWeight: 500 }}>{desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ background: '#fff', borderRadius: 16, border: '1px solid #f1f5f9', overflow: 'hidden' }}>
              <div role="tablist" style={{ display: 'flex', borderBottom: '1px solid #f1f5f9' }}>
                {([
                  { key: 'description', label: t('tabDescription') },
                  { key: 'attributes',  label: t('tabSpecs'), hidden: !hasAttributes },
                  { key: 'details',     label: t('tabDetails') },
                ] as { key: 'description' | 'details' | 'attributes'; label: string; hidden?: boolean }[])
                  .filter(tb => !tb.hidden)
                  .map(tb => (
                    <button key={tb.key} role="tab" aria-selected={tab === tb.key} className="tab-btn" onClick={() => setTab(tb.key)}
                      style={{ flex: 1, height: 44, border: 'none', background: 'transparent', cursor: 'pointer', fontWeight: 700, fontSize: 13, color: tab === tb.key ? '#dc2626' : '#94a3b8', borderBottom: `2px solid ${tab === tb.key ? '#dc2626' : 'transparent'}`, fontFamily: 'inherit' }}>
                      {tb.label}
                    </button>
                  ))}
              </div>
              <div style={{ padding: '16px 20px' }}>
                {tab === 'description' && (
                  <p style={{ fontSize: 14, color: '#374151', lineHeight: 1.7, margin: 0, fontWeight: 500, whiteSpace: 'pre-line' }}>
                    {product.description ?? product.short_description ?? t('noDescription')}
                  </p>
                )}
                {tab === 'attributes' && hasAttributes && (
                  <div>{attrEntries.map(attr => <AttributeRow key={attr.slug} attr={attr} />)}</div>
                )}
                {tab === 'details' && (
                  <div>
                    {[
                      { label: t('detailCategory'),    value: product.category?.name ?? '—' },
                      { label: t('detailSubcategory'), value: product.subcategory?.name ?? '—' },
                      { label: t('detailSku'),         value: selectedVariant?.sku ?? product.sku ?? t('na') },
                      { label: t('detailStock'),       value: madeToOrder ? td('madeToOrder') : t('units', { count: stock }) },
                      { label: t('detailSeller'),      value: product.is_platform_product ? t('platformSeller') : (sellerName || '—') },
                      { label: t('detailViews'),       value: format.number(product.views ?? 0) },
                    ].map(({ label, value }) => (
                      <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid #f8fafc' }}>
                        <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 700 }}>{label}</span>
                        <span style={{ fontSize: 13, color: '#111', fontWeight: 700 }}>{value}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {breadcrumb('pd-crumbs--low')}
          </div>
        </div>
      </div>
      {/* Phones: always-visible total + Order (CSS hides it from 769px) */}
      {!isOwnProduct && <BuyBar box={box} unitPrice={unitPrice} unitFrom={fromPrice !== null} className="pd-sticky" />}
      <div id="reviews"><ProductReviewsSection slug={slug} /></div>
      <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 16px' }}>
        <AdStrip placement="product_similar" title="similarTitle" query={{ contextProductId: product.id }} />
      </div>
      <ProductRecommendations slug={slug} sellerId={product.seller?.id} />
    </>
  )
}
