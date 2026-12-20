'use client'

/**
 * Phones and tablets (< 1024px): big category photo tiles right under the header, 3 per row.
 * 5 categories + "All categories" (/categories). Replaces the old category strip.
 * Desktop keeps HomeCategoryCarousel (this section is display:none there, see categories.css).
 */

import Link from 'next/link'
import { LayoutGrid } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import CategoryPhoto from '@/components/categories/CategoryPhoto'
import { useCategoryTree } from '@/lib/categoryTree'
import { localName } from '@/lib/gender'
import '@/components/categories/categories.css'

const SHOWN = 5

export default function HomeCategoryTiles() {
  const t = useTranslations('home')
  const locale = useLocale()
  const { categories } = useCategoryTree()

  if (categories !== null && categories.length === 0) return null

  return (
    <section className="hct" aria-labelledby="hct-title" aria-busy={categories === null || undefined}>
      <div className="hct__head">
        <h2 id="hct-title" className="hct__title">{t('popularCategories')}</h2>
        <Link href="/categories" className="hct__more">{t('viewAllArrow')}</Link>
      </div>
      <ul className="cg-grid">
        {categories === null
          ? Array.from({ length: SHOWN + 1 }, (_, i) => (
              <li key={i} aria-hidden="true">
                <div className="cg-skel" style={{ aspectRatio: '1 / 1' }} />
                <div className="cg-skel" style={{ height: 14, width: '70%', margin: '8px auto 0' }} />
              </li>
            ))
          : categories.slice(0, SHOWN).map(cat => (
              <li key={cat.id}>
                <Link href={`/category/${cat.slug}`} className="cg-tile">
                  <CategoryPhoto src={cat.image_url} slug={cat.slug} name={cat.name} sizes="(max-width: 639px) 30vw, 22vw" iconSize={34} />
                  <span className="cg-tile__name">{localName(cat, locale)}</span>
                </Link>
              </li>
            ))}
        {categories !== null && (
          <li>
            <Link href="/categories" className="cg-tile">
              <span className="cg-photo"><span className="cg-photo__icon"><LayoutGrid size={34} aria-hidden="true" /></span></span>
              <span className="cg-tile__name">{t('allCategories')}</span>
            </Link>
          </li>
        )}
      </ul>
    </section>
  )
}
