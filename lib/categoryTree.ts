'use client'

// GET /api/categories/tree: categories with their subcategories, photo URLs (admin image, else the best
// product, see CategoryImages on the backend) and counts. One request, shared by /categories and the home tiles.

import { useEffect, useState } from 'react'
import { API_BASE } from '@/lib/constants'

export interface TreeSub {
  id: number; slug: string; name: string; name_fr?: string | null; name_ar?: string | null
  icon: string | null; count: number; image_url: string | null
}
export interface TreeCategory {
  id: number; slug: string; name: string; name_fr?: string | null; name_ar?: string | null
  icon: string | null; is_gendered: boolean; image_url: string | null
  product_count: number; has_products: boolean; show_in_menu: boolean
  subcategories: TreeSub[]
}

let cache: { at: number; data: TreeCategory[] } | null = null
let inflight: Promise<TreeCategory[]> | null = null
const TTL = 5 * 60 * 1000

function load(): Promise<TreeCategory[]> {
  if (cache && Date.now() - cache.at < TTL) return Promise.resolve(cache.data)
  inflight ??= fetch(`${API_BASE}/categories/tree`, { headers: { Accept: 'application/json' } })
    .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json() })
    .then(j => {
      const all: TreeCategory[] = j.data ?? []
      // Same rule as the menus: the admin's show_in_menu wins, never an empty list
      const shown = all.filter(c => c.show_in_menu)
      const data = shown.length > 0 ? shown : all
      cache = { at: Date.now(), data }
      return data
    })
    .finally(() => { inflight = null })
  return inflight
}

export function useCategoryTree(): { categories: TreeCategory[] | null; failed: boolean } {
  const [state, setState] = useState<{ categories: TreeCategory[] | null; failed: boolean }>(
    () => ({ categories: cache && Date.now() - cache.at < TTL ? cache.data : null, failed: false }),
  )
  useEffect(() => {
    let live = true
    load().then(categories => live && setState({ categories, failed: false }))
      .catch(() => live && setState({ categories: null, failed: true }))
    return () => { live = false }
  }, [])
  return state
}
