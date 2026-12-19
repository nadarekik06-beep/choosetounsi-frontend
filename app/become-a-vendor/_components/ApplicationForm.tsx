'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import {
  CheckCircle, AlertCircle, Clock, RefreshCw, Eye, UserPlus, MessageCircle, Camera, ImagePlus, Trash2,
} from 'lucide-react'
import { api, getUser, refreshUser } from '@/lib/auth'
import { useTranslations } from 'next-intl'
import { useFormat } from '@/lib/i18n/useFormat'
import './apply.css'
import PickupAddressFields from '@/components/pickup/PickupAddressFields'
import PhoneInput from '@/components/pickup/PhoneInput'
import {
  emptyPickupAddress, pickupErrorsFromApi, pickupFromApi, pickupPayload, validatePickupAddress,
  type PickupAddressValue, type PickupErrors,
} from '@/lib/pickupAddress'
import {
  checkBusinessName, checkCategories, checkDescription, checkFullName, checkLink, checkPhone,
  normalizePhone, phoneDigits, LIMITS, type Issue,
} from '@/lib/sellerApplication/normalize'
import { prepareImage, type PreparedImage } from '@/lib/sellerApplication/prepareImage'
import { WHATSAPP_URL } from '@/lib/contactInfo'

import BrandLoader from '@/components/brand/BrandLoader'
import { saveApplicationDraft, readApplicationDraft, clearApplicationDraft } from './applicationDraft'
import { savePendingFiles, takePendingFiles, clearPendingFiles } from './applicationFiles'
import { API_BASE } from '@/lib/constants'
// ── Types ─────────────────────────────────────────────────────────────────────

interface FormState {
  full_name: string
  phone_number: string
  business_name: string
  // The pickup address (Intigo form fields) lives in its own state: PickupAddressValue
  facebook_url: string
  instagram_url: string
  website_url: string
  business_description: string
}

// `name` is the original (English) name stored on the application; `label` is the
// translated name shown to the user (the API sends it as `name` + `base_name`).
interface ApiCategory {
  id: number
  name: string
  label: string
  slug: string
  icon?: string | null
}

interface ApiSubcategory {
  id: number
  name: string
  label: string
  slug: string
  category_id: number
}

type LocalizedRow = { name: string; base_name?: string }
const withBaseName = <T extends LocalizedRow>(rows: T[]) =>
  rows.map(r => ({ ...r, name: r.base_name ?? r.name, label: r.name }))

interface SampleItem {
  file: File | null
  preview: string
  caption: string
  isExisting?: boolean
}

