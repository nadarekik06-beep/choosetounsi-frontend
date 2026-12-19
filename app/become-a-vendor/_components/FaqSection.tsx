'use client'

import { useId, useState, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { formatCommission, type SellerPlans } from '@/lib/platformApi'
import { Reveal, SectionHeading } from './shared'

type VendorT = ReturnType<typeof useTranslations>

// Platform rules (vendor.rules.<key>.p1…). The commission lines come from /api/seller-plans.
const RULES = [
  { key: 'quality',    points: 4 },
  { key: 'prohibited', points: 4 },
  { key: 'fulfilment', points: 4 },
  { key: 'commission', points: 1 },
]

function commissionRulePoints(plans: SellerPlans | null, t: VendorT): string[] {
  // "No fee if you don't sell" holds whatever the rates are: shown even before the plans load.
  const always = [t('apply.commissionNoFee'), t('apply.commissionOnlySales')]
  if (!plans) return always
  return [
    ...always,
    t('rules.commissionGreen', { rate: formatCommission(plans.free) }),
    t('rules.commissionRed', { rate: formatCommission(plans.red) }),
    t('rules.commissionBlack', { rate: formatCommission(plans.black) }),
    t('rules.commissionNote'),
  ]
}

function FaqItem({ q, open, onToggle, children }: { q: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  const id = useId()
  return (
    <li className={`vl-faq__item${open ? ' is-open' : ''}`}>
      <h3 className="vl-faq__h">
        <button type="button" className="vl-faq__q" aria-expanded={open} aria-controls={`${id}-a`} id={`${id}-q`}
          onClick={onToggle}>
          <span>{q}</span>
          <span className="vl-faq__icon" aria-hidden="true"><Plus size={18} /></span>
        </button>
      </h3>
      <div className="vl-faq__panel" id={`${id}-a`} role="region" aria-labelledby={`${id}-q`} inert={!open}>
        <div className="vl-faq__clip">
          <div className="vl-faq__a">{children}</div>
        </div>
      </div>
    </li>
  )
}

export default function FaqSection({ plans }: { plans: SellerPlans | null }) {
  const t  = useTranslations('vendor')
  const tf = useTranslations('vendor.landing.faq')
  // One question open at a time (across both lists)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const toggle = (k: string) => setOpenKey(cur => (cur === k ? null : k))

  const general: { key: string; a: ReactNode }[] = [
    // Static copy: the answer never depends on the plans having loaded
    { key: 'cost',     a: tf('a.cost') },
    { key: 'review',   a: tf('a.review') },
    { key: 'payout',   a: tf('a.payout') },
    { key: 'delivery', a: tf('a.delivery') },
    { key: 'upgrade',  a: tf('a.upgrade') },
  ]

  return (
    <section className="vl-section" aria-labelledby="vl-faq-title">
      <div className="vl-container vl-faq">
        <SectionHeading id="vl-faq-title" eyebrow={tf('eyebrow')} line1={tf('title1')} line2={tf('title2')} />

        <Reveal as="ul" className="vl-faq__list">
          {general.map(({ key, a }) => (
            <FaqItem key={key} q={tf(`q.${key}`)} open={openKey === `g:${key}`} onToggle={() => toggle(`g:${key}`)}><p>{a}</p></FaqItem>
          ))}
        </Reveal>

        <Reveal className="vl-faq__group">
          <h3 className="vl-faq__group-title">{tf('rulesTitle')}</h3>
          <p className="vl-faq__group-lead">{t('rulesSubtitle')}</p>
        </Reveal>
        <Reveal as="ul" className="vl-faq__list">
          {RULES.map(({ key, points }) => {
            const own = Array.from({ length: points }, (_, i) => t(`rules.${key}.p${i + 1}`))
            const list = key === 'commission' ? [...commissionRulePoints(plans, t), ...own] : own
            return (
              <FaqItem key={key} q={t(`rules.${key}.title`)} open={openKey === `r:${key}`} onToggle={() => toggle(`r:${key}`)}>
                <ul className="vl-faq__points">
                  {list.map(p => <li key={p}>{p}</li>)}
                </ul>
              </FaqItem>
            )
          })}
        </Reveal>
      </div>
    </section>
  )
}
