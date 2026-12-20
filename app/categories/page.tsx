'use client'

/**
 * /categories: the Categories tab of the bottom nav. Left rail = main categories, right panel =
 * subcategory photo tiles (mirrored in RTL by the flex direction) with a "See all in X" button on top.
 * Photos come from the backend resolver (admin image, else best-selling product…); tinted icon otherwise.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { ChevronRight } from 'lucide-react'
import Navbar from '@/app/components/layout/Navbar'
import CatIcon from '@/app/components/layout/CategoryIcon'
import CategoryPhoto from '@/components/categories/CategoryPhoto'
import { useCategoryTree } from '@/lib/categoryTree'
import { localName } from '@/lib/gender'
import '@/components/categories/categories.css'

export default function CategoriesPage() {
  const t = useTranslations('categories')
  const locale = useLocale()
  const { categories, failed } = useCategoryTree()
  const [picked, setPicked] = useState<string | null>(null)
  const panelRef = useRef<HTMLElement>(null)

  const wanted = picked
  const current = useMemo(
    () => categories?.find(c => c.slug === wanted) ?? categories?.[0] ?? null,
    [categories, wanted],
  )
  const subs = current?.subcategories ?? []
  const currentName = current ? localName(current, locale) : ''

  // New category chosen: panel back to the top
  useEffect(() => { panelRef.current?.scrollIntoView({ block: 'nearest' }) }, [picked])

  return (
    <>
      <Navbar />
      <main className="cg-page">
        <div className="cg-head"><h1 className="cg-title">{t('title')}</h1></div>
        <div className="cg-body">
          <ul className="cg-rail" aria-label={t('railLabel')}>
            {categories === null
              ? Array.from({ length: 8 }, (_, i) => (
                  <li key={i} aria-hidden="true"><div className="cg-skel" style={{ height: 60, margin: 8 }} /></li>
                ))
              : categories.map(c => (
                  <li key={c.id}>
                    <button type="button" className="cg-rail__btn" aria-current={c.slug === current?.slug ? 'true' : undefined}
                      onClick={() => setPicked(c.slug)}>
                      <span className="cg-rail__ico"><CatIcon slug={c.slug} name={c.name} size={20} /></span>
                      <span className="cg-rail__lbl">{localName(c, locale)}</span>
                    </button>
                  </li>
                ))}
          </ul>

          <section className="cg-panel" ref={panelRef} aria-live="polite" aria-label={currentName || t('title')}>
            {failed && <p className="cg-empty">{t('error')}</p>}
            {categories === null && !failed && (
              <ul className="cg-grid" aria-hidden="true">
                {Array.from({ length: 9 }, (_, i) => <li key={i}><div className="cg-skel" style={{ aspectRatio: '1 / 1' }} /></li>)}
              </ul>
            )}
            {current && (
              <>
                <Link href={`/category/${current.slug}`} className="cg-all">
                  <span>{t('seeAll', { name: currentName })}</span>
                  <ChevronRight size={22} className="rtl-flip" aria-hidden="true" />
                </Link>
                {subs.length === 0 ? (
                  <p className="cg-empty">{t('noSubs')}</p>
                ) : (
                  <ul className="cg-grid">
                    {subs.map(s => {
                      const name = localName(s, locale)
                      return (
                        <li key={s.id}>
                          <Link href={`/category/${current.slug}?sub=${encodeURIComponent(s.slug)}`} className="cg-tile">
                            <CategoryPhoto src={s.image_url} slug={current.slug} name={current.name} sizes="(max-width: 639px) 30vw, 160px" iconSize={28} />
                            <span className="cg-tile__name">{name}</span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </>
            )}
          </section>
        </div>
      </main>
    </>
  )
}
