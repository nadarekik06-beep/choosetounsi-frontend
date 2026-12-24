'use client'

import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Heart, ShoppingCart, ChevronRight, Star, Shield, Truck,
  Share2, Minus, Plus,
  CheckCircle, Zap, Check,
} from 'lucide-react'
import ProductGallery, { type GalleryFocusRequest } from '@/app/components/product/gallery/ProductGallery'
import { buildGallerySlides, type GalleryColor } from '@/app/components/product/gallery/gallerySlides'
import { useCart } from '@/context/CartContext'
import { getUser } from '@/lib/auth'
import { trackView } from '@/lib/tracking'
import type { ProductVariant, SelectableAxis } from '@/lib/shopApi'
import ProductRecommendations from 'app/components/ProductRecommendations'
import AdStrip from '@/components/ads/AdStrip'
import CountdownTimer from '@/app/components/promotions/CountdownTimer'
import ProductPrice, { ProductPromoBadges, type PricedProduct } from '@/app/components/promotions/ProductPrice'
import FreeDeliveryBadge from '@/app/components/product/FreeDeliveryBadge'
import DeliveryEstimateBox from '@/app/components/delivery/DeliveryEstimateBox'
import MadeToOrderBlock from '@/app/components/delivery/MadeToOrderBlock'
import MadeToOrderBadge from '@/app/components/delivery/MadeToOrderBadge'
import { MTO_MAX_PER_LINE } from '@/lib/madeToOrder'
import ProductReviewsSection from '@/app/components/reviews/ProductReviewsSection';
import { useLocale, useTranslations } from 'next-intl'
import OfferCards from '@/components/offers/OfferCards'
import PiecePicker, { scrollToPiece, type OpenPiece } from '@/components/offers/PiecePicker'
import VariantSelector from '@/components/product/VariantSelector'
import { optionAvailable, selectionOf, settlePieces, singleOptions, variantFor, type ColorOption, type Selection } from '@/lib/variantSelection'
import PacksOnProduct from '@/components/offers/PacksOnProduct'
import { fetchOffer, groupUnits, type OfferBlock, type PackOnProduct } from '@/lib/offers'
import { useFormat } from '@/lib/i18n/useFormat'
import BrandLoader from '@/components/brand/BrandLoader'
import { usePageLoading } from '@/components/brand/NavigationLoader'
import { API_BASE, STORAGE_URL } from '@/lib/constants'
import { sortSizeOptions } from '@/lib/sizes'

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
  const to     = useTranslations('offers')
  const locale = useLocale()
  const t      = useTranslations('product')
  const tc     = useTranslations('common')
  const format = useFormat()
  const params = useParams()
  const router = useRouter()
  const slug   = params?.slug as string

  const { addToCart, isFavorited, toggleFavorite, cartLoading, mustLogIn } = useCart()

  const [product,         setProduct]         = useState<Product | null>(null)
  const [loading,         setLoading]         = useState(true)
  // holds the navigation loader until the first load is done
  usePageLoading(loading)
  const [error,           setError]           = useState(false)
  const [quantity,        setQuantity]        = useState(1)
  const [addedToCart,     setAddedToCart]     = useState(false)
  const [tab,             setTab]             = useState<'description' | 'details' | 'attributes'>('description')
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({})
  // Quantity offer (cards, per-piece colors / sizes)
  const [offer, setOffer] = useState<OfferBlock | null>(null)
  // Pieces 2, 3… of the offer (piece 1 is selectedOptions); kept when the quantity changes
  const [extraPieces, setExtraPieces] = useState<Selection[]>([])
  const [openPiece, setOpenPiece] = useState<OpenPiece>('auto')
  const [flaggedPiece, setFlaggedPiece] = useState<number | null>(null)
  const [otherQuantity, setOtherQuantity] = useState(false)
  // The API said this product has nothing to offer right now (flash sale, better promotion)
  const [offerEmpty, setOfferEmpty] = useState(false)
  // Axes still to pick after a Buy / Add to cart tap (highlighted + scrolled to)
  const [missingAxes,     setMissingAxes]     = useState<string[]>([])
  const [shakeKey,        setShakeKey]        = useState(0)
  const [buyNowLoading,   setBuyNowLoading]   = useState(false)
  const [activePromotion, setActivePromotion] = useState<ActivePromotion | null>(null)
  const [sellerImgErr,    setSellerImgErr]    = useState(false)
  const buyNowRef = useRef(false)

  // ── Gallery state: kept apart from the selection on purpose ──────────────────
  // The selected variant (selectedOptions) changes ONLY in VariantSelector's onSelect,
  // i.e. when the buyer taps a swatch or a size. The gallery never receives
  // setSelectedOptions; it gets a one-way "show this color" request (galleryFocus) and
  // reports back only which color is ON SCREEN (previewColorKey), for display hints.
  // Never derive the selection from the gallery: a buyer who chose Noir and swipes onto
  // a white photo still buys Noir (cart, checkout and order use selectedVariant.id).
  const [galleryLeadColor, setGalleryLeadColor] = useState<string | undefined>(undefined)
  const [galleryFocus,     setGalleryFocus]     = useState<GalleryFocusRequest | null>(null)
  const [previewColorKey,  setPreviewColorKey]  = useState<string | null>(null)

  useEffect(() => {
    if (!slug) return
    setLoading(true)
    setSelectedOptions({})
    // ?qty=3: the quantity tapped in the product popup
    const wantedQuantity = Number(new URLSearchParams(window.location.search).get('qty'))
    setQuantity(wantedQuantity >= 1 && wantedQuantity <= 100 ? Math.floor(wantedQuantity) : 1)
    setOffer(null); setOfferEmpty(false); setExtraPieces([]); setOtherQuantity(false); setOpenPiece('auto'); setFlaggedPiece(null)
    setGalleryLeadColor(undefined)
    setGalleryFocus(null)
    setPreviewColorKey(null)
    setActivePromotion(null)
    fetch(`${API_BASE}/products/${slug}`, { headers: { Accept: 'application/json' } })
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(json => {
        const prod: Product = json.data
        setProduct(prod)
        trackView(prod.id)
        if (prod.promotion) {
          setActivePromotion(prod.promotion)
        }
        if (prod.has_variants && prod.selectable_axes?.length > 0) {
          const auto: Record<string, string> = {}
          // ?color=<attribute option id>: the color photo search matched (or any link to one color)
          const wanted = Number(new URLSearchParams(window.location.search).get('color'))
          for (const axis of prod.selectable_axes) {
            if (wanted && axis.type === 'color') {
              const o = (axis.options as ColorOption[]).find(o => o.id === wanted || o.ids?.includes(wanted))
              if (o) { auto[axis.slug] = o.group_key ?? String(o.id); continue }
            }
            if (axis.options.length === 1) {
              if (axis.type === 'color') {
                const o = axis.options[0] as ColorOption
                auto[axis.slug] = o.group_key ?? String(o.id)
              } else {
                auto[axis.slug] = String(axis.options[0].id)
              }
            }
          }
          if (Object.keys(auto).length > 0) setSelectedOptions(auto)
          // The color selected on arrival leads the gallery order
          const colorSlug = prod.selectable_axes.find(a => a.type === 'color')?.slug
          setGalleryLeadColor(colorSlug ? auto[colorSlug] : undefined)
        }
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [slug])

  const axes        = product?.selectable_axes ?? []
  const variants    = product?.variants ?? []
  const hasVariants = product?.has_variants ?? false
  const colorAxis   = axes.find(a => a.type === 'color')

  const selectedColorKey = colorAxis ? selectedOptions[colorAxis.slug] : undefined

  const selectedVariant = hasVariants ? variantFor(axes, variants, selectedOptions) : undefined

  const isOptionAvailable = useCallback((axisSlug: string, selectionValue: string): boolean =>
    // out of stock: greyed, not clickable
    optionAvailable(axes, variants, selectedOptions, !!product?.is_made_to_order, axisSlug, selectionValue),
  [variants, selectedOptions, axes, product?.is_made_to_order])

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

  const currentUser    = getUser()
  const isOwnProduct   = !!(currentUser && product && currentUser.id === product.seller?.id)
  const madeToOrder    = !!product?.is_made_to_order

  // ── Pieces of a quantity offer ─────────────────────────────────────────────
  // From 2 pieces, one block per piece replaces the normal selectors
  const pieceMode = !!offer && hasVariants && variants.length > 1 && quantity >= 2
  const pieces = pieceMode
    ? settlePieces(axes, variants, [selectedOptions, ...Array.from({ length: quantity - 1 }, (_, i) => extraPieces[i] ?? singleOptions(axes))], madeToOrder)
    : []
  const setPieces = (next: Selection[]) => {
    setSelectedOptions(next[0])
    setExtraPieces(prev => [...next.slice(1), ...prev.slice(next.length - 1)])
  }
  const totalStock = variants.reduce((s, v) => s + v.stock, 0)

  const effectiveStock = madeToOrder ? MTO_MAX_PER_LINE : pieceMode
    ? totalStock
    : selectedVariant
      ? selectedVariant.stock
      : hasVariants
        ? totalStock
        : (product?.stock ?? 0)

  // Same prices as cart/checkout: the promotion applies to the selected variant too,
  // and the crossed-out price is the current price (product or variant).
  const effectivePrice = selectedVariant
    ? (activePromotion && selectedVariant.effective_price != null ? selectedVariant.effective_price : selectedVariant.price)
    : (activePromotion && product?.effective_price != null)
      ? product.effective_price
      : (product?.price ?? 0)

  const originalPrice = selectedVariant
    ? Number(selectedVariant.original_price ?? selectedVariant.price)
    : Number(product?.original_price ?? product?.price ?? 0)

  // The selected line (variant or product) as the shared price/badge components read it
  const linePrice: PricedProduct = {
    price:          effectivePrice,
    final_price:    effectivePrice,
    original_price: originalPrice,
    promo_type:     activePromotion ? (activePromotion.is_flash_sale ? 'flash_sale' : 'promotion') : null,
    // Server's -X% for this exact line (same number as cards, cart and checkout)
    discount_percent: activePromotion
      ? ((selectedVariant as { discount_percent?: number | null } | null)?.discount_percent
          ?? (product as { discount_percent?: number | null } | null)?.discount_percent ?? null)
      : null,
    is_pack:        product?.is_pack ?? false,
    pack_quantity:  product?.pack_quantity ?? null,
  }

  const variantPrices = variants.map(v => Number(activePromotion && v.effective_price != null ? v.effective_price : v.price))
  const fromPrice = !!product?.offer_badge && !selectedVariant && new Set(variantPrices).size > 1 ? Math.min(...variantPrices) : null

  const outOfStock = effectiveStock <= 0
  const lowStock   = effectiveStock > 0 && effectiveStock <= 10
  const favorited  = product ? isFavorited(product.id, selectedVariant?.id ?? null) : false

  /** A required option is missing: scroll to the first one and shake it. Returns true when blocked. */
  const flagMissingOptions = (): boolean => {
    if (pieceMode) {
      const i = pieces.findIndex(p => !variantFor(axes, variants, p))
      if (i < 0) return false
      setOpenPiece(i); setFlaggedPiece(i); scrollToPiece(i)
      return true
    }
    if (!hasVariants || selectedVariant) return false
    const missing = axes.filter(a => selectedOptions[a.slug] === undefined).map(a => a.slug)
    // Every axis picked but no variant matches: flag them all
    const flagged = missing.length > 0 ? missing : axes.map(a => a.slug)
    setMissingAxes(flagged)
    setShakeKey(k => k + 1)
    const el = document.querySelector<HTMLElement>(`[data-axis="${CSS.escape(flagged[0])}"]`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    return true
  }

  const handleAddToCart = async () => {
    if (!product || outOfStock) return
    if (mustLogIn()) { router.push('/auth/login?redirect=' + window.location.pathname); return }
    if (flagMissingOptions()) return
    setMissingAxes([])
    for (const piece of groupUnits(units)) {
      if (!await addToCart(product.id, piece.quantity, piece.variant_id)) return
    }
    setAddedToCart(true)
    setTimeout(() => setAddedToCart(false), 2500)
  }

  const handleBuyNow = async () => {
    if (!product || outOfStock || buyNowLoading || buyNowRef.current) return
    if (mustLogIn()) { router.push('/auth/login?redirect=' + window.location.pathname); return }
    if (flagMissingOptions()) return
    if (!madeToOrder && !pieceMode && selectedVariant && selectedVariant.stock <= 0) return
    buyNowRef.current = true; setBuyNowLoading(true); setMissingAxes([])
    try {
      const qp = new URLSearchParams({ buy_now: '1', product_slug: product.slug, quantity: String(quantity) })
      if (units[0]) qp.set('variant_id', String(units[0]))
      if (new Set(units).size > 1) qp.set('pieces', units.join(','))
      await new Promise(r => setTimeout(r, 180))
      router.push(`/checkout?${qp.toString()}`)
    } finally { setBuyNowLoading(false); buyNowRef.current = false }
  }

  // ── Quantity offer: cards and amounts come from the API for the chosen pieces ──
  // Variant id of each piece; 0 = not chosen yet (the API prices it as "from")
  const units = pieceMode
    ? pieces.map(p => variantFor(axes, variants, p)?.id ?? 0)
    : Array<number>(quantity).fill(selectedVariant?.id ?? 0)
  const unitsKey = units.join(',')
  const offerProductId = product && !isOwnProduct && product.offer_badge ? product.id : null
  useEffect(() => {
    if (!offerProductId) { setOffer(null); return }
    const ctl = new AbortController()
    fetchOffer(offerProductId, unitsKey.split(',').map(Number), locale, ctl.signal)
      .then(o => { setOffer(o); setOfferEmpty(!o) }).catch(() => {})
    return () => ctl.abort()
  }, [offerProductId, unitsKey, locale])
  const maxCard = offer ? Math.max(...offer.cards.map(c => c.quantity)) : 0
  // With an offer, the cards follow the price and options directly; the rest moves under the buttons.
  // Known from the product itself, so the page does not jump when the cards arrive.
  const offerLayout = !!offer || (!!offerProductId && !offerEmpty)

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

  // Blocks of the buy column that change place when the product has a quantity offer
  const deliveryBlock = madeToOrder
    ? <MadeToOrderBlock preparationDays={product.preparation_days} />
    : <DeliveryEstimateBox />
  const skuLine = product.sku ? (
    <p style={{ fontSize: 11, color: '#94a3b8', margin: '6px 0 0', fontFamily: 'monospace' }}>
      {t('sku', { sku: selectedVariant?.sku ?? product.sku })}
    </p>
  ) : null
  const shortDescription = product.short_description ? (
    <p style={{ fontSize: 14, color: '#64748b', lineHeight: 1.6, margin: '0 0 20px', fontWeight: 500 }}>
      {product.short_description}
    </p>
  ) : null

  // The color / size selectors: before the quantity on an ordinary product, after the offer cards otherwise
  const selectorBlock = hasVariants && !pieceMode ? (
    <VariantSelector
      axes={axes}
      selectedOptions={selectedOptions}
      // The ONLY place the selection changes: an explicit tap on a swatch / size
      onSelect={(axisSlug, value) => {
        setMissingAxes(m => m.filter(s => s !== axisSlug))
        setSelectedOptions(prev => ({ ...prev, [axisSlug]: value }))
        // variant → gallery: show the tapped color's first photo
        if (axisSlug === colorAxis?.slug) {
          setGalleryFocus(f => ({ colorKey: value, nonce: (f?.nonce ?? 0) + 1 }))
        }
      }}
      isOptionAvailable={isOptionAvailable}
      missingAxes={missingAxes}
      shakeKey={shakeKey}
      previewColorKey={previewColorKey}
    />
  ) : null

  return (
    <>
      <style>{`
        @keyframes spin{to{transform:rotate(360deg)}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
        .thumb:hover{border-color:#dc2626!important}
        .tab-btn:hover{color:#dc2626!important}
        .qty-btn:hover{background:#dc2626!important;color:#fff!important;border-color:#dc2626!important}
        .trust-item{display:flex;align-items:flex-start;gap:10px;padding:12px 16px;border-bottom:1px solid #f1f5f9}
        .trust-item:last-child{border-bottom:none}
        .buy-now-btn:hover:not(:disabled){filter:brightness(0.94)}
        .add-cart-btn:hover:not(:disabled){background:rgba(219,20,46,0.05)!important}
        @media(max-width:900px){.pd-grid{grid-template-columns:1fr!important}}
        /* Phones: price + Buy now + cart in a bar stuck to the bottom */
        .pd-sticky{display:none}
        @media(max-width:768px){
          .pd-actions{display:none!important}
          .pd-sticky{display:flex;position:fixed;inset-inline:0;bottom:0;z-index:900;background:#fff;border-top:1px solid #e5e7eb;box-shadow:0 -6px 20px rgba(15,23,42,.08);padding:10px 16px calc(10px + env(safe-area-inset-bottom));gap:10px;align-items:center}
        }
      `}</style>

      <div style={{ minHeight: '100vh', background: '#f9fafb', fontFamily: "var(--ct-barlow), sans-serif" }}>
        <div style={{ background: '#fff', borderBottom: '1px solid #f1f5f9' }}>
          <nav aria-label={t('breadcrumb')} style={{ maxWidth: 1280, margin: '0 auto', padding: '10px 24px', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#94a3b8', flexWrap: 'wrap' }}>
            <Link href="/" style={{ color: '#94a3b8', textDecoration: 'none' }}>{tc('home')}</Link>
            <ChevronRight size={11} />
            <Link href="/shop" style={{ color: '#94a3b8', textDecoration: 'none' }}>{t('shop')}</Link>
            {product.category && (
              <>
                <ChevronRight size={11} />
                <Link href={`/category/${product.category.slug}`} style={{ color: '#94a3b8', textDecoration: 'none' }}>{product.category.name}</Link>
              </>
            )}
            <ChevronRight size={11} />
            <span style={{ color: '#374151', fontWeight: 600 }}>{product.name}</span>
          </nav>
        </div>

        <div className="pd-grid" style={{ maxWidth: 1280, margin: '0 auto', padding: '24px 24px 48px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32, alignItems: 'start' }}>
          {/* One-way: selection → gallery (selectedColorKey, galleryFocus). No setter goes in. */}
          <ProductGallery key={product.id} slides={gallerySlides} productName={product.name}
            selectedColorKey={selectedColorKey}
            focusRequest={galleryFocus}
            onPreviewChange={setPreviewColorKey}
            badge={<ProductPromoBadges product={linePrice} size="lg" style={{ top: 12, insetInlineStart: 12 }} />} />

          <div style={{ animation: 'fadeUp 0.4s ease 0.1s both' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              {product.category && (
                <Link href={`/category/${product.category.slug}`}
                  style={{ fontSize: 11, fontWeight: 800, color: '#dc2626', background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.2)', padding: '3px 10px', borderRadius: 999, textDecoration: 'none', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  {product.category.name}
                </Link>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
              <h1 style={{ fontSize: 22, fontWeight: 900, color: '#0f172a', margin: 0, lineHeight: 1.25, flex: 1 }}>{product.name}</h1>
              <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                <button onClick={() => navigator.share?.({ title: product.name, url: window.location.href })} aria-label={tc('share')} title={tc('share')}
                  style={{ width: 36, height: 36, borderRadius: '50%', border: '1px solid #e5e7eb', background: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>
                  <Share2 size={15} />
                </button>
                <button onClick={handleToggleFavorite} aria-label={favorited ? t('removeFavorite') : t('addFavorite')} aria-pressed={favorited}
                  style={{ width: 36, height: 36, borderRadius: '50%', border: `1.5px solid ${favorited ? '#dc2626' : '#e5e7eb'}`, background: favorited ? 'rgba(220,38,38,0.06)' : '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s' }}>
                  <Heart size={15} fill={favorited ? '#dc2626' : 'none'} stroke={favorited ? '#dc2626' : '#94a3b8'} strokeWidth={2} />
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 14 }}>
              {(product.reviews_count ?? 0) > 0 && product.avg_rating != null ? (
                <>
                  {[1,2,3,4,5].map(i => <Star key={i} size={13} fill={i <= Math.round(product.avg_rating ?? 0) ? '#f59e0b' : 'none'} stroke="#f59e0b" strokeWidth={1.5} />)}
                  <span style={{ fontSize: 12, color: '#64748b', marginInlineStart: 4 }}>{t('ratingReviews', { rating: format.number(product.avg_rating, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), count: product.reviews_count ?? 0 })}</span>
                </>
              ) : (
                <span style={{ fontSize: 12, color: '#64748b' }}>{t('noReviews')}</span>
              )}
            </div>

            {product.is_platform_product ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
                <img
                  src="/logo.png"
                  alt={tc('logoAlt')}
                  style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'cover', border: '2px solid rgba(219,20,46,0.3)' }}
                  onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
                />
                <span style={{ fontSize: 12, fontWeight: 700, color: '#374151' }}>{t('soldBy')}</span>
                <span style={{ fontSize: 12, fontWeight: 800, color: '#dc2626' }}>CHOOSE'Tounsi</span>
                <span style={{ fontSize: 10, fontWeight: 700, background: 'rgba(220,38,38,0.08)', color: '#dc2626', border: '1px solid rgba(220,38,38,0.2)', padding: '2px 8px', borderRadius: 999 }}>{t('official')}</span>
              </div>
            ) : product.seller && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
                <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg,#dc2626,#7f1d1d)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 11, fontWeight: 800, overflow: 'hidden', flexShrink: 0 }}>
                  {product.seller.avatar && !sellerImgErr
                    ? <img src={product.seller.avatar} alt="" onError={() => setSellerImgErr(true)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : (product.seller.business_name ?? product.seller.name).charAt(0).toUpperCase()
                  }
                </div>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#374151' }}>{t('soldBy')}</span>
                <span style={{ fontSize: 12, fontWeight: 800, color: '#dc2626' }}>{product.seller.business_name ?? product.seller.name}</span>
                <span style={{ fontSize: 10, fontWeight: 700, background: 'rgba(220,38,38,0.08)', color: '#dc2626', border: '1px solid rgba(220,38,38,0.2)', padding: '2px 8px', borderRadius: 999 }}>{t('verified')}</span>
                <Link href={`/sellers/${product.seller.id}`} style={{ display: 'flex', alignItems: 'center', gap: 2, fontSize: 11, fontWeight: 800, color: '#dc2626', textDecoration: 'none', marginInlineStart: 'auto' }}>
                  {t('visitStore')} <ChevronRight size={12} />
                </Link>
              </div>
            )}

            <div style={{ height: 1, background: '#f1f5f9', margin: '16px 0' }} />

            {/* Promotion banner */}
            {activePromotion && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
                marginBottom: 14, padding: '10px 14px',
                background: activePromotion.is_flash_sale
                  ? 'linear-gradient(135deg,rgba(220,38,38,0.08),rgba(220,38,38,0.03))'
                  : 'rgba(219,20,46,0.06)',
                border: `1px solid ${activePromotion.is_flash_sale ? 'rgba(220,38,38,0.2)' : 'rgba(219,20,46,0.18)'}`,
                borderRadius: 10,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <ProductPromoBadges product={linePrice} inline />
                </div>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>{activePromotion.name}</span>
                {activePromotion.is_flash_sale && (
                  <>
                    <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>{t('endsIn')}</span>
                    <CountdownTimer endsAt={activePromotion.ends_at} compact onExpire={() => setActivePromotion(null)} />
                  </>
                )}
                {activePromotion.flash_stock_remaining !== null && (
                  <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 700, marginInlineStart: 'auto' }}>
                    {t('flashStockLeft', { count: activePromotion.flash_stock_remaining })}
                  </span>
                )}
              </div>
            )}

            {/* Price block */}
            <div style={{ marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                {fromPrice !== null
                  ? <span style={{ fontSize: 28, fontWeight: 900, color: '#0f172a' }}>{to('from', { price: format.price(fromPrice) })}</span>
                  : <ProductPrice product={linePrice} size="xl" pack style={{ gap: 10 }} />}
                {selectedVariant?.price_override && !activePromotion && (
                  <span style={{ fontSize: 12, color: '#94a3b8' }}>{t('variantPrice')}</span>
                )}
              </div>
              {product.is_pack && product.pack_contents && (
                <p style={{ fontSize: 13, color: '#374151', marginTop: 6 }}>
                  <span style={{ fontWeight: 700 }}>{t('packContents')}:</span> {product.pack_contents}
                </p>
              )}
              {/* Product page: only the "free delivery" badge; a separate delivery fee is shown in the cart and at checkout */}
              {product.free_delivery && <div style={{ marginTop: 8 }}><FreeDeliveryBadge size="md" free /></div>}
              {!offerLayout && <div style={{ marginTop: 12 }}>{deliveryBlock}</div>}
              {offerLayout && madeToOrder && <div style={{ marginTop: 8 }}><MadeToOrderBadge /></div>}
              {product.returns_mode === 'defect_only' && (
                <p style={{ margin: '6px 0 0', fontSize: 12.5, fontWeight: 700, color: '#b45309', lineHeight: 1.45 }}>
                  🔁 {t('returnsDefectOnly')}
                </p>
              )}
              {!offerLayout && skuLine}
            </div>

            {!offerLayout && shortDescription}

            {!offerLayout && selectorBlock}

            {/* Quantity offer: one card per quantity replaces the stepper (4+ under "other quantity") */}
            {offer && (
              <div style={{ marginBottom: 16 }}>
                <p style={{ fontSize: 15, fontWeight: 900, color: '#0f172a', margin: '0 0 14px' }}>{to('title')}</p>
                <OfferCards cards={offer.cards} selected={quantity} onSelect={n => { setOtherQuantity(false); setQuantity(n); setOpenPiece('auto'); setFlaggedPiece(null) }} />
                {!offer.cards.some(c => c.quantity === quantity) && offer.selection && offer.quantity === quantity && (
                  <p style={{ margin: '10px 0 0', fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
                    {to('pieces', { count: quantity })} : {offer.selection.from ? to('from', { price: format.price(offer.selection.total) }) : format.price(offer.selection.total)}
                    {!offer.selection.from && offer.selection.savings > 0 && <span style={{ color: '#198f41', marginInlineStart: 8 }}>{to('save', { amount: format.price(offer.selection.savings) })}</span>}
                  </p>
                )}
                {!otherQuantity && offer.cards.some(c => c.quantity === quantity) && (
                  <button type="button" onClick={() => { setOtherQuantity(true); setQuantity(Math.min(effectiveStock, maxCard + 1)) }}
                    style={{ marginTop: 10, background: 'none', border: 'none', padding: '6px 0', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 800, color: '#db142e', textDecoration: 'underline', textUnderlineOffset: 3 }}>
                    {to('otherQuantity')}
                  </button>
                )}
              </div>
            )}

            {(!offer || otherQuantity || !offer.cards.some(c => c.quantity === quantity)) && (
            <div style={{ marginBottom: 20 }}>
              <p style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#94a3b8', marginBottom: 10 }}>{tc('quantity')}</p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 0, width: 'fit-content', border: '1.5px solid #e5e7eb', borderRadius: 10, overflow: 'hidden' }}>
                <button className="qty-btn" onClick={() => setQuantity(q => Math.max(1, q - 1))} aria-label={t('decrease')}
                  style={{ width: 40, height: 40, border: 'none', background: '#f8fafc', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#374151', transition: 'all 0.15s' }}>
                  <Minus size={14} />
                </button>
                <span style={{ width: 48, textAlign: 'center', fontWeight: 800, fontSize: 16, color: '#111', borderInlineStart: '1px solid #e5e7eb', borderInlineEnd: '1px solid #e5e7eb', lineHeight: '40px' }} aria-live="polite">{quantity}</span>
                <button className="qty-btn" onClick={() => setQuantity(q => Math.min(effectiveStock, q + 1))} disabled={quantity >= effectiveStock} aria-label={t('increase')}
                  style={{ width: 40, height: 40, border: 'none', background: '#f8fafc', cursor: quantity >= effectiveStock ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: quantity >= effectiveStock ? '#e5e7eb' : '#374151', transition: 'all 0.15s' }}>
                  <Plus size={14} />
                </button>
              </div>
              {!madeToOrder && (
                <p style={{ fontSize: 11, color: outOfStock ? '#ef4444' : lowStock ? '#f59e0b' : '#10b981', marginTop: 8, fontWeight: 700 }}>
                  {outOfStock ? tc('outOfStock') : lowStock ? t('lowStock', { count: effectiveStock }) : t('inStock', { count: effectiveStock })}
                </p>
              )}
            </div>
            )}

            {offerLayout && selectorBlock}

            {pieceMode && (
              <div style={{ marginBottom: 20 }}>
                <PiecePicker axes={axes} variants={variants} colorImages={product.color_images} fallbackImage={resolveImg(product.primary_image_url)}
                  madeToOrder={madeToOrder} pieces={pieces} onChange={setPieces} open={openPiece} onOpen={setOpenPiece} flagged={flaggedPiece}
                  onColorPick={value => setGalleryFocus(f => ({ colorKey: value, nonce: (f?.nonce ?? 0) + 1 }))} />
              </div>
            )}

            <div className="pd-actions" style={{ display: 'flex', gap: 10, marginBottom: 24, alignItems: 'center' }}>
              {isOwnProduct ? (
                <div style={{ flex: 1, height: 52, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, background: 'rgba(99,102,241,0.06)', border: '2px dashed rgba(99,102,241,0.35)', borderRadius: 12, color: '#6366f1', fontWeight: 800, fontSize: 13 }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 7H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
                  {t('ownProduct')}
                </div>
              ) : (
                <>
                  {/* Buy now is the main action: filled brand red */}
                  <button className="buy-now-btn" onClick={handleBuyNow} disabled={outOfStock || buyNowLoading}
                    style={{ flex: 1.3, height: 52, background: outOfStock ? '#e5e7eb' : '#db142e', color: outOfStock ? '#9ca3af' : '#fff', border: 'none', borderRadius: 12, cursor: outOfStock || buyNowLoading ? 'not-allowed' : 'pointer', fontWeight: 800, fontSize: 15, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, boxShadow: outOfStock ? 'none' : '0 8px 24px rgba(219,20,46,0.3)', transition: 'all 0.2s', fontFamily: 'inherit' }}>
                    {buyNowLoading ? <BrandLoader variant="inline" size={18} /> : <><Zap size={17} />{outOfStock ? tc('outOfStock') : tc('buyNow')}</>}
                  </button>
                  <button className="add-cart-btn" onClick={handleAddToCart} disabled={outOfStock || cartLoading}
                    style={{ flex: 1, height: 52, background: addedToCart ? 'rgba(16,185,129,0.08)' : '#fff', color: outOfStock ? '#9ca3af' : addedToCart ? '#059669' : '#db142e', border: `2px solid ${outOfStock ? '#e5e7eb' : addedToCart ? '#10b981' : '#db142e'}`, borderRadius: 12, cursor: outOfStock ? 'not-allowed' : 'pointer', fontWeight: 800, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, transition: 'all 0.2s', fontFamily: 'inherit', opacity: outOfStock ? 0.6 : 1 }}>
                    {cartLoading ? <BrandLoader variant="inline" size={18} style={{ color: '#db142e' }} /> : addedToCart ? <><CheckCircle size={18} />{tc('added')}</> : <><ShoppingCart size={18} />{outOfStock ? tc('outOfStock') : tc('addToCart')}</>}
                  </button>
                  <button onClick={handleToggleFavorite} aria-label={favorited ? t('removeFavorite') : t('addFavorite')} aria-pressed={favorited}
                    style={{ width: 52, height: 52, flexShrink: 0, borderRadius: '50%', border: `2px solid ${favorited ? '#dc2626' : '#e5e7eb'}`, background: favorited ? 'rgba(220,38,38,0.06)' : '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s' }}>
                    <Heart size={20} fill={favorited ? '#dc2626' : 'none'} stroke={favorited ? '#dc2626' : '#94a3b8'} strokeWidth={2} />
                  </button>
                </>
              )}
            </div>

            {offerLayout && (
              <div style={{ marginBottom: 20 }}>
                {deliveryBlock}
                {skuLine}
                {product.short_description && <div style={{ marginTop: 12 }}>{shortDescription}</div>}
              </div>
            )}

            <PacksOnProduct packs={product.in_packs ?? []} />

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
                ] as { key: string; label: string; hidden?: boolean }[])
                  .filter(tb => !tb.hidden)
                  .map(tb => (
                    <button key={tb.key} role="tab" aria-selected={tab === tb.key} className="tab-btn" onClick={() => setTab(tb.key as any)}
                      style={{ flex: 1, height: 44, border: 'none', background: 'transparent', cursor: 'pointer', fontWeight: 700, fontSize: 13, color: tab === tb.key ? '#dc2626' : '#94a3b8', borderBottom: `2px solid ${tab === tb.key ? '#dc2626' : 'transparent'}`, transition: 'color 0.15s', fontFamily: 'inherit' }}>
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
                      { label: t('detailStock'),       value: madeToOrder ? td('madeToOrder') : t('units', { count: effectiveStock }) },
                      { label: t('detailSeller'),      value: product.is_platform_product ? t('platformSeller') : (product.seller?.business_name ?? product.seller?.name ?? '—') },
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
          </div>
        </div>
      </div>
      {/* Phones: always-visible price + Buy now + cart (CSS hides it from 769px) */}
      {!isOwnProduct && (
        <div className="pd-sticky">
          <div style={{ minWidth: 0, flexShrink: 1, display: 'flex', flexDirection: 'column', lineHeight: 1.1 }}>
            {fromPrice === null && originalPrice > Number(effectivePrice) && (
              <span style={{ fontSize: 11, color: '#94a3b8', textDecoration: 'line-through', whiteSpace: 'nowrap' }}>{format.price(originalPrice)}</span>
            )}
            <span style={{ fontSize: 17, fontWeight: 900, color: '#0f172a', whiteSpace: 'nowrap' }}>{offer?.selection && quantity > 1 && offer.quantity === quantity
              ? (offer.selection.from ? to('from', { price: format.price(offer.selection.total) }) : format.price(offer.selection.total))
              : fromPrice !== null ? to('from', { price: format.price(fromPrice) }) : format.price(Number(effectivePrice))}</span>
          </div>
          <button type="button" onClick={handleAddToCart} disabled={outOfStock || cartLoading}
            aria-label={addedToCart ? tc('added') : tc('addToCart')} title={tc('addToCart')}
            style={{ width: 50, height: 50, flexShrink: 0, borderRadius: 12, border: `2px solid ${addedToCart ? '#10b981' : outOfStock ? '#e5e7eb' : '#db142e'}`, background: '#fff', color: addedToCart ? '#059669' : outOfStock ? '#9ca3af' : '#db142e', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: outOfStock ? 'not-allowed' : 'pointer' }}>
            {cartLoading ? <BrandLoader variant="inline" size={18} /> : addedToCart ? <CheckCircle size={20} /> : <ShoppingCart size={20} />}
          </button>
          <button type="button" onClick={handleBuyNow} disabled={outOfStock || buyNowLoading}
            style={{ flex: 1, minWidth: 0, height: 50, borderRadius: 12, border: 'none', background: outOfStock ? '#e5e7eb' : '#db142e', color: outOfStock ? '#9ca3af' : '#fff', fontWeight: 800, fontSize: 15, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, fontFamily: 'inherit', cursor: outOfStock ? 'not-allowed' : 'pointer', boxShadow: outOfStock ? 'none' : '0 6px 18px rgba(219,20,46,0.3)', whiteSpace: 'nowrap' }}>
            {buyNowLoading ? <BrandLoader variant="inline" size={18} /> : <><Zap size={16} />{outOfStock ? tc('outOfStock') : tc('buyNow')}</>}
          </button>
        </div>
      )}
      <ProductReviewsSection slug={slug} />
      <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 16px' }}>
        <AdStrip placement="product_similar" title="similarTitle" query={{ contextProductId: product.id }} />
      </div>
      <ProductRecommendations slug={slug} sellerId={product.seller?.id} />
    </>
  )
}