/**
 * The exchange rules in force (admin "Exchanges" settings), public:
 * GET /api/exchange-info. Every screen that states the window or the fee reads
 * them from here, never from the text.
 */

import { API_BASE } from '@/lib/constants'
import { formatPrice } from '@/lib/i18n/format'
import type { ExchangeInfo } from '@/types/exchange'

export async function fetchExchangeInfo(init?: RequestInit & { next?: { revalidate: number } }): Promise<ExchangeInfo | null> {
  try {
    const res = await fetch(`${API_BASE}/exchange-info`, { headers: { Accept: 'application/json' }, ...init })
    return res.ok ? ((await res.json()).data as ExchangeInfo) : null
  } catch {
    return null
  }
}

/** The fee as collected in cash: DT with 3 decimals. */
export const exchangeFee = (value: number, locale: string) =>
  formatPrice(value, locale, { minimumFractionDigits: 3, maximumFractionDigits: 3 })
