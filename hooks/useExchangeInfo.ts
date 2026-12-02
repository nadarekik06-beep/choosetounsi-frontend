'use client'

import { useEffect, useState } from 'react'
import { fetchExchangeInfo } from '@/lib/exchangeInfo'
import type { ExchangeInfo } from '@/types/exchange'

/** null until loaded (or if the API cannot be reached): texts then leave the figures out. */
export function useExchangeInfo(): ExchangeInfo | null {
  const [info, setInfo] = useState<ExchangeInfo | null>(null)
  useEffect(() => {
    let stale = false
    fetchExchangeInfo().then(i => { if (!stale) setInfo(i) })
    return () => { stale = true }
  }, [])
  return info
}
