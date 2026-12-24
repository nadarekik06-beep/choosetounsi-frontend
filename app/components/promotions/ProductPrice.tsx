'use client'

/**
 * ProductPrice — the one price + promotion display for every product card.
 *
 * Reads the pricing block every product endpoint returns (backend
 * PricingService: prices as the client sees them, delivery included, shown as
 * free): final_price, original_price, discount_percent, promo_type,
 * ends_at, promotion. Never computes a discount itself: the server's numbers are
 * the ones the cart and checkout charge.
 *
 *   <DiscountBadge percent={50} />         the big red "-50%" (brand #db142e, white, always LTR)
 *   <ProductPromoOverlay product={p} />   inside the image box (position: relative):
 *                                          -X% + FLASH/PROMO badges top-left,
 *                                          flash countdown along the bottom edge
 *   <ProductPromoBadges product={p} inline />  the badges alone, for a card that
 *                                          already has its own badge column
 *   <ProductPrice product={p} />          final price in red + crossed-out original
 *   <ProductPrice product={p} pack />     + "Pack ×N" badge and per-unit price for
 *                                          multi-pack products (opt-in: cart bundle
 *                                          rows also carry an unrelated is_pack)
 *
 * Badges and colours match the /deals cards.
 */

import { useTranslations } from 'next-intl'
import { useFormat } from '@/lib/i18n/useFormat'
import FlashCountdownBadge from './FlashCountdownBadge'

type Num = number | string | null | undefined

export interface PricedProduct {
  price: Num
  final_price?: Num
  effective_price?: Num
  original_price?: Num
  discount_percent?: number | null
  promo_type?: 'flash_sale' | 'promotion' | null
  promo_label?: string | null
  ends_at?: string | null
  promotion?: { is_flash_sale?: boolean; ends_at?: string | null } | null
  // Multi-pack (products.is_pack / pack_quantity); quantity is null for legacy packs
  is_pack?: boolean | null
  pack_quantity?: number | null
  // Quantity offer ("2e à -50 %"), when the API says the product has one
  offer_badge?: string | null
  // Product lists of offers: the best offer's amounts, from the API
  quantity_offer?: { quantity: number; total: number; savings: number; from: boolean } | null
  // Delivery (backend PricingService): free_delivery false = delivery_charge is added at checkout
  free_delivery?: boolean | null
  delivery_charge?: number | null
}

export interface PromoPricing {
  final: number
  original: number
  hasDiscount: boolean
  percent: number
  isFlash: boolean
  endsAt: string | null
}

/** Normalised promo numbers for a product payload (also used by sort/filter code). */
export function promoPricing(p: PricedProduct): PromoPricing {
  const final    = Number(p.final_price ?? p.effective_price ?? p.price ?? 0)
  const original = Number(p.original_price ?? p.price ?? 0)
  const type     = p.promo_type ?? (p.promotion ? (p.promotion.is_flash_sale ? 'flash_sale' : 'promotion') : null)
  const hasDiscount = !!type && final < original - 0.0005
  const percent = hasDiscount
    // The server's figure (computed from the displayed prices, rounded down); the
    // fallback only covers a payload without it and rounds the same way
    ? (p.discount_percent ?? Math.floor(((original - final) / original) * 100))
    : 0

  return {
    final: hasDiscount ? final : Number(p.price ?? final),
    original,
    hasDiscount,
    percent,
    isFlash: hasDiscount && type === 'flash_sale',
    endsAt: p.ends_at ?? p.promotion?.ends_at ?? null,
  }
}

const SIZES = {
  sm: { price: 13,   orig: 9.5 },
  md: { price: 14.5, orig: 11 },
  lg: { price: 22,   orig: 14 },
  xl: { price: 32,   orig: 18 },   // product detail page
}

export default function ProductPrice({ product, size = 'sm', pack = false, className, style }: {
  product: PricedProduct
  size?: keyof typeof SIZES
  /** Show the multi-pack badge + per-unit price (product cards and detail page only). */
  pack?: boolean
  className?: string
  style?: React.CSSProperties
}) {
  const fmt = useFormat()
  const { final, original, hasDiscount } = promoPricing(product)
  const s = SIZES[size]
  const qty = pack && product.is_pack ? (product.pack_quantity ?? null) : null

  return (
    <div className={className} style={{ display: 'flex', alignItems: 'baseline', gap: 5, flexWrap: 'wrap', ...style }}>
      <span style={{ fontSize: s.price, fontWeight: 900, color: '#db142e', lineHeight: 1.1 }}>
        {fmt.price(final)}
      </span>
      {hasDiscount && (
        <span style={{ fontSize: s.orig, fontWeight: 500, color: '#9ca3af', textDecoration: 'line-through' }}>
          {fmt.price(original)}
        </span>
      )}
      {pack && product.is_pack && <PackBadge quantity={qty} />}
      {qty !== null && qty >= 2 && <PackUnitPrice total={final} quantity={qty} size={s.orig} />}
    </div>
  )
}

