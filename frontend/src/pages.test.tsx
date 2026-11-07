import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from './ToastProvider'
import { AssistantPage, DashboardPage } from './pages'
import { dateOffset, formatMoney } from './api'

describe('DashboardPage', () => {
  it('formats Indian rupees using Indian digit grouping', () => {
    window.localStorage.setItem('garmentiq-currency', 'INR')
    expect(formatMoney(125000)).toBe('₹1,25,000.00')
    window.localStorage.removeItem('garmentiq-currency')
  })

  it('loads API-backed metrics and allows selecting a date window', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        period: { start_date: '2026-10-01', end_date: '2026-10-29', previous_start_date: '2026-09-02', previous_end_date: '2026-09-30' },
        metrics: { revenue: 1234.5, orders: 18, units_sold: 42, inventory_value: 9400, low_stock_count: 2, revenue_change_pct: 8.2, orders_change_pct: -2, revenue_definition: 'Completed orders only' },
        daily: [{ date: '2026-10-01', revenue: 1234.5, units: 42 }],
        order_activity: [{ date: '2026-10-01', completed: 2, processing: 1, cancelled: 0 }],
        inventory_health: { in_stock: 18, low_stock: 3, out_of_stock: 1 },
        categories: [{ category: 'Shirts', revenue: 1234.5, units: 42 }],
        top_products: [], recent_orders: [], inventory_alerts: [],
      }),
    } as Response)
    render(<MemoryRouter><ToastProvider><DashboardPage /></ToastProvider></MemoryRouter>)
    expect(await screen.findAllByText(/1,234\.500/)).not.toHaveLength(0)
    fireEvent.change(screen.getByLabelText('Dashboard date range'), { target: { value: '7' } })
    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith(expect.stringContaining(dateOffset(6)), expect.anything()))
    fetchMock.mockRestore()
  })

  it('renders the assistant answer with its backend-provided period', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        answer: 'Two products need restocking: SH-001 and TR-001.',
        mode: 'demo',
        period: 'Current inventory',
        sources: [{ sku: 'SH-001', quantity: 5 }, { sku: 'TR-001', quantity: 7 }],
      }),
    } as Response)
    render(<MemoryRouter><ToastProvider><AssistantPage /></ToastProvider></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Which products need restocking?' }))
    expect(await screen.findByText('Two products need restocking: SH-001 and TR-001.')).toBeInTheDocument()
    expect(screen.getByText('Current inventory')).toBeInTheDocument()
    expect(screen.getByText('Answered in demo · no code or SQL executed')).toBeInTheDocument()
    fetchMock.mockRestore()
  })
})
