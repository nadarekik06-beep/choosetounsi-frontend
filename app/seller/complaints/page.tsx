'use client'

/**
 * FILE: app/seller/complaints/page.tsx
 *
 * FIXES applied (light mode support):
 *   1. All hardcoded dark colors now use dark-aware variables derived from `dark` prop
 *   2. StatCard, SkeletonRow, ComplaintDrawer, DecisionModal all respect light/dark
 *   3. No original logic changed — only color values made theme-aware
 */

import React, { useState, useEffect, useCallback, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { sellerComplaintApi } from '@/lib/complaintApi'
import type { Complaint } from '@/types/complaint'
import { COMPLAINT_TYPE_LABELS } from '@/types/complaint'
import type { ItemCondition } from '@/types/complaint'
import { useTheme } from '../SellerShell'
import { useTranslations } from 'next-intl'
import { useWilayaLabel } from '@/lib/i18n/wilayas'
import PurchasedItemRow from '@/app/components/PurchasedItemRow'
import { useFormat } from '@/lib/i18n/useFormat'
import { ink, warmInk } from '@/app/seller/ink';
import { usePageLoading } from '@/components/brand/NavigationLoader'
import { RefreshCover } from '@/components/brand/BrandLoader'
import BrandLoader from '@/components/brand/BrandLoader'

/** Complaint type label (shared with the storefront complaint pages). */
function useComplaintType() {
  const t = useTranslations('complaints.types')
  return (type: string) => (t.has(type) ? t(type) : (COMPLAINT_TYPE_LABELS as Record<string, string>)[type] ?? type)
}

// ─── Icon props ───────────────────────────────────────────────────────────────

interface IconProps {
  size?: number
  color?: string
  strokeWidth?: number
  className?: string
}

// ─── Inline SVG icons (Lucide-style) ─────────────────────────────────────────

function IconAlertTriangle({ size = 16, color = 'currentColor', strokeWidth = 2, className = '' }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  )
}

function IconCheckCircle({ size = 16, color = 'currentColor', strokeWidth = 2, className = '' }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  )
}

function IconXCircle({ size = 16, color = 'currentColor', strokeWidth = 2, className = '' }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="15" y1="9" x2="9" y2="15" />
      <line x1="9" y1="9" x2="15" y2="15" />
    </svg>
  )
}

function IconClock({ size = 16, color = 'currentColor', strokeWidth = 2, className = '' }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  )
}

function IconSearch({ size = 16, color = 'currentColor', strokeWidth = 2, className = '' }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  )
}

function IconChevronRight({ size = 16, color = 'currentColor', strokeWidth = 2, className = '' }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  )
}

function IconX({ size = 16, color = 'currentColor', strokeWidth = 2, className = '' }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  )
}

function IconMessageSquare({ size = 16, color = 'currentColor', strokeWidth = 2, className = '' }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  )
}

function IconPackage({ size = 16, color = 'currentColor', strokeWidth = 2, className = '' }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <line x1="16.5" y1="9.4" x2="7.5" y2="4.21" />
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
      <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
      <line x1="12" y1="22.08" x2="12" y2="12" />
    </svg>
  )
}

function IconUser({ size = 16, color = 'currentColor', strokeWidth = 2, className = '' }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  )
}

function IconImageIcon({ size = 16, color = 'currentColor', strokeWidth = 2, className = '' }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </svg>
  )
}

function IconShieldAlert({ size = 16, color = 'currentColor', strokeWidth = 2, className = '' }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  )
}

function IconListFilter({ size = 16, color = 'currentColor', strokeWidth = 2, className = '' }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="6" y1="12" x2="18" y2="12" />
      <line x1="9" y1="18" x2="15" y2="18" />
    </svg>
  )
}

function IconRefreshCw({ size = 16, color = 'currentColor', strokeWidth = 2, className = '' }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 4 23 10 17 10" />
      <polyline points="1 20 1 14 7 14" />
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
    </svg>
  )
}

function IconInbox({ size = 16, color = 'currentColor', strokeWidth = 2, className = '' }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
      <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
    </svg>
  )
}

// ─── Color tokens ─────────────────────────────────────────────────────────────

const C = {
  red:       '#db142e',
  redDim:    'rgba(219,20,46,0.12)',
  green:     '#198f41',
  greenDim:  'rgba(25,143,65,0.12)',
  orange:    '#f97316',
  orangeDim: 'rgba(249,115,22,0.12)',
  amber:     '#f59e0b',
  amberDim:  'rgba(245,158,11,0.12)',
  blue:      '#3b82f6',
  blueDim:   'rgba(59,130,246,0.12)',
}

// ─── Status meta ──────────────────────────────────────────────────────────────

interface StatusMeta {
  icon: React.ReactNode
  label: string   // key in seller.complaints.status
  bg: string
  color: string
  border: string
}

const PURPLE = { color: '#8b5cf6', bg: 'rgba(139,92,246,0.12)', border: 'rgba(139,92,246,0.3)' }
const INDIGO = { color: '#6366f1', bg: 'rgba(99,102,241,0.12)', border: 'rgba(99,102,241,0.3)' }
const TEAL   = { color: '#14b8a6', bg: 'rgba(20,184,166,0.12)', border: 'rgba(20,184,166,0.3)' }
const GREY   = { color: '#94a3b8', bg: 'rgba(148,163,184,0.12)', border: 'rgba(148,163,184,0.3)' }

const STATUS_META: Record<string, StatusMeta> = {
  requested:          { icon: <IconClock size={11} />,       label: 'requested',          color: C.amber,  bg: C.amberDim,  border: 'rgba(245,158,11,0.3)' },
  seller_accepted:    { icon: <IconCheckCircle size={11} />, label: 'seller_accepted',    color: C.blue,   bg: C.blueDim,   border: 'rgba(59,130,246,0.3)' },
  seller_rejected:    { icon: <IconXCircle size={11} />,     label: 'seller_rejected',    color: C.orange, bg: C.orangeDim, border: 'rgba(249,115,22,0.3)' },
  escalated:          { icon: <IconShieldAlert size={11} />, label: 'escalated',          ...PURPLE },
  admin_approved:     { icon: <IconCheckCircle size={11} />, label: 'admin_approved',     color: C.blue,   bg: C.blueDim,   border: 'rgba(59,130,246,0.3)' },
  pickup_scheduled:   { icon: <IconPackage size={11} />,     label: 'pickup_scheduled',   ...INDIGO },
  picked_up:          { icon: <IconPackage size={11} />,     label: 'picked_up',          ...INDIGO },
  returned_to_seller: { icon: <IconInbox size={11} />,       label: 'returned_to_seller', ...TEAL },
  refunded:           { icon: <IconCheckCircle size={11} />, label: 'refunded',           color: C.green,  bg: C.greenDim,  border: 'rgba(25,143,65,0.3)' },
  rejected:           { icon: <IconXCircle size={11} />,     label: 'rejected',           color: C.red,    bg: C.redDim,    border: 'rgba(219,20,46,0.3)' },
  cancelled:          { icon: <IconX size={11} />,           label: 'cancelled',          ...GREY },
  closed:             { icon: <IconCheckCircle size={11} />, label: 'closed',             ...GREY },
  exchange_in_transit: { icon: <IconPackage size={11} />,    label: 'exchange_in_transit', ...INDIGO },
  exchanged:          { icon: <IconInbox size={11} />,       label: 'exchanged',          ...TEAL },
  exchange_failed:    { icon: <IconXCircle size={11} />,     label: 'exchange_failed',    color: C.red,    bg: C.redDim,    border: 'rgba(219,20,46,0.3)' },
  exchange_completed: { icon: <IconCheckCircle size={11} />, label: 'exchange_completed', color: C.green,  bg: C.greenDim,  border: 'rgba(25,143,65,0.3)' },
}

/** An exchange filed under the new policy (legacy ones have no fee size). */
const isNewExchange = (c: Complaint) => c.resolution_type === 'exchange' && !(c.is_legacy_exchange ?? !c.fee_size)

// ─── Theme-aware color helpers ────────────────────────────────────────────────
// FIX: all components now use these helpers instead of hardcoded dark values

