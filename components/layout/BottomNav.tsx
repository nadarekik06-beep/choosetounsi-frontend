'use client'

/**
 * Bottom navigation for phones and tablets (< 1024px): Home, Categories, Cart (centre, raised),
 * Favorites, Account. Icon + always-visible label, active tab in brand red.
 *
 * - Cart opens the existing CartDrawer (guest carts included: the count comes from CartContext).
 * - Categories is a plain link to /categories.
 * - Not shown on checkout, seller pages, auth pages, the product page (its own sticky add-to-cart bar)
 *   and focused flows. Hidden by CSS while any [data-ct-modal] (drawer, sheet, modal) is open and
 *   while a text field has the keyboard.
 * - Sets --bn-h (see bottom-nav.css): chat button, toast and page padding offset themselves with it.
 */

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Heart, House, LayoutGrid, ShoppingBag, User } from 'lucide-react'
import { useCart } from '@/context/CartContext'
import './bottom-nav.css'

/** Routes without the bar (prefix match; '/products/' = a product page, not /products itself). */
const HIDDEN_PREFIXES = [
  '/checkout', '/seller', '/auth', '/products/', '/complete-profile', '/onboarding',
  '/become-a-vendor', '/invoice', '/settlement', '/unsubscribe', '/dev',
]

const ACCOUNT_PREFIXES = ['/account', '/profile', '/orders', '/track-order', '/order/', '/complaints', '/notifications']

const startsWithAny = (path: string, prefixes: string[]) =>
  prefixes.some(p => (p.endsWith('/') ? path.startsWith(p) : path === p || path.startsWith(`${p}/`)))

const TEXT_INPUT = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=button]):not([type=submit]), textarea, select, [contenteditable="true"]'

export default function BottomNav() {
  const t = useTranslations('nav.bottom')
  const pathname = usePathname() ?? ''
  const { count, favorites, openDrawer } = useCart()
  const [kbd, setKbd] = useState(false)

  useEffect(() => {
    const on  = (e: FocusEvent) => { if ((e.target as Element | null)?.matches?.(TEXT_INPUT)) setKbd(true) }
    const off = () => setKbd(false)
    document.addEventListener('focusin', on)
    document.addEventListener('focusout', off)
    return () => { document.removeEventListener('focusin', on); document.removeEventListener('focusout', off) }
  }, [])

  if (startsWithAny(pathname, HIDDEN_PREFIXES)) return null

  const favCount = favorites.length
  const inCategories = pathname.startsWith('/categories') || pathname.startsWith('/category/')
  const inAccount = startsWithAny(pathname, ACCOUNT_PREFIXES)

  return (
    <nav className="ct-bn" aria-label={t('label')} data-kbd={kbd ? '1' : undefined}>
      <ul className="ct-bn__list">
        <li className="ct-bn__item">
          <Link href="/" className="ct-bn__btn" aria-current={pathname === '/' ? 'page' : undefined}>
            <span className="ct-bn__ico"><House strokeWidth={pathname === '/' ? 2.4 : 2} aria-hidden="true" /></span>
            <span className="ct-bn__lbl">{t('home')}</span>
          </Link>
        </li>
        <li className="ct-bn__item">
          <Link href="/categories" className="ct-bn__btn" aria-current={inCategories ? 'page' : undefined}>
            <span className="ct-bn__ico"><LayoutGrid strokeWidth={inCategories ? 2.4 : 2} aria-hidden="true" /></span>
            <span className="ct-bn__lbl">{t('categories')}</span>
          </Link>
        </li>
        <li className="ct-bn__item">
          <button type="button" className="ct-bn__btn ct-bn__btn--cart" onClick={openDrawer} aria-label={t('cartAria', { count })} aria-haspopup="dialog">
            <span className="ct-bn__ico" aria-hidden="true">
              <ShoppingBag strokeWidth={2.2} />
              {count > 0 && <span className="ct-bn__badge">{count > 99 ? '99+' : count}</span>}
            </span>
            <span className="ct-bn__lbl" aria-hidden="true">{t('cart')}</span>
          </button>
        </li>
        <li className="ct-bn__item">
          <Link href="/favorites" className="ct-bn__btn" aria-current={pathname.startsWith('/favorites') ? 'page' : undefined}>
            <span className="ct-bn__ico">
              <Heart strokeWidth={pathname.startsWith('/favorites') ? 2.4 : 2} aria-hidden="true" />
              {favCount > 0 && <span className="ct-bn__badge" aria-hidden="true">{favCount > 99 ? '99+' : favCount}</span>}
            </span>
            <span className="ct-bn__lbl">{t('favorites')}</span>
          </Link>
        </li>
        <li className="ct-bn__item">
          <Link href="/account" className="ct-bn__btn" aria-current={inAccount ? 'page' : undefined}>
            <span className="ct-bn__ico"><User strokeWidth={inAccount ? 2.4 : 2} aria-hidden="true" /></span>
            <span className="ct-bn__lbl">{t('account')}</span>
          </Link>
        </li>
      </ul>
    </nav>
  )
}
