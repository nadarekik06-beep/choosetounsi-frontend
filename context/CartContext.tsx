'use client'

import {
  createContext, useContext, useEffect, useState,
  useCallback, useRef, ReactNode
} from 'react'
import { cartApi, favoritesApi, type CartItem, type CartSummary, type FavoriteItem } from '@/lib/shopApi'
import { AUTH_CHANGE_EVENT, isAuthenticated } from '@/lib/auth'
import type { OfferBlock } from '@/lib/offers'
import { clearCartToken, getCartToken, guestCheckoutEnabled } from '@/lib/guestCart'
import { useLocale, useTranslations } from 'next-intl'

// ─── Pack selection type ──────────────────────────────────────────────────────
export interface PackSelection {
  pack_item_id: number
  variant_id: number | null
}

interface CartContextValue {
  items: CartItem[]
  count: number
  subtotal: number
  /** Per-shop multi-item discount and totals of the whole cart (server figures) */
  summary: CartSummary | null
  /** Packs no longer available that the server just removed from the cart */
  removedPacks: string[]
  cartLoading: boolean
  loadingItemId: number | null
  addToCart: (productId: number, qty?: number, variantId?: number | null) => Promise<boolean>   // true once in the cart
  // NEW: add a pack bundle as a single cart entry
  addPackToCart: (packId: number, selections: PackSelection[]) => Promise<void>
  updateItem: (cartItemId: number, qty: number) => Promise<void>
  removeItem: (cartItemId: number) => Promise<void>
  clearCart: () => Promise<void>
  refreshCart: () => Promise<void>
  /** Quantity offers of the products in the cart */
  offers: OfferBlock[]
  /** Set a product's pieces (variant id each, 0 = none); returns the ids of rows added */
  setProductUnits: (productId: number, units: number[]) => Promise<number[]>
  favorites: FavoriteItem[]
  isFavorited: (productId: number, variantId?: number | null) => boolean
  toggleFavorite: (productId: number, variantId?: number | null) => Promise<void>
  favLoading: boolean
  flash: string | null
  clearFlash: () => void
  /** Show a short confirmation in the global toast. */
  notify: (msg: string) => void
  drawerOpen: boolean
  openDrawer: () => void
  closeDrawer: () => void
  /** Guest checkout is on (php artisan guest-checkout): shopping without an account. */
  guestCheckout: boolean
  /** True when this visitor must log in before adding to the cart / ordering. */
  mustLogIn: () => boolean
}

const CartContext = createContext<CartContextValue | null>(null)