function useColors(dark: boolean) {
  return {
    pageBg:      dark ? '#0D1117'                     : '#f0f2f5',
    cardBg:      dark ? '#111827'                     : '#ffffff',
    cardBgSub:   dark ? 'rgba(255,255,255,0.03)'      : '#f8fafc',
    border:      dark ? 'rgba(255,255,255,0.07)'      : 'rgba(0,0,0,0.08)',
    borderHover: dark ? 'rgba(255,255,255,0.12)'      : 'rgba(0,0,0,0.15)',
    textMain:    dark ? '#ffffff'                     : '#0f172a',
    textSub:     dark ? 'rgba(255,255,255,0.75)'      : '#374151',
    textMuted:   dark ? 'rgba(255,255,255,0.55)'      : '#5b6472',
    textFaint:   dark ? 'rgba(255,255,255,0.55)'      : '#5b6472',
    iconMuted:   dark ? 'rgba(255,255,255,0.55)'      : '#5b6472',
    drawerBg:    dark ? '#0d1117'                     : '#ffffff',
    drawerBgSub: dark ? 'rgba(255,255,255,0.03)'      : '#f8fafc',
    drawerBorder:dark ? 'rgba(255,255,255,0.07)'      : 'rgba(0,0,0,0.08)',
    inputBg:     dark ? 'rgba(255,255,255,0.04)'      : '#f9fafb',
    inputBorder: dark ? 'rgba(255,255,255,0.1)'       : 'rgba(0,0,0,0.15)',
    inputText:   dark ? '#ffffff'                     : '#111827',
    skeletonBg:  dark
      ? 'linear-gradient(90deg,rgba(255,255,255,0.04) 25%,rgba(255,255,255,0.09) 50%,rgba(255,255,255,0.04) 75%)'
      : 'linear-gradient(90deg,rgba(0,0,0,0.04) 25%,rgba(0,0,0,0.08) 50%,rgba(0,0,0,0.04) 75%)',
    toastBg:     dark ? '#1a2235'                     : '#1e293b',
    monoColor:   dark ? 'rgba(255,255,255,0.55)'       : '#5b6472',
    labelColor:  dark ? 'rgba(255,255,255,0.55)'      : '#4b5563',
  }
}

// ─── Global CSS ───────────────────────────────────────────────────────────────

const GLOBAL_CSS = `
  @keyframes spin    { to { transform: rotate(360deg) } }
  @keyframes fadeUp  { from { opacity:0; transform:translateY(10px) } to { opacity:1; transform:translateY(0) } }
  @keyframes slideIn { from { transform:translateX(100%) } to { transform:translateX(0) } }
  @keyframes shimmer { 0% { background-position:-400px 0 } 100% { background-position:400px 0 } }
  @keyframes pop     { 0%{transform:scale(0.92);opacity:0} 100%{transform:scale(1);opacity:1} }
  @keyframes toastIn { from{opacity:0;transform:translate(-50%,12px)} to{opacity:1;transform:translate(-50%,0)} }

  .complaint-row {
    transition: box-shadow 0.2s ease, transform 0.18s ease, border-color 0.18s ease;
  }
  .complaint-row:hover {
    transform: translateY(-1px);
    box-shadow: 0 8px 32px rgba(0,0,0,0.18) !important;
  }
  .filter-btn { transition: all 0.15s ease; }
  .filter-btn:hover { transform: translateY(-1px); }
  .action-btn { transition: all 0.17s ease; }
  .action-btn:hover { transform: translateY(-1px); box-shadow: 0 6px 20px rgba(0,0,0,0.15); }
  .action-btn:active { transform: translateY(0); }
  .stat-card { transition: transform 0.2s ease, box-shadow 0.2s ease; }
  .stat-card:hover { transform: translateY(-3px); box-shadow: 0 12px 32px rgba(0,0,0,0.18) !important; }

  .skeleton-anim {
    background-size: 400px 100%;
    animation: shimmer 1.5s infinite;
    border-radius: 8px;
  }
  textarea:focus, input:focus {
    outline: none !important;
    border-color: #db142e !important;
    box-shadow: 0 0 0 3px rgba(219,20,46,0.15) !important;
  }
  ::-webkit-scrollbar { width: 5px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: rgba(128,128,128,0.25); border-radius: 99px; }
`

// ─── Status badge ─────────────────────────────────────────────────────────────

function StatusBadge({ status, exchange = false }: { status: Complaint['status']; exchange?: boolean }) {
  const { dark } = useTheme();
  const tAll = useTranslations('seller.complaints')
  const t = (k: string) => (exchange && tAll.has(`statusExchange.${k}`) ? tAll(`statusExchange.${k}`) : tAll(`status.${k}`))
  const m = STATUS_META[status] ?? STATUS_META['requested']
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      fontSize: 10, fontWeight: 700, padding: '4px 10px', borderRadius: 6,
      background: m.bg, color: ink(m.color, dark), border: `1px solid ${m.border}`,
      letterSpacing: '0.05em', whiteSpace: 'nowrap',
    }}>
      {m.icon}
      {t(m.label)}
    </span>
  )
}

// ─── Skeleton loader ──────────────────────────────────────────────────────────

function SkeletonRow({ dark }: { dark: boolean }) {
  const T = useColors(dark)
  return (
    <div style={{
      background: T.cardBg,
      border: `1px solid ${T.border}`,
      borderRadius: 14, padding: '18px 20px', display: 'flex', gap: 14, alignItems: 'center',
    }}>
      <div className="skeleton-anim" style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0, background: T.skeletonBg }} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="skeleton-anim" style={{ height: 13, width: '40%', background: T.skeletonBg }} />
        <div className="skeleton-anim" style={{ height: 11, width: '25%', background: T.skeletonBg }} />
      </div>
      <div className="skeleton-anim" style={{ height: 24, width: 80, borderRadius: 6, background: T.skeletonBg }} />
    </div>
  )
}

// ─── Stat card ────────────────────────────────────────────────────────────────

interface StatCardProps {
  icon: React.ReactNode
  label: string
  value: number
  color: string
  delay: number
  dark: boolean
}

function StatCard({ icon, label, value, color, delay, dark }: StatCardProps) {
  const T = useColors(dark)
  return (
    <div className="stat-card" style={{
      background: T.cardBg,
      border: `1px solid ${T.border}`,
      borderRadius: 14, padding: '18px 16px',
      display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 12,
      animation: `fadeUp 0.4s ease ${delay}ms both`,
      cursor: 'default',
    }}>
      <div style={{
        width: 38, height: 38, borderRadius: 10,
        background: `${color}25`, border: `1px solid ${color}30`,
        display: 'flex', alignItems: 'center', justifyContent: 'center', color,
      }}>
        {icon}
      </div>
      <div>
        <p style={{
          fontSize: 26, fontWeight: 800, color: T.textMain, margin: '0 0 4px', lineHeight: 1,
        }}>
          {value}
        </p>
        <p style={{
          fontSize: 11, fontWeight: 600, color: T.textMuted,
          textTransform: 'uppercase', letterSpacing: '0.07em', margin: 0,
        }}>
          {label}
        </p>
      </div>
    </div>
  )
}

// ─── Decision modal ───────────────────────────────────────────────────────────

interface DecisionModalProps {
  complaint: Complaint
  mode: 'approve' | 'reject'
  isOpen: boolean
  onClose: () => void
  onDone: () => void
  dark: boolean
}

