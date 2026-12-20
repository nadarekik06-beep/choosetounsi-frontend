'use client'

/**
 * /account: the Account tab of the bottom navigation.
 * Big, simple rows (min 56px, icon + label + one-line hint) for everyone, including people who
 * rarely shop online. Guest: log in / create an account up top, then "Track my order" which works
 * without an account (orders saved on the phone, or order number + phone). Logged in: orders,
 * profile, addresses, favorites, help, language, sign out. Every other route keeps working.
 */

import { useSyncExternalStore, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  ChevronRight, ClipboardList, Globe, Heart, LifeBuoy, LogOut, MapPin, MessageCircle, PackageSearch, Store, User,
} from 'lucide-react'
import Navbar from '@/app/components/layout/Navbar'
import { useAuthUser } from '@/hooks/useAuthUser'
import { logout } from '@/lib/auth'
import { useLanguage } from '@/components/i18n/LanguageSwitcher'
import { localeLabels, locales } from '@/i18n/config'

const noopSubscribe = () => () => {}
/** false while server rendering and hydrating, then true: avoids a flash of the guest view for signed-in users */
const useHydrated = () => useSyncExternalStore(noopSubscribe, () => true, () => false)

const ROW = 'flex min-h-[64px] w-full items-center gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-start no-underline shadow-[0_1px_2px_rgba(0,0,0,.04)] ' +
  'outline-none transition-colors active:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-[#db142e] [-webkit-tap-highlight-color:transparent]'

function Row({ href, onClick, icon, label, hint, tone = 'red' }: {
  href?: string; onClick?: () => void; icon: ReactNode; label: string; hint?: string; tone?: 'red' | 'green'
}) {
  const body = (
    <>
      <span className={'flex size-11 shrink-0 items-center justify-center rounded-full ' + (tone === 'green' ? 'bg-[#198f41]/10 text-[#198f41]' : 'bg-[#db142e]/10 text-[#db142e]')} aria-hidden="true">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold leading-snug text-zinc-900">{label}</span>
        {hint && <span className="mt-0.5 block text-sm leading-snug text-zinc-600">{hint}</span>}
      </span>
      <ChevronRight size={22} className="rtl-flip shrink-0 text-zinc-500" aria-hidden="true" />
    </>
  )
  return href
    ? <Link href={href} className={ROW}>{body}</Link>
    : <button type="button" onClick={onClick} className={ROW + ' cursor-pointer font-[inherit]'}>{body}</button>
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 px-1 text-sm font-extrabold uppercase tracking-wide text-zinc-600">{title}</h2>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  )
}

function LanguageRow() {
  const t = useTranslations('account')
  const tl = useTranslations('language')
  const { locale, setLocale } = useLanguage()
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,.04)]">
      <div className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#db142e]/10 text-[#db142e]" aria-hidden="true"><Globe size={22} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold leading-snug text-zinc-900">{t('language')}</span>
          <span className="mt-0.5 block text-sm leading-snug text-zinc-600">{t('languageHint')}</span>
        </span>
      </div>
      <div role="group" aria-label={tl('label')} className="mt-3 grid grid-cols-3 gap-2">
        {locales.map(l => {
          const active = l === locale
          return (
            <button key={l} type="button" lang={l} aria-pressed={active} onClick={() => setLocale(l)}
              className={'min-h-12 cursor-pointer rounded-xl border-2 px-2 text-base font-bold font-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-[#db142e] focus-visible:ring-offset-2 ' +
                (active ? 'border-[#db142e] bg-[#db142e] text-white' : 'border-zinc-200 bg-white text-zinc-800')}>
              {localeLabels[l].native}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default function AccountPage() {
  const t = useTranslations('account')
  const router = useRouter()
  const user = useAuthUser()
  const hydrated = useHydrated()

  const openSupport = () => window.dispatchEvent(new Event('open-support-chat'))
  const signOut = async () => { await logout(); router.push('/auth/login') }

  return (
    <>
      <Navbar />
      <main className="min-h-[70vh] bg-zinc-50 pb-8">
        <div className="mx-auto w-full max-w-xl px-4 pt-5">
          <h1 className="sr-only">{t('title')}</h1>

          {!hydrated ? (
            <div aria-hidden="true" className="h-40 animate-pulse rounded-3xl bg-zinc-200/70" />
          ) : user ? (
            <>
              <div className="flex items-center gap-4 rounded-3xl border border-zinc-200 bg-white p-4 shadow-sm">
                <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-[#db142e] text-2xl font-extrabold text-white" aria-hidden="true">
                  {(user.name || '?').trim().charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xl font-extrabold text-zinc-900">{t('hello', { name: user.name })}</p>
                  <p className="truncate text-sm text-zinc-600">{user.email}</p>
                </div>
              </div>

              <Section title={t('shopping')}>
                <Row href="/orders" icon={<ClipboardList size={22} />} label={t('orders')} hint={t('ordersHint')} />
                <Row href="/track-order" icon={<PackageSearch size={22} />} label={t('track')} hint={t('trackHint')} />
                <Row href="/favorites" icon={<Heart size={22} />} label={t('favorites')} hint={t('favoritesHint')} />
                <Row href="/complaints" icon={<LifeBuoy size={22} />} label={t('complaints')} hint={t('complaintsHint')} />
              </Section>

              <Section title={t('settings')}>
                {user.role === 'seller' && <Row href="/seller" tone="green" icon={<Store size={22} />} label={t('store')} hint={t('storeHint')} />}
                <Row href="/profile" icon={<User size={22} />} label={t('profile')} hint={t('profileHint')} />
                <Row href="/account/addresses" icon={<MapPin size={22} />} label={t('addresses')} hint={t('addressesHint')} />
                <LanguageRow />
                <Row onClick={openSupport} icon={<MessageCircle size={22} />} label={t('support')} hint={t('supportHint')} />
              </Section>

              <button type="button" onClick={signOut}
                className="mt-6 flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-[#db142e] bg-white text-base font-extrabold text-[#db142e] font-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-[#db142e] focus-visible:ring-offset-2">
                <LogOut size={20} aria-hidden="true" />{t('signOut')}
              </button>
            </>
          ) : (
            <>
              <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm">
                <p className="text-xl font-extrabold text-zinc-900">{t('guestTitle')}</p>
                <p className="mt-1 text-base leading-relaxed text-zinc-700">{t('guestIntro')}</p>
                <div className="mt-4 flex flex-col gap-3">
                  <Link href="/auth/login" className="flex min-h-14 items-center justify-center rounded-2xl bg-[#db142e] text-lg font-extrabold text-white no-underline outline-none focus-visible:ring-2 focus-visible:ring-[#db142e] focus-visible:ring-offset-2">{t('login')}</Link>
                  <Link href="/auth/register" className="flex min-h-14 items-center justify-center rounded-2xl border-2 border-[#db142e] bg-white text-lg font-extrabold text-[#db142e] no-underline outline-none focus-visible:ring-2 focus-visible:ring-[#db142e] focus-visible:ring-offset-2">{t('register')}</Link>
                </div>
              </div>

              <Section title={t('shopping')}>
                <Row href="/track-order" tone="green" icon={<PackageSearch size={22} />} label={t('track')} hint={t('trackHint')} />
                <Row href="/favorites" icon={<Heart size={22} />} label={t('favorites')} hint={t('favoritesHint')} />
              </Section>

              <Section title={t('settings')}>
                <LanguageRow />
                <Row onClick={openSupport} icon={<MessageCircle size={22} />} label={t('support')} hint={t('supportHint')} />
              </Section>
            </>
          )}
        </div>
      </main>
    </>
  )
}
