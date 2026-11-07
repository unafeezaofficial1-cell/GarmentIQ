import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { AppShell } from './components'
import { ToastProvider } from './ToastProvider'
import {
  AssistantPage, DashboardPage, InsightsPage, InventoryPage, OrdersPage, ReportsPage, SalesPage, SettingsPage,
} from './pages'
import { api } from './api'
import { useEffect, useState } from 'react'
import { useToast } from './toast'

function Workspace() {
  const [lowStock, setLowStock] = useState(0)
  const [companyName, setCompanyName] = useState('Northstar Garments')
  const [currency, setCurrency] = useState(() => window.localStorage.getItem('garmentiq-currency') ?? 'KWD')
  const [theme, setTheme] = useState(() => window.localStorage.getItem('garmentiq-theme') ?? 'light')
  const notify = useToast()
  useEffect(() => {
    api.dashboard(30).then((data) => setLowStock(data.metrics.low_stock_count)).catch((reason: unknown) => {
      notify(reason instanceof Error ? `Inventory notification count unavailable: ${reason.message}` : 'Inventory notification count unavailable.', 'error')
    })
    api.settings().then((settings) => {
      if (settings.company_name) setCompanyName(settings.company_name)
      if (settings.currency) {
        window.localStorage.setItem('garmentiq-currency', settings.currency)
        setCurrency(settings.currency)
      }
      if (settings.theme) {
        window.localStorage.setItem('garmentiq-theme', settings.theme)
        setTheme(settings.theme)
      }
    }).catch((reason: unknown) => {
      notify(reason instanceof Error ? `Workspace settings unavailable: ${reason.message}` : 'Workspace settings unavailable.', 'error')
    })
    const handleSettingsUpdate = (event: Event) => {
      const detail = (event as CustomEvent<{ companyName?: string; currency?: string; theme?: string }>).detail
      if (detail.companyName) setCompanyName(detail.companyName)
      if (detail.currency) {
        window.localStorage.setItem('garmentiq-currency', detail.currency)
        setCurrency(detail.currency)
      }
      if (detail.theme) {
        window.localStorage.setItem('garmentiq-theme', detail.theme)
        setTheme(detail.theme)
      }
    }
    window.addEventListener('garmentiq:settings-updated', handleSettingsUpdate)
    return () => window.removeEventListener('garmentiq:settings-updated', handleSettingsUpdate)
  }, [notify])
  useEffect(() => {
    const applyTheme = () => {
      const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    }
    applyTheme()
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    media.addEventListener('change', applyTheme)
    return () => media.removeEventListener('change', applyTheme)
  }, [theme])
  return <AppShell lowStockCount={lowStock} companyName={companyName}><Routes key={currency}>
    <Route path="/" element={<DashboardPage />} />
    <Route path="/inventory" element={<InventoryPage />} />
    <Route path="/sales" element={<SalesPage />} />
    <Route path="/orders" element={<OrdersPage />} />
    <Route path="/reports" element={<ReportsPage />} />
    <Route path="/insights" element={<InsightsPage />} />
    <Route path="/assistant" element={<AssistantPage />} />
    <Route path="/settings" element={<SettingsPage />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></AppShell>
}

export default function App() {
  return <MotionConfig reducedMotion="user"><BrowserRouter><ToastProvider><Workspace /></ToastProvider></BrowserRouter></MotionConfig>
}