function DecisionModal({ complaint, mode, isOpen, onClose, onDone, dark }: DecisionModalProps) {
  const t = useTranslations('seller.complaints')
  const typeLabel = useComplaintType()
  const [sellerNote,      setSellerNote]      = useState('')
  const [rejectionReason, setRejectionReason] = useState('')
  const [saving,          setSaving]          = useState(false)
  const [error,           setError]           = useState('')
  const T = useColors(dark)

  useEffect(() => {
    if (isOpen) { setSellerNote(''); setRejectionReason(''); setError('') }
  }, [isOpen])

  if (!isOpen) return null

  const isApprove = mode === 'approve'
  const accent    = isApprove ? C.green : C.orange
  const accentDim = isApprove ? C.greenDim : C.orangeDim

  const handleSubmit = async () => {
    if (isApprove) {
      if (sellerNote.trim().length > 0 && sellerNote.trim().length < 10) {
        setError(t('errors.noteShort'))
        return
      }
    } else {
      if (rejectionReason.trim().length < 10) {
        setError(t('errors.reasonRequired'))
        return
      }
    }
    setSaving(true)
    try {
      if (isApprove) {
        await sellerComplaintApi.approve(complaint.id, sellerNote || undefined)
      } else {
        await sellerComplaintApi.reject(complaint.id, sellerNote, rejectionReason)
      }
      onDone()
      onClose()
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } }
      setError(e?.response?.data?.message ?? t('errors.failed'))
    } finally {
      setSaving(false)
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '11px 14px', borderRadius: 10, fontSize: 13,
    border: `1.5px solid ${T.inputBorder}`,
    background: T.inputBg,
    color: T.inputText,
    lineHeight: 1.6,
    resize: 'vertical', transition: 'border-color 0.15s, box-shadow 0.15s',
    boxSizing: 'border-box',
  }

  return (
    <>
      <div data-ct-modal=""
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)', zIndex: 10000 }}
      />
      <div style={{
        position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)',
        width: '92%', maxWidth: 480,
        background: T.cardBg,
        border: `1px solid ${T.border}`,
        borderRadius: 20, padding: '28px 28px 24px',
        boxShadow: dark ? '0 40px 100px rgba(0,0,0,0.5)' : '0 24px 60px rgba(0,0,0,0.15)',
        zIndex: 10001,
        animation: 'pop 0.22s ease',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 24 }}>
          <div style={{
            width: 48, height: 48, borderRadius: 14, background: accentDim,
            border: `1px solid ${accent}30`, display: 'flex', alignItems: 'center',
            justifyContent: 'center', flexShrink: 0,
          }}>
            {isApprove
              ? <IconCheckCircle size={22} color={accent} strokeWidth={2.2} />
              : <IconShieldAlert  size={22} color={accent} strokeWidth={2.2} />}
          </div>
          <div>
            <h3 style={{ fontSize: 17, fontWeight: 800, color: T.textMain, margin: '0 0 5px' }}>
              {isApprove ? t('approveTitle') : t('rejectTitle')}
            </h3>
            <p style={{ fontSize: 12.5, color: T.textMuted, lineHeight: 1.5, margin: 0 }}>
              {isApprove ? t('approveHint') : t('rejectHint')}
            </p>
          </div>
        </div>

        {/* Complaint summary chip */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px',
          background: T.cardBgSub,
          border: `1px solid ${T.border}`,
          borderRadius: 10, marginBottom: 20,
        }}>
          <IconPackage size={14} color={T.iconMuted} />
          <span style={{ fontSize: 12.5, color: T.textSub, fontWeight: 600 }}>
            {typeLabel(complaint.complaint_type)}
          </span>
          <span style={{ marginInlineStart: 'auto', fontSize: 11.5, color: T.textMuted, fontFamily: 'monospace' }}>
            #{complaint.order?.order_number ?? complaint.order_id}
          </span>
        </div>

        {/* Seller note */}
        <label style={{
          display: 'block', fontSize: 12, fontWeight: 700, color: T.labelColor,
          textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8,
        }}>
          {t('yourResponse')}{' '}
          <span style={{ fontWeight: 400, textTransform: 'none', color: T.textMuted }}>{t('optional')}</span>
        </label>
        <textarea
          value={sellerNote}
          onChange={e => { setSellerNote(e.target.value); setError('') }}
          rows={3}
          placeholder={isApprove ? t('approvePlaceholder') : t('rejectPlaceholder')}
          style={{ ...inputStyle, marginBottom: 16 }}
        />

        {/* Rejection reason (reject only) */}
        {!isApprove && (
          <>
            <label style={{
              display: 'block', fontSize: 12, fontWeight: 700, color: T.labelColor,
              textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8,
            }}>
              {t('rejectionReason')} <span style={{ color: C.red }}>*</span>
            </label>
            <textarea
              value={rejectionReason}
              onChange={e => { setRejectionReason(e.target.value); setError('') }}
              rows={3}
              placeholder={t('reasonPlaceholder')}
              style={{ ...inputStyle, marginBottom: 16 }}
            />
          </>
        )}

        {/* Error */}
        {error && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px',
            background: C.redDim, border: `1px solid ${C.red}40`, borderRadius: 10, marginBottom: 16,
          }}>
            <IconAlertTriangle size={14} color={C.red} />
            <p style={{ fontSize: 12.5, color: C.red, fontWeight: 600, margin: 0 }}>{error}</p>
          </div>
        )}

        {/* Admin warning (reject only) */}
        {!isApprove && (
          <div style={{
            display: 'flex', alignItems: 'flex-start', gap: 10, padding: '11px 14px',
            background: C.orangeDim, border: `1px solid ${C.orange}35`, borderRadius: 10, marginBottom: 20,
          }}>
            <IconShieldAlert size={15} color={C.orange} strokeWidth={2.2} />
            <p style={{ fontSize: 12, color: warmInk(C.orange), fontWeight: 600, margin: 0, lineHeight: 1.6 }}>
              {t('adminWarning')}
            </p>
          </div>
        )}

        {/* Buttons */}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button
            onClick={onClose}
            disabled={saving}
            className="action-btn"
            style={{
              padding: '11px 22px',
              border: `1.5px solid ${T.border}`,
              borderRadius: 10,
              background: 'transparent',
              color: T.textSub,
              fontSize: 13, fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {t('cancel')}
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="action-btn"
            style={{
              padding: '11px 24px', borderRadius: 10, fontSize: 13, fontWeight: 800, border: 'none',
              cursor: saving ? 'not-allowed' : 'pointer',
              background: saving ? (dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)') : accent,
              color: '#fff', display: 'flex', alignItems: 'center', gap: 8, opacity: saving ? 0.7 : 1,
            }}
          >
            {saving ? (
              <>
                <BrandLoader variant="inline" size={14} />
                {t('submitting')}
              </>
            ) : isApprove ? (
              <><IconCheckCircle size={15} /> {t('confirmApproval')}</>
            ) : (
              <><IconXCircle size={15} /> {t('confirmRejection')}</>
            )}
          </button>
        </div>
      </div>
    </>
  )
}

// ─── Reception modal: condition of each returned line ─────────────────────────

