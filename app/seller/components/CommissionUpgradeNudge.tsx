'use client'

/**
 * CommissionUpgradeNudge
 *
 * Shown on the seller dashboard when a higher plan would cost the seller less commission.
 * NO commission maths here: GET /seller/commission/upgrade-nudge prices the seller's real
 * last-30-day sales under the current and the next plan with the live commission grid
 * (CommissionService::upgradeNudge). This component only displays that answer.
 *
 * Usage (app/seller/page.tsx):  <CommissionUpgradeNudge dark={dark} />
 */

import { Flame, Crown, ArrowRight, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useFormat } from '@/lib/i18n/useFormat'
import { ink } from '@/app/seller/ink';
import { API_BASE } from '@/lib/constants'

interface CommissionUpgradeNudgeProps {
  dark: boolean
}

interface NudgeData {
  current_plan:    string
  next_plan:       { key: string; name: string; cost: number }
  monthly_revenue: number
  monthly_saved:   number
  net_gain:        number
}

// Presentation only: icon + brand colour of the plan that is offered
const NEXT_PLAN_STYLE: Record<string, { icon: React.ElementType; color: string }> = {
  red:   { icon: Flame, color: '#db142e' },
  black: { icon: Crown, color: '#f59e0b' },
}

export default function CommissionUpgradeNudge({ dark }: CommissionUpgradeNudgeProps) {
  const t = useTranslations('seller.nudge')
  const { price } = useFormat()
  const whole = (n: number) => price(n, { minimumFractionDigits: 0, maximumFractionDigits: 0 })
  const [dismissed, setDismissed] = useState(false)
  const [data, setData] = useState<NudgeData | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('ct_auth_token') : null
        const res = await fetch(`${API_BASE}/seller/commission/upgrade-nudge`, {
          headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        })
        const json = await res.json()
        if (!cancelled && json.success) setData(json.data)
      } catch { /* no nudge when the API is unreachable */ }
    })()
    return () => { cancelled = true }
  }, [])

  if (!data || dismissed || data.monthly_revenue <= 0 || data.monthly_saved <= 0) return null

  const { icon: Icon, color } = NEXT_PLAN_STYLE[data.next_plan.key] ?? NEXT_PLAN_STYLE.red
  const { name, cost } = data.next_plan
  const monthlyRevenue = data.monthly_revenue
  const monthlySaved   = data.monthly_saved
  const netGain        = data.net_gain

  const cardBg    = dark ? '#161b27' : '#ffffff'
  const textMain  = dark ? '#ffffff' : '#0f172a'
  const textMuted = dark ? 'rgba(255,255,255,0.55)' : '#5b6472'

  return (
    <div style={{
      background: cardBg,
      borderRadius: 16,
      border: `1px solid ${color}30`,
      padding: '14px 16px',
      display: 'flex', alignItems: 'center', gap: 14,
      position: 'relative', overflow: 'hidden',
    }}>

      {/* Background glow */}
      <div style={{
        position: 'absolute', top: -40, insetInlineEnd: -40,
        width: 120, height: 120, borderRadius: '50%',
        background: color, opacity: dark ? 0.08 : 0.06,
        filter: 'blur(30px)', pointerEvents: 'none',
      }} />

      {/* Icon */}
      <div style={{
        width: 44, height: 44, borderRadius: 12, flexShrink: 0,
        background: `${color}15`, border: `1px solid ${color}30`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <Icon size={20} color={color} />
      </div>

      {/* Text */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: '0 0 3px', fontSize: 13, fontWeight: 800, color: textMain }}>
          {t('title', { plan: name })}
        </p>
        <p style={{ margin: 0, fontSize: 11, color: textMuted, fontWeight: 500 }}>
          {t.rich('body', {
            revenue: whole(monthlyRevenue),
            saved: whole(monthlySaved),
            hl: (chunks) => <span style={{ color, fontWeight: 800 }}>{chunks}</span>,
          })}
          {netGain > 0 && (
            <span style={{ fontWeight: 700, color: ink('#10b981', dark) }}>
              {' '}{t('netGain', { cost: whole(cost), gain: whole(netGain) })}
            </span>
          )}
        </p>
      </div>

      {/* CTA */}
      <a
        href="/become-a-vendor"
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 6,
          padding: '8px 16px', borderRadius: 10, border: 'none',
          background: `linear-gradient(135deg, ${color}, ${color}cc)`,
          color: data.current_plan === 'red' ? '#0f172a' : '#fff',
          fontSize: 12, fontWeight: 800, textDecoration: 'none',
          whiteSpace: 'nowrap', flexShrink: 0,
          boxShadow: `0 4px 12px ${color}40`,
          transition: 'filter 0.15s',
        }}
      >
        {t('cta')} <ArrowRight size={13} />
      </a>

      {/* Dismiss */}
      <button
        onClick={() => setDismissed(true)}
        style={{
          position: 'absolute', top: 8, insetInlineEnd: 8,
          background: 'transparent', border: 'none',
          cursor: 'pointer', color: textMuted, padding: 4,
        }}
        title={t('dismiss')}
        aria-label={t('dismiss')}
      >
        <X size={13} />
      </button>
    </div>
  )
}
