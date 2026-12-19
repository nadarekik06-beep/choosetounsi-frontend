// app/become-a-vendor/page.tsx
'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { CheckCircle, MessageCircle } from 'lucide-react'
import { WHATSAPP_URL } from '@/lib/contactInfo'
import { useTranslations } from 'next-intl'
import { isAuthenticated } from '@/lib/auth'
import AuthModal, { type AuthModalTab } from '@/components/auth/AuthModal'
import { useSellerPlansState } from '@/lib/platformApi'
import { useReducedMotion } from '@/app/hooks/useReducedMotion'
import Navbar from '@/app/components/layout/Navbar'
import TunisianPattern from '@/app/components/home/illustrations/TunisianPattern'
import VendorHero from './_components/VendorHero'
import WhySection from './_components/WhySection'
import HowItWorks from './_components/HowItWorks'
import PlansSection from './_components/PlansSection'
import SellerShowcase from './_components/SellerShowcase'
import FaqSection from './_components/FaqSection'
import FinalCta from './_components/FinalCta'
import LockedPlanModal from './_components/LockedPlanModal'
import ApplicationForm, { type ExistingApplication } from './_components/ApplicationForm'
import { PendingHero, PendingNext } from './_components/PendingView'
import SellerView from './_components/seller/SellerView'
import { loadVendorState, resolveVendorState, type VendorState } from './_components/vendorState'
import { clearApplicationDraft } from './_components/applicationDraft'
import { SectionHeading, scrollToEl, useLandingData } from './_components/shared'
import { usePageLoading } from '@/components/brand/NavigationLoader'
import './_components/landing.css'
import './_components/seller.css'
import './_components/apply.css'

/** Neutral hero-shaped placeholder while role + subscription load: no flash of the wrong variant. */
function PageSkeleton({ label }: { label: string }) {
  return (
    <main className="vl" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}</span>
      <div className="vl-hero vl-skel">
        <div className="vl-container vl-hero__grid">
          <div className="vl-skel__copy">
            <i className="vl-skel__line vl-skel__line--xs" />
            <i className="vl-skel__line vl-skel__line--xl" />
            <i className="vl-skel__line vl-skel__line--lg" />
            <i className="vl-skel__line vl-skel__line--md" />
            <span className="vl-skel__btns"><i /><i /></span>
          </div>
          <i className="vl-skel__stage" />
        </div>
      </div>
    </main>
  )
}