function ReceiveModal({ complaint, onClose, onDone, dark }: { complaint: Complaint; onClose: () => void; onDone: () => void; dark: boolean }) {
  const t = useTranslations('seller.complaints')
  const T = useColors(dark)
  const items = complaint.complained_items ?? []
  const oldItem = isNewExchange(complaint)   // exchange: the old item came back
  const [conditions, setConditions] = useState<Record<number, ItemCondition>>({})
  const [note,   setNote]   = useState('')
  const [saving, setSaving] = useState(false)
  const [error,  setError]  = useState('')

  const submit = async () => {
    if (items.some(i => !conditions[i.id])) { setError(t('receive.conditionRequired')); return }
    setSaving(true); setError('')
    try {
      await sellerComplaintApi.receive(complaint.id, conditions, note.trim() || undefined)
      onDone(); onClose()
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } }
      setError(e?.response?.data?.message ?? t('errors.failed'))
    } finally {
      setSaving(false)
    }
  }

  const choice = (active: boolean, color: string): React.CSSProperties => ({
    flex: 1, padding: '8px 10px', borderRadius: 9, fontSize: 12, fontWeight: 800, cursor: 'pointer',
    border: `1.5px solid ${active ? color : T.border}`, background: active ? `${color}1f` : 'transparent',
    color: active ? ink(color, dark) : T.textMuted,
  })

  return (
    <>
      <div data-ct-modal="" onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)', zIndex: 10000 }} />
      <div role="dialog" aria-modal="true" aria-label={oldItem ? t('receive.oldItemTitle') : t('receive.title')} style={{
        position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: '92%', maxWidth: 520,
        maxHeight: '90vh', overflowY: 'auto', background: T.cardBg, border: `1px solid ${T.border}`, borderRadius: 20,
        padding: '26px 26px 22px', zIndex: 10001, animation: 'pop 0.22s ease',
        boxShadow: dark ? '0 40px 100px rgba(0,0,0,0.5)' : '0 24px 60px rgba(0,0,0,0.15)',
      }}>
        <h3 style={{ fontSize: 17, fontWeight: 800, color: T.textMain, margin: '0 0 5px' }}>{oldItem ? t('receive.oldItemTitle') : t('receive.title')}</h3>
        <p style={{ fontSize: 12.5, color: T.textMuted, lineHeight: 1.5, margin: '0 0 18px' }}>{oldItem ? t('receive.oldItemHint') : t('receive.hint')}</p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
          {items.map(item => (
            <div key={item.id} style={{ background: T.cardBgSub, border: `1px solid ${T.border}`, borderRadius: 12, padding: '12px 14px' }}>
              <PurchasedItemRow item={item} qtyLabel={t('returnQty', { count: item.return_quantity ?? item.quantity })}
                textColor={T.textMain} mutedColor={T.textMuted} border={T.border} />
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button type="button" onClick={() => setConditions(c => ({ ...c, [item.id]: 'resaleable' }))}
                  aria-pressed={conditions[item.id] === 'resaleable'} style={choice(conditions[item.id] === 'resaleable', C.green)}>
                  ✓ {t('receive.resaleable')}
                </button>
                <button type="button" onClick={() => setConditions(c => ({ ...c, [item.id]: 'damaged' }))}
                  aria-pressed={conditions[item.id] === 'damaged'} style={choice(conditions[item.id] === 'damaged', C.red)}>
                  ✕ {t('receive.damaged')}
                </button>
              </div>
            </div>
          ))}
        </div>
        <p style={{ fontSize: 11.5, color: T.textMuted, margin: '0 0 12px', lineHeight: 1.55 }}>{t('receive.stockNote')}</p>

        <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} placeholder={t('receive.notePlaceholder')}
          aria-label={t('receive.notePlaceholder')}
          style={{ width: '100%', padding: '10px 12px', borderRadius: 10, fontSize: 13, border: `1.5px solid ${T.inputBorder}`,
            background: T.inputBg, color: T.inputText, boxSizing: 'border-box', resize: 'vertical', marginBottom: 14 }} />

        {error && <p style={{ fontSize: 12.5, color: C.red, fontWeight: 600, margin: '0 0 12px' }}>⚠ {error}</p>}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button onClick={onClose} disabled={saving} className="action-btn" style={{
            padding: '11px 22px', border: `1.5px solid ${T.border}`, borderRadius: 10, background: 'transparent',
            color: T.textSub, fontSize: 13, fontWeight: 700, cursor: 'pointer',
          }}>{t('cancel')}</button>
          <button onClick={submit} disabled={saving} className="action-btn" style={{
            padding: '11px 24px', borderRadius: 10, fontSize: 13, fontWeight: 800, border: 'none',
            cursor: saving ? 'not-allowed' : 'pointer', background: C.green, color: '#fff', opacity: saving ? 0.7 : 1,
          }}>{saving ? t('submitting') : t('receive.confirm')}</button>
        </div>
      </div>
    </>
  )
}

// ─── Exchange-first policy: « Échange impossible » (the client may then switch to a refund) ───

function ExchangeImpossibleModal({ complaint, onClose, onDone, dark }: { complaint: Complaint; onClose: () => void; onDone: () => void; dark: boolean }) {
  const t = useTranslations('seller.complaints')
  const T = useColors(dark)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error,  setError]  = useState('')

  const submit = async () => {
    if (reason.trim().length < 10) { setError(t('exchangeImpossible.reasonShort')); return }
    setSaving(true); setError('')
    try {
      await sellerComplaintApi.exchangeImpossible(complaint.id, reason.trim())
      onDone(); onClose()
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } }
      setError(e?.response?.data?.message ?? t('errors.failed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div data-ct-modal="" onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)', zIndex: 10000 }} />
      <div role="dialog" aria-modal="true" aria-label={t('exchangeImpossible.title')} style={{
        position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: '92%', maxWidth: 480,
        background: T.cardBg, border: `1px solid ${T.border}`, borderRadius: 20, padding: '26px 26px 22px', zIndex: 10001,
      }}>
        <h3 style={{ fontSize: 17, fontWeight: 800, color: T.textMain, margin: '0 0 5px' }}>{t('exchangeImpossible.title')}</h3>
        <p style={{ fontSize: 12.5, color: T.textMuted, lineHeight: 1.5, margin: '0 0 14px' }}>{t('exchangeImpossible.hint')}</p>
        <textarea value={reason} onChange={e => setReason(e.target.value)} rows={3} maxLength={500} placeholder={t('exchangeImpossible.placeholder')}
          aria-label={t('exchangeImpossible.placeholder')}
          style={{ width: '100%', padding: '10px 12px', borderRadius: 10, fontSize: 13, border: `1.5px solid ${T.inputBorder}`,
            background: T.inputBg, color: T.inputText, boxSizing: 'border-box', resize: 'vertical', marginBottom: 14 }} />
        {error && <p style={{ fontSize: 12.5, color: C.red, fontWeight: 600, margin: '0 0 12px' }}>⚠ {error}</p>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button onClick={onClose} disabled={saving} className="action-btn" style={{ padding: '11px 22px', border: `1.5px solid ${T.border}`, borderRadius: 10, background: 'transparent', color: T.textSub, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{t('cancel')}</button>
          <button onClick={submit} disabled={saving} className="action-btn" style={{ padding: '11px 24px', borderRadius: 10, fontSize: 13, fontWeight: 800, border: 'none', cursor: saving ? 'not-allowed' : 'pointer', background: C.orange, color: '#fff', opacity: saving ? 0.7 : 1 }}>
            {saving ? t('submitting') : t('exchangeImpossible.confirm')}
          </button>
        </div>
      </div>
    </>
  )
}

// ─── Exchange-first policy: Conforme / Non conforme (photos + comment for Non conforme) ───

function InspectModal({ complaint, onClose, onDone, dark }: { complaint: Complaint; onClose: () => void; onDone: () => void; dark: boolean }) {
  const t = useTranslations('seller.complaints')
  const T = useColors(dark)
  const oldItem = isNewExchange(complaint)
  const [result,  setResult]  = useState<'conform' | 'nonconform' | ''>('')
  const [comment, setComment] = useState('')
  const [photos,  setPhotos]  = useState<File[]>([])
  const [saving,  setSaving]  = useState(false)
  const [error,   setError]   = useState('')

  const submit = async () => {
    if (!result) { setError(t('inspect.choose')); return }
    if (result === 'nonconform' && (!comment.trim() || photos.length < 1)) { setError(t('inspect.nonconformNeeds')); return }
    setSaving(true); setError('')
    try {
      await sellerComplaintApi.inspect(complaint.id, result, comment.trim() || undefined, photos)
      onDone(); onClose()
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } }
      setError(e?.response?.data?.message ?? t('errors.failed'))
    } finally {
      setSaving(false)
    }
  }

  const choice = (active: boolean, color: string): React.CSSProperties => ({
    flex: 1, padding: '10px 12px', borderRadius: 9, fontSize: 13, fontWeight: 800, cursor: 'pointer',
    border: `1.5px solid ${active ? color : T.border}`, background: active ? `${color}1f` : 'transparent',
    color: active ? ink(color, dark) : T.textMuted,
  })

  return (
    <>
      <div data-ct-modal="" onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)', zIndex: 10000 }} />
      <div role="dialog" aria-modal="true" aria-label={t('inspect.title')} style={{
        position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: '92%', maxWidth: 520,
        maxHeight: '90vh', overflowY: 'auto', background: T.cardBg, border: `1px solid ${T.border}`, borderRadius: 20,
        padding: '26px 26px 22px', zIndex: 10001,
      }}>
        <h3 style={{ fontSize: 17, fontWeight: 800, color: T.textMain, margin: '0 0 5px' }}>{oldItem ? t('inspect.oldItemTitle') : t('inspect.title')}</h3>
        <p style={{ fontSize: 12.5, color: T.textMuted, lineHeight: 1.5, margin: '0 0 16px' }}>{t('inspect.hint')}</p>
        <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          <button type="button" aria-pressed={result === 'conform'} onClick={() => setResult('conform')} style={choice(result === 'conform', C.green)}>✓ {t('inspect.conform')}</button>
          <button type="button" aria-pressed={result === 'nonconform'} onClick={() => setResult('nonconform')} style={choice(result === 'nonconform', C.red)}>✕ {t('inspect.nonconform')}</button>
        </div>
        <p style={{ fontSize: 11.5, color: T.textMuted, margin: '0 0 12px', lineHeight: 1.55 }}>{result === 'nonconform' ? t('inspect.nonconformNote') : t('inspect.stockNote')}</p>
        {result === 'nonconform' && (
          <>
            <textarea value={comment} onChange={e => setComment(e.target.value)} rows={3} maxLength={1000} placeholder={t('inspect.commentPlaceholder')}
              aria-label={t('inspect.commentPlaceholder')}
              style={{ width: '100%', padding: '10px 12px', borderRadius: 10, fontSize: 13, border: `1.5px solid ${T.inputBorder}`,
                background: T.inputBg, color: T.inputText, boxSizing: 'border-box', resize: 'vertical', marginBottom: 12 }} />
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: T.textSub, marginBottom: 6 }}>{t('inspect.photos')}</label>
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple
              onChange={e => setPhotos(Array.from(e.target.files ?? []).slice(0, 5))} style={{ fontSize: 12.5, color: T.textSub, marginBottom: 6 }} />
            <p style={{ fontSize: 11.5, color: T.textMuted, margin: '0 0 14px' }}>{t('inspect.photosCount', { count: photos.length })}</p>
          </>
        )}
        {error && <p style={{ fontSize: 12.5, color: C.red, fontWeight: 600, margin: '0 0 12px' }}>⚠ {error}</p>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button onClick={onClose} disabled={saving} className="action-btn" style={{ padding: '11px 22px', border: `1.5px solid ${T.border}`, borderRadius: 10, background: 'transparent', color: T.textSub, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{t('cancel')}</button>
          <button onClick={submit} disabled={saving} className="action-btn" style={{ padding: '11px 24px', borderRadius: 10, fontSize: 13, fontWeight: 800, border: 'none', cursor: saving ? 'not-allowed' : 'pointer', background: C.green, color: '#fff', opacity: saving ? 0.7 : 1 }}>
            {saving ? t('submitting') : t('inspect.confirm')}
          </button>
        </div>
      </div>
    </>
  )
}

// ─── Drawer section helper ────────────────────────────────────────────────────

interface DrawerSectionProps {
  icon: React.ReactNode
  label: string
  children: React.ReactNode
  dark: boolean
}

function DrawerSection({ icon, label, children, dark }: DrawerSectionProps) {
  const T = useColors(dark)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ color: T.iconMuted, display: 'flex' }}>{icon}</span>
        <span style={{
          fontSize: 10.5, fontWeight: 700, color: T.textMuted,
          textTransform: 'uppercase', letterSpacing: '0.07em',
        }}>
          {label}
        </span>
      </div>
      {children}
    </div>
  )
}