/** "Pack" or "Pack ×N" pill for multi-pack products. */
export function PackBadge({ quantity, style }: { quantity?: number | null; style?: React.CSSProperties }) {
  const t = useTranslations('productCard')
  return (
    <span style={{
      ...BADGE, alignSelf: 'center', background: '#1f2937', fontSize: 9, padding: '2px 7px', ...style,
    }}>
      {quantity && quantity >= 2 ? t('packQty', { count: quantity }) : t('pack')}
    </span>
  )
}

function PackUnitPrice({ total, quantity, size }: { total: number; quantity: number; size: number }) {
  const t = useTranslations('productCard')
  const fmt = useFormat()
  return (
    <span style={{ flexBasis: '100%', fontSize: size, fontWeight: 600, color: '#6b7280', lineHeight: 1.3 }}>
      {t('perUnit', { price: fmt.price(total / quantity) })}
    </span>
  )
}

// /deals .dc-badge
const BADGE: React.CSSProperties = {
  fontSize: 8, fontWeight: 900, padding: '2px 6px', borderRadius: 999,
  textTransform: 'uppercase', letterSpacing: '.05em', whiteSpace: 'nowrap',
  display: 'inline-flex', alignItems: 'center', gap: 3, color: '#fff', lineHeight: 1.4,
}

/**
 * The "-X%" of every promoted product: brand red, white bold, readable on any
 * photo (white ring + shadow) and on mobile. Always left-to-right, so Arabic
 * pages show "-50%" and not "%50-". `percent` comes from the server
 * (discount_percent), so every screen shows the same number.
 */
export function DiscountBadge({ percent, size = 'md', style }: {
  percent: number
  size?: 'sm' | 'md' | 'lg'
  style?: React.CSSProperties
}) {
  if (!(percent > 0)) return null
  return (
    <span className={`ct-off-badge ct-off-badge--${size}`} style={style} dir="ltr">
      -{percent}%
    </span>
  )
}

/** -X% and FLASH / PROMO badges: top-left of the image, or `inline` in a caller's badge column. */
export function ProductPromoBadges({ product, inline = false, size = 'md', style }: {
  product: PricedProduct
  inline?: boolean
  /** md: product cards · lg: product page image · sm: cart / checkout thumbnails */
  size?: 'sm' | 'md' | 'lg'
  style?: React.CSSProperties
}) {
  const t = useTranslations('deals')
  const { hasDiscount, percent, isFlash } = promoPricing(product)
  if (!hasDiscount) {
    // Promotion and flash badges have priority; else the quantity offer's
    if (!product.offer_badge || size === 'sm') return null
    const offer = <span dir="auto" style={{ ...BADGE, background: '#198f41' }}>{product.offer_badge}</span>
    return inline ? offer : (
      <div style={{ position: 'absolute', top: 8, insetInlineStart: 8, zIndex: 5, pointerEvents: 'none', ...style }}>{offer}</div>
    )
  }

  const badges = (
    <>
      <DiscountBadge percent={percent} size={size} />
      {isFlash ? (
        <span style={{ ...BADGE, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}>
          <span style={{ width: 5, height: 5, borderRadius: '50%', background: '#fbbf24', flexShrink: 0 }} />
          ⚡ {t('live')}
        </span>
      ) : size !== 'sm' && (
        <span style={{ ...BADGE, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }}>
          🏷️ {t('discountBadge')}
        </span>
      )}
    </>
  )
  if (inline) return badges

  return (
    <div style={{
      position: 'absolute', top: 8, insetInlineStart: 8, zIndex: 5,
      display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4, pointerEvents: 'none', ...style,
    }}>
      {badges}
    </div>
  )
}

/**
 * Badges + flash countdown, for a `position: relative; overflow: hidden` image box.
 * badges={false}: countdown only (the card shows <ProductPromoBadges inline /> itself).
 */
export function ProductPromoOverlay({ product, badges = true, size = 'md', badgeStyle }: {
  product: PricedProduct
  badges?: boolean
  size?: 'sm' | 'md' | 'lg'
  badgeStyle?: React.CSSProperties
}) {
  const { isFlash, endsAt } = promoPricing(product)
  return (
    <>
      {badges && <ProductPromoBadges product={product} size={size} style={badgeStyle} />}
      {isFlash && <FlashCountdownBadge promotion={{ is_flash_sale: true, ends_at: endsAt }} />}
    </>
  )
}