export interface ExistingApplication {
  id: number
  status: 'pending' | 'approved' | 'rejected'
  plan: string
  preferred_plan: string
  rejection_reason: string | null
  reviewed_at: string | null
  created_at: string
  full_name: string
  phone_number: string
  business_name: string
  business_category: string
  business_categories: string[]
  business_subcategories: string[]
  pricing_range: string | null
  wilaya: string
  city: string
  pickup?: Record<string, unknown> | null
  business_description: string | null
  profile_picture_url: string | null
  sample_images_urls: string[]
  sample_captions: string[]
  facebook_url: string | null
  instagram_url: string | null
  website_url: string | null
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Label above a field, with its "obligatoire" / "(facultatif)" tag. */
function FieldLabel({ htmlFor, children, required, optional }: { htmlFor?: string; children: React.ReactNode; required?: boolean; optional?: boolean }) {
  const tap = useTranslations('vendor.apply')
  return (
    <label className="ap-label" htmlFor={htmlFor}>
      {children}
      {required && <span className="ap-req">{tap('required')}</span>}
      {optional && <span className="ap-opt">({tap('optional')})</span>}
    </label>
  )
}

/** The red error line under a field (icon + plain words); announced when it appears. */
function FieldError({ id, msg }: { id: string; msg: string | null }) {
  return msg ? <p id={id} role="alert" className="ap-err"><AlertCircle size={18} aria-hidden="true" /><span>{msg}</span></p> : null
}


/** Under a photo picker: "preparing…", "made lighter ✓", or what's missing. */
function PhotoGuide({ busy, note, hint }: {
  busy: boolean
  note?: { kind: 'reduced' | 'converted' } | { kind: 'unreadable' } | { kind: 'kept'; count: number }
  hint: string | null
}) {
  const tgd = useTranslations('vendor.guide')
  if (busy) {
    return (
      <p className="ap-help" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <BrandLoader variant="inline" size={12} />{tgd('photoWorking')}
      </p>
    )
  }
  if (hint) return <p role="status" className="ap-note">{hint}</p>
  if (!note) return null
  if (note.kind === 'unreadable') return <p role="alert" className="ap-err"><AlertCircle size={18} aria-hidden="true" /><span>{tgd('photoUnreadable')}</span></p>
  if (note.kind === 'kept') return <p role="status" className="ap-note">{tgd('samplesKept', { count: note.count })}</p>
  return <p role="status" className="ap-help ap-help--ok">{tgd(note.kind === 'converted' ? 'photoConverted' : 'photoReduced')}</p>
}

// ── Status Banner ─────────────────────────────────────────────────────────────

function ApplicationStatusBanner({ app, onEdit }: { app: ExistingApplication; onEdit: () => void }) {
  const t   = useTranslations('vendor.status')
  const fmt = useFormat()
  const isPending  = app.status === 'pending'
  const isApproved = app.status === 'approved'
  const isRejected = app.status === 'rejected'

  const config = isApproved
    ? { bg: '#f0fdf4', border: '#86efac', icon: CheckCircle, iconColor: '#16a34a', title: t('approvedTitle'), titleColor: '#15803d' }
    : isRejected
    ? { bg: '#fef2f2', border: '#fecaca', icon: AlertCircle, iconColor: '#dc2626', title: t('rejectedTitle'), titleColor: '#dc2626' }
    : { bg: '#fefce8', border: '#fde68a', icon: Clock, iconColor: '#d97706', title: t('pendingTitle'), titleColor: '#b45309' }

  const Icon = config.icon

  return (
    <div style={{ background: config.bg, border: `1.5px solid ${config.border}`, borderRadius: 16, padding: '20px 24px', marginBottom: 24 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
        <div style={{ width: 40, height: 40, borderRadius: 10, background: `${config.iconColor}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon size={20} color={config.iconColor} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontWeight: 800, fontSize: '1.125rem', color: config.titleColor, marginBottom: 4 }}>{config.title}</p>
          {isPending && (
            <p style={{ fontSize: '1rem', color: '#92400e', lineHeight: 1.5, margin: 0 }}>
              {t('pendingBody', { date: fmt.date(app.created_at, 'long') })}
            </p>
          )}
          {isApproved && (
            <p style={{ fontSize: '1rem', color: '#15803d', lineHeight: 1.5, margin: 0 }}>
              {t.rich('approvedBody', { b: c => <strong>{c}</strong> })}
            </p>
          )}
          {isRejected && (
            <>
              {app.rejection_reason && (
                <p style={{ fontSize: '1rem', color: '#dc2626', lineHeight: 1.5, margin: '0 0 10px' }}>
                  <strong>{t('reason')}</strong> {app.rejection_reason}
                </p>
              )}
              <p style={{ fontSize: '1rem', color: '#991b1b', margin: 0 }}>
                {t('rejectedBody')}
              </p>
            </>
          )}
        </div>
        {(isPending || isRejected) && (
          <button onClick={onEdit} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '12px 16px', minHeight: 48, borderRadius: 10, background: 'white', border: `1px solid ${config.border}`, color: config.titleColor, fontSize: '1rem', fontWeight: 700, cursor: 'pointer', flexShrink: 0, whiteSpace: 'nowrap' }}>
            {isPending ? <Eye size={13} /> : <RefreshCw size={13} />}
            {isPending ? t('view') : t('editResubmit')}
          </button>
        )}
      </div>
    </div>
  )
}
// ── Application form ──────────────────────────────────────────────────────────
// Moved out of page.tsx unchanged: state, category loading, validation and submit
// behave exactly as before. The page owns the success screen (onSuccess).

interface ApplicationFormProps {
  /** Called after a successful submit; `wasUpdate` is true when an existing application was edited. */
  onSuccess: (wasUpdate: boolean) => void
  /** Reports the loaded application (null = none) so the page can adapt its hero. */
  onApplication: (app: ExistingApplication | null) => void
  /** Scrolls the page to the top of the form section. */
  scrollToForm: () => void
  /** Not signed in: the form is usable, an account is asked for on submit. */
  guest?: boolean
  /** Signed in from the modal, the page is re-checking role / application. */
  resolvingAuth?: boolean
  /** Opens the in-page sign-up / sign-in modal. */
  onRequireAuth?: (tab: 'register' | 'login') => void
}

const FORM_KEYS = [
  'full_name', 'phone_number', 'business_name', 'facebook_url', 'instagram_url',
  'website_url', 'business_description',
] as const

type SubmitProblem =
  | { kind: 'fields' }                       // 422: the seller was taken to the field
  | { kind: 'message'; message: string }     // a sentence from the server (already translated)
  | { kind: 'tooLarge' }                     // 413
  | { kind: 'network' }                      // no answer / timeout
  | { kind: 'server' }                       // 5xx
  | { kind: 'photosBusy' }                   // clicked Send while photos were being prepared

type PhotoNote =
  | { kind: 'reduced' | 'converted' }
  | { kind: 'unreadable' }
  | { kind: 'kept'; count: number }

/** The fields each step checks, in screen order (the first one to fix is scrolled to). */
const STEP_FIELDS: Record<1 | 2 | 3, string[]> = {
  1: ['full_name', 'phone_number', 'business_name', 'business_category'],
  2: ['pk:zone', 'pk:adresse_complete', 'pk:pin', 'pk:code_postal', 'pk:contact_name', 'pk:phone', 'pk:indications'],
  3: ['profile_picture', 'sample_images', 'business_description', 'facebook_url', 'instagram_url', 'website_url'],
}
const STEP_OF = (key: string): 1 | 2 | 3 =>
  STEP_FIELDS[1].includes(key) ? 1 : STEP_FIELDS[2].includes(key) ? 2 : 3

/** Field key → element to scroll to. */
const GUIDE_DOM: Record<string, string> = {
  'pk:adresse_complete': 'apply-pk-adresse', 'pk:zone': 'apply-pk-zone', 'pk:pin': 'apply-pk-map',
  'pk:contact_name': 'apply-pk-contact', 'pk:phone': 'apply-pk-phone', 'pk:code_postal': 'apply-pk-postal',
  'pk:indications': 'apply-pk-notes',
}

/** Laravel field names → ours ("sample_images.2" → "sample_images"). */
function fieldOfServerKey(key: string): string {
  const base = key.replace(/\.\d+$/, '').replace(/\.\*$/, '')
  if (base === 'business_categories' || base === 'business_subcategories') return 'business_category'
  if (base === 'sample_captions') return 'sample_images'
  return base
}

/** The saved draft, if it belongs to this visitor and to this application (null = a new one). */
function usableDraft(appId: number | null) {
  const d = readApplicationDraft()
  if (!d) return null
  const me = getUser()?.id ?? null
  if (d.userId != null && d.userId !== me) return null   // someone else's, on a shared device
  if ((d.appId ?? null) !== appId) return null
  return d
}

export default function ApplicationForm({
  onSuccess, onApplication, scrollToForm, guest = false, resolvingAuth = false, onRequireAuth,
}: ApplicationFormProps) {
  const t   = useTranslations('vendor')
  const tc  = useTranslations('common')
  const tpa = useTranslations('pickupAddress')
  const tg  = useTranslations('vendor.guest')

  const [existingApp,  setExistingApp]  = useState<ExistingApplication | null>(null)
  const [appLoading,   setAppLoading]   = useState(false)
  const [loadFailed,   setLoadFailed]   = useState(false)
  const [isEditing,    setIsEditing]    = useState(false)
  const [existingId,   setExistingId]   = useState<number | null>(null)

  const tgd = useTranslations('vendor.guide')
  const tap = useTranslations('vendor.apply')
  const tpe = useTranslations('pickupAddress.easy')

  const [step,        setStep]        = useState<1 | 2 | 3>(1)
  const [loading,     setLoading]     = useState(false)
  // What went wrong on submit, said calmly (see handleSubmit)
  const [problem,     setProblem]     = useState<SubmitProblem | null>(null)
  // Messages sent back by the server, per field (shown as hints, cleared on change)
  const [errors,      setErrors]      = useState<Record<string, string>>({})
  // Fields the seller has left once (blur) or that a "Suivant" click checked
  const [touched,     setTouched]     = useState<Record<string, boolean>>({})
  // Field to scroll to and highlight after the next render (a new object each time:
  // asking twice for the same field scrolls again)
  const [guideTarget, setGuideTarget] = useState<{ key: string } | null>(null)
  // Photo notes: "made lighter ✓", "iPhone photo converted ✓", "couldn't open it"
  const [photoNotes,  setPhotoNotes]  = useState<{ profile_picture?: PhotoNote; sample_images?: PhotoNote }>({})
  const [photosBusy,  setPhotosBusy]  = useState(0)
  const [form, setForm] = useState<FormState>(() => {
    const user = typeof window !== 'undefined' ? getUser() : null
    return {
      full_name: user?.name ?? '', phone_number: '', business_name: '',
      facebook_url: '', instagram_url: '', website_url: '',
      business_description: '',
    }
  })

  const [pickup,       setPickup]       = useState<PickupAddressValue>(emptyPickupAddress)
  const [pickupErrors, setPickupErrors] = useState<PickupErrors>({})

  const [namePrefilled] = useState<boolean>(() =>
    !!(typeof window !== 'undefined' ? getUser()?.name : null)
  )

  const [profilePic,         setProfilePic]         = useState<File | null>(null)
  const [profilePicPreview,  setProfilePicPreview]  = useState<string | null>(null)
  const [profilePicExisting, setProfilePicExisting] = useState<string | null>(null)
  const profileRef = useRef<HTMLInputElement>(null)
  const samplesRef = useRef<HTMLInputElement>(null)

  const [samples,              setSamples]              = useState<SampleItem[]>([])
  const [apiCategories,        setApiCategories]        = useState<ApiCategory[]>([])
  // true from the first render: no English fallback list flashes before the translated one
  const [categoriesLoading,    setCategoriesLoading]    = useState(true)
  const [categoriesFailed,     setCategoriesFailed]     = useState(false)
  const [selectedCategories,   setSelectedCategories]   = useState<string[]>([])
  const [subcategoriesMap,     setSubcategoriesMap]     = useState<Record<string, ApiSubcategory[]>>({})
  const [subcategoriesLoading, setSubcategoriesLoading] = useState(false)
  const [selectedSubcats,      setSelectedSubcats]      = useState<string[]>([])

  // ── Fetch categories ──────────────────────────────────────────────────
  const loadCategories = useCallback(() => {
    setCategoriesLoading(true)
    setCategoriesFailed(false)
    fetch(`${API_BASE}/categories`)
      .then(r => r.json())
      .then(json => {
        const rows = withBaseName((json?.data ?? []) as LocalizedRow[]) as ApiCategory[]
        setApiCategories(rows)
        if (!rows.length) setCategoriesFailed(true)
      })
      .catch(() => setCategoriesFailed(true))
      .finally(() => setCategoriesLoading(false))
  }, [])
  useEffect(() => { loadCategories() }, [loadCategories])

  // ── Fetch subcategories when categories change ────────────────────────
  useEffect(() => {
    if (selectedCategories.length === 0) return
    const toFetch = selectedCategories.filter(catName => {
      const cat = apiCategories.find(c => c.name === catName)
      return cat && !subcategoriesMap[catName]
    })
    if (toFetch.length === 0) return
    setSubcategoriesLoading(true)
    Promise.all(
      toFetch.map(catName => {
        const cat = apiCategories.find(c => c.name === catName)
        if (!cat) return Promise.resolve({ catName, subs: [] as ApiSubcategory[] })
        return fetch(`${API_BASE}/categories/${cat.slug}/subcategories`)
          .then(r => r.json())
          .then(json => ({ catName, subs: withBaseName(json?.data ?? []) as ApiSubcategory[] }))
          .catch(() => ({ catName, subs: [] as ApiSubcategory[] }))
      })
    ).then(results => {
      setSubcategoriesMap(prev => {
        const updated = { ...prev }
        results.forEach(({ catName, subs }) => { updated[catName] = subs })
        return updated
      })
    }).finally(() => setSubcategoriesLoading(false))
  }, [selectedCategories, apiCategories])

  // ── Clean up subcats when categories removed ──────────────────────────
  useEffect(() => {
    const allSubs = selectedCategories.flatMap(cat => subcategoriesMap[cat] ?? [])
    const validSubNames = new Set(allSubs.map(s => s.name))
    setSelectedSubcats(prev => prev.filter(s => validSubNames.has(s)))
  }, [selectedCategories, subcategoriesMap])

  // Subcategories loaded with their categories (existing application, guest draft):
  // applied once those categories' lists have loaded, or the cleanup above drops them.
  const pendingSubcats = useRef<string[] | null>(null)

  // ── Load existing application ─────────────────────────────────────────
  const existingIdRef = useRef<number | null>(null)
  const loadExistingApplication = useCallback(async (): Promise<'none' | 'exists' | 'failed'> => {
    setAppLoading(true)
    setLoadFailed(false)
    try {
      // ─── FIX: axios returns response.data automatically.
      // Laravel sends: { success: true, data: null } or { success: true, data: {...} }
      // So `res` here is already { success, data } — we need res.data for the app object.
      // One retry on a network error/timeout before giving up.
      const res = await api.get('/seller-applications/mine')
        .catch(() => new Promise(r => setTimeout(r, 1200)).then(() => api.get('/seller-applications/mine')))

      // res is the axios response wrapper, res.data is { success, data }
      // So the actual application is at res.data.data
      const responseBody = (res as { data?: { data?: ExistingApplication | null } }).data  // { success: true, data: null | {...} }
      const app: ExistingApplication | null = responseBody?.data ?? null

      // ─── CRITICAL GUARD: only set existingApp if we have a real application
      // with a valid numeric id. Prevents ghost banners from malformed responses.
      if (!app || typeof app.id !== 'number') {
        setExistingApp(null)
        setExistingId(null)
        return 'none'
      }

      setExistingApp(app)
      setExistingId(app.id)
      existingIdRef.current = app.id

      setForm({
        full_name:            app.full_name            ?? '',
        phone_number:         app.phone_number         ?? '',
        business_name:        app.business_name        ?? '',
        facebook_url:         app.facebook_url         ?? '',
        instagram_url:        app.instagram_url        ?? '',
        website_url:          app.website_url          ?? '',
        business_description: app.business_description ?? '',
      })

      setPickup(pickupFromApi(app.pickup ?? null))

      setSelectedCategories(app.business_categories    ?? [])
      pendingSubcats.current = app.business_subcategories ?? []

      if (app.profile_picture_url) {
        setProfilePicPreview(app.profile_picture_url)
        setProfilePicExisting(app.profile_picture_url)
      }

      if (app.sample_images_urls?.length) {
        setSamples(app.sample_images_urls.map((url, i) => ({
          file: null, preview: url,
          caption: app.sample_captions?.[i] ?? '',
          isExisting: true,
        })))
      }
      return 'exists'
    } catch (err) {
      setExistingApp(null)
      setExistingId(null)
      // A 404 means "no application": fresh form. Any other failure (network,
      // timeout, 5xx) must not show a blank form, or an applicant could submit
      // a duplicate application: offer a retry instead.
      if ((err as { response?: { status?: number } })?.response?.status !== 404) { setLoadFailed(true); return 'failed' }
      return 'none'
    } finally {
      setAppLoading(false)
    }
  }, [])

  // ── Guest draft (sessionStorage) ──────────────────────────────────────
  // Saved before the sign-in modal opens; restored after a reload or the Google
  // round trip (files can't be kept: the applicant re-attaches them).
  const awaitingAuth   = useRef(false)          // guest clicked Submit: send once signed in
  const submitRef      = useRef<() => Promise<void>>(async () => {})
  const startedAsGuest = useRef(guest)          // the live form already holds the guest data
  const [resuming, setResuming] = useState(false)
  const [restored, setRestored] = useState(false)

  // A draft is worth keeping only when the seller typed or chose something (the name
  // pre-filled from the account does not count).
  const prefilledName = useRef(typeof window !== 'undefined' ? (getUser()?.name ?? '') : '')
  const hasContent = () =>
    form.full_name.trim() !== prefilledName.current.trim() ||
    !!(form.phone_number || form.business_name.trim() || form.facebook_url.trim() || form.instagram_url.trim() ||
       form.website_url.trim() || form.business_description.trim()) ||
    selectedCategories.length > 0 || selectedSubcats.length > 0 ||
    !!(pickup.adresse_complete.trim() || pickup.zone || pickup.latitude != null || pickup.code_postal ||
       pickup.indications.trim() || pickup.contact_name.trim() || pickup.phone)

  /** `withFiles`: the page is about to leave for sign-in, keep the photos too (IndexedDB). */
  const saveDraft = (withFiles = false) => { if (withFiles) void savePendingFiles(profilePic, samples); if (hasContent()) saveApplicationDraft({
    step, form: { ...form }, pickup, categories: selectedCategories, subcategories: selectedSubcats,
    userId: getUser()?.id ?? null, appId: existingId,
  }) }

  // Autosave starts once the saved draft (if any) has been read back, or the
  // empty first render would overwrite it.
  const draftReady = useRef(false)
  // A draft of edits to the existing application, applied when "Edit" is clicked
  const editDraftFor = useRef<number | null>(null)

  const restoreDraft = useCallback((appId: number | null = null): boolean => {
    const d = usableDraft(appId)
    if (!d) return false
    // A draft with nothing in it (older versions saved empty ones) is not "coming back"
    const f = d.form ?? {}
    const empty = !FORM_KEYS.some(k => k !== 'full_name' && typeof f[k] === 'string' && f[k].trim() !== '')
      && !(d.categories?.length) && !(d.pickup && (d.pickup.adresse_complete || d.pickup.zone || d.pickup.latitude != null || d.pickup.code_postal))
      && (!f.full_name || f.full_name.trim() === prefilledName.current.trim())
    if (empty) { clearApplicationDraft(); return false }
    setForm(prev => {
      const next = { ...prev }
      FORM_KEYS.forEach(k => { if (typeof d.form[k] === 'string') (next as Record<string, string>)[k] = d.form[k] })
      return next
    })
    setPickup({ ...emptyPickupAddress(), ...d.pickup })
    setSelectedCategories(Array.isArray(d.categories) ? d.categories.slice(0, 5) : [])
    // Subcategories are re-applied once their lists have loaded (see below).
    pendingSubcats.current = Array.isArray(d.subcategories) ? d.subcategories : []
    setStep(d.step === 2 || d.step === 3 ? d.step : 1)
    setRestored(true)
    // Photos kept before a Google sign-in: put them back, once
    void takePendingFiles().then(f => {
      if (!f) return
      if (f.profile) { setProfilePic(f.profile); setProfilePicPreview(URL.createObjectURL(f.profile)); setProfilePicExisting(null) }
      if (f.samples.length) setSamples(f.samples.slice(0, LIMITS.samples).map(x => ({ file: x.file, preview: URL.createObjectURL(x.file), caption: x.caption, isExisting: false })))
    })
    return true
  }, [])

  // Signed-in users: load their application (as before). Guests: no API call.
  // Signed in from the modal after clicking Submit: same check, then send.
  useEffect(() => {
    if (guest) { restoreDraft(); draftReady.current = true; return }
    let alive = true
    if (awaitingAuth.current) setResuming(true)
    loadExistingApplication().then(async result => {
      if (!alive) return
      if (awaitingAuth.current) {
        awaitingAuth.current = false
        if (result === 'none') await submitRef.current()
        else if (result === 'exists') clearApplicationDraft()  // pending / rejected: existing banner, nothing sent
        setResuming(false)
        draftReady.current = true
        return
      }
      if (result === 'none') { if (!startedAsGuest.current) restoreDraft() }
      else if (result === 'exists') {
        // Edits to this application, saved before a reload: applied when "Edit" is clicked
        const id = existingIdRef.current
        if (id != null && usableDraft(id)) editDraftFor.current = id
        else clearApplicationDraft()
      }
      if (result !== 'failed') draftReady.current = true
    })
    return () => { alive = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guest])

  // Autosave: every change, shortly after the seller stops typing (this device only)
  const formVisible = (!existingApp || isEditing) && !loadFailed
  useEffect(() => {
    if (!draftReady.current || !formVisible || resuming) return
    // Nothing typed: nothing saved (and nothing left over from before)
    const timer = setTimeout(() => {
      if (hasContent()) saveDraft(); else if (!restored) clearApplicationDraft()
    }, 400)
    return () => clearTimeout(timer)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, form, pickup, selectedCategories, selectedSubcats, existingId, formVisible, resuming])

  // Pending subcategories (see pendingSubcats): applied once every selected category's list has loaded.
  useEffect(() => {
    const want = pendingSubcats.current
    if (!want) return
    if (want.length === 0) { pendingSubcats.current = null; return }
    // Wait for the restored categories and every one of their subcategory lists.
    if (!apiCategories.length || selectedCategories.length === 0) return
    if (selectedCategories.some(c => apiCategories.some(a => a.name === c) && !subcategoriesMap[c])) return
    pendingSubcats.current = null
    const valid = new Set(selectedCategories.flatMap(c => subcategoriesMap[c] ?? []).map(s => s.name))
    setSelectedSubcats(want.filter(s => valid.has(s)))
  }, [selectedCategories, subcategoriesMap, apiCategories])
  useEffect(() => { onApplication(existingApp) }, [existingApp, onApplication])

  const clearServerError = (key: string) =>
    setErrors(prev => { if (!(key in prev)) return prev; const n = { ...prev }; delete n[key]; return n })

  const handleChange = (key: keyof FormState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      setForm(prev => ({ ...prev, [key]: e.target.value }))
      clearServerError(key)
      setProblem(null)
    }

  /** The phone field keeps only the 8 digits (spaces and a pasted "+216" are dropped as the seller types). */
  const handlePhone = (digits: string) => {
    setForm(prev => ({ ...prev, phone_number: digits }))
    clearServerError('phone_number')
    setProblem(null)
  }

  /** Leaving a field: check it gently and tidy what was typed (links get their https://). */
  const handleBlur = (key: keyof FormState) => () => {
    setTouched(prev => (prev[key] ? prev : { ...prev, [key]: true }))
    setForm(prev => {
      const v = prev[key]
      let tidy = v.trim()
      if (key === 'facebook_url' || key === 'instagram_url' || key === 'website_url') {
        const c = checkLink(LINK_KIND[key], v)
        if (!c.issue && c.value) tidy = c.value
      }
      return tidy === v ? prev : { ...prev, [key]: tidy }
    })
  }

  // ── Photos: HEIC converted, heavy ones made lighter, before they are kept ──
  const noteFor = (r: PreparedImage): PhotoNote | undefined =>
    r.converted ? { kind: 'converted' } : r.reduced ? { kind: 'reduced' } : undefined

  const handleProfilePic = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''   // picking the same photo again still triggers a change
    if (!file) return
    clearServerError('profile_picture')
    setProblem(null)
    setPhotosBusy(n => n + 1)
    try {
      const r = await prepareImage(file)
      setProfilePic(r.file)
      setProfilePicPreview(URL.createObjectURL(r.file))
      setProfilePicExisting(null)
      setPhotoNotes(p => ({ ...p, profile_picture: noteFor(r) }))
    } catch (err) {
      console.error('[seller application] profile picture could not be read', err)
      setPhotoNotes(p => ({ ...p, profile_picture: { kind: 'unreadable' } }))
    } finally {
      setPhotosBusy(n => n - 1)
    }
  }

  const handleSamples = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (!picked.length) return
    clearServerError('sample_images')
    setProblem(null)
    // More than 5: keep the first ones instead of refusing them all
    const room = Math.max(0, LIMITS.samples - samples.length)
    const incoming = picked.slice(0, room)
    setPhotosBusy(n => n + 1)
    try {
      const results = await Promise.all(incoming.map(f => prepareImage(f).catch(err => {
        console.error('[seller application] product photo could not be read', err)
        return null
      })))
      const ready = results.filter((r): r is PreparedImage => r !== null)
      setSamples(prev => [
        ...prev,
        ...ready.map(r => ({ file: r.file, preview: URL.createObjectURL(r.file), caption: '', isExisting: false })),
      ].slice(0, LIMITS.samples))
      const note: PhotoNote | undefined =
        ready.length < results.length ? { kind: 'unreadable' }
        : picked.length > room ? { kind: 'kept', count: room }
        : ready.some(r => r.converted) ? { kind: 'converted' }
        : ready.some(r => r.reduced) ? { kind: 'reduced' }
        : undefined
      setPhotoNotes(p => ({ ...p, sample_images: note }))
    } finally {
      setPhotosBusy(n => n - 1)
    }
  }

  const removeProfile = () => {
    setProfilePic(null); setProfilePicPreview(null); setProfilePicExisting(null)
    setPhotoNotes(p => ({ ...p, profile_picture: undefined }))
  }
  const removeSample   = (idx: number) => setSamples(prev => prev.filter((_, i) => i !== idx))
  const updateCaption  = (idx: number, caption: string) => {
    setSamples(prev => prev.map((s, i) => i === idx ? { ...s, caption } : s))
  }

  const toggleCategory = (catName: string) => {
    setSelectedCategories(prev => {
      if (prev.includes(catName)) {
        const catSubs = subcategoriesMap[catName]?.map(s => s.name) ?? []
        setSelectedSubcats(ps => ps.filter(s => !catSubs.includes(s)))
        return prev.filter(c => c !== catName)
      }
      if (prev.length >= LIMITS.categories) return prev
      return [...prev, catName]
    })
    setTouched(prev => ({ ...prev, business_category: true }))
    clearServerError('business_category')
  }

  const toggleSubcat = (subcatName: string) => {
    setSelectedSubcats(prev =>
      prev.includes(subcatName) ? prev.filter(s => s !== subcatName) : [...prev, subcatName]
    )
  }

  // ── Guidance: same rules as the backend (lib/sellerApplication/normalize) ──

  const LINK_KIND = { facebook_url: 'facebook', instagram_url: 'instagram', website_url: 'website' } as const
  const linkCheck = (k: keyof typeof LINK_KIND) => checkLink(LINK_KIND[k], form[k])

  /** What a field still needs (null = fine), shown or not yet. */
  const issueOf = (key: string): Issue | null => {
    switch (key) {
      case 'full_name':            return checkFullName(form.full_name)
      case 'phone_number':         return checkPhone(form.phone_number)
      case 'business_name':        return checkBusinessName(form.business_name)
      case 'business_category':    return checkCategories(selectedCategories)
      case 'profile_picture':      return profilePic || profilePicExisting ? null : { code: 'pictureRequired', blocking: true }
      case 'sample_images':        return samples.length ? null : { code: 'samplesRequired', blocking: true }
      case 'business_description': return checkDescription(form.business_description)
      case 'facebook_url':
      case 'instagram_url':
      case 'website_url':          return linkCheck(key).issue
      default:                     return null
    }
  }

  const issueText = (i: Issue) => (i.code.startsWith('phone') ? tap('phoneDigits') + (i.code === 'phonePrefix' ? ' ' + tgd('phonePrefix') : '') : tgd(i.code, i.values))

  /** The red error under a field: the server's words first, then ours once the field was left (or a step was checked). */
  const errorOf = (key: string): string | null => {
    if (errors[key]) return errors[key]
    if (!touched[key]) return null
    const i = issueOf(key)
    return i && i.blocking ? issueText(i) : null
  }
  /** Advice that does not stop anything (a short description): a calm note, not an error. */
  const noteOf = (key: string): string | null => {
    if (errors[key] || !touched[key]) return null
    const i = issueOf(key)
    return i && !i.blocking ? issueText(i) : null
  }

  const PICKUP_ORDER: (keyof PickupErrors)[] = ['zone', 'adresse_complete', 'pin', 'code_postal', 'contact_name', 'phone', 'indications']

  /** Fields that stop a step, in screen order. */
  const blockingFields = (s: 1 | 2 | 3): string[] => {
    if (s === 2) {
      const pe = { ...pickupErrors, ...validatePickupAddress(pickup) }
      return PICKUP_ORDER.filter(k => pe[k]).map(k => `pk:${k}`)
    }
    return STEP_FIELDS[s].filter(k => errors[k] || issueOf(k)?.blocking)
  }

  /**
   * Checks a step. Something missing: never a silent refusal — the seller is taken to
   * the first field to fix, which is highlighted softly with its hint.
   */
  const checkStep = (s: 1 | 2 | 3): boolean => {
    setTouched(prev => {
      const n = { ...prev }
      STEP_FIELDS[s].forEach(k => { n[k] = true })
      return n
    })
    if (s === 2) setPickupErrors(prev => ({ ...prev, ...validatePickupAddress(pickup) }))
    const blocking = blockingFields(s)
    if (blocking.length) { setGuideTarget({ key: blocking[0] }); return false }
    return true
  }

  // Scroll to the field to fix (after the step it lives on has rendered) and highlight it
  useEffect(() => {
    if (!guideTarget) return
    const target = guideTarget.key
    // A timer, not requestAnimationFrame: it also runs while the tab is in the background
    const timer = setTimeout(() => {
      setGuideTarget(null)
      const el = document.getElementById(GUIDE_DOM[target] ?? target)
      if (!el) return
      el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
      if (el instanceof HTMLElement) el.focus({ preventScroll: true })
      el.classList.remove('ct-flash')
      void el.offsetWidth   // restart the animation
      el.classList.add('ct-flash')
      setTimeout(() => el.classList.remove('ct-flash'), 2400)
    }, 30)
    return () => clearTimeout(timer)
  }, [guideTarget, step])

  const next = () => {
    if (!checkStep(step)) return
    // The contact for the courier defaults to the applicant
    if (step === 1) {
      setPickup(p => ({
        ...p,
        contact_name: p.contact_name || form.full_name.trim(),
        phone:        p.phone || normalizePhone(form.phone_number),
      }))
    }
    setStep(s => (s < 3 ? (s + 1) as 1|2|3 : s))
  }

  const changePickup = (v: PickupAddressValue) => {
    setPickup(v)
    setProblem(null)
    setPickupErrors(prev => {
      const now = validatePickupAddress(v)
      const next: PickupErrors = {}
      for (const k of Object.keys(prev) as (keyof PickupErrors)[]) if (now[k]) next[k] = prev[k]
      return next
    })
  }
  const prev = () => setStep(s => (s > 1 ? (s - 1) as 1|2|3 : s))

  // New step → back to the top of the form (not on the first render)
  const cardRef = useRef<HTMLDivElement>(null)
  const firstStep = useRef(true)
  useEffect(() => {
    if (firstStep.current) { firstStep.current = false; return }
    const el = cardRef.current
    if (!el) return
    const top = el.getBoundingClientRect().top
    if (top < 0 || top > window.innerHeight * 0.5) {
      el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    }
  }, [step])

  /** "Recommencer": forget the restored answers and the saved draft. */
  const startOver = () => {
    clearApplicationDraft()
    setForm({ full_name: getUser()?.name ?? '', phone_number: '', business_name: '', facebook_url: '', instagram_url: '', website_url: '', business_description: '' })
    setPickup(emptyPickupAddress())
    setPickupErrors({})
    setSelectedCategories([]); setSelectedSubcats([]); pendingSubcats.current = null
    setProfilePic(null); setProfilePicPreview(null); setProfilePicExisting(null)
    setSamples([]); setErrors({}); setTouched({}); setProblem(null); setPhotoNotes({})
    setStep(1); setRestored(false)
  }

  // ── Submit ────────────────────────────────────────────────────────────

  const handleSubmit = async () => {
    if (photosBusy > 0) { setProblem({ kind: 'photosBusy' }); return }
    // Every step again: a restored draft can open on step 3
    for (const s of [1, 2, 3] as const) {
      if (!checkStep(s)) { setStep(s); return }
    }
    // Guest: keep the draft, ask for an account; the application is sent once signed in.
    if (guest) {
      saveDraft(true)
      awaitingAuth.current = true
      onRequireAuth?.('register')
      return
    }
    setLoading(true); setProblem(null)
    // Read before the request: a new submission sets existingId on success.
    const wasUpdate = !!existingId
    try {
      const fd = new FormData()
      // Sent as the backend will store them (it normalizes the same way again)
      const values: Record<string, string> = {
        full_name:            form.full_name.trim(),
        phone_number:         normalizePhone(form.phone_number),
        business_name:        form.business_name.trim(),
        facebook_url:         linkCheck('facebook_url').value,
        instagram_url:        linkCheck('instagram_url').value,
        website_url:          linkCheck('website_url').value,
        business_description: form.business_description.trim(),
      }
      Object.entries(values).forEach(([k, v]) => { if (v) fd.append(k, v) })
      Object.entries(pickupPayload(pickup)).forEach(([k, v]) => { if (v !== null && v !== '') fd.append(k, String(v)) })
      fd.append('business_category', selectedCategories[0] ?? '')
      selectedCategories.forEach((cat, i) => fd.append(`business_categories[${i}]`, cat))
      selectedSubcats.forEach((sub, i)    => fd.append(`business_subcategories[${i}]`, sub))
      fd.append('preferred_plan', 'green')
      if (profilePic) fd.append('profile_picture', profilePic)
      samples.filter(s => !s.isExisting && s.file).forEach(s => fd.append('sample_images[]', s.file!))
      samples.forEach((s, i) => { if (s.caption.trim()) fd.append(`sample_captions[${i}]`, s.caption.trim()) })

      // Photos on a slow mobile connection: more time than the default 15 s
      const config = { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120_000 }
      let response: { data?: { data?: ExistingApplication | null } }
      if (existingId) {
        // PHP only parses multipart bodies on POST: same PUT route via Laravel's _method override.
        fd.append('_method', 'PUT')
        response = await api.post(`/seller-applications/${existingId}`, fd, config)
      } else {
        response = await api.post('/seller-applications', fd, config)
      }

      // response.data is { success, data, message }: the application is at response.data.data
      const savedApp = response?.data?.data
      if (savedApp && typeof savedApp.id === 'number') {
        setExistingApp(savedApp)
        setExistingId(savedApp.id)
      }

      draftReady.current = false   // nothing left to save
      clearApplicationDraft()
      // Cached user learns the application is pending: the approval is then picked up without a re-login
      refreshUser()
      onSuccess(wasUpdate)
    } catch (err: unknown) {
      const e = err as { response?: { status?: number; data?: { message?: string; errors?: Record<string, string[] | string> } } }
      const status = e?.response?.status
      const body = e?.response?.data
      const fieldErrors = body?.errors && typeof body.errors === 'object' ? body.errors : null

      if (!e?.response) {
        // No answer: connection dropped or timed out. The draft is kept.
        console.error('[seller application] no response from the server', err)
        setProblem({ kind: 'network' })
      } else if (status === 413) {
        setProblem({ kind: 'tooLarge' })
      } else if (status === 422 && fieldErrors && Object.keys(fieldErrors).length) {
        // Each message goes under its field; the seller is taken to the first one
        const be: Record<string, string[]> = {}
        Object.entries(fieldErrors).forEach(([k, v]) => { be[k] = Array.isArray(v) ? v.map(String) : [String(v)] })
        const pe = pickupErrorsFromApi(be)
        const PICKUP_SERVER_KEYS = ['adresse_complete', 'intigo_zone_id', 'latitude', 'longitude', 'contact_name', 'phone', 'code_postal', 'indications']
        const mapped: Record<string, string> = {}
        Object.entries(be).forEach(([k, v]) => {
          if (PICKUP_SERVER_KEYS.includes(k)) return
          const f = fieldOfServerKey(k)
          if (!mapped[f]) mapped[f] = v[0]
        })
        setErrors(mapped)
        setPickupErrors(pe)
        const order = [...STEP_FIELDS[1], ...STEP_FIELDS[2], ...STEP_FIELDS[3]]
        const first = order.find(k => (k.startsWith('pk:') ? pe[k.slice(3) as keyof PickupErrors] : mapped[k]))
        if (first) {
          setStep(STEP_OF(first))
          setGuideTarget({ key: first })
          setProblem({ kind: 'fields' })
        } else {
          // A field the form doesn't show: say it in the banner
          setProblem({ kind: 'message', message: Object.values(mapped)[0] ?? tgd('fieldsToFix') })
        }
      } else if (status && status >= 500) {
        console.error('[seller application] server error', status, body, err)
        setProblem({ kind: 'server' })
      } else if (body?.message) {
        // Already translated by the server (pending application, too many attempts…)
        setProblem({ kind: 'message', message: body.message })
      } else {
        console.error('[seller application] unexpected response', status, body, err)
        setProblem({ kind: 'server' })
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { submitRef.current = handleSubmit })

  // ── Derived ───────────────────────────────────────────────────────────

  const catLabel = (name: string) => apiCategories.find(c => c.name === name)?.label ?? name

  const availableSubcats: ApiSubcategory[] = selectedCategories.flatMap(cat => subcategoriesMap[cat] ?? [])

  // Only when existingApp is genuinely null (no real application) or the seller clicked Edit.
  const showForm = formVisible
  const needsReattach = restored && (!(profilePic || profilePicExisting) || samples.length === 0)
  const maxCats = selectedCategories.length >= LIMITS.categories
  const helpHref = `${WHATSAPP_URL}?text=${encodeURIComponent(tap('helpMessage'))}`
  const stepName = tap(`stepNames.${step}`)

  /** id + a11y attributes of a text field: its helper line and its error are linked. */
  const fp = (key: string, opts: { help?: boolean } = { help: true }) => {
    const bad = !!errorOf(key)
    const ids = [bad ? `${key}-err` : null, opts.help !== false ? `${key}-help` : null].filter(Boolean).join(' ')
    return {
      id: key,
      className: 'ap-input' + (bad ? ' is-invalid' : ''),
      'aria-invalid': bad || undefined,
      'aria-describedby': ids || undefined,
    }
  }

  const profileSrc = profilePicPreview
  const profileErr = errorOf('profile_picture')
  const samplesErr = errorOf('sample_images')

  return (
        <>
          {(resolvingAuth || resuming) && (
            <div role="status" aria-live="polite" style={{ position:'fixed', inset:0, zIndex:9998, background:'rgba(255,255,255,0.88)', backdropFilter:'blur(3px)', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:14, padding:24, textAlign:'center' }}>
              <BrandLoader variant="section" />
              <p style={{ margin:0, fontWeight:800, fontSize:'1.125rem', color:'#111' }}>{resuming ? tg('sendingTitle') : tg('checkingTitle')}</p>
              <p style={{ margin:0, fontSize:'1rem', color:'#374151', maxWidth:360 }}>{tg('sendingBody')}</p>
            </div>
          )}

          {!appLoading && loadFailed && (
            <div role="alert" className="ap-banner ap-banner--warn">
              <span className="ap-banner__row"><AlertCircle size={18} aria-hidden="true" />{t('loadFailed')}</span>
              <button type="button" className="ap-btn ap-btn--primary" onClick={loadExistingApplication}>
                <RefreshCw size={16} aria-hidden="true" />{t('retry')}
              </button>
            </div>
          )}

          {appLoading && (
            <div style={{ textAlign:'center', padding:'20px', color:'#374151', fontSize:'1rem', display:'flex', alignItems:'center', justifyContent:'center', gap:8 }}>
              <BrandLoader variant="inline" size={16} />
              {t('loadingApplication')}
            </div>
          )}

          {!appLoading && existingApp && typeof existingApp.id === 'number' && !isEditing && (
            <ApplicationStatusBanner
              app={existingApp}
              onEdit={() => {
                setIsEditing(true)
                // Edits saved before a reload come back
                const restoredEdits = editDraftFor.current != null && restoreDraft(editDraftFor.current)
                editDraftFor.current = null
                if (!restoredEdits) setTimeout(scrollToForm, 100)
              }}
            />
          )}

          {!appLoading && showForm && (
            <div className="ap-card" ref={cardRef}>
              {restored && (
                <div role="status" className="ap-banner ap-banner--ok">
                  <span>{tap('restored')}{needsReattach ? ` ${tap('restoredFiles')}` : ''}</span>
                  <span className="ap-banner__row">
                    <button type="button" className="ap-link" onClick={startOver}>{tap('startOver')}</button>
                  </span>
                </div>
              )}

              {guest && (
                <p className="ap-login-hint">
                  <button type="button" className="ap-link" onClick={() => { saveDraft(true); awaitingAuth.current = false; onRequireAuth?.('login') }}>
                    {tg('loginLink')}
                  </button>
                </p>
              )}

              {/* Stepper */}
              <div className="ap-stepper">
                <p className="ap-stepper__label" aria-live="polite">{tap('stepLabel', { n: step, name: stepName })}</p>
                <div className="ap-stepper__bars" aria-hidden="true">
                  {([1, 2, 3] as const).map(s => (
                    <span key={s} className={`ap-stepper__bar${step > s ? ' is-done' : step === s ? ' is-current' : ''}`} />
                  ))}
                </div>
              </div>

              <div className="ap-form">

                {/* ══ STEP 1 ══ */}
                {step === 1 && (
                  <>
                    <div className="ap-field">
                      <FieldLabel htmlFor="full_name" required>{t('fields.fullName')}</FieldLabel>
                      <p id="full_name-help" className="ap-help">{tap('fullNameHelp')}</p>
                      <input {...fp('full_name')} type="text" autoComplete="name" maxLength={LIMITS.name} placeholder={tap('fullNamePlaceholder')}
                        value={form.full_name} onChange={handleChange('full_name')} onBlur={handleBlur('full_name')} />
                      <FieldError id="full_name-err" msg={errorOf('full_name')} />
                    </div>

                    <div className="ap-field">
                      <FieldLabel htmlFor="phone_number" required>{t('fields.phone')}</FieldLabel>
                      <p id="phone_number-help" className="ap-help">{tap('phoneHelp')}</p>
                      <PhoneInput id="phone_number" value={form.phone_number} onChange={handlePhone}
                        onBlur={() => setTouched(p => ({ ...p, phone_number: true }))}
                        placeholder={tap('phonePlaceholder')} invalid={!!errorOf('phone_number')}
                        describedBy={[errorOf('phone_number') ? 'phone_number-err' : '', 'phone_number-help'].filter(Boolean).join(' ')} />
                      <FieldError id="phone_number-err" msg={errorOf('phone_number')} />
                    </div>

                    <div className="ap-field">
                      <FieldLabel htmlFor="business_name" required>{t('fields.businessName')}</FieldLabel>
                      <p id="business_name-help" className="ap-help">{tap('businessNameHelp')}</p>
                      <input {...fp('business_name')} type="text" autoComplete="organization" maxLength={LIMITS.name} placeholder={tap('businessNamePlaceholder')}
                        value={form.business_name} onChange={handleChange('business_name')} onBlur={handleBlur('business_name')} />
                      <FieldError id="business_name-err" msg={errorOf('business_name')} />
                    </div>

                    {/* Categories: every one visible as a big chip, no inner scroll */}
                    <div className="ap-field" id="business_category" tabIndex={-1} role="group" aria-labelledby="business_category-label">
                      <span id="business_category-label" className="ap-label">{tap('categoriesLabel')}<span className="ap-req">{tap('required')}</span></span>
                      <p className="ap-help">{tap('categoriesHelp')}</p>
                      {categoriesLoading ? (
                        <div className="ap-chips" aria-busy="true" aria-label={t('loadingCategories')}>
                          {Array.from({ length: 8 }, (_, i) => <span key={i} className="ap-skel" />)}
                        </div>
                      ) : categoriesFailed ? (
                        <div className="ap-banner ap-banner--warn">
                          <span>{tap('categoriesFailed')}</span>
                          <button type="button" className="ap-btn ap-btn--ghost" onClick={loadCategories}><RefreshCw size={18} aria-hidden="true" />{t('retry')}</button>
                        </div>
                      ) : (
                        <div className="ap-chips">
                          {apiCategories.map(cat => {
                            const isSelected = selectedCategories.includes(cat.name)
                            return (
                              <button key={cat.id} type="button" className="ap-chip" onClick={() => toggleCategory(cat.name)}
                                aria-pressed={isSelected} disabled={!isSelected && maxCats}>
                                <span className="ap-chip__icon" aria-hidden="true">{cat.icon || '📦'}</span>
                                <span className="ap-chip__label">{cat.label}</span>
                                <span className="ap-chip__tick" aria-hidden="true">✓</span>
                              </button>
                            )
                          })}
                        </div>
                      )}
                      <p className={`ap-counter${selectedCategories.length ? ' is-ok' : ''}`} aria-live="polite">
                        {tap('categoriesCount', { n: selectedCategories.length, max: LIMITS.categories })}
                      </p>
                      {maxCats && <p className="ap-note" role="status">{tap('categoriesFull')}</p>}
                      <FieldError id="business_category-err" msg={errorOf('business_category')} />

                      {selectedCategories.length > 0 && (subcategoriesLoading || availableSubcats.length > 0) && (
                        <div className="ap-subs">
                          <div>
                            <span className="ap-label">{t('fields.subcategories')}<span className="ap-opt">({tap('optional')})</span></span>
                            <p className="ap-help">{tap('subcategoriesHelp')}</p>
                          </div>
                          {subcategoriesLoading && (
                            <p className="ap-help" style={{ display:'flex', alignItems:'center', gap:8 }}>
                              <BrandLoader variant="inline" size={14} />{t('loadingSubcategories')}
                            </p>
                          )}
                          {!subcategoriesLoading && selectedCategories.map(catName => {
                            const subs = subcategoriesMap[catName] ?? []
                            if (subs.length === 0) return null
                            return (
                              <div key={catName}>
                                <p className="ap-subs__title">{catLabel(catName)}</p>
                                <div className="ap-subs__chips">
                                  {subs.map(sub => {
                                    const isSelected = selectedSubcats.includes(sub.name)
                                    return (
                                      <button key={sub.id} type="button" className="ap-chip ap-chip--sub" onClick={() => toggleSubcat(sub.name)} aria-pressed={isSelected}>
                                        <span className="ap-chip__label">{sub.label ?? sub.name}</span>
                                        <span className="ap-chip__tick" aria-hidden="true">✓</span>
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>
                            )
                          })}
                          {!subcategoriesLoading && selectedSubcats.length > 0 && (
                            <p className="ap-counter is-ok">✓ {t('subcategoriesSelected', { count: selectedSubcats.length })}</p>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* ══ STEP 2 ══ */}
                {step === 2 && (
                  <>
                    <p className="ap-banner ap-banner--info" style={{ margin: 0 }}>{tpe('contactNote')}</p>
                    <PickupAddressFields value={pickup} onChange={changePickup} errors={pickupErrors} disabled={loading} idPrefix="apply-pk" tone="easy" />
                  </>
                )}

                {/* ══ STEP 3 ══ */}
                {step === 3 && (
                  <>
                    {/* Profile photo / logo */}
                    <div className="ap-field" id="profile_picture" tabIndex={-1} role="group" aria-labelledby="profile_picture-label">
                      <span id="profile_picture-label" className="ap-label">{tap('profileTitle')}<span className="ap-req">{tap('required')}</span></span>
                      <p className="ap-help">{tap('profileHelp')}</p>
                      <div className={`ap-upload${profileErr ? ' is-invalid' : ''}`}>
                        {profileSrc ? (
                          <div className="ap-profile">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img className="ap-profile__img" src={profileSrc} alt={tap('profileTitle')} />
                            <div className="ap-profile__btns">
                              <button type="button" className="ap-btn ap-btn--ghost" onClick={() => profileRef.current?.click()}>
                                <Camera size={20} aria-hidden="true" />{tap('changePhoto')}
                              </button>
                              <button type="button" className="ap-btn ap-btn--danger" onClick={removeProfile}>
                                <Trash2 size={20} aria-hidden="true" />{tap('removePhoto')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button type="button" className="ap-btn ap-btn--soft" onClick={() => profileRef.current?.click()} aria-describedby={profileErr ? 'profile_picture-err' : undefined}>
                            <Camera size={22} aria-hidden="true" />{tap('addPhoto')}
                          </button>
                        )}
                        <PhotoGuide busy={photosBusy > 0 && !profilePic && !profilePicExisting} note={photoNotes.profile_picture} hint={null} />
                      </div>
                      {profileErr && <p id="profile_picture-err" role="alert" className="ap-err"><AlertCircle size={18} aria-hidden="true" /><span>{profileErr}</span></p>}
                      <input ref={profileRef} className="ap-hidden-input" tabIndex={-1} aria-hidden="true" type="file" accept="image/*,.heic,.heif" onChange={handleProfilePic} />
                    </div>

                    {/* Product photos */}
                    <div className="ap-field" id="sample_images" tabIndex={-1} role="group" aria-labelledby="sample_images-label">
                      <span id="sample_images-label" className="ap-label">{tap('productsTitle')}<span className="ap-req">{tap('required')}</span></span>
                      <p className="ap-help">{tap('productsHelp')}</p>
                      <div className={`ap-upload${samplesErr ? ' is-invalid' : ''}`}>
                        {samples.length < LIMITS.samples && (
                          <button type="button" className="ap-btn ap-btn--soft" onClick={() => samplesRef.current?.click()} aria-describedby={samplesErr ? 'sample_images-err' : undefined}>
                            <ImagePlus size={22} aria-hidden="true" />{samples.length === 0 ? tap('addProducts') : tap('addMoreProducts')}
                          </button>
                        )}
                        <p className={`ap-counter${samples.length ? ' is-ok' : ''}`} aria-live="polite" style={{ textAlign: 'start' }}>
                          {tap('photosCount', { n: samples.length, max: LIMITS.samples })}
                        </p>
                        {samples.length > 0 && (
                          <div className="ap-photos">
                            {samples.map((s, i) => (
                              <div key={i} className={`ap-photo${s.isExisting ? ' is-existing' : ''}`}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img className="ap-photo__img" src={s.preview} alt={t('captionFor', { n: i + 1 })} />
                                <input className="ap-input" type="text" value={s.caption} maxLength={LIMITS.caption}
                                  placeholder={tap('captionPlaceholder')} aria-label={tap('captionLabel', { n: i + 1 })}
                                  onChange={e => updateCaption(i, e.target.value)} />
                                <button type="button" className="ap-btn ap-btn--danger" onClick={() => removeSample(i)} aria-label={`${tap('removeProduct')} (${i + 1})`}>
                                  <Trash2 size={18} aria-hidden="true" />{tap('removePhoto')}
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                        <PhotoGuide busy={photosBusy > 0} note={photoNotes.sample_images} hint={null} />
                      </div>
                      {samplesErr && <p id="sample_images-err" role="alert" className="ap-err"><AlertCircle size={18} aria-hidden="true" /><span>{samplesErr}</span></p>}
                      <input ref={samplesRef} className="ap-hidden-input" tabIndex={-1} aria-hidden="true" type="file" accept="image/*,.heic,.heif" multiple onChange={handleSamples} />
                    </div>

                    {/* Description (optional) */}
                    <div className="ap-field">
                      <FieldLabel htmlFor="business_description" optional>{tap('description')}</FieldLabel>
                      <p id="business_description-help" className="ap-help">{tap('descriptionHelp')}</p>
                      <textarea id="business_description" rows={7}
                        className={'ap-textarea' + (errorOf('business_description') ? ' is-invalid' : '')}
                        placeholder={tap('descriptionPlaceholder')} value={form.business_description}
                        onChange={handleChange('business_description')} onBlur={handleBlur('business_description')}
                        aria-invalid={!!errorOf('business_description') || undefined}
                        aria-describedby={[errorOf('business_description') ? 'business_description-err' : '', 'business_description-help'].filter(Boolean).join(' ')} />
                      <p className="ap-counter">{form.business_description.length} / {LIMITS.description}</p>
                      <FieldError id="business_description-err" msg={errorOf('business_description')} />
                      {noteOf('business_description') && <p className="ap-note" role="status">💡 {noteOf('business_description')}</p>}
                    </div>

                    {/* Social links (all optional) */}
                    <fieldset className="ap-fieldset ap-social">
                      <legend className="ap-label" style={{ marginBottom: 4 }}>{tap('socialTitle')}</legend>
                      <p className="ap-help" style={{ marginTop: -14 }}>{tap('socialHelp')}</p>
                      {([
                        ['facebook_url',  t('fields.facebook'),  tgd('placeholderFacebook')],
                        ['instagram_url', t('fields.instagram'), tgd('placeholderInstagram')],
                        ['website_url',   t('fields.website'),   tgd('placeholderWebsite')],
                      ] as const).map(([k, label, placeholder]) => (
                        <div key={k} className="ap-field">
                          <FieldLabel htmlFor={k} optional>{label}</FieldLabel>
                          <input {...fp(k, { help: false })} type="url" inputMode="url" dir="ltr" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                            maxLength={LIMITS.link} placeholder={placeholder} value={form[k]} onChange={handleChange(k)} onBlur={handleBlur(k)} />
                          <FieldError id={`${k}-err`} msg={errorOf(k)} />
                        </div>
                      ))}
                    </fieldset>
                  </>
                )}

                {problem && (
                  <div role="alert" className="ap-banner ap-banner--warn">
                    <span className="ap-banner__row"><span aria-hidden="true">💡</span>
                      {problem.kind === 'message' ? problem.message : tgd(`submit.${problem.kind}`)}
                    </span>
                    {problem.kind === 'server' && (
                      <a href={helpHref} target="_blank" rel="noopener noreferrer" className="ap-btn ap-btn--whatsapp">
                        <MessageCircle size={20} aria-hidden="true" />{tgd('submit.whatsapp')}
                      </a>
                    )}
                  </div>
                )}

                {guest && step === 3 && (
                  <p className="ap-banner ap-banner--info" style={{ margin: 0 }}><span className="ap-banner__row"><UserPlus size={18} aria-hidden="true" />{tg('notice')}</span></p>
                )}

                {/* Navigation: big, full width, never floating over the form */}
                <div className="ap-nav">
                  {step < 3 ? (
                    <button type="button" className="ap-btn ap-btn--primary" onClick={next}>{tap('next')}</button>
                  ) : (
                    <button type="button" className={`ap-btn ${existingId ? 'ap-btn--primary' : 'ap-btn--green'}`} onClick={handleSubmit} disabled={loading}>
                      {loading
                        ? <><BrandLoader variant="inline" size={18} />{tap('sending')}</>
                        : existingId ? <><RefreshCw size={20} aria-hidden="true" />{tap('update')}</> : tap('send')}
                    </button>
                  )}
                  {step > 1 && (
                    <button type="button" className="ap-btn ap-btn--ghost" onClick={prev}>{tap('back')}</button>
                  )}
                </div>
              </div>

              {/* Help */}
              <div className="ap-help-box">
                <a href={helpHref} target="_blank" rel="noopener noreferrer" className="ap-btn ap-btn--whatsapp">
                  <MessageCircle size={22} aria-hidden="true" />{tap('helpButton')}
                </a>
              </div>
            </div>
          )}
        </>
  )
}
