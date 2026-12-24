'use client'

import { useCallback, useEffect, useState, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { packsApi, offersApi, type OfferRow } from '@/lib/sellerApi'
import OfferModal from '@/app/seller/packs/OfferModal'
import OfferList from '@/app/seller/packs/OfferList'
import { useTheme } from '../SellerShell'
import {
  Package2, Plus, Edit2, Trash2, AlertCircle,
  RefreshCw, Tag, TrendingDown, CheckCircle, Clock
} from 'lucide-react'
import PackModal from '@/app/seller/packs/PackModal'
import { useSellerToast } from '@/app/seller/components/wizard/SellerToast'
import { useTranslations } from 'next-intl'
import { useFormat } from '@/lib/i18n/useFormat'
import { ink } from '@/app/seller/ink';
import { usePageLoading } from '@/components/brand/NavigationLoader'
import BrandLoader, { BusyLabel, RefreshCover } from '@/components/brand/BrandLoader'

function useFmt() {
  const { price } = useFormat()
  return (n: number) => price(n, { minimumFractionDigits: 3, maximumFractionDigits: 3 })
}

/** `?create=1` (seller overview) asks what to create; `?offer=<product id>` (product list) opens an offer. */
function CreateFromQuery({ onCreate, onOffer }: { onCreate: () => void; onOffer: (productId: number) => void }) {
  const params = useSearchParams()
  const create = params.get('create') === '1'
  const product = Number(params.get('offer')) || 0
  const router = useRouter()
  useEffect(() => {
    if (!create && !product) return
    if (product) onOffer(product)
    else onCreate()
    router.replace('/seller/packs', { scroll: false })
  }, [create, product, onCreate, onOffer, router])
  return null
}

export default function PacksPage() {
  const { dark } = useTheme()
  const t = useTranslations('seller.packs')
  const [packs,   setPacks]   = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  // holds the navigation loader until the first load is done
  const firstLoad = usePageLoading(loading)
  const [error,   setError]   = useState(false)
  const [modal,   setModal]   = useState<{ open: boolean; pack: any | null }>({
    open: false, pack: null,
  })
  const [deleting, setDeleting] = useState<number | null>(null)
  const { toast, show: showToast } = useSellerToast()
  const to = useTranslations('seller.offers')
  const [tab,        setTab]        = useState<'offers' | 'packs'>('offers')
  const [offers,     setOffers]     = useState<OfferRow[]>([])
  const [offerModal, setOfferModal] = useState<{ offer: OfferRow | null; productId: number | null } | null>(null)
  const [choosing,   setChoosing]   = useState(false)
  const loadOffers = useCallback(() => { offersApi.list().then(res => setOffers(res.data.data)).catch(() => {}) }, [])
  useEffect(() => { loadOffers() }, [loadOffers])
  const openOffer = useCallback((productId: number) => setOfferModal({ offer: null, productId }), [])
  const openChoice = useCallback(() => setChoosing(true), [])

  const bg        = dark ? '#0D1117' : '#f0f2f5'
  const cardBg    = dark ? '#161b27' : '#ffffff'
  const border    = dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'
  const textMain  = dark ? '#fff'  : '#111'
  const textMuted = dark ? 'rgba(255,255,255,0.55)' : '#5b6472'

  const load = () => {
    setLoading(true); setError(false)
    packsApi.getAll({ per_page: 20 })
      .then(res => setPacks(res.data?.data ?? []))
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  const handleDelete = async (id: number) => {
    if (!confirm(t('confirmDelete'))) return
    setDeleting(id)
    try {
      await packsApi.delete(id)
      setPacks(prev => prev.filter(p => p.id !== id))
    } catch {
      alert(t('deleteFailed'))
    } finally {
      setDeleting(null)
    }
  }

  const openEdit = async (pack: any) => {
    // Load full pack details (with items)
    try {
      const res = await packsApi.getOne(pack.id)
      setModal({ open: true, pack: res.data })
    } catch {
      setModal({ open: true, pack })
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <Suspense fallback={null}><CreateFromQuery onCreate={openChoice} onOffer={openOffer} /></Suspense>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 900, color: textMain, margin: 0 }}>{t('title')}</h1>
          <p style={{ fontSize: 12, color: textMuted, margin: '3px 0 0' }}>
            {t('subtitle')}
          </p>
        </div>
        <button
          onClick={openChoice}
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '10px 18px',
            background: 'linear-gradient(135deg,#db142e,#a00f22)',
            color: '#fff', fontWeight: 800, fontSize: 13,
            borderRadius: 12, border: 'none', cursor: 'pointer',
            boxShadow: '0 6px 20px rgba(219,20,46,0.35)',
          }}
        >
          <Plus size={15} /> {to('create')}
        </button>
      </div>

      <div role="tablist" style={{ display: 'flex', gap: 8 }}>
        {(['offers', 'packs'] as const).map(key => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            style={{ minHeight: 44, padding: '0 18px', borderRadius: 12, border: `1.5px solid ${tab === key ? '#db142e' : border}`, background: tab === key ? 'rgba(219,20,46,0.08)' : cardBg, color: tab === key ? '#db142e' : textMuted, fontWeight: 800, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>
            {to(`tabs.${key}`)} ({key === 'offers' ? offers.length : packs.length})
          </button>
        ))}
      </div>

      {tab === 'offers' && (offers.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px 20px', background: cardBg, borderRadius: 18, border: `1px solid ${border}` }}>
          <p style={{ fontWeight: 800, color: textMain, fontSize: 15, margin: '0 0 6px' }}>{to('empty')}</p>
          <p style={{ fontSize: 13, color: textMuted, margin: '0 0 16px' }}>{to('choiceOfferHint')}</p>
          <button type="button" onClick={() => setOfferModal({ offer: null, productId: null })}
            style={{ minHeight: 44, padding: '0 20px', background: 'linear-gradient(135deg,#db142e,#a00f22)', color: '#fff', fontWeight: 800, fontSize: 13, borderRadius: 12, border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>
            {to('createTitle')}
          </button>
        </div>
      ) : (
        <OfferList offers={offers} dark={dark} onEdit={offer => setOfferModal({ offer, productId: null })}
          onChanged={(msg, ok) => { showToast(msg, ok); loadOffers() }} />
      ))}

      {/* Content */}
      <div style={{ position: 'relative', display: tab === 'packs' ? undefined : 'none' }}>
        <RefreshCover active={loading} theme={dark ? 'dark' : 'light'} />
        {firstLoad ? (
          <BrandLoader variant="section" label={t('loading')} minHeight={220} theme={dark ? 'dark' : 'light'} />
        ) : error ? (
          <div style={{ textAlign: 'center', padding: 60 }}>
            <AlertCircle size={28} color="#db142e" style={{ margin: '0 auto 10px', display: 'block' }} />
            <p style={{ color: textMuted, fontSize: 13 }}>{t('loadFailed')}</p>
            <button onClick={load} style={{
              marginTop: 12, display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '8px 16px', background: '#db142e', color: '#fff',
              fontWeight: 700, fontSize: 12, borderRadius: 10, border: 'none', cursor: 'pointer',
            }}>
              <RefreshCw size={12} /> {t('retry')}
            </button>
          </div>
        ) : packs.length === 0 ? (
          <div style={{
            textAlign: 'center', padding: '60px 20px',
            background: cardBg, borderRadius: 18, border: `1px solid ${border}`,
          }}>
            <Package2 size={40} style={{ color: textMuted, opacity: 0.3, margin: '0 auto 14px', display: 'block' }} />
            <p style={{ fontWeight: 800, color: textMain, fontSize: 15, margin: '0 0 6px' }}>
              {t('empty')}
            </p>
            <p style={{ fontSize: 13, color: textMuted, margin: '0 0 20px' }}>
              {t('emptyHint')}
            </p>
            <button
              onClick={() => setModal({ open: true, pack: null })}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                padding: '10px 20px',
                background: 'linear-gradient(135deg,#db142e,#a00f22)',
                color: '#fff', fontWeight: 800, fontSize: 13,
                borderRadius: 12, border: 'none', cursor: 'pointer',
              }}
            >
              <Plus size={14} /> {t('create')}
            </button>
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
            gap: 16,
          }}>
            {packs.map(pack => (
              <PackCard
                key={pack.id}
                pack={pack}
                dark={dark}
                onEdit={() => openEdit(pack)}
                onDelete={() => handleDelete(pack.id)}
                deleting={deleting === pack.id}
              />
            ))}
          </div>
        )}
      </div>

      {/* Modal */}
      {modal.open && (
        <PackModal
          pack={modal.pack}
          onClose={() => setModal({ open: false, pack: null })}
          onSaved={(msg) => { setModal({ open: false, pack: null }); load(); if (msg) showToast(msg) }}
        />
      )}
      {offerModal && (
        <OfferModal
          offer={offerModal.offer}
          productId={offerModal.productId}
          taken={offers.map(o => o.product?.id ?? 0)}
          onClose={() => setOfferModal(null)}
          onSaved={msg => { setOfferModal(null); setTab('offers'); loadOffers(); showToast(msg) }}
        />
      )}

      {choosing && (
        <div data-ct-modal="" onClick={() => setChoosing(false)} style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div role="dialog" aria-modal="true" aria-label={to('create')} onClick={e => e.stopPropagation()}
            style={{ width: '100%', maxWidth: 420, background: '#fff', borderRadius: 20, padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {(['offer', 'pack'] as const).map(kind => (
              <button key={kind} type="button"
                onClick={() => {
                  setChoosing(false)
                  if (kind === 'offer') setOfferModal({ offer: null, productId: null })
                  else { setTab('packs'); setModal({ open: true, pack: null }) }
                }}
                style={{ minHeight: 76, textAlign: 'start', padding: '14px 16px', borderRadius: 14, border: '1.5px solid #e5e7eb', background: '#fff', cursor: 'pointer', fontFamily: 'inherit' }}>
                <span style={{ display: 'block', fontSize: 15, fontWeight: 900, color: '#db142e' }}>{to(kind === 'offer' ? 'choiceOffer' : 'choicePack')}</span>
                <span style={{ display: 'block', fontSize: 13, color: '#475569', marginTop: 2 }}>{to(kind === 'offer' ? 'choiceOfferHint' : 'choicePackHint')}</span>
              </button>
            ))}
            <button type="button" onClick={() => setChoosing(false)} style={{ minHeight: 44, border: 'none', background: 'none', color: '#64748b', fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}>{to('cancel')}</button>
          </div>
        </div>
      )}
      {toast}
    </div>
  )
}

// ── Pack Card ──────────────────────────────────────────────────────────────────

function PackCard({
  pack, dark, onEdit, onDelete, deleting
}: {
  pack: any; dark: boolean
  onEdit: () => void; onDelete: () => void; deleting: boolean
}) {
  const t = useTranslations('seller.packs')
  const fmt = useFmt()
  const cardBg    = dark ? '#161b27' : '#ffffff'
  const border    = dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'
  const textMain  = dark ? '#fff'  : '#111'
  const textMuted = dark ? 'rgba(255,255,255,0.55)' : '#5b6472'
  const subBg     = dark ? 'rgba(255,255,255,0.04)' : '#f8fafc'

  const savings = pack.savings ?? Math.max(0, pack.original_price - pack.pack_price)
  const itemCount = pack.items_count ?? pack.items?.length ?? 0

  return (
    <div style={{
      background: cardBg, borderRadius: 18, border: `1px solid ${border}`,
      overflow: 'hidden', display: 'flex', flexDirection: 'column',
      transition: 'transform 0.2s ease, box-shadow 0.2s ease',
    }}
      className="pack-card"
    >
      {/* Image */}
      <div style={{
        width: '100%', height: 160,
        background: subBg,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        overflow: 'hidden', position: 'relative',
      }}>
        {pack.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={pack.image_url} alt={pack.name}
            style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#f5f5f5' }}
          />
        ) : (
          <Package2 size={40} style={{ color: textMuted, opacity: 0.25 }} />
        )}
        {/* Approval badge */}
        <div style={{
          position: 'absolute', top: 10, insetInlineEnd: 10,
          display: 'flex', alignItems: 'center', gap: 4,
          fontSize: 10, fontWeight: 800, padding: '3px 8px', borderRadius: 999,
          background: pack.is_approved
            ? 'rgba(16,185,129,0.9)'
            : 'rgba(245,158,11,0.9)',
          color: '#fff',
        }}>
          {pack.is_approved
            ? <><CheckCircle size={10} /> {t('live')}</>
            : <><Clock size={10} /> {t('pending')}</>
          }
        </div>
        {/* Savings badge */}
        {savings > 0 && (
          <div style={{
            position: 'absolute', top: 10, insetInlineStart: 10,
            display: 'flex', alignItems: 'center', gap: 4,
            fontSize: 10, fontWeight: 800, padding: '3px 8px', borderRadius: 999,
            background: 'rgba(219,20,46,0.9)', color: '#fff',
          }}>
            <TrendingDown size={10} /> {t('save', { amount: fmt(savings) })}
          </div>
        )}
      </div>

      {/* Body */}
      <div style={{ padding: '14px 16px', flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div>
          <h3 style={{ fontSize: 15, fontWeight: 900, color: textMain, margin: '0 0 4px' }}>
            {pack.name}
          </h3>
          {pack.short_description && (
            <p style={{
              fontSize: 12, color: textMuted, margin: 0,
              overflow: 'hidden', display: '-webkit-box',
              WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
            }}>
              {pack.short_description}
            </p>
          )}
        </div>

        {/* Pricing row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 18, fontWeight: 900, color: '#db142e' }}>
            {fmt(pack.pack_price)}
          </span>
          {pack.original_price > pack.pack_price && (
            <span style={{
              fontSize: 12, color: textMuted,
              textDecoration: 'line-through', fontWeight: 500,
            }}>
              {fmt(pack.original_price)}
            </span>
          )}
        </div>

        {/* Items count */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Tag size={12} color={textMuted} />
          <span style={{ fontSize: 12, color: textMuted }}>
            {t('itemCount', { count: itemCount })}
          </span>
        </div>
      </div>

      {/* Actions */}
      <div style={{
        padding: '10px 14px',
        borderTop: `1px solid ${border}`,
        display: 'flex', gap: 8,
      }}>
        <button
          onClick={onEdit}
          style={{
            flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
            gap: 6, padding: '8px', borderRadius: 10,
            background: 'rgba(59,130,246,0.1)',
            border: '1px solid rgba(59,130,246,0.25)',
            color: ink('#3b82f6', dark), fontWeight: 700, fontSize: 12, cursor: 'pointer',
          }}
        >
          <Edit2 size={12} /> {t('edit')}
        </button>
        <button
          onClick={onDelete}
          disabled={deleting}
          aria-busy={deleting || undefined}
          style={{
            position: 'relative', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
            gap: 6, padding: '8px', borderRadius: 10,
            background: 'rgba(239,68,68,0.1)',
            border: '1px solid rgba(239,68,68,0.25)',
            color: ink('#ef4444', dark), fontWeight: 700, fontSize: 12, cursor: 'pointer',
            opacity: deleting ? 0.5 : 1,
          }}
        >
          <BusyLabel busy={deleting} size={13}><Trash2 size={12} /> {t('delete')}</BusyLabel>
        </button>
      </div>

      <style>{`.pack-card:hover { transform: translateY(-3px); box-shadow: 0 12px 32px rgba(0,0,0,0.15); }`}</style>
    </div>
  )
}