export default function BecomeVendorPage() {
  const t  = useTranslations('vendor')
  const ta = useTranslations('vendor.apply')
  const tl = useTranslations('vendor.landing')
  const tc = useTranslations('common')
  const reduced   = useReducedMotion()
  const { plans: livePlans, failed: plansFailed, retry: retryPlans } = useSellerPlansState()

  const heroRef  = useRef<HTMLElement>(null)
  const plansRef = useRef<HTMLElement>(null)
  const formRef  = useRef<HTMLElement>(null)

  const [vendor,      setVendor]      = useState<VendorState | null>(null)
  // holds the navigation loader until the first load is done
  usePageLoading(!vendor)
  const [lockedModal, setLockedModal] = useState<string | null>(null)
  const [success,     setSuccess]     = useState<{ wasUpdate: boolean } | null>(null)
  const [application, setApplication] = useState<ExistingApplication | null>(null)
  // Guests browse everything; an account is asked for only when they submit.
  const [guest,       setGuest]       = useState(false)
  const [authTab,     setAuthTab]     = useState<AuthModalTab | null>(null)
  const [resolving,   setResolving]   = useState(false)   // signed in via the modal, re-checking role/application
  // Public stats + showcase only feed the client landing.
  const landing = useLandingData(vendor?.variant === 'client')

  // ── Mount: role/subscription → variant. Guests get the visitor page (no API call). ──
  useEffect(() => {
    const signedIn = isAuthenticated()
    let alive = true
    const load = signedIn ? loadVendorState() : Promise.resolve(resolveVendorState(null, null))
    load.then(s => {
      if (!alive) return
      if (!signedIn) setGuest(true)
      // Back from Google as a seller: the draft no longer applies (the form drops
      // drafts that don't match an existing application itself).
      else if (s.variant === 'seller') clearApplicationDraft()
      setVendor(s)
    })
    return () => { alive = false }
  }, [])

  // Signed in from the modal: the same role/application check the page runs on load
  // for signed-in users. The form stays mounted meanwhile, so attached files are kept.
  const handleAuthenticated = useCallback(() => {
    setAuthTab(null)
    setResolving(true)
    loadVendorState().then(s => {
      if (s.variant === 'seller') clearApplicationDraft()
      setVendor(s)
      setGuest(false)
      setResolving(false)
    })
  }, [])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') setLockedModal(null) }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  // The floating assistant would cover the form buttons on a phone (see apply.css)
  useEffect(() => {
    document.body.classList.add('ct-vendor-apply')
    return () => document.body.classList.remove('ct-vendor-apply')
  }, [])

  // ── Handlers ──────────────────────────────────────────────────────────────
  // Scroll to the application, then put the cursor in the first empty field
  const scrollToForm  = useCallback(() => {
    scrollToEl(formRef.current, reduced)
    window.setTimeout(() => {
      const fields = formRef.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        '.ap-card input:not([type=file]):not([type=hidden]):not([disabled]), .ap-card textarea:not([disabled])')
      const first = Array.from(fields ?? []).find(f => f.value === '') ?? fields?.[0]
      first?.focus({ preventScroll: true })
    }, reduced ? 50 : 600)
  }, [reduced])
  const scrollToPlans = useCallback(() => scrollToEl(plansRef.current, reduced), [reduced])
  const handleGreenClick = useCallback(() => { setTimeout(scrollToForm, 100) }, [scrollToForm])

  // Plan selection as before: the free plan → application form, paid plans → "approval first" modal.
  const selectPlan = useCallback((slug: string) => {
    const plan = livePlans?.[slug]
    if (!plan || plan.price === 0) handleGreenClick()
    else setLockedModal(slug)
  }, [handleGreenClick, livePlans])

  const handleSuccess = useCallback((wasUpdate: boolean) => {
    setSuccess({ wasUpdate })
    window.scrollTo({ top: 0 })
  }, [])

  // ── Render guards ─────────────────────────────────────────────────────────

  // vendor is only set client-side after mount, so this also covers hydration.
  if (!vendor) {
    return (
      <>
        <Navbar />
        <PageSkeleton label={tc('loading')} />
      </>
    )
  }

  if (success) {
    return (
      <>
        <Navbar />
        <main className="vl vl-done">
          <TunisianPattern color="#198f41" className="vl-pattern" />
          <div className="vl-done__card" role="status">
            <div className="ap-done__icon" aria-hidden="true">✓</div>
            <h1 className="vl-title vl-done__title">
              {success.wasUpdate ? ta('done.updatedTitle') : ta('done.title')}
            </h1>
            <p className="vl-done__p" style={{ fontWeight: 800, color: '#111827', fontSize: '1.125rem', margin: '4px 0 12px' }}>{ta('done.next')}</p>
            <ol className="ap-done__steps">
              <li>{ta('done.s1')}</li>
              <li>{ta('done.s2')}</li>
              <li>{ta('done.s3')}</li>
            </ol>
            <a href={`${WHATSAPP_URL}?text=${encodeURIComponent(ta('helpMessage'))}`} target="_blank" rel="noopener noreferrer"
              className="ap-btn ap-btn--whatsapp" style={{ marginBottom: 12 }}>
              <MessageCircle size={22} aria-hidden="true" />{ta('helpButton')}
            </a>
            <Link href="/" className="ap-btn ap-btn--ghost">{tc('backHome')}</Link>
          </div>
        </main>
      </>
    )
  }

  // ── Approved seller: never the application form ──────────────────────────
  if (vendor.variant === 'seller') {
    return (
      <>
        <Navbar />
        <main className="vl">
          <SellerView state={vendor} plans={livePlans} />
        </main>
      </>
    )
  }

  const pending = vendor.variant === 'pending'

  // The application section: the form for clients, the status banner (+ view / edit) for applicants.
  const applySection = (
    <section ref={formRef} id="apply" className={`vl-section vl-apply${pending ? '' : ' vl-apply--first'}`} aria-labelledby="vl-apply-title">
      <TunisianPattern color="#198f41" className="vl-pattern" />
      <div className="vl-container vl-apply__inner">
        {pending ? (
          <SectionHeading id="vl-apply-title" tone="green"
            eyebrow={t('pending.applyEyebrow')} line1={t('pending.applyTitle1')} line2={t('pending.applyTitle2')} />
        ) : (
          <h2 id="vl-apply-title" className="ap-apply-title">{ta('formTitle')}</h2>
        )}
        <ApplicationForm onSuccess={handleSuccess} onApplication={setApplication} scrollToForm={scrollToForm}
          guest={guest} resolvingAuth={resolving} onRequireAuth={setAuthTab} />
      </div>
    </section>
  )

  return (
    <>
      <Navbar />

      {authTab && (
        <AuthModal
          initialTab={authTab}
          title={t('guest.modalTitle')}
          subtitle={t('guest.modalSubtitle')}
          googleAfter="/become-a-vendor"
          onAuthenticated={handleAuthenticated}
          onClose={() => setAuthTab(null)}
        />
      )}

      {lockedModal && livePlans?.[lockedModal] && (
        <LockedPlanModal plan={livePlans[lockedModal]} onClose={() => setLockedModal(null)} onScrollToForm={handleGreenClick} />
      )}

      {pending ? (
        <main className="vl">
          <PendingHero ref={heroRef} submittedAt={application?.created_at ?? null} shopName={application?.business_name} onView={scrollToForm} />
          <PendingNext />
          {applySection}
          <FaqSection plans={livePlans} />
        </main>
      ) : (
        <>
          <main className="vl">
            <VendorHero ref={heroRef} onPrimary={scrollToForm} onPlans={scrollToPlans} hasApplication={application !== null} />
            {applySection}
            <WhySection />
            <PlansSection ref={plansRef} plans={livePlans} failed={plansFailed} onRetry={retryPlans} onSelect={selectPlan} />
            <HowItWorks />
            <SellerShowcase sellers={landing.data?.sellers} />
            <FaqSection plans={livePlans} />
            <FinalCta onClick={scrollToForm} />
          </main>
        </>
      )}
    </>
  )
}
