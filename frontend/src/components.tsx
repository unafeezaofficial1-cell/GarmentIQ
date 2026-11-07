import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle, ArrowDown, ArrowUp, Bell, Boxes, ChevronDown, CircleHelp, LayoutDashboard,
  ChevronsLeft, ChevronsRight, Menu, PackageCheck, Search, Settings, Shirt, Sparkles, TrendingUp, X,
} from 'lucide-react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useToast } from './toast'

const navigation = [
  { section: 'Workspace', links: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/inventory', label: 'Inventory', icon: Boxes, badge: 'inventory' },
    { to: '/sales', label: 'Sales analytics', icon: TrendingUp },
    { to: '/orders', label: 'Orders', icon: PackageCheck },
  ] },
  { section: 'Intelligence', links: [
    { to: '/reports', label: 'Reports & automation', icon: Sparkles },
    { to: '/insights', label: 'Smart insights', icon: CircleHelp },
    { to: '/assistant', label: 'AI business assistant', icon: Sparkles },
  ] },
]

export function AppShell({ children, lowStockCount = 0, companyName }: { children: ReactNode; lowStockCount?: number; companyName: string }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const notify = useToast()
  const pageName = location.pathname === '/' ? 'Dashboard' : location.pathname.split('/')[1].replace('-', ' ')
  const Side = () => (
    <aside className={`sidebar ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <div className="brand-lockup">
        <div className="brand-mark"><Shirt size={19} strokeWidth={2.2} /></div>
        <div><strong>garment<span>iq</span></strong><small>SMART OPERATIONS</small></div>
        <button className="icon-btn collapse-toggle" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}</button>
        {mobileOpen && <button className="icon-btn mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X size={19} /></button>}
      </div>
      <div className="workspace-switch"><span className="workspace-avatar">{companyName.charAt(0).toUpperCase()}</span><span><b>{companyName}</b><small>Demo workspace</small></span><ChevronDown size={15} /></div>
      {navigation.map((group) => (
        <div className="nav-group" key={group.section}>
          <div className="nav-label">{group.section}</div>
          {group.links.map(({ to, label, icon: Icon, badge }) => (
            <NavLink key={to} to={to} end={to === '/'} title={collapsed ? label : undefined} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={() => setMobileOpen(false)}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              {badge === 'inventory' && lowStockCount > 0 && <span className="nav-badge">{lowStockCount}</span>}
            </NavLink>
          ))}
        </div>
      ))}
      <div className="sidebar-bottom">
        {!collapsed && <div className="sidebar-tip"><div className="tip-icon"><Sparkles size={16} /></div><b>Smarter decisions, daily.</b><p>Your demo data is ready to explore.</p><NavLink to="/assistant">Ask the assistant <span>→</span></NavLink></div>}
        <NavLink to="/settings" title={collapsed ? 'Settings' : undefined} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Settings size={18} /><span>Settings</span></NavLink>
        {!collapsed && <div className="sidebar-foot"><span className="online-dot" /> Demo environment <span className="version">v1.0</span></div>}
      </div>
    </aside>
  )
  return (
    <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
      {mobileOpen && <button className="mobile-backdrop" onClick={() => setMobileOpen(false)} aria-label="Close navigation overlay" />}
      <Side />
      <div className="main-area">
        <header className="topbar">
          <button className="icon-btn mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
          <div className="breadcrumb"><span>{companyName}</span><b>/</b><strong>{pageName.charAt(0).toUpperCase() + pageName.slice(1)}</strong></div>
          <div className="topbar-actions">
            <form className="global-search" onSubmit={(event) => { event.preventDefault(); navigate(`/inventory?search=${encodeURIComponent(query)}`) }}>
              <Search size={16} /><input aria-label="Search products and orders" placeholder="Search anything..." value={query} onChange={(event) => setQuery(event.target.value)} /><kbd>⌘ K</kbd>
            </form>
            <div className="popover-anchor">
              <button className="icon-btn notification-btn" aria-label="Notifications" onClick={() => setNotificationsOpen(!notificationsOpen)}><Bell size={19} />{lowStockCount > 0 && <i />}</button>
              {notificationsOpen && <div className="header-popover notification-popover"><strong>Inventory watch</strong><p>{lowStockCount ? `${lowStockCount} products need a stock review.` : 'No inventory alerts right now.'}</p><button onClick={() => { navigate('/inventory?status=low_stock'); setNotificationsOpen(false) }}>Review inventory <span>→</span></button></div>}
            </div>
            <div className="profile-wrap">
              <button className="profile-button" onClick={() => setProfileOpen(!profileOpen)} aria-expanded={profileOpen}><span className="profile-avatar">NF</span><span className="profile-copy"><b>Nafeeza Sheriff</b><small>Operations lead</small></span><ChevronDown size={15} /></button>
              {profileOpen && <div className="header-popover profile-popover"><strong>Demo profile</strong><p>Nafeeza · Operations lead</p><button onClick={() => { navigate('/settings'); setProfileOpen(false) }}>Workspace settings</button><button onClick={() => { notify('This local demo has no sign-in session.', 'info'); setProfileOpen(false) }}>About this demo</button></div>}
            </div>
          </div>
        </header>
        <main className="page-content">{children}</main>
        <footer className="app-footer"><span>GarmentIQ <b>·</b> Fictional demo data</span><span>Revenue reflects completed orders only</span></footer>
      </div>
    </div>
  )
}

export function PageHeading({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return <div className="page-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{actions && <div className="heading-actions">{actions}</div>}</div>
}

export function DemoPill() {
  return <span className="demo-pill"><span /> Demo data</span>
}

export function MetricCard({ label, value, change, note, icon: Icon, tone = 'green' }: { label: string; value: string; change?: number | null; note?: string; icon: typeof TrendingUp; tone?: string }) {
  return (
    <motion.div className="metric-card" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -3 }} transition={{ duration: 0.22 }}>
      <div className="metric-top"><span>{label}</span><span className={`metric-icon ${tone}`}><Icon size={17} /></span></div>
      <div className="metric-value">{value}</div>
      <div className="metric-meta">{change !== undefined && change !== null ? <span className={`change ${change >= 0 ? 'positive' : 'negative'}`}>{change >= 0 ? <ArrowUp size={12} /> : <ArrowDown size={12} />}{Math.abs(change)}%</span> : <span className="change neutral">Period total</span>}<span>{note}</span></div>
    </motion.div>
  )
}

export function LoadingState({ rows = 4 }: { rows?: number }) {
  return <div className="skeleton-list" aria-label="Loading data">{Array.from({ length: rows }, (_, index) => <div className="skeleton-row" key={index}><i /><span /><b /></div>)}</div>
}

export function ErrorState({ error, retry }: { error: string; retry: () => void }) {
  return <div className="error-state"><AlertTriangle size={22} /><div><b>We couldn't load this data</b><p>{error}</p></div><button className="button button-secondary button-sm" onClick={retry}>Try again</button></div>
}

export function EmptyState({ title, message }: { title: string; message: string }) {
  return <div className="empty-state"><div><Boxes size={22} /></div><b>{title}</b><p>{message}</p></div>
}

export function StatusBadge({ status }: { status: string }) {
  const labels: Record<string, string> = { in_stock: 'In stock', low_stock: 'Low stock', out_of_stock: 'Out of stock', completed: 'Completed', processing: 'Processing', cancelled: 'Cancelled' }
  return <span className={`status-badge status-${status}`}>{labels[status] ?? status}</span>
}

export function Modal({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <AnimatePresence>
      <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
        <motion.section role="dialog" aria-modal="true" aria-labelledby="modal-title" className={`modal-card ${wide ? 'modal-wide' : ''}`} initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }}>
          <div className="modal-heading"><h2 id="modal-title">{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close dialog"><X size={18} /></button></div>
          {children}
        </motion.section>
      </motion.div>
    </AnimatePresence>
  )
}