export function CartProvider({ children }: { children: ReactNode }) {
  const [items,         setItems]         = useState<CartItem[]>([])
  const [count,         setCount]         = useState(0)
  const [subtotal,      setSubtotal]      = useState(0)
  const [summary,       setSummary]       = useState<CartSummary | null>(null)
  const [cartLoading,   setCartLoading]   = useState(false)
  const [removedPacks,  setRemovedPacks]  = useState<string[]>([])
  const [offers,        setOffers]        = useState<OfferBlock[]>([])
  const [loadingItemId, setLoadingItemId] = useState<number | null>(null)
  const [favorites,     setFavorites]     = useState<FavoriteItem[]>([])
  const [favLoading,    setFavLoading]    = useState(false)
  const [flash,         setFlash]         = useState<string | null>(null)
  const [drawerOpen,    setDrawerOpen]    = useState(false)
  const [guestCheckout, setGuestCheckout] = useState(false)

  useEffect(() => { guestCheckoutEnabled().then(setGuestCheckout) }, [])
  const mustLogIn = useCallback(() => !isAuthenticated() && !guestCheckout, [guestCheckout])

  const t      = useTranslations('cart.flash')
  const locale = useLocale()

  const pendingRef = useRef<Set<string>>(new Set())
  const isLocked  = (key: string) => pendingRef.current.has(key)
  const lock      = (key: string) => pendingRef.current.add(key)
  const unlock    = (key: string) => pendingRef.current.delete(key)

  const openDrawer  = useCallback(() => setDrawerOpen(true),  [])
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])

  const showFlash = useCallback((msg: string) => {
    setFlash(msg)
    setTimeout(() => setFlash(null), 3500)
  }, [])

  // Just signed in with a guest cart in this browser: it becomes the account's cart.
  const mergingRef = useRef<Promise<void> | null>(null)
  const mergeGuestCart = useCallback(async () => {
    if (!isAuthenticated() || !getCartToken()) return
    mergingRef.current ??= cartApi.merge()
      .then(() => clearCartToken())
      .catch(() => { /* keep the token: retried on the next page load */ })
      .finally(() => { mergingRef.current = null })
    await mergingRef.current
  }, [])

  const refreshCart = useCallback(async () => {
    // Guest: only a browser that already added something has a cart to load.
    if (!isAuthenticated() && !getCartToken()) { setItems([]); setCount(0); setSubtotal(0); setSummary(null); return }
    setCartLoading(true)
    try {
      await mergeGuestCart()
      const res = await cartApi.get()
      setItems(res.data.items)
      setCount(res.data.count)
      setSubtotal(res.data.subtotal)
      setSummary(res.data.summary ?? null)
      setOffers(res.data.offers ?? [])
      const removed = res.data.removed_packs ?? []
      if (removed.length) setRemovedPacks(removed)   // reported once by the server: keep it on screen
    } catch {
      // silent
    } finally {
      setCartLoading(false)
    }
  }, [mergeGuestCart])

  const refreshFavorites = useCallback(async () => {
    if (!isAuthenticated()) { setFavorites([]); return }
    try {
      const res = await favoritesApi.get()
      setFavorites((res.data ?? []).filter(Boolean))
    } catch {}
  }, [])

  // Also re-runs on language switch so product names come back translated.
  useEffect(() => {
    refreshCart()
    refreshFavorites()
  }, [refreshCart, refreshFavorites, locale])

  // Login / logout happen without a page reload (and may happen in another tab):
  // reload what belongs to the session. Favorites also resync when the tab
  // regains focus, so a change made elsewhere never leaves the hearts stale.
  useEffect(() => {
    const onAuth = () => {
      if (!isAuthenticated()) { setItems([]); setCount(0); setSubtotal(0); setSummary(null) }
      refreshCart()
      refreshFavorites()
    }
    const onStorage = (e: StorageEvent) => { if (e.key === null || e.key.startsWith('ct_auth')) onAuth() }
    const onFocus   = () => { refreshFavorites() }
    window.addEventListener(AUTH_CHANGE_EVENT, onAuth)
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', onFocus)
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, onAuth)
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('focus', onFocus)
    }
  }, [refreshCart, refreshFavorites])

  // ── addToCart — original, completely unchanged ────────────────────────────
  const addToCart = useCallback(async (
    productId: number,
    qty = 1,
    variantId?: number | null,
  ): Promise<boolean> => {
    const lockKey = `product-${productId}-${variantId ?? 'base'}`
    if (isLocked(lockKey)) return false
    lock(lockKey)
    setCartLoading(true)
    try {
      await cartApi.add(productId, qty, variantId)
      await refreshCart()
      openDrawer()
      return true
    } catch (err: any) {
      showFlash(err.message ?? t('addFailed'))
      return false
    } finally {
      unlock(lockKey)
      setCartLoading(false)
    }
  }, [refreshCart, openDrawer, showFlash, t])

  const setProductUnits = useCallback(async (productId: number, units: number[]): Promise<number[]> => {
    const lockKey = `units-${productId}`
    if (isLocked(lockKey)) return []
    lock(lockKey)
    const wanted = new Map<number, number>()
    units.forEach(u => wanted.set(u, (wanted.get(u) ?? 0) + 1))
    const added: number[] = []
    try {
      // The server's rows, not the screen's: another tab may have changed them
      const rows = (await cartApi.get()).data.items.filter(i => !i.is_pack && i.product_id === productId)
      for (const row of rows) {
        const key = row.variant_id ?? 0
        const qty = wanted.get(key)
        wanted.delete(key)
        if (qty === undefined) await cartApi.remove(row.id)
        else if (qty !== row.quantity) await cartApi.update(row.id, qty)
      }
      for (const [variantId, qty] of wanted) await cartApi.add(productId, qty, variantId || null)
      if (wanted.size) {
        const before = new Set(rows.map(r => r.id))
        const now = (await cartApi.get()).data.items
        added.push(...now.filter(i => !i.is_pack && i.product_id === productId && !before.has(i.id)).map(i => i.id))
      }
    } catch (err: any) {
      showFlash(err.message ?? t('addFailed'))
    } finally {
      await refreshCart()
      unlock(lockKey)
    }
    return added
  }, [refreshCart, showFlash, t])

  // ── addPackToCart — NEW: single cart entry at pack_price ─────────────────
  const addPackToCart = useCallback(async (
    packId: number,
    selections: PackSelection[],
  ) => {
    const lockKey = `pack-${packId}`
    if (isLocked(lockKey)) return
    lock(lockKey)
    setCartLoading(true)
    try {
      await cartApi.addPack(packId, selections)
      await refreshCart()
      openDrawer()
    } catch (err: any) {
      showFlash(err.message ?? t('addPackFailed'))
    } finally {
      unlock(lockKey)
      setCartLoading(false)
    }
  }, [refreshCart, openDrawer, showFlash, t])

  // ── updateItem ────────────────────────────────────────────────────────────
  const updateItem = useCallback(async (cartItemId: number, qty: number) => {
    const lockKey = `item-${cartItemId}`
    if (isLocked(lockKey)) return
    lock(lockKey)
    setLoadingItemId(cartItemId)
    try {
      await cartApi.update(cartItemId, qty)
      await refreshCart()
    } catch (err: any) {
      showFlash(err.message ?? t('updateFailed'))
      await refreshCart()
    } finally {
      unlock(lockKey)
      setLoadingItemId(null)
    }
  }, [refreshCart, showFlash, t])

  // ── removeItem ────────────────────────────────────────────────────────────
  const removeItem = useCallback(async (cartItemId: number) => {
    const lockKey = `item-${cartItemId}`
    if (isLocked(lockKey)) return
    lock(lockKey)
    setLoadingItemId(cartItemId)
    try {
      await cartApi.remove(cartItemId)
      await refreshCart()
    } catch {
    } finally {
      unlock(lockKey)
      setLoadingItemId(null)
    }
  }, [refreshCart])

  const clearCart = useCallback(async () => {
    try {
      await cartApi.clear()
      setItems([])
      setSummary(null)
      setCount(0)
      setSubtotal(0)
    } catch {}
  }, [])

  const isFavorited = useCallback((productId: number, variantId?: number | null): boolean => {
    if (variantId != null) {
      return favorites.some(f => f.product_id === productId && f.variant_id === variantId)
    }
    return favorites.some(f => f.product_id === productId)
  }, [favorites])

  const toggleFavorite = useCallback(async (productId: number, variantId?: number | null) => {
    if (!isAuthenticated()) { showFlash(t('loginForFavorites')); return }
    setFavLoading(true)
    try {
      if (isFavorited(productId, variantId ?? undefined)) {
        await favoritesApi.remove(productId, variantId)
        setFavorites(prev => variantId != null
          ? prev.filter(f => !(f.product_id === productId && f.variant_id === variantId))
          : prev.filter(f => f.product_id !== productId)
        )
      } else {
        // POST /favorites only ever adds (idempotent), and answers with the saved row
        const res = await favoritesApi.add(productId, variantId)
        const added = res.data
        if (added) {
          setFavorites(prev => [...prev.filter(f => !(f.product_id === productId && f.variant_id === added.variant_id)), added])
          showFlash(t('savedToFavorites'))
        } else {
          await refreshFavorites()
        }
      }
    } catch (err: any) {
      showFlash(err.message ?? t('favoritesFailed'))
    } finally {
      setFavLoading(false)
    }
  }, [isFavorited, refreshFavorites, showFlash, t])

  return (
    <CartContext.Provider value={{
      items, count, subtotal, summary, removedPacks, cartLoading, loadingItemId,
      addToCart, addPackToCart,
      updateItem, removeItem, clearCart, refreshCart, offers, setProductUnits,
      favorites, isFavorited, toggleFavorite, favLoading,
      flash, clearFlash: () => setFlash(null), notify: showFlash,
      drawerOpen, openDrawer, closeDrawer,
      guestCheckout, mustLogIn,
    }}>
      {children}
    </CartContext.Provider>
  )
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>')
  return ctx
}