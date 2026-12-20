'use client'

// Filterable attributes (colour, size…) of a category / subcategory, same endpoints the desktop sidebar uses.

import { useEffect, useState } from 'react'
import { API_BASE } from '@/lib/constants'
import type { Attr } from '@/app/components/filters/ProductFilterSidebar'

export function useFilterAttributes(catSlug: string, subSlug: string, enabled = true): { attrs: Attr[]; loading: boolean } {
  const key = enabled && catSlug ? `${catSlug}|${subSlug}` : ''
  const [state, setState] = useState<{ key: string; attrs: Attr[] }>({ key: '', attrs: [] })

  useEffect(() => {
    if (!key) return
    const ac = new AbortController()
    const get = (path: string) => fetch(`${API_BASE}${path}`, { headers: { Accept: 'application/json' }, signal: ac.signal }).then(r => r.json())
    ;(async () => {
      try {
        if (subSlug) {
          const subs = await get(`/categories/${catSlug}/subcategories`)
          const sub = (subs.data ?? []).find((s: { slug: string }) => s.slug === subSlug)
          if (sub) {
            const j = await get(`/subcategories/${sub.id}/attributes`)
            setState({ key, attrs: (j.attributes ?? []).filter((a: { is_filterable?: boolean; options?: unknown[] }) => a.is_filterable !== false && a.options?.length) })
            return
          }
        }
        const j = await get(`/categories/${catSlug}/filter-attributes`)
        setState({ key, attrs: (j.data ?? j.attributes ?? []).filter((a: Attr) => a.options?.length) })
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setState({ key, attrs: [] })
      }
    })()
    return () => ac.abort()
  }, [key, catSlug, subSlug])

  return { attrs: key && state.key === key ? state.attrs : [], loading: !!key && state.key !== key }
}
