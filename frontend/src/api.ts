import type { DashboardData, Insight, Order, PageResult, Product, SalesData } from './types'

const apiBaseUrl = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'https://garmentiq.onrender.com/api'
).replace(/\/$/, '')

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBaseUrl ?? '/api'}${path}`, {
    ...init,
    headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers },
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.detail ?? `Request failed (${response.status})`)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export const api = {
  dashboard: (days = 30) => request<DashboardData>(`/dashboard?start_date=${dateOffset(days - 1)}&end_date=${today()}`),
  products: (params: URLSearchParams) => request<PageResult<Product>>(`/products?${params}`),
  saveProduct: (product: Omit<Product, 'id' | 'stock_status'>, id?: number) =>
    request<Product>(id ? `/products/${id}` : '/products', { method: id ? 'PUT' : 'POST', body: JSON.stringify(product) }),
  deleteProduct: (id: number) => request<void>(`/products/${id}`, { method: 'DELETE' }),
  adjustStock: (productId: number, quantity_delta: number, reason: string) =>
    request(`/stock-movements?product_id=${productId}`, { method: 'POST', body: JSON.stringify({ quantity_delta, reason }) }),
  movements: (productId?: number) => request<Movement[]>(`/stock-movements${productId ? `?product_id=${productId}` : ''}`),
  sales: (days = 90, category = 'All categories', granularity = 'daily') =>
    request<SalesData>(`/sales?start_date=${dateOffset(days - 1)}&end_date=${today()}&category=${encodeURIComponent(category)}&granularity=${granularity}`),
  orders: (params: URLSearchParams) => request<PageResult<Order>>(`/orders?${params}`),
  updateOrder: (id: number, status: Order['status']) =>
    request(`/orders/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) }),
  insights: () => request<{ items: Insight[]; period_days: number }>('/insights'),
  chat: (question: string) => request<ChatAnswer>('/assistant/chat', { method: 'POST', body: JSON.stringify({ question }) }),
  settings: () => request<Record<string, string>>('/settings'),
  saveSettings: (settings: Record<string, string>) => request<Record<string, string>>('/settings', { method: 'PUT', body: JSON.stringify(settings) }),
  reset: () => request<{ message: string }>('/settings/reset', { method: 'POST' }),
}

export type Movement = {
  id: number
  product_id: number
  sku: string
  product_name: string
  quantity_delta: number
  reason: string
  reference: string | null
  created_at: string
}
export type ChatAnswer = { answer: string; mode: string; period: string; sources: unknown[] }

export function today() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function dateOffset(days: number) {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function formatMoney(value: number, currency = 'KWD') {
  const configuredCurrency = getDisplayCurrency(currency)
  const locale = configuredCurrency === 'INR' ? 'en-IN' : configuredCurrency === 'KWD' ? 'en-KW' : configuredCurrency === 'AED' || configuredCurrency === 'SAR' ? 'en-GB' : 'en-US'
  return new Intl.NumberFormat(locale, { style: 'currency', currency: configuredCurrency }).format(value)
}

export function getDisplayCurrency(fallback = 'KWD') {
  return typeof window === 'undefined' ? fallback : window.localStorage.getItem('garmentiq-currency') ?? fallback
}
