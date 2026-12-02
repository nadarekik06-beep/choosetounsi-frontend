/** The seller's own exchanges (/api/seller/exchanges). */

import { API_BASE } from '@/lib/constants'

export interface SellerExchange {
  id: number
  reference: string
  status: string
  stage: string
  order_id: number
  order_number: string | null
  created_at: string
  quantity: number
  complaint_type: string
  reason_type: 'client' | 'seller_fault'
  new_item: { label: string; image_url: string | null; same_item: boolean; preparation_days: number | null }
  old_item: { label: string; image_url: string | null }
  client_name: string | null
  wilaya: string | null
  can_prepare: boolean
  awaiting_admin: boolean
  can_confirm_return: boolean
  can_report_problem: boolean
  slip_available: boolean
  tracking: string | null
  parcel_pending: boolean
  // detail only
  description?: string
  image_urls?: string[]
  rejection_reason?: string | null
  problem_note?: string | null
  carrier_status?: string | null
  money?: { price_difference: number; commission_rate: number; commission: number; credit: number; charge: number; booked: boolean }
  timeline?: { status: string; at: string; by: string | null; note: string | null }[]
}

export interface SellerExchangeList {
  data: { data: SellerExchange[]; current_page: number; last_page: number }
  counts: { total: number; to_prepare: number; to_confirm: number; waiting: number }
}

const headers = (): Record<string, string> => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('ct_auth_token') : null
  return { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}/seller/exchanges${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...headers() }, body: body ? JSON.stringify(body) : undefined,
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.message ?? `HTTP ${res.status}`)
  return json
}

type One = { success: boolean; message: string | null; data: SellerExchange }

export const sellerExchangeApi = {
  list: (stage: string, page = 1) => request<SellerExchangeList>('GET', `?page=${page}${stage ? `&stage=${stage}` : ''}`),
  get: (id: number) => request<One>('GET', `/${id}`),
  prepared: (id: number) => request<One>('POST', `/${id}/prepared`),
  problem: (id: number, note: string) => request<One>('POST', `/${id}/problem`, { note }),
  returned: (id: number, condition?: 'resaleable' | 'damaged') => request<One>('POST', `/${id}/returned`, condition ? { condition } : {}),
  /** The slip (uploaded by ChooseTounsi, else the exchange slip PDF), fetched with the token. */
  slip: async (id: number): Promise<Blob> => {
    const res = await fetch(`${API_BASE}/seller/exchanges/${id}/slip`, { headers: { ...headers(), Accept: 'application/pdf, image/*, application/json' } })
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message ?? `HTTP ${res.status}`)
    return res.blob()
  },
}
