'use client'

/**
 * Choosing and ordering one product: quantity, colors / sizes (one set per piece
 * of a quantity offer), the offer cards, the total and the Order / Add to cart
 * actions. Shared by the product page and the product popup so they cannot drift.
 *
 * No price is computed here: offer cards come from /products/{id}/offer and the
 * total from /checkout/quote, the same figure checkout shows.
 */

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale } from 'next-intl'
import { useCart } from '@/context/CartContext'
import { getUser } from '@/lib/auth'
import { checkoutApi, type CheckoutQuote } from '@/lib/shopApi'
import { fetchOffer, groupUnits, type OfferBlock } from '@/lib/offers'
import { MTO_MAX_PER_LINE } from '@/lib/madeToOrder'
import { optionAvailable, settlePieces, singleOptions, variantFor, type ColorOption, type PickerAxis, type PickerVariant, type Selection } from '@/lib/variantSelection'
import { scrollToPiece, type OpenPiece } from '@/components/offers/PiecePicker'

export interface BuyProduct {
  id: number
  slug: string
  stock: number
  has_variants?: boolean
  selectable_axes?: PickerAxis[]
  variants?: (PickerVariant & { price?: number | string; effective_price?: number; original_price?: number; sku?: string | null; price_override?: number | string | null; discount_percent?: number | null })[]
  is_made_to_order?: boolean
  offer_badge?: string | null
  seller?: { id: number } | null
}

