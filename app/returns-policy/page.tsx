import type { Metadata } from 'next'
import { getLocale } from 'next-intl/server'
import { LegalDocument } from '@/components/legal/LegalPage'
import { returnsPolicy } from '@/lib/legal/returnsPolicy'
import { fetchExchangeInfo } from '@/lib/exchangeInfo'
import { MADE_BY } from '@/lib/legal/madeBy'
import { isLocale, defaultLocale } from '@/i18n/config'

async function lang() {
  const locale = await getLocale()
  return isLocale(locale) ? locale : defaultLocale
}

// The window and the fee are the admin's: re-read at most every minute
async function doc() {
  return returnsPolicy(await lang(), await fetchExchangeInfo({ next: { revalidate: 60 } }))
}

export async function generateMetadata(): Promise<Metadata> {
  const d = await doc()
  return { title: d.title, description: d.intro, alternates: { canonical: '/returns-policy' } }
}

export default async function ReturnsPolicyPage() {
  return <LegalDocument doc={await doc()} madeBy={MADE_BY[await lang()]} current="returns" />
}