// ─── Complaint detail drawer ──────────────────────────────────────────────────

interface ComplaintDrawerProps {
  complaint: Complaint | null
  dark: boolean
  onClose: () => void
  onRefresh: () => void
}

function ComplaintDrawer({ complaint, dark, onClose, onRefresh }: ComplaintDrawerProps) {
  const t = useTranslations('seller.complaints')
  const wilaya = useWilayaLabel()
  const typeLabel = useComplaintType()
  const { date, isRtl } = useFormat()
  const { price } = useFormat()
  const [decisionMode, setDecisionMode] = useState<'approve' | 'reject' | null>(null)
  const [receiving,    setReceiving]    = useState(false)
  const [impossible,   setImpossible]   = useState(false)
  const [inspecting,   setInspecting]   = useState(false)
  const [busyReceived, setBusyReceived] = useState(false)
  const [toast,        setToast]        = useState('')
  const T = useColors(dark)

  if (!complaint) return null

  const exchange   = isNewExchange(complaint)
  // Exchange-first policy (v2): « Colis retour reçu », then Conforme / Non conforme; the shop may also say an exchange is impossible
  const v2flow      = !!complaint.inspection_flow
  const impossibleAt = complaint.exchange_impossible_at
  const canAct     = complaint.status === 'requested' && !(complaint.policy_version === 2 && exchange && impossibleAt)
  const canSayImpossible = complaint.policy_version === 2 && exchange && complaint.status === 'requested' && !impossibleAt
  const canMarkReceived  = v2flow && !exchange && complaint.status === 'picked_up'
  const canInspect       = v2flow && !complaint.inspection_result && (exchange ? complaint.status === 'exchanged' : complaint.status === 'returned_to_seller')
  // Old flow: return picked up, or an exchange's old item on its way back: the shop confirms reception with the condition
  const canReceive = !v2flow && (exchange ? complaint.status === 'exchanged' : complaint.status === 'picked_up' && complaint.resolution_type !== 'exchange')
  const caseFee    = Number(exchange ? complaint.exchange_fee ?? 0 : complaint.return_shipping_fee ?? 0)
  const explainKey = exchange && t.has(`explainExchange.${complaint.status}`) ? `explainExchange.${complaint.status}` : `explain.${complaint.status}`
  const photos     = complaint.image_urls?.length ? complaint.image_urls : (complaint.image_url ? [complaint.image_url] : [])

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3500) }

  const markReceived = async () => {
    setBusyReceived(true)
    try {
      await sellerComplaintApi.received(complaint.id)
      showToast(t('receivedToast')); onRefresh(); onClose()
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } }
      showToast(e?.response?.data?.message ?? t('errors.failed'))
    } finally {
      setBusyReceived(false)
    }
  }

  return (
    <>
      <div data-ct-modal=""
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(3px)', zIndex: 9000 }}
      />

      <div style={{
        position: 'fixed', top: 0, insetInlineEnd: 0, bottom: 0, width: '100%', maxWidth: 520,
        background: T.drawerBg,
        borderInlineStart: `1px solid ${T.drawerBorder}`,
        boxShadow: dark ? `${isRtl ? 24 : -24}px 0 80px rgba(0,0,0,0.4)` : `${isRtl ? 8 : -8}px 0 40px rgba(0,0,0,0.12)`,
        zIndex: 9001, overflowY: 'auto', display: 'flex', flexDirection: 'column',
        animation: 'drawerSlideIn 0.28s cubic-bezier(0.22,1,0.36,1)',
      }}>
        {/* Sticky header */}
        <div style={{
          padding: '20px 24px 16px',
          borderBottom: `1px solid ${T.drawerBorder}`,
          position: 'sticky', top: 0,
          background: T.drawerBg,
          zIndex: 1,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontFamily: 'monospace', color: T.textMuted, fontWeight: 600 }} dir="ltr">
                {complaint.reference ?? t('complaintNumber', { id: complaint.id })}
              </span>
              <StatusBadge status={complaint.status} exchange={exchange} />
              <span style={{ fontSize: 10, fontWeight: 800, padding: '3px 8px', borderRadius: 6, color: exchange ? ink('#6366f1', dark) : T.textMuted, border: `1px solid ${T.drawerBorder}` }}>
                {exchange ? t('kindExchange') : t('kindReturn')}
              </span>
            </div>
            <h2 style={{ fontSize: 18, fontWeight: 800, color: T.textMain, margin: 0 }}>
              {typeLabel(complaint.complaint_type)}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label={t('close')}
            className="action-btn"
            style={{
              width: 36, height: 36, borderRadius: 10,
              border: `1px solid ${T.drawerBorder}`,
              background: T.drawerBgSub,
              cursor: 'pointer', display: 'flex',
              alignItems: 'center', justifyContent: 'center',
              color: T.iconMuted,
            }}
          >
            <IconX size={16} />
          </button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 22 }}>

          {/* Client + Order */}
          <div className="ct-stack" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div style={{
              background: T.drawerBgSub,
              border: `1px solid ${T.drawerBorder}`,
              borderRadius: 12, padding: '14px 16px',
            }}>
              <DrawerSection icon={<IconUser size={13} />} label={t('customer')} dark={dark}>
                <p style={{ fontSize: 14, fontWeight: 700, color: T.textMain, margin: '2px 0 1px', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  {complaint.user?.name ?? complaint.buyer?.name ?? '—'}
                  {complaint.buyer?.is_guest && <GuestTag label={t('guestBadge')} />}
                </p>
                {/* Name and governorate only, as on an order */}
                <p style={{ fontSize: 11.5, color: T.textMuted, margin: 0 }}>
                  {complaint.buyer?.wilaya ? wilaya(complaint.buyer.wilaya) : '—'}
                </p>
              </DrawerSection>
            </div>
            <div style={{
              background: T.drawerBgSub,
              border: `1px solid ${T.drawerBorder}`,
              borderRadius: 12, padding: '14px 16px',
            }}>
              <DrawerSection icon={<IconPackage size={13} />} label={t('order')} dark={dark}>
                <p style={{ fontSize: 14, fontWeight: 700, color: T.textMain, margin: '2px 0 1px', fontFamily: 'monospace' }}>
                  #{complaint.order?.order_number ?? complaint.order_id}
                </p>
              </DrawerSection>
            </div>
          </div>

          {/* Complained items — exactly what the buyer received (order snapshot) */}
          {!!complaint.complained_items?.length && (
            <DrawerSection icon={<IconPackage size={13} />} label={t('items')} dark={dark}>
              <div style={{
                background: T.drawerBgSub,
                border: `1px solid ${T.drawerBorder}`,
                borderRadius: 12, padding: '12px 14px',
                display: 'flex', flexDirection: 'column', gap: 10,
              }}>
                {complaint.complained_items.map(item => (
                  <div key={item.id}>
                    <PurchasedItemRow item={item}
                      qtyLabel={`${exchange ? `${item.return_quantity ?? item.quantity} ×` : t('returnQtyOf', { count: item.return_quantity ?? item.quantity, total: item.quantity })} · ${price(Number(item.return_amount ?? 0))}`}
                      textColor={T.textMain} mutedColor={T.textMuted} border={T.drawerBorder} />
                    {exchange && item.replacement_label && (
                      <p style={{ margin: '6px 0 0', fontSize: 12, fontWeight: 800, color: ink('#6366f1', dark) }}>
                        → {t('replacement', { label: item.replacement_label })}
                      </p>
                    )}
                    {item.condition && (
                      <span style={{ display: 'inline-block', marginTop: 6, fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 6,
                        color: item.condition === 'resaleable' ? ink(C.green, dark) : ink(C.red, dark),
                        background: item.condition === 'resaleable' ? C.greenDim : C.redDim }}>
                        {item.condition === 'resaleable' ? t('receive.restocked', { count: item.restocked_quantity ?? 0 }) : t('receive.damaged')}
                      </span>
                    )}
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 700, color: T.textSub, borderTop: `1px dashed ${T.drawerBorder}`, paddingTop: 8 }}>
                  <span>{exchange ? t('exchangeAmount') : t('returnAmount')}</span><span>{price(Number(complaint.items_amount ?? 0))}</span>
                </div>
                <p style={{ fontSize: 11.5, color: T.textMuted, margin: 0, lineHeight: 1.5 }}>
                  {exchange
                    ? (complaint.shipping_payer === 'seller' ? t('exchangeFeeSeller', { fee: price(caseFee) }) : t('exchangeFeeClient'))
                    : complaint.shipping_payer === 'seller'
                      ? t('shippingSeller', { fee: price(caseFee) })
                      : t('shippingClient')}
                </p>
                {exchange && <p style={{ fontSize: 11.5, color: T.textMuted, margin: 0, lineHeight: 1.5 }}>{t('exchangeNoCommission')}</p>}
                {complaint.old_item_overdue && (
                  <p style={{ fontSize: 12, color: ink(C.red, dark), fontWeight: 800, margin: 0 }}>⚠ {t('oldItemOverdue')}</p>
                )}
              </div>
            </DrawerSection>
          )}

          {/* Description */}
          <DrawerSection icon={<IconMessageSquare size={13} />} label={t('description')} dark={dark}>
            <div style={{
              background: T.drawerBgSub,
              border: `1px solid ${T.drawerBorder}`,
              borderRadius: 12, padding: '14px 16px',
            }}>
              <p style={{ fontSize: 13.5, color: T.textSub, margin: 0, lineHeight: 1.75 }}>
                {complaint.description}
              </p>
            </div>
          </DrawerSection>

          {/* Proof photos */}
          {photos.length > 0 && (
            <DrawerSection icon={<IconImageIcon size={13} />} label={t('proofPhoto')} dark={dark}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 8 }}>
                {photos.map(url => (
                  <a key={url} href={url} target="_blank" rel="noreferrer" style={{ display: 'block', borderRadius: 12, overflow: 'hidden', border: `1px solid ${T.drawerBorder}` }}>
                    <img src={url} alt={t('proofPhoto')} style={{ width: '100%', height: 110, objectFit: 'cover', display: 'block', background: T.drawerBgSub }} />
                  </a>
                ))}
              </div>
            </DrawerSection>
          )}

          {/* Seller existing note */}
          {complaint.seller_note && (
            <DrawerSection icon={<IconMessageSquare size={13} />} label={t('yourResponse')} dark={dark}>
              <div style={{
                background: 'rgba(59,130,246,0.07)',
                border: '1px solid rgba(59,130,246,0.2)',
                borderRadius: 12, padding: '14px 16px',
              }}>
                <p style={{ fontSize: 13, color: T.textSub, margin: 0, lineHeight: 1.7 }}>
                  {complaint.seller_note}
                </p>
              </div>
            </DrawerSection>
          )}

          {/* Exchange-first policy: payout frozen until the inspection, dispute pending, exchange flagged impossible */}
          {complaint.policy_version === 2 && complaint.payout_frozen_at && !complaint.payout_released_at && (
            <div style={{ padding: '12px 14px', borderRadius: 12, background: C.amberDim, border: `1px solid ${C.amber}40`, fontSize: 12.5, color: T.textSub, lineHeight: 1.6 }}>
              ⏳ <strong>{t('frozen.title')}</strong> {t('frozen.body')}
            </div>
          )}
          {complaint.dispute_status === 'open' && (
            <div style={{ padding: '12px 14px', borderRadius: 12, background: C.redDim, border: `1px solid ${C.red}40`, fontSize: 12.5, color: T.textSub, lineHeight: 1.6 }}>
              ⚖️ <strong>{t('dispute.title')}</strong> {t('dispute.body')}
            </div>
          )}
          {impossibleAt && complaint.status === 'requested' && (
            <div style={{ padding: '12px 14px', borderRadius: 12, background: C.amberDim, border: `1px solid ${C.amber}40`, fontSize: 12.5, color: T.textSub, lineHeight: 1.6 }}>
              🔁 {t('exchangeImpossible.flagged')}{complaint.exchange_impossible_reason ? ` « ${complaint.exchange_impossible_reason} »` : ''}
            </div>
          )}

          {/* Where the return stands, from the shop's side */}
          {t.has(explainKey) && (
            <div style={{
              display: 'flex', gap: 12, padding: '14px 16px', borderRadius: 12,
              background: (STATUS_META[complaint.status] ?? STATUS_META.requested).bg,
              border: `1px solid ${(STATUS_META[complaint.status] ?? STATUS_META.requested).border}`,
            }}>
              <IconShieldAlert size={18} color={ink((STATUS_META[complaint.status] ?? STATUS_META.requested).color, dark)} strokeWidth={2} />
              <div>
                <p style={{ fontSize: 12.5, color: T.textSub, margin: 0, lineHeight: 1.6 }}>
                  {t(explainKey)}
                </p>
                {complaint.rejection_reason && ['seller_rejected', 'escalated', 'rejected'].includes(complaint.status) && (
                  <p style={{ fontSize: 12, color: T.textFaint, margin: '8px 0 0', lineHeight: 1.6 }}>
                    <strong style={{ color: T.textMuted }}>{t('yourReason')}</strong> {complaint.rejection_reason}
                  </p>
                )}
              </div>
            </div>
          )}

          <p style={{ fontSize: 11.5, color: T.textFaint, fontWeight: 500, marginTop: 4 }}>
            {t('filedOn', { date: date(complaint.created_at, 'long') })}
          </p>
        </div>

        {canMarkReceived && (
          <div style={{ padding: '14px 24px', borderTop: `1px solid ${T.drawerBorder}`, position: 'sticky', bottom: 0, background: T.drawerBg }}>
            <button onClick={markReceived} disabled={busyReceived} className="action-btn" style={{
              width: '100%', padding: '12px 0', background: C.green, color: '#fff', border: 'none', borderRadius: 10, opacity: busyReceived ? 0.7 : 1,
              fontSize: 13, fontWeight: 800, cursor: busyReceived ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}>
              <IconInbox size={16} /> {t('receivedOpen')}
            </button>
          </div>
        )}
        {canInspect && (
          <div style={{ padding: '14px 24px', borderTop: `1px solid ${T.drawerBorder}`, position: 'sticky', bottom: 0, background: T.drawerBg }}>
            <button onClick={() => setInspecting(true)} className="action-btn" style={{
              width: '100%', padding: '12px 0', background: C.green, color: '#fff', border: 'none', borderRadius: 10,
              fontSize: 13, fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}>
              <IconCheckCircle size={16} /> {t('inspect.open')}
            </button>
          </div>
        )}
        {canSayImpossible && (
          <div style={{ padding: '10px 24px 0', background: T.drawerBg }}>
            <button onClick={() => setImpossible(true)} className="action-btn" style={{
              width: '100%', padding: '10px 0', background: 'transparent', color: warmInk(C.orange), border: `1px dashed ${C.orange}80`, borderRadius: 10,
              fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
            }}>🔁 {t('exchangeImpossible.open')}</button>
          </div>
        )}
        {canReceive && (
          <div style={{ padding: '14px 24px', borderTop: `1px solid ${T.drawerBorder}`, position: 'sticky', bottom: 0, background: T.drawerBg }}>
            <button onClick={() => setReceiving(true)} className="action-btn" style={{
              width: '100%', padding: '12px 0', background: C.green, color: '#fff', border: 'none', borderRadius: 10,
              fontSize: 13, fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}>
              <IconInbox size={16} /> {exchange ? t('receive.oldItemOpen') : t('receive.open')}
            </button>
          </div>
        )}

        {/* Footer actions */}
        {canAct && (
          <div style={{
            padding: '14px 24px',
            borderTop: `1px solid ${T.drawerBorder}`,
            position: 'sticky', bottom: 0,
            background: T.drawerBg,
            display: 'flex', gap: 10,
          }}>
            <button
              onClick={() => setDecisionMode('reject')}
              className="action-btn"
              style={{
                flex: 1, padding: '12px 0', background: C.orangeDim,
                color: warmInk(C.orange), border: `1px solid ${C.orange}40`,
                borderRadius: 10, fontSize: 13, fontWeight: 700,
                cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              }}
            >
              <IconXCircle size={16} /> {t('reject')}
            </button>
            <button
              onClick={() => setDecisionMode('approve')}
              className="action-btn"
              style={{
                flex: 1, padding: '12px 0', background: C.green,
                color: '#fff', border: 'none',
                borderRadius: 10, fontSize: 13, fontWeight: 700,
                cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              }}
            >
              <IconCheckCircle size={16} /> {t('approve')}
            </button>
          </div>
        )}
      </div>

      {impossible && (
        <ExchangeImpossibleModal complaint={complaint} dark={dark} onClose={() => setImpossible(false)}
          onDone={() => { showToast(t('exchangeImpossible.toast')); onRefresh(); onClose() }} />
      )}
      {inspecting && (
        <InspectModal complaint={complaint} dark={dark} onClose={() => setInspecting(false)}
          onDone={() => { showToast(t('inspect.toast')); onRefresh(); onClose() }} />
      )}

      {receiving && (
        <ReceiveModal complaint={complaint} dark={dark} onClose={() => setReceiving(false)}
          onDone={() => { showToast(t('receive.toast')); onRefresh(); onClose() }} />
      )}

      {/* Decision modal */}
      {decisionMode && (
        <DecisionModal
          complaint={complaint}
          mode={decisionMode}
          isOpen={!!decisionMode}
          onClose={() => setDecisionMode(null)}
          onDone={() => {
            showToast(decisionMode === 'approve' ? t('toastApproved') : t('toastRejected'))
            onRefresh()
            onClose()
          }}
          dark={dark}
        />
      )}

      {/* Toast */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: 28, left: '50%',
          background: T.toastBg,
          color: '#fff', padding: '11px 22px',
          borderRadius: 999, fontSize: 13, fontWeight: 700, zIndex: 99999,
          boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
          border: `1px solid ${T.border}`,
          display: 'flex', alignItems: 'center', gap: 8,
          animation: 'toastIn 0.22s ease forwards',
        }}>
          {toast}
        </div>
      )}

      <style>{`@keyframes drawerSlideIn{from{transform:translateX(${isRtl ? '-100%' : '100%'})}to{transform:translateX(0)}}`}</style>
    </>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────

interface StatsData {
  total: number
  needs_action: number
  requested: number
  in_progress: number
  refunded: number
  refused: number
}

/** Opens the complaint from `?id=<id>` (links in seller e-mails and the notification bell). */
function OpenComplaintFromQuery({ onOpen }: { onOpen: (id: number) => void }) {
  const id = Number(useSearchParams().get('id'))
  useEffect(() => { if (id > 0) onOpen(id) }, [id, onOpen])
  return null
}

/** Return asked without an account (guest checkout). */
function GuestTag({ label }: { label: string }) {
  return (
    <span style={{ fontSize: 9.5, fontWeight: 800, padding: '1px 7px', borderRadius: 999, color: '#92400e', background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.35)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
      {label}
    </span>
  )
}

export default function SellerComplaintsPage() {
  const { dark } = useTheme()
  const t = useTranslations('seller.complaints')
  const typeLabel = useComplaintType()
  const { date } = useFormat()
  const T = useColors(dark)
  const [complaints, setComplaints] = useState<Complaint[]>([])
  const [stats,      setStats]      = useState<StatsData | null>(null)
  const [loading,    setLoading]    = useState(true)
  // holds the navigation loader until the first load is done
  const firstLoad = usePageLoading(loading)
  const [selected,   setSelected]   = useState<Complaint | null>(null)
  const [filter,     setFilter]     = useState('')

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      const [listRes, statsRes] = await Promise.all([
        sellerComplaintApi.getAll(filter ? { status: filter } : {}),
        sellerComplaintApi.stats(),
      ])
      const raw = listRes.data?.data ?? listRes.data ?? []
      setComplaints(Array.isArray(raw) ? raw : [])
      setStats(statsRes.data)
    } catch {
      setComplaints([])
    } finally {
      setLoading(false)
    }
  }, [filter])

  useEffect(() => { fetchAll() }, [fetchAll])

  const handleSelect = async (c: Complaint) => {
    try {
      const res = await sellerComplaintApi.getOne(c.id)
      setSelected(res.data)
    } catch {
      setSelected(c)
    }
  }

  const openById = useCallback(async (id: number) => {
    try {
      const res = await sellerComplaintApi.getOne(id)
      setSelected(res.data)
    } catch { /* not this seller's complaint, or gone: stay on the list */ }
  }, [])

  const statCards = stats ? [
    { icon: <IconInbox size={18} />,       label: t('stats.total'),         value: stats.total,           color: dark ? 'rgba(255,255,255,0.7)' : '#475569', delay: 0   },
    { icon: <IconClock size={18} />,       label: t('stats.needsAction'),   value: stats.needs_action,    color: C.amber,                                     delay: 60  },
    { icon: <IconPackage size={18} />,     label: t('stats.inProgress'),    value: stats.in_progress,     color: C.blue,                                      delay: 120 },
    { icon: <IconCheckCircle size={18} />, label: t('stats.refunded'),      value: stats.refunded,        color: C.green,                                     delay: 180 },
    { icon: <IconXCircle size={18} />,     label: t('stats.refused'),       value: stats.refused,         color: C.red,                                       delay: 240 },
  ] : []

  interface FilterTab { val: string; label: string; icon: React.ReactNode }
  const FILTERS: FilterTab[] = [
    { val: '',                              label: t('filters.all'),           icon: <IconListFilter size={13} /> },
    { val: 'requested',                                                  label: t('filters.requested'),  icon: <IconClock size={13} />      },
    { val: 'seller_accepted,escalated,admin_approved,pickup_scheduled,exchange_in_transit,exchange_failed', label: t('filters.inProgress'), icon: <IconSearch size={13} />     },
    { val: 'picked_up,exchanged',                                        label: t('filters.toReceive'),  icon: <IconInbox size={13} />      },
    { val: 'returned_to_seller,refunded,exchange_completed',             label: t('filters.received'),   icon: <IconCheckCircle size={13} />},
    { val: 'seller_rejected,rejected,cancelled,closed',                  label: t('filters.closed'),     icon: <IconXCircle size={13} />    },
  ]

  return (
    <>
      <style>{GLOBAL_CSS}</style>
      <Suspense fallback={null}><OpenComplaintFromQuery onOpen={openById} /></Suspense>

      <div style={{ padding: '6px 0', maxWidth: 1100 }}>

        {/* ── Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexWrap: 'wrap', gap: 12, marginBottom: 28,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{
              width: 46, height: 46, borderRadius: 13, background: C.redDim,
              border: `1px solid ${C.red}30`, display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <IconAlertTriangle size={22} color={C.red} strokeWidth={2.2} />
            </div>
            <div>
              <h1 style={{
                fontSize: 25, fontWeight: 900, color: T.textMain, margin: 0, letterSpacing: '-0.3px',
              }}>
                {t('title')}
              </h1>
              <p style={{ fontSize: 12.5, color: T.textMuted, margin: '3px 0 0', fontWeight: 500 }}>
                {t('subtitle')}
              </p>
            </div>
          </div>

          <button
            onClick={fetchAll}
            className="action-btn"
            style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '9px 18px',
              background: T.cardBgSub,
              border: `1px solid ${T.border}`,
              borderRadius: 10, color: T.textMuted, fontSize: 12.5, fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <IconRefreshCw size={14} /> {t('refresh')}
          </button>
        </div>

        {/* ── Stat cards */}
        {stats && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: 12, marginBottom: 28 }}>
            {statCards.map(s => <StatCard key={s.label} {...s} dark={dark} />)}
          </div>
        )}

        {/* ── Filter tabs */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 11.5, color: T.textMuted, fontWeight: 600, marginInlineEnd: 4 }}>
            {t('filter')}
          </span>
          {FILTERS.map(f => {
            const active = filter === f.val
            const meta   = f.val ? STATUS_META[f.val.split(',')[0]] : null
            const color  = active ? warmInk(meta?.color ?? C.red)   : T.textMuted
            const bg     = active ? (meta?.bg     ?? C.redDim)     : 'transparent'
            const brd    = active ? (meta?.border ?? `${C.red}40`) : T.border
            return (
              <button
                key={f.val}
                onClick={() => setFilter(f.val)}
                className="filter-btn"
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 700,
                  border: `1px solid ${brd}`, background: bg, color,
                  cursor: 'pointer',
                }}
              >
                {f.icon} {f.label}
              </button>
            )
          })}
        </div>

        {/* ── List */}
        <div style={{ position: 'relative' }}>
          <RefreshCover active={loading} theme={dark ? 'dark' : 'light'} />
          {firstLoad ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[0, 1, 2, 3].map(i => <SkeletonRow key={i} dark={dark} />)}
            </div>
          ) : complaints.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '72px 0', animation: 'fadeUp 0.4s ease' }}>
              <div style={{
                width: 60, height: 60, borderRadius: 18, background: C.greenDim,
                border: `1px solid ${C.green}30`, margin: '0 auto 16px',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <IconCheckCircle size={28} color={C.green} strokeWidth={1.8} />
              </div>
              <p style={{ fontSize: 15, fontWeight: 800, color: T.textMain, margin: '0 0 6px' }}>
                {filter ? t('emptyFiltered') : t('empty')}
              </p>
              <p style={{ fontSize: 13, color: T.textMuted, margin: 0 }}>
                {t('emptyHint')}
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {complaints.map((c, idx) => {
                const meta   = STATUS_META[c.status] ?? STATUS_META['requested']
                const canAct = c.status === 'requested' || c.status === 'picked_up'
                return (
                  <div
                    key={c.id}
                    className="complaint-row"
                    onClick={() => handleSelect(c)}
                    style={{
                      background: T.cardBg,
                      border: `1px solid ${canAct
                        ? 'rgba(245,158,11,0.25)'
                        : T.border
                      }`,
                      borderRadius: 14, overflow: 'hidden', cursor: 'pointer',
                      display: 'flex', alignItems: 'stretch',
                      animation: `fadeUp 0.35s ease ${idx * 55}ms both`,
                    }}
                  >
                    {/* Status stripe */}
                    <div style={{ width: 3, background: meta.color, flexShrink: 0 }} />
  
                    {/* Content */}
                    <div style={{
                      flex: 1, padding: '15px 20px',
                      display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap',
                    }}>
                      {/* ID + type */}
                      <div style={{ minWidth: 160 }}>
                        <p style={{ fontSize: 10, fontFamily: 'monospace', color: T.textFaint, margin: '0 0 4px', fontWeight: 600 }} dir="ltr">
                          {c.reference ?? `#${c.id}`}
                        </p>
                        <p style={{ fontSize: 13.5, fontWeight: 700, color: T.textMain, margin: 0 }}>
                          {typeLabel(c.complaint_type)}
                        </p>
                      </div>
  
                      {/* Customer */}
                      <div style={{ minWidth: 130, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{
                          width: 30, height: 30, borderRadius: 8,
                          background: T.cardBgSub,
                          border: `1px solid ${T.border}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          color: T.iconMuted, flexShrink: 0,
                        }}>
                          <IconUser size={14} />
                        </div>
                        <div>
                          <p style={{ fontSize: 11, color: T.textMuted, margin: '0 0 1px', fontWeight: 600 }}>{t('customer')}</p>
                          <p style={{ fontSize: 13, fontWeight: 600, color: T.textSub, margin: 0, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            {c.user?.name ?? c.buyer?.name ?? '—'}
                            {c.buyer?.is_guest && <GuestTag label={t('guestBadge')} />}
                          </p>
                        </div>
                      </div>
  
                      {/* Badges */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <StatusBadge status={c.status} exchange={isNewExchange(c)} />
                        {canAct && (
                          <span style={{
                            display: 'inline-flex', alignItems: 'center', gap: 5,
                            fontSize: 10, fontWeight: 700, color: warmInk(C.amber),
                            background: C.amberDim, border: `1px solid ${C.amber}30`,
                            padding: '4px 10px', borderRadius: 6, letterSpacing: '0.05em',
                          }}>
                            <IconAlertTriangle size={10} /> {t('actionRequired')}
                          </span>
                        )}
                      </div>
  
                      {/* Date + arrow */}
                      <div style={{ marginInlineStart: 'auto', display: 'flex', alignItems: 'center', gap: 12 }}>
                        <span style={{ fontSize: 11.5, color: T.textFaint, fontWeight: 500 }}>
                          {date(c.created_at, 'medium')}
                        </span>
                        <IconChevronRight size={16} color={T.iconMuted} className="rtl-flip" />
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Detail drawer */}
      <ComplaintDrawer
        key={selected?.id ?? 'closed'}
        complaint={selected}
        dark={dark}
        onClose={() => setSelected(null)}
        onRefresh={fetchAll}
      />
    </>
  )
}