export default function useBuyBox(product: BuyProduct | null, { initialQuantity = 1, initialColor = 0, scope }: {
  initialQuantity?: number
  /** ?color=<attribute option id>: the color to arrive on */
  initialColor?: number
  /** Where to scroll to a missing choice (the popup scrolls inside itself) */
  scope?: () => ParentNode | null
} = {}) {
  const locale = useLocale()
  const router = useRouter()
  const { addToCart, cartLoading, mustLogIn } = useCart()

  const [quantity, setQuantityState] = useState(initialQuantity)
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({})
  // Pieces 2, 3… of the offer (piece 1 is selectedOptions); kept when the quantity changes
  const [extraPieces, setExtraPieces] = useState<Selection[]>([])
  const [openPiece, setOpenPiece] = useState<OpenPiece>('auto')
  const [flaggedPiece, setFlaggedPiece] = useState<number | null>(null)
  const [otherQuantity, setOtherQuantity] = useState(false)
  const [offer, setOffer] = useState<OfferBlock | null>(null)
  // The API said this product has nothing to offer right now (flash sale, better promotion)
  const [offerEmpty, setOfferEmpty] = useState(false)
  // Axes still to pick after an Order / Add to cart tap (highlighted + scrolled to)
  const [missingAxes, setMissingAxes] = useState<string[]>([])
  const [shakeKey, setShakeKey] = useState(0)
  const [ordering, setOrdering] = useState(false)
  const [added, setAdded] = useState(false)
  const orderRef = useRef(false)

  const axes = product?.selectable_axes ?? []
  const variants = product?.variants ?? []
  const hasVariants = product?.has_variants ?? false

  // A new product: pre-select only what has a single possible value
  useEffect(() => {
    setQuantityState(initialQuantity)
    setExtraPieces([]); setOtherQuantity(false); setOpenPiece('auto'); setFlaggedPiece(null)
    setOffer(null); setOfferEmpty(false); setMissingAxes([]); setAdded(false)
    const auto = product?.has_variants ? singleOptions(product.selectable_axes ?? []) : {}
    const colorAxis = product?.selectable_axes?.find(a => a.type === 'color')
    if (initialColor && colorAxis) {
      const o = (colorAxis.options as ColorOption[]).find(o => o.id === initialColor || o.ids?.includes(initialColor))
      if (o) auto[colorAxis.slug] = o.group_key ?? String(o.id)
    }
    setSelectedOptions(auto)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id])

  const madeToOrder = !!product?.is_made_to_order
  const currentUser = getUser()
  const isOwnProduct = !!(currentUser && product && currentUser.id === product.seller?.id)
  const selectedVariant = hasVariants ? variantFor(axes, variants, selectedOptions) : undefined

  // From 2 pieces of an offer, one block per piece replaces the normal selectors
  const pieceMode = !!offer && hasVariants && variants.length > 1 && quantity >= 2
  const pieces = pieceMode
    ? settlePieces(axes, variants, [selectedOptions, ...Array.from({ length: quantity - 1 }, (_, i) => extraPieces[i] ?? singleOptions(axes))], madeToOrder)
    : []
  const setPieces = (next: Selection[]) => {
    setSelectedOptions(next[0])
    setExtraPieces(prev => [...next.slice(1), ...prev.slice(next.length - 1)])
  }

  const totalStock = variants.reduce((s, v) => s + v.stock, 0)
  const stock = madeToOrder ? MTO_MAX_PER_LINE : pieceMode
    ? totalStock
    : selectedVariant ? selectedVariant.stock : hasVariants ? totalStock : (product?.stock ?? 0)
  const outOfStock = !!product && stock <= 0

  // Variant id of each piece; 0 = not chosen yet (the API prices it as "from")
  const units = pieceMode
    ? pieces.map(p => variantFor(axes, variants, p)?.id ?? 0)
    : Array<number>(quantity).fill(selectedVariant?.id ?? 0)
  const unitsKey = units.join(',')
  const complete = !!product && !outOfStock && (!hasVariants || units.every(u => u > 0))

  const offerProductId = product && !isOwnProduct && product.offer_badge ? product.id : null
  useEffect(() => {
    if (!offerProductId) { setOffer(null); return }
    const ctl = new AbortController()
    fetchOffer(offerProductId, unitsKey.split(',').map(Number), locale, ctl.signal)
      .then(o => { setOffer(o); setOfferEmpty(!o) }).catch(() => {})
    return () => ctl.abort()
  }, [offerProductId, unitsKey, locale])

  // The total of this selection, as checkout will charge it
  const quoteKey = complete && !isOwnProduct ? `${product!.id}:${unitsKey}` : null
  const [quoted, setQuoted] = useState<{ key: string; quote: CheckoutQuote } | null>(null)
  useEffect(() => {
    if (!quoteKey || !product) return
    let stale = false
    const ids = unitsKey.split(',').map(Number)
    const timer = setTimeout(() => {
      checkoutApi.quote({
        product_id: product.id, variant_id: ids[0] || null, quantity: ids.length,
        ...(new Set(ids).size > 1 ? { pieces: groupUnits(ids) } : {}),
      }).then(r => { if (!stale) setQuoted({ key: quoteKey, quote: r.data }) })
        .catch(() => {})   // e.g. guests must log in: the bar falls back to the card price
    }, 150)
    return () => { stale = true; clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoteKey, locale])
  const quote = quoted && quoted.key === quoteKey ? quoted.quote : null

  const setQuantity = (n: number) => { setQuantityState(Math.max(1, n)); setOpenPiece('auto'); setFlaggedPiece(null) }

  const select = (axisSlug: string, value: string) => {
    setMissingAxes(m => m.filter(s => s !== axisSlug))
    setSelectedOptions(prev => ({ ...prev, [axisSlug]: value }))
  }
  const isOptionAvailable = (axisSlug: string, value: string) =>
    optionAvailable(axes, variants, selectedOptions, madeToOrder, axisSlug, value)

  /** A required option is missing: scroll to the first one and shake it. Returns true when blocked. */
  const flagMissing = (): boolean => {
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
    const el = (scope?.() ?? document).querySelector<HTMLElement>(`[data-axis="${CSS.escape(flagged[0])}"]`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    return true
  }

  const toLogin = () => router.push('/auth/login?redirect=' + window.location.pathname)

  const addToBasket = async (): Promise<boolean> => {
    if (!product || outOfStock) return false
    if (mustLogIn()) { toLogin(); return false }
    if (flagMissing()) return false
    setMissingAxes([])
    for (const piece of groupUnits(units)) {
      if (!await addToCart(product.id, piece.quantity, piece.variant_id)) return false
    }
    setAdded(true)
    setTimeout(() => setAdded(false), 2500)
    return true
  }

  /** Straight to checkout with this selection, guests included when the platform allows it. */
  const order = async () => {
    if (!product || outOfStock || orderRef.current) return
    if (mustLogIn()) { toLogin(); return }
    if (flagMissing()) return
    orderRef.current = true; setOrdering(true); setMissingAxes([])
    const qp = new URLSearchParams({ buy_now: '1', product_slug: product.slug, quantity: String(quantity) })
    if (units[0]) qp.set('variant_id', String(units[0]))
    if (new Set(units).size > 1) qp.set('pieces', units.join(','))
    router.push(`/checkout?${qp.toString()}`)
    setTimeout(() => { orderRef.current = false; setOrdering(false) }, 3000)
  }

  return {
    quantity, setQuantity, selectedOptions, selectedVariant, select, isOptionAvailable,
    pieceMode, pieces, setPieces, units, openPiece, setOpenPiece, flaggedPiece,
    offer, offerPending: !!offerProductId && !offer && !offerEmpty, otherQuantity, setOtherQuantity,
    missingAxes, shakeKey, stock, outOfStock, madeToOrder, isOwnProduct, complete, quote,
    addToBasket, order, ordering, added, adding: cartLoading,
  }
}

export type BuyBox = ReturnType<typeof useBuyBox>
