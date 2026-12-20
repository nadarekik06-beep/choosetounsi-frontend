'use client'

import { useTranslations } from 'next-intl'
import BottomSheet, { afterSheetClosed } from '@/components/sheets/BottomSheet'
import { SORTS, type Sort } from './ProductFilterSidebar'
import './mobile-filters.css'

/** Sort bottom sheet: one tap picks the order and closes (nothing else to confirm). */
export default function MobileSortSheet({ open, onClose, value, onPick }: {
  open: boolean; onClose: () => void; value: Sort; onPick: (s: Sort) => void
}) {
  const t = useTranslations('filters')
  return (
    <BottomSheet open={open} onClose={onClose} title={t('sortBy')}>
      <div role="radiogroup" aria-label={t('sortBy')}>
        {SORTS.map(s => (
          <button key={s.k} type="button" role="radio" aria-checked={value === s.k} className="mf-row"
            onClick={() => { onClose(); afterSheetClosed(() => onPick(s.k)) }}>
            <span>{t(s.l)}</span><span className="mf-radio" aria-hidden="true" />
          </button>
        ))}
      </div>
    </BottomSheet>
  )
}
