'use client'

/** Total of the current selection + "Order": the product page's fixed bar (phones) and the popup's footer. */

import { useTranslations } from 'next-intl'
import BrandLoader from '@/components/brand/BrandLoader'
import { useFormat } from '@/lib/i18n/useFormat'
import type { BuyBox } from './useBuyBox'

/** The total to show: the server's quote, else (choices missing) the card or unit price. */
export function useTotalLabel(box: BuyBox, unitPrice: number, unitFrom: boolean) {
  const to = useTranslations('offers')
  const { price } = useFormat()
  if (box.quote) return price(box.quote.total)
  const sel = box.offer?.selection
  if (sel && box.offer!.quantity === box.quantity) return sel.from ? to('from', { price: price(sel.total) }) : price(sel.total)
  return unitFrom ? to('from', { price: price(unitPrice * box.quantity) }) : price(unitPrice * box.quantity)
}

export default function BuyBar({ box, unitPrice, unitFrom, className = '' }: {
  box: BuyBox
  unitPrice: number
  unitFrom: boolean
  className?: string
}) {
  const t = useTranslations('product')
  const tc = useTranslations('common')
  const { price } = useFormat()
  const total = useTotalLabel(box, unitPrice, unitFrom)
  // Sellers who charge delivery apart: say what part of the total it is
  const delivery = box.quote?.parcels.some(p => !p.is_free_delivery) ? box.quote.delivery_fee : 0

  return (
    <div className={`buy-bar ${className}`.trim()}>
      <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>{tc('total')}</span>
        <span className="buy-bar__total" aria-live="polite" style={{ fontSize: 20, fontWeight: 900, color: '#0f172a', whiteSpace: 'nowrap' }}>{total}</span>
        {delivery > 0 && <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', whiteSpace: 'nowrap' }}>{t('ofWhichDelivery', { price: price(delivery) })}</span>}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <button type="button" className="buy-bar__order" onClick={box.order} disabled={box.outOfStock || box.ordering}
          style={{ width: '100%', height: 50, borderRadius: 14, border: 'none', background: box.outOfStock ? '#e5e7eb' : '#db142e', color: box.outOfStock ? '#64748b' : '#fff', fontWeight: 900, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontFamily: 'inherit', cursor: box.outOfStock ? 'not-allowed' : 'pointer', boxShadow: box.outOfStock ? 'none' : '0 6px 18px rgba(219,20,46,0.3)' }}>
          {box.ordering ? <BrandLoader variant="inline" size={18} /> : box.outOfStock ? tc('outOfStock') : t('order')}
        </button>
        <p style={{ margin: '5px 0 0', fontSize: 12, fontWeight: 800, color: '#198f41', textAlign: 'center' }}>{t('codNote')}</p>
      </div>
    </div>
  )
}
