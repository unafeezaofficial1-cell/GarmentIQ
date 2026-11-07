import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowDownRight, ArrowRight, BarChart3, Boxes, CalendarDays, Check, ChevronDown, CircleAlert, CircleDollarSign,
  Download, FileSpreadsheet, Filter, Lightbulb, MessageCircle, Package, Plus, RefreshCw, Search, Send, ShoppingBag,
  Sparkles, Target, TrendingUp, Wallet,
} from 'lucide-react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { api, formatMoney, getDisplayCurrency, type ChatAnswer, type Movement } from './api'
import { EmptyState, ErrorState, LoadingState, MetricCard, Modal, PageHeading, StatusBadge } from './components'
import { useToast } from './toast'
import type { Insight, Order, Product } from './types'

const CATEGORIES = ['All categories', 'Shirts', 'Trousers', 'Jeans', 'Dresses', 'Uniforms', 'T-shirts']
const COLORS = ['#14866d', '#a28ae8', '#e4a95c', '#5a9ed6', '#e28c81', '#72b7a3']

function useRemote<T>(loader: () => Promise<T>, dependencies: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [revision, setRevision] = useState(0)
  const reload = () => setRevision((value) => value + 1)
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    loader().then((result) => { if (active) setData(result) }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Please try again.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  // loader is intentionally represented by its explicit query inputs below.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...dependencies, revision])
  return { data, error, loading, reload }
}

function Panel({ title, subtitle, action, children, className = '' }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}><div className="panel-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>{children}</section>
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name?: string; value?: number; color?: string }[]; label?: string }) {
  if (!active || !payload?.length) return null
  return <div className="chart-tooltip"><b>{label}</b>{payload.map((point) => <div key={point.name} style={{ color: point.color }}><span>{point.name}</span><strong>{point.name?.toLowerCase().includes('revenue') ? formatMoney(point.value ?? 0) : (point.value ?? 0).toLocaleString()}</strong></div>)}</div>
}

export function DashboardPage() {
  const [days, setDays] = useState(30)
  const { data, error, loading, reload } = useRemote(() => api.dashboard(days), [days])
  const money = (value: number) => formatMoney(value)
  return (
    <motion.div className="page-stack" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.26 }}>
      <PageHeading eyebrow={new Date().toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()} title="Good afternoon, Nafeeza" description="Northstar Garments · Here’s how your business is performing." actions={<><span className="freshness"><span className="online-dot" /> Live demo data</span><select className="select-control period-select" aria-label="Dashboard date range" value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select><button className={`button button-secondary refresh-button ${loading ? 'is-loading' : ''}`} onClick={reload} aria-label="Refresh dashboard data" disabled={loading}><RefreshCw size={14} /> Refresh</button></>} />
      {error && <ErrorState error={error} retry={reload} />}
      {loading && !data ? <LoadingState rows={6} /> : data && <>
        <div className="metric-grid">
          <MetricCard label="Total revenue" value={money(data.metrics.revenue)} change={data.metrics.revenue_change_pct} note="vs previous period" icon={CircleDollarSign} />
          <MetricCard label="Completed orders" value={data.metrics.orders.toLocaleString()} change={data.metrics.orders_change_pct} note="vs previous period" icon={ShoppingBag} tone="violet" />
          <MetricCard label="Units sold" value={data.metrics.units_sold.toLocaleString()} note={`${days}-day period`} icon={Package} tone="blue" />
          <MetricCard label="Inventory value" value={money(data.metrics.inventory_value)} note="at current unit cost" icon={Wallet} tone="amber" />
          <MetricCard label="Low-stock products" value={data.metrics.low_stock_count.toLocaleString()} note="at or below reorder point" icon={CircleAlert} tone="amber" />
          <MetricCard label="Sales growth" value={data.metrics.revenue_change_pct === null ? '—' : `${data.metrics.revenue_change_pct > 0 ? '+' : ''}${data.metrics.revenue_change_pct.toFixed(1)}%`} note="revenue vs previous period" icon={TrendingUp} tone="blue" />
        </div>
        <div className="dashboard-grid">
          <Panel className="revenue-panel" title="Revenue overview" subtitle={`Completed-order revenue · ${data.period.start_date} — ${data.period.end_date}`} action={<span className="chart-legend"><i /> Revenue</span>}>
            {data.daily.length ? <div className="chart-wrap revenue-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data.daily} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}><defs><linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#4f46e5" stopOpacity={0.19} /><stop offset="100%" stopColor="#4f46e5" stopOpacity={0.01} /></linearGradient></defs><CartesianGrid stroke="#edf0f3" vertical={false} /><XAxis dataKey="date" tickFormatter={(value: string) => value.slice(5)} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a95a5' }} minTickGap={24} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a95a5' }} tickFormatter={(value: number) => value >= 1000 ? `${(value / 1000).toFixed(1)}k` : `${value}`} /><Tooltip content={<ChartTooltip />} /><Area type="monotone" dataKey="revenue" name={`Revenue (${window.localStorage.getItem('garmentiq-currency') ?? 'KWD'})`} stroke="#4f46e5" strokeWidth={2.5} fill="url(#revenueFill)" activeDot={{ r: 4 }} /></AreaChart></ResponsiveContainer></div> : <EmptyState title="No completed sales in this period" message="Try a wider date range to include more demo data." />}
          </Panel>
          <Panel title="Revenue by category" subtitle="Share of completed-order revenue">
            {data.categories.length ? <div className="category-chart"><div className="donut-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.categories} dataKey="revenue" nameKey="category" innerRadius={55} outerRadius={76} paddingAngle={4} stroke="none">{data.categories.map((row, i) => <Cell key={row.category} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip formatter={(value) => money(Number(value))} /></PieChart></ResponsiveContainer><div className="donut-center"><b>{data.categories.length}</b><span>categories</span></div></div><div className="category-legend">{data.categories.slice(0, 5).map((row, index) => <div key={row.category}><i style={{ background: COLORS[index % COLORS.length] }} /><span>{row.category}</span><b>{money(row.revenue)}</b></div>)}</div></div> : <EmptyState title="No category data" message="Completed sales will appear here." />}
          </Panel>
        </div>
        <div className="dashboard-grid lower-grid">
          <Panel title="Top products" subtitle="Best sellers by units in selected period" action={<Link className="text-link" to="/sales">View analytics <ArrowRight size={14} /></Link>}>
            {data.top_products.length ? <div className="rank-list">{data.top_products.map((product, index) => <div className="rank-row" key={product.product_id}><span className={`rank-index ${index === 0 ? 'rank-first' : ''}`}>{String(index + 1).padStart(2, '0')}</span><span className="product-glyph"><ShirtMini /></span><span className="rank-product"><b>{product.name}</b><small>{product.sku}</small></span><span className="rank-units"><b>{product.units}</b><small>units</small></span><b className="rank-value">{money(product.revenue)}</b></div>)}</div> : <EmptyState title="No products sold" message="Sales activity will show here." />}
          </Panel>
          <Panel title="Inventory watch" subtitle="Items at or below reorder point" action={<Link className="text-link" to="/inventory?status=low_stock">All inventory <ArrowRight size={14} /></Link>}>
            {data.inventory_alerts.length ? <div className="alert-list">{data.inventory_alerts.map((product) => <div className="alert-row" key={product.id}><span className={`alert-symbol ${product.stock_status}`}><Boxes size={16} /></span><span className="alert-product"><b>{product.name}</b><small>{product.sku} · {product.category}</small></span><span className="alert-quantity"><b>{product.quantity}</b><small>of {product.reorder_level} min</small></span></div>)}</div> : <EmptyState title="Stock levels look healthy" message="No current items are below their reorder point." />}
          </Panel>
        </div>
        <div className="dashboard-grid lower-grid">
          <Panel title="Orders overview" subtitle={`Order activity by status · ${data.period.start_date} — ${data.period.end_date}`}>
            {data.order_activity.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.order_activity} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}><CartesianGrid stroke="#edf0f3" vertical={false} /><XAxis dataKey="date" tickFormatter={(value: string) => value.slice(5)} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a95a5' }} minTickGap={24} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a95a5' }} /><Tooltip /><Bar dataKey="completed" name="Completed" stackId="orders" fill="#10b981" radius={[2, 2, 0, 0]} /><Bar dataKey="processing" name="Processing" stackId="orders" fill="#f59e0b" /><Bar dataKey="cancelled" name="Cancelled" stackId="orders" fill="#ef4444" /></BarChart></ResponsiveContainer></div> : <EmptyState title="No orders in this period" message="Try a wider date range to include demo activity." />}
          </Panel>
          <Panel title="Inventory health" subtitle="Current active product stock status">
            <div className="inventory-health">
              <div className="health-track" role="img" aria-label={`${data.inventory_health.in_stock} in stock, ${data.inventory_health.low_stock} low stock, ${data.inventory_health.out_of_stock} out of stock`}>
                <i className="health-healthy" style={{ width: `${data.inventory_health.in_stock ? data.inventory_health.in_stock / Math.max(Object.values(data.inventory_health).reduce((sum, count) => sum + count, 0), 1) * 100 : 0}%` }} />
                <i className="health-low" style={{ width: `${data.inventory_health.low_stock ? data.inventory_health.low_stock / Math.max(Object.values(data.inventory_health).reduce((sum, count) => sum + count, 0), 1) * 100 : 0}%` }} />
                <i className="health-out" style={{ width: `${data.inventory_health.out_of_stock ? data.inventory_health.out_of_stock / Math.max(Object.values(data.inventory_health).reduce((sum, count) => sum + count, 0), 1) * 100 : 0}%` }} />
              </div>
              <div className="health-legend"><span><i className="health-healthy" /> In stock <b>{data.inventory_health.in_stock}</b></span><span><i className="health-low" /> Low stock <b>{data.inventory_health.low_stock}</b></span><span><i className="health-out" /> Out of stock <b>{data.inventory_health.out_of_stock}</b></span></div>
            </div>
          </Panel>
        </div>
        <div className="dashboard-grid lower-grid">
          <Panel title="Recent orders" subtitle="Latest order activity" action={<Link className="text-link" to="/orders">View all <ArrowRight size={14} /></Link>}>
            <div className="compact-table-wrap"><table className="data-table compact-table"><thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Status</th><th className="align-right">Total</th></tr></thead><tbody>{data.recent_orders.map((order) => <tr key={order.id}><td className="cell-strong">{order.order_number}</td><td>{order.customer}</td><td>{order.order_date}</td><td><StatusBadge status={order.status} /></td><td className="align-right cell-strong">{money(order.total)}</td></tr>)}</tbody></table></div>
          </Panel>
          <div className="insight-callout"><div className="callout-top"><span className="callout-icon"><Sparkles size={17} /></span><span>SMART INSIGHT</span><span className="callout-dot" /></div><h3>{data.inventory_alerts[0] ? `${data.inventory_alerts[0].name} needs a stock review` : 'Keep an eye on your top sellers'}</h3><p>{data.inventory_alerts[0] ? `${data.inventory_alerts[0].quantity} units remain against a reorder point of ${data.inventory_alerts[0].reorder_level}. Review replenishment before the next order.` : `Your leading item this period is ${data.top_products[0]?.name ?? 'waiting for sales data'}. Check sales analytics for category trends.`}</p><Link to="/insights">Explore business insights <ArrowRight size={15} /></Link></div>
        </div>
        <p className="data-note"><i /> {data.metrics.revenue_definition} Inventory value is calculated from unit cost × on-hand stock. Figures use fictional demo records.</p>
      </>}
    </motion.div>
  )
}

function ShirtMini() { return <span className="mini-shirt">✦</span> }

type ProductDraft = Omit<Product, 'id' | 'stock_status'>
const blankProduct: ProductDraft = { sku: '', name: '', category: 'Shirts', size: 'M', colour: '', price: 0, cost: 0, quantity: 0, reorder_level: 8, supplier: '' }

function ProductForm({ initial, onSave, onCancel }: { initial: ProductDraft; onSave: (draft: ProductDraft) => Promise<void>; onCancel: () => void }) {
  const [draft, setDraft] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const change = (key: keyof ProductDraft, value: string) => setDraft((current) => ({ ...current, [key]: ['price', 'cost', 'quantity', 'reorder_level'].includes(key) ? Number(value) : value }))
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true); setError('')
    try { await onSave(draft) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to save product.') } finally { setSaving(false) }
  }
  return <form className="form-grid" onSubmit={submit}>
    {error && <div className="form-error full-width">{error}</div>}
    <label>Product name<input required minLength={2} maxLength={120} value={draft.name} onChange={(e) => change('name', e.target.value)} /></label>
    <label>SKU<input required pattern="[A-Za-z0-9-]+" value={draft.sku} onChange={(e) => change('sku', e.target.value.toUpperCase())} /></label>
    <label>Category<select value={draft.category} onChange={(e) => change('category', e.target.value)}>{CATEGORIES.slice(1).map((category) => <option key={category}>{category}</option>)}</select></label>
    <label>Size<input required value={draft.size} onChange={(e) => change('size', e.target.value)} /></label>
    <label>Colour<input required value={draft.colour} onChange={(e) => change('colour', e.target.value)} /></label>
    <label>Supplier<input required value={draft.supplier} onChange={(e) => change('supplier', e.target.value)} /></label>
    <label>Sale price ({getDisplayCurrency()})<input type="number" min="0.01" step="0.01" required value={draft.price || ''} onChange={(e) => change('price', e.target.value)} /></label>
    <label>Unit cost ({getDisplayCurrency()})<input type="number" min="0.01" step="0.01" required value={draft.cost || ''} onChange={(e) => change('cost', e.target.value)} /></label>
    <label>On-hand units<input type="number" min="0" step="1" required value={draft.quantity} onChange={(e) => change('quantity', e.target.value)} /></label>
    <label>Reorder point<input type="number" min="0" step="1" required value={draft.reorder_level} onChange={(e) => change('reorder_level', e.target.value)} /></label>
    <div className="modal-actions full-width"><button type="button" className="button button-secondary" onClick={onCancel}>Cancel</button><button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save product'}</button></div>
  </form>
}

export function InventoryPage() {
  const location = useLocation()
  const notify = useToast()
  const query = useMemo(() => new URLSearchParams(location.search), [location.search])
  const [search, setSearch] = useState(query.get('search') ?? '')
  const [category, setCategory] = useState('All categories')
  const [status, setStatus] = useState(query.get('status') ?? 'all')
  const [sortBy, setSortBy] = useState('name')
  const [sortDir, setSortDir] = useState('asc')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Product | null | 'new'>(null)
  const [adjusting, setAdjusting] = useState<Product | null>(null)
  const [movementProduct, setMovementProduct] = useState<Product | 'all' | null>(null)
  const [adjustment, setAdjustment] = useState({ quantity: 1, reason: 'Stock received' })
  const params = new URLSearchParams({ search, category, status, sort_by: sortBy, sort_dir: sortDir, page: String(page), page_size: '10' })
  useEffect(() => {
    setSearch(query.get('search') ?? '')
    setStatus(query.get('status') ?? 'all')
    setPage(1)
  }, [query])
  const { data, error, loading, reload } = useRemote(() => api.products(params), [search, category, status, sortBy, sortDir, page])
  const adjust = async (event: FormEvent) => {
    event.preventDefault()
    if (!adjusting) return
    try {
      await api.adjustStock(adjusting.id, adjustment.quantity, adjustment.reason)
      notify('Stock adjustment recorded.')
      setAdjusting(null); reload()
    } catch (reason) { notify(reason instanceof Error ? reason.message : 'Stock adjustment failed.', 'error') }
  }
  const save = async (draft: ProductDraft) => {
    await api.saveProduct(draft, typeof editing === 'object' && editing ? editing.id : undefined)
    notify(typeof editing === 'object' && editing ? 'Product details updated.' : 'Product added to inventory.')
    setEditing(null); reload()
  }
  const startSort = (field: string) => {
    setSortDir(sortBy === field && sortDir === 'asc' ? 'desc' : 'asc')
    setSortBy(field); setPage(1)
  }
  return <motion.div className="page-stack" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
    <PageHeading eyebrow="PRODUCT OPERATIONS" title="Inventory" description="Manage garment stock, product details and replenishment activity." actions={<><button className="button button-secondary" onClick={() => setMovementProduct('all')}><RefreshCw size={15} /> Movement history</button><button className="button button-primary" onClick={() => setEditing('new')}><Plus size={16} /> Add product</button></>} />
    <div className="inventory-summary"><div><span className="summary-icon"><Boxes size={18} /></span><span><b>{data?.total ?? '—'}</b><small>Products in view</small></span></div><div><span className="summary-icon summary-amber"><Filter size={18} /></span><span><b>{data?.items.filter((product) => product.stock_status !== 'in_stock').length ?? '—'}</b><small>Alerts on this page</small></span></div><div className="summary-help"><span className="online-dot" /> Low stock uses product reorder level and the configured demo threshold.</div></div>
    <Panel title="Product catalogue" subtitle="Search, filter and update your stock records">
      <div className="table-toolbar"><div className="table-search"><Search size={16} /><input placeholder="Search SKU, product or supplier…" aria-label="Search inventory" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} /></div><select className="select-control" aria-label="Filter by category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1) }}>{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select><select className="select-control" aria-label="Filter by stock status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}><option value="all">All stock status</option><option value="in_stock">In stock</option><option value="low_stock">Low stock</option><option value="out_of_stock">Out of stock</option></select></div>
      {error && <ErrorState error={error} retry={reload} />}
      {loading && !data ? <LoadingState /> : data && <><div className="table-scroll"><table className="data-table inventory-table"><thead><tr><th><button className="sort-button" onClick={() => startSort('name')}>Product <ChevronDown size={13} /></button></th><th><button className="sort-button" onClick={() => startSort('sku')}>SKU</button></th><th>Category / size</th><th>Colour</th><th><button className="sort-button" onClick={() => startSort('price')}>Price</button></th><th><button className="sort-button" onClick={() => startSort('quantity')}>On hand</button></th><th>Status</th><th>Supplier</th><th /></tr></thead><tbody>{data.items.map((product) => <tr key={product.id}><td className="product-cell"><span className="product-glyph"><ShirtMini /></span><span><b>{product.name}</b><small>Cost {formatMoney(product.cost)}</small></span></td><td className="mono">{product.sku}</td><td>{product.category}<small className="cell-sub">{product.size}</small></td><td>{product.colour}</td><td>{formatMoney(product.price)}</td><td><b>{product.quantity}</b><small className="cell-sub">reorder at {product.reorder_level}</small></td><td><StatusBadge status={product.stock_status} /></td><td>{product.supplier}</td><td><div className="row-actions"><button title="Adjust stock" aria-label={`Adjust stock for ${product.name}`} onClick={() => { setAdjustment({ quantity: 1, reason: 'Stock received' }); setAdjusting(product) }}><Plus size={15} /></button><button title="Edit product" aria-label={`Edit ${product.name}`} onClick={() => setEditing(product)}><span>✎</span></button><button title="View product movements" aria-label={`View movements for ${product.name}`} onClick={() => setMovementProduct(product)}><RefreshCw size={14} /></button></div></td></tr>)}</tbody></table></div>{data.items.length === 0 && <EmptyState title="No matching products" message="Change your filters or add a new product to this catalogue." />}<div className="table-pagination"><span>Showing {data.total ? (page - 1) * 10 + 1 : 0}–{Math.min(page * 10, data.total)} of {data.total} products</span><div><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><b>{page}</b><button disabled={page * 10 >= data.total} onClick={() => setPage(page + 1)}>Next</button></div></div></>}
    </Panel>
    {editing && <Modal title={editing === 'new' ? 'Add a product' : 'Edit product'} onClose={() => setEditing(null)}><ProductForm initial={editing === 'new' ? blankProduct : editing} onSave={save} onCancel={() => setEditing(null)} /></Modal>}
    {adjusting && <Modal title={`Adjust ${adjusting.sku}`} onClose={() => setAdjusting(null)}><form className="form-grid single-form" onSubmit={adjust}><p className="full-width modal-hint">Current balance: <b>{adjusting.quantity} units</b>. Stock cannot be adjusted below zero.</p><label>Quantity change<input autoFocus type="number" required value={adjustment.quantity} onChange={(e) => setAdjustment((v) => ({ ...v, quantity: Number(e.target.value) }))} /></label><label>Reason<select value={adjustment.reason} onChange={(e) => setAdjustment((v) => ({ ...v, reason: e.target.value }))}><option>Stock received</option><option>Stock count correction</option><option>Damaged stock write-off</option><option>Return received</option></select></label><div className="modal-actions full-width"><button type="button" className="button button-secondary" onClick={() => setAdjusting(null)}>Cancel</button><button className="button button-primary">Save adjustment</button></div></form></Modal>}
    {movementProduct && <MovementsModal product={movementProduct === 'all' ? null : movementProduct} onClose={() => setMovementProduct(null)} />}
  </motion.div>
}

function MovementsModal({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const { data, error, loading } = useRemote(() => api.movements(product?.id), [product?.id])
  return <Modal title={product ? `Stock movements · ${product.sku}` : 'Stock movement history'} onClose={onClose} wide><p className="modal-hint">Every adjustment is recorded with its reason and timestamp.</p>{error ? <div className="form-error">{error}</div> : loading ? <LoadingState rows={3} /> : data?.length ? <div className="movement-list">{data.map((movement: Movement) => <div className="movement-row" key={movement.id}><span className={`movement-sign ${movement.quantity_delta >= 0 ? 'is-plus' : 'is-minus'}`}>{movement.quantity_delta >= 0 ? '+' : ''}{movement.quantity_delta}</span><span><b>{movement.product_name}</b><small>{movement.sku} · {movement.reason}{movement.reference ? ` · ${movement.reference}` : ''}</small></span><time>{new Date(movement.created_at).toLocaleString()}</time></div>)}</div> : <EmptyState title="No movement history" message="Stock adjustments will be recorded here." />}</Modal>
}

export function SalesPage() {
  const [days, setDays] = useState(90)
  const [category, setCategory] = useState('All categories')
  const [granularity, setGranularity] = useState('daily')
  const { data, error, loading, reload } = useRemote(() => api.sales(days, category, granularity), [days, category, granularity])
  return <motion.div className="page-stack" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
    <PageHeading eyebrow="PERFORMANCE" title="Sales analytics" description="Understand what sells, when it sells and where to focus next." actions={<select className="select-control" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Sales date range"><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={180}>Last 6 months</option></select>} />
    <div className="filter-strip"><span><Filter size={15} /> Refine report</span><select className="select-control" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Sales category">{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select><div className="segmented-control"><button className={granularity === 'daily' ? 'selected' : ''} onClick={() => setGranularity('daily')}>Daily</button><button className={granularity === 'monthly' ? 'selected' : ''} onClick={() => setGranularity('monthly')}>Monthly</button></div><small>Completed orders only · {data?.period.start_date} — {data?.period.end_date}</small></div>
    {error && <ErrorState error={error} retry={reload} />}{loading && !data ? <LoadingState rows={5} /> : data && <>
      <div className="analytics-grid">
        <Panel title="Revenue trend" subtitle={`${granularity === 'daily' ? 'Daily' : 'Monthly'} completed sales`}>
          {data.trends.length ? <div className="chart-wrap tall-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data.trends} margin={{ top: 12, right: 16, left: -15, bottom: 0 }}><defs><linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8c75d5" stopOpacity={0.2} /><stop offset="100%" stopColor="#8c75d5" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#edf0f3" vertical={false} /><XAxis dataKey="period" tickFormatter={(value: string) => granularity === 'daily' ? value.slice(5) : value} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a95a5' }} minTickGap={24} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a95a5' }} tickFormatter={(value: number) => `${value}`} /><Tooltip content={<ChartTooltip />} /><Area type="monotone" dataKey="revenue" name={`Revenue (${getDisplayCurrency()})`} stroke="#8870d0" strokeWidth={2.4} fill="url(#salesFill)" /></AreaChart></ResponsiveContainer></div> : <EmptyState title="No revenue in range" message="Select a longer period or another category." />}
        </Panel>
        <Panel title="Units sold" subtitle="Completed units by period">
          {data.trends.length ? <div className="chart-wrap tall-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.trends} margin={{ top: 12, right: 8, left: -22, bottom: 0 }}><CartesianGrid stroke="#edf0f3" vertical={false} /><XAxis dataKey="period" tickFormatter={(value: string) => granularity === 'daily' ? value.slice(5) : value} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a95a5' }} minTickGap={24} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a95a5' }} /><Tooltip content={<ChartTooltip />} /><Bar dataKey="units" name="Units" fill="#14866d" radius={[4, 4, 0, 0]} maxBarSize={24} /></BarChart></ResponsiveContainer></div> : <EmptyState title="No units in range" message="Completed sales will appear here." />}
        </Panel>
      </div>
      <div className="analytics-grid lower-grid">
        <Panel title="Category performance" subtitle="Revenue and unit contribution">
          {data.categories.length ? <div className="category-performance">{data.categories.map((row, index) => { const max = data.categories[0]?.revenue || 1; return <div className="performance-row" key={row.category}><div><span className="performance-dot" style={{ background: COLORS[index % COLORS.length] }} /><b>{row.category}</b><span>{row.units} units</span><strong>{formatMoney(row.revenue)}</strong></div><div className="progress-track"><i style={{ width: `${Math.max(4, row.revenue / max * 100)}%`, background: COLORS[index % COLORS.length] }} /></div></div> })}</div> : <EmptyState title="No category sales" message="Try another date range." />}
        </Panel>
        <Panel title="Monthly revenue target" subtitle="Against configured demo target">
          <div className="target-card"><div className="target-icon"><Target size={19} /></div><div className="target-numbers"><span>Month-to-date</span><b>{formatMoney(data.target.current_month_revenue)}</b></div><div className="target-numbers target-right"><span>Demo target</span><b>{formatMoney(data.target.monthly_revenue_target)}</b></div></div><div className="progress-track target-track"><i style={{ width: `${Math.min(data.target.attainment_pct ?? 0, 100)}%` }} /></div><div className="target-foot"><span>{data.target.attainment_pct ?? 0}% attained</span><span>{data.target.type}</span></div>
        </Panel>
      </div>
      <div className="analytics-grid lower-grid">
        <ProductMovementList title="Best-moving products" description="Ranked by completed units sold" items={data.best_moving.map((item) => ({ name: item.name, sku: item.sku, detail: `${item.category} · ${item.units} units`, value: formatMoney(item.revenue) }))} />
        <ProductMovementList title="Slow-moving products" description="No completed sales in the last 30 days" items={data.slow_moving.map((item) => ({ name: item.name, sku: item.sku, detail: item.last_sold ? `Last sale ${item.last_sold}` : 'No sales recorded in selected range', value: item.days_without_sale === null ? 'No sales' : `${item.days_without_sale}d idle` }))} emptyMessage="Products with no sales in the review window will appear here." />
      </div>
      <p className="data-note"><i /> Sales count completed orders only. Profit shown in performance reports is an estimate based on current product cost, not historical cost accounting.</p>
    </>}
  </motion.div>
}

function ProductMovementList({ title, description, items, emptyMessage }: { title: string; description: string; items: { name: string; sku: string; detail: string; value: string }[]; emptyMessage?: string }) {
  return <Panel title={title} subtitle={description}>{items.length ? <div className="movement-products">{items.slice(0, 6).map((item) => <div className="movement-product" key={item.sku}><span className="product-glyph"><ShirtMini /></span><span><b>{item.name}</b><small>{item.sku} · {item.detail}</small></span><strong>{item.value}</strong></div>)}</div> : <EmptyState title="Nothing to highlight" message={emptyMessage ?? 'Sales activity will populate this list.'} />}</Panel>
}

export function OrdersPage() {
  const [status, setStatus] = useState('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Order | null>(null)
  const notify = useToast()
  const params = new URLSearchParams({ status, search, page: String(page), page_size: '12' })
  const { data, error, loading, reload } = useRemote(() => api.orders(params), [status, search, page])
  const updateStatus = async (order: Order, next: Order['status']) => {
    try { await api.updateOrder(order.id, next); notify(`Order ${order.order_number} marked ${next}.`); setSelected(null); reload() } catch (reason) { notify(reason instanceof Error ? reason.message : 'Order update failed.', 'error') }
  }
  return <motion.div className="page-stack" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
    <PageHeading eyebrow="FULFILMENT" title="Orders" description="Review order details and keep fulfilment status up to date." actions={<span className="orders-meta"><ShoppingBag size={15} /> Fictional demo orders</span>} />
    <Panel title="Order activity" subtitle={`${data?.total ?? '—'} orders matching your filters`}>
      <div className="table-toolbar"><div className="table-search"><Search size={16} /><input placeholder="Search order or customer…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} aria-label="Search orders" /></div><select className="select-control" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} aria-label="Filter order status"><option value="all">All statuses</option><option value="completed">Completed</option><option value="processing">Processing</option><option value="cancelled">Cancelled</option></select></div>
      {error && <ErrorState error={error} retry={reload} />}{loading && !data ? <LoadingState /> : data && <><div className="table-scroll"><table className="data-table orders-table"><thead><tr><th>Order number</th><th>Order date</th><th>Customer</th><th>Items</th><th>Status</th><th className="align-right">Total</th><th /></tr></thead><tbody>{data.items.map((order) => <tr key={order.id} onClick={() => setSelected(order)} className="clickable-row"><td className="cell-strong">{order.order_number}</td><td>{order.order_date}</td><td>{order.customer}</td><td>{order.items.length} products · {order.items.reduce((sum, item) => sum + item.quantity, 0)} units</td><td><StatusBadge status={order.status} /></td><td className="align-right cell-strong">{formatMoney(order.total)}</td><td><button className="text-link" onClick={(event) => { event.stopPropagation(); setSelected(order) }}>Details <ArrowRight size={13} /></button></td></tr>)}</tbody></table></div>{data.items.length === 0 && <EmptyState title="No orders found" message="Try a different search or status filter." />}<div className="table-pagination"><span>Showing {data.total ? (page - 1) * 12 + 1 : 0}–{Math.min(page * 12, data.total)} of {data.total}</span><div><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><b>{page}</b><button disabled={page * 12 >= data.total} onClick={() => setPage(page + 1)}>Next</button></div></div></>}
    </Panel>
    {selected && <Modal title={`Order ${selected.order_number}`} onClose={() => setSelected(null)}><div className="order-detail"><div className="order-detail-meta"><span><small>Order date</small><b>{selected.order_date}</b></span><span><small>Customer</small><b>{selected.customer}</b></span><span><small>Status</small><StatusBadge status={selected.status} /></span></div><h3>Items ordered</h3>{selected.items.map((item) => <div className="order-item" key={`${item.product_id}-${item.sku}`}><span><b>{item.name}</b><small>{item.sku} · {item.quantity} × {formatMoney(item.unit_price)}</small></span><strong>{formatMoney(item.quantity * item.unit_price)}</strong></div>)}<div className="order-total"><span>Order total</span><b>{formatMoney(selected.total)}</b></div><p className="modal-hint">Completing an order deducts item quantities from stock. Reversing a completed status restores those quantities.</p><div className="modal-actions"><button className="button button-secondary" onClick={() => setSelected(null)}>Close</button>{selected.status !== 'completed' && <button className="button button-primary" onClick={() => updateStatus(selected, 'completed')}>Mark completed</button>}{selected.status !== 'cancelled' && <button className="button button-danger" onClick={() => updateStatus(selected, 'cancelled')}>Cancel order</button>}</div></div></Modal>}
  </motion.div>
}

export function ReportsPage() {
  const [report, setReport] = useState('sales')
  const [format, setFormat] = useState('xlsx')
  const [category, setCategory] = useState('All categories')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [generating, setGenerating] = useState(false)
  const [history, setHistory] = useState<{ name: string; format: string; created: string }[]>([])
  const notify = useToast()
  const reports = [
    { id: 'sales', title: 'Sales detail', text: 'Completed order lines, category, units and revenue.', icon: CircleDollarSign },
    { id: 'inventory', title: 'Inventory valuation', text: 'Product balances, stock status and stock value at cost.', icon: Boxes },
    { id: 'low-stock', title: 'Low-stock watchlist', text: 'Products at or below their reorder threshold.', icon: ArrowDownRight },
    { id: 'performance', title: 'Product performance', text: 'Units, revenue and estimated gross profit by product.', icon: BarChart3 },
  ]
  const generate = async () => {
    if (startDate && endDate && startDate > endDate) { notify('Start date must be on or before end date.', 'error'); return }
    setGenerating(true)
    try {
      const response = await fetch(`/api/reports/${report}?format=${format}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ start_date: startDate || null, end_date: endDate || null, category: category === 'All categories' ? null : category }) })
      if (!response.ok) { const result = await response.json(); throw new Error(result.detail ?? 'Report generation failed.') }
      const blob = await response.blob()
      const content = response.headers.get('Content-Disposition') ?? ''
      const filename = content.match(/filename="([^"]+)"/)?.[1] ?? `garmentiq-${report}.${format}`
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click(); URL.revokeObjectURL(url)
      setHistory((items) => [{ name: filename, format: format.toUpperCase(), created: new Date().toLocaleString() }, ...items].slice(0, 5))
      notify(`${filename} is ready to download.`)
    } catch (reason) { notify(reason instanceof Error ? reason.message : 'Report generation failed.', 'error') } finally { setGenerating(false) }
  }
  return <motion.div className="page-stack" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
    <PageHeading eyebrow="REPORTING & AUTOMATION" title="Reports" description="Create useful exports from the same data used by GarmentIQ analytics." actions={<span className="manual-pill"><CalendarDays size={15} /> Manual / on-demand</span>} />
    <div className="report-layout"><div className="report-main"><Panel title="Choose a report" subtitle="Exports include fictional demo data only"><div className="report-choices">{reports.map(({ id, title, text, icon: Icon }) => <button key={id} className={`report-choice ${report === id ? 'selected' : ''}`} onClick={() => setReport(id)}><span className="report-choice-icon"><Icon size={18} /></span><span><b>{title}</b><small>{text}</small></span><span className="radio-dot" /></button>)}</div></Panel>
      <Panel title="Report filters" subtitle="Choose the scope and file format"><div className="report-filter-grid"><label>Start date<input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></label><label>End date<input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} /></label><label>Category<select value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select></label><label>File format<select value={format} onChange={(e) => setFormat(e.target.value)}><option value="xlsx">Excel workbook (.xlsx)</option><option value="csv">Comma-separated (.csv)</option></select></label></div><div className="report-actions"><span><FileSpreadsheet size={16} /> Generated from live demo database</span><button className="button button-primary" onClick={generate} disabled={generating}><Download size={15} />{generating ? 'Preparing…' : 'Generate report'}</button></div></Panel>
      <div className="report-notice"><Sparkles size={18} /><div><b>Built for actionable reporting</b><p>Sales exports include completed orders only. Product gross profit is an estimate using current unit cost; historical cost changes are not tracked.</p></div></div>
      </div><aside className="report-side"><Panel title="Recent downloads" subtitle="History for this browser session">{history.length ? <div className="download-history">{history.map((item, index) => <div key={`${item.name}-${index}`}><span className="history-icon"><FileSpreadsheet size={16} /></span><span><b>{item.name}</b><small>{item.format} · {item.created}</small></span></div>)}</div> : <EmptyState title="Nothing generated yet" message="Your recent exports will be listed here." />}</Panel><Panel title="Automation status"><div className="automation-status"><span className="automation-icon"><CalendarDays size={18} /></span><b>On-demand reports</b><p>Scheduled report delivery is not enabled in this demo. Reports are generated when you request them.</p><span className="status-badge status-processing">Manual mode</span></div></Panel></aside></div>
  </motion.div>
}

export function InsightsPage() {
  const { data, error, loading, reload } = useRemote(() => api.insights(), [])
  const iconFor = (type: string) => type.includes('stock') ? Boxes : type === 'sales_change' ? TrendingUp : Lightbulb
  return <motion.div className="page-stack" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
    <PageHeading eyebrow="DECISIONS, NOT JUST DATA" title="Smart insights" description="Transparent rules highlight signals in your inventory and completed-order activity." actions={<span className="insight-period"><span className="online-dot" /> Refreshes from live demo data</span>} />
    <div className="insight-explainer"><div className="explainer-mark"><Sparkles size={19} /></div><div><b>How to read these recommendations</b><p>Metrics and time periods are calculated from demo records. Suggested next steps are recommendations—not forecasts or purchase orders.</p></div><span>RULE-BASED</span></div>
    {error && <ErrorState error={error} retry={reload} />}{loading && !data ? <LoadingState rows={4} /> : data && data.items.length ? <div className="insight-grid">{data.items.map((item: Insight, index) => { const Icon = iconFor(item.type); return <motion.article className="insight-card" key={`${item.type}-${item.title}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.035, 0.3) }}><div className={`insight-card-top ${item.type}`}><span className="insight-icon"><Icon size={18} /></span><span>{item.type.replace(/_/g, ' ')}</span><span className="insight-count">{String(index + 1).padStart(2, '0')}</span></div><h3>{item.title}</h3><div className="insight-metric">{item.metric}</div><div className="insight-period-label"><CalendarDays size={13} />{item.period}</div><p>{item.reason}</p><div className="recommendation"><b>Recommended next step</b><span>{item.recommendation}</span></div><small className="fact-label"><Check size={12} /> {item.kind}</small></motion.article> })}</div> : <EmptyState title="No recommendations right now" message="As the demo records change, inventory and sales signals will appear here." />}
    <div className="assistant-cta"><div className="cta-orb"><MessageCircle size={20} /></div><div><b>Want to explore the numbers?</b><p>Ask a question grounded in your current inventory and sales records.</p></div><Link className="button button-primary" to="/assistant">Ask GarmentIQ <ArrowRight size={15} /></Link></div>
  </motion.div>
}

type ChatMessage = { role: 'assistant' | 'user'; text: string; answer?: ChatAnswer }
const SUGGESTIONS = ['Which products need restocking?', 'What were the top-selling products this month?', 'Which categories are performing best?', 'Which products have the highest inventory value?', 'Which items are slow-moving?', "Summarise this month's performance."]

export function AssistantPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([{ role: 'assistant', text: 'Hello, Nafeeza. I can help you explore the demo business data. Ask about restocking, top-selling products, sales categories, inventory value, slow-moving products or this month’s performance.' }])
  const [question, setQuestion] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const send = async (value: string) => {
    const text = value.trim()
    if (!text || sending) return
    setQuestion(''); setError(''); setMessages((items) => [...items, { role: 'user', text }]); setSending(true)
    try {
      const answer = await api.chat(text)
      setMessages((items) => [...items, { role: 'assistant', text: answer.answer, answer }])
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The assistant could not answer right now.') } finally { setSending(false) }
  }
  return <motion.div className="page-stack assistant-page" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
    <PageHeading eyebrow="GARMENTIQ ASSISTANT" title="Ask your business data" description="A grounded assistant for quick operational questions." actions={<span className="assistant-mode"><span className="online-dot" /> Demo assistant active</span>} />
    <div className="assistant-layout"><section className="assistant-card"><div className="chat-header"><div className="assistant-avatar"><Sparkles size={19} /></div><div><b>GarmentIQ assistant</b><small><span className="online-dot" /> Connected to demo database</small></div><span className="mode-pill">DEMO MODE</span></div><div className="chat-messages" aria-live="polite">{messages.map((message, index) => <div className={`chat-message ${message.role}`} key={`${message.role}-${index}`}><span className="chat-avatar">{message.role === 'assistant' ? <Sparkles size={15} /> : 'AM'}</span><div className="chat-bubble"><p>{message.text}</p>{message.answer && <div className="answer-citations"><span><CalendarDays size={12} /> {message.answer.period}</span>{message.answer.sources.length > 0 && <span><Check size={12} /> {message.answer.sources.length} supporting record group{message.answer.sources.length > 1 ? 's' : ''}</span>}<small>Answered in {message.answer.mode} · no code or SQL executed</small></div>}</div></div>)}{sending && <div className="chat-message assistant"><span className="chat-avatar"><Sparkles size={15} /></span><div className="chat-bubble typing"><i /><i /><i /><span>Checking your data…</span></div></div>}</div>{error && <div className="chat-error">{error}</div>}<form className="chat-input-row" onSubmit={(event) => { event.preventDefault(); void send(question) }}><input aria-label="Ask GarmentIQ" placeholder="Ask a question about your business…" value={question} onChange={(e) => setQuestion(e.target.value)} /><button className="send-button" disabled={!question.trim() || sending} aria-label="Send question"><Send size={17} /></button></form><div className="chat-disclaimer">Answers use database-backed demo records. Business recommendations are not forecasts.</div></section>
      <aside className="assistant-sidebar"><div><div className="suggestion-kicker">TRY ASKING</div><h3>Start with a question</h3><p>Choose a prompt or ask in your own words.</p>{SUGGESTIONS.map((suggestion) => <button key={suggestion} className="suggestion-button" onClick={() => void send(suggestion)} disabled={sending}>{suggestion}<ArrowRight size={14} /></button>)}</div><div className="assistant-data-card"><div><Boxes size={17} /><b>Data behind answers</b></div><p>Inventory balances, completed orders and product catalogue. Cancelled and processing orders are excluded from revenue.</p><Link to="/reports">Explore reports <ArrowRight size={13} /></Link></div></aside></div>
  </motion.div>
}

export function SettingsPage() {
  const { data, error, loading, reload } = useRemote(() => api.settings(), [])
  const [company, setCompany] = useState('')
  const [currency, setCurrency] = useState('KWD')
  const [frequency, setFrequency] = useState('Manual / on-demand')
  const [theme, setTheme] = useState('light')
  const [currencyOpen, setCurrencyOpen] = useState(false)
  const [currencySearch, setCurrencySearch] = useState('')
  const [saving, setSaving] = useState(false)
  const notify = useToast()
  useEffect(() => { if (data) { setCompany(data.company_name ?? 'Northstar Garments'); setCurrency(data.currency ?? 'KWD'); setFrequency(data.reporting_frequency ?? 'Manual / on-demand'); setTheme(data.theme ?? 'light') } }, [data])
  const save = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true)
    try { await api.saveSettings({ company_name: company, currency, reporting_frequency: frequency, theme }); window.localStorage.setItem('garmentiq-currency', currency); window.localStorage.setItem('garmentiq-theme', theme); window.dispatchEvent(new CustomEvent('garmentiq:settings-updated', { detail: { companyName: company, currency, theme } })); notify('Workspace preferences saved.'); reload() }
    catch (reason) { notify(reason instanceof Error ? reason.message : 'Settings could not be saved.', 'error') }
    finally { setSaving(false) }
  }
  const reset = async () => {
    if (!window.confirm('Reset all products, stock movements, orders and settings to the original fictional demo data? This cannot be undone.')) return
    try { const result = await api.reset(); window.localStorage.setItem('garmentiq-currency', 'KWD'); window.localStorage.setItem('garmentiq-theme', 'light'); window.dispatchEvent(new CustomEvent('garmentiq:settings-updated', { detail: { companyName: 'Northstar Garments', currency: 'KWD', theme: 'light' } })); notify(result.message); reload() } catch (reason) { notify(reason instanceof Error ? reason.message : 'Data reset failed.', 'error') }
  }
  const currencies = [
    { code: 'KWD', name: 'Kuwaiti Dinar', symbol: 'د.ك' },
    { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
    { code: 'USD', name: 'US Dollar', symbol: '$' },
    { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ' },
    { code: 'EUR', name: 'Euro', symbol: '€' },
    { code: 'GBP', name: 'British Pound', symbol: '£' },
    { code: 'SAR', name: 'Saudi Riyal', symbol: 'ر.س' },
  ]
  const selectedCurrency = currencies.find((item) => item.code === currency) ?? currencies[0]
  const matchingCurrencies = currencies.filter((item) => `${item.code} ${item.name} ${item.symbol}`.toLowerCase().includes(currencySearch.trim().toLowerCase()))
  return <motion.div className="page-stack" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
    <PageHeading eyebrow="WORKSPACE CONFIGURATION" title="Settings" description="Configure the local demo workspace and reporting preferences." />
    {error && <ErrorState error={error} retry={reload} />}{loading && !data ? <LoadingState rows={3} /> : data && <>
      <div className="settings-layout"><Panel title="Business preferences" subtitle="Company profile and regional settings"><form className="settings-form" onSubmit={save}><label>Company name<input required value={company} onChange={(e) => setCompany(e.target.value)} /></label><label>Workspace type<input value="Fictional garments retailer · Kuwait" readOnly /></label><label className="currency-field">Display currency<div className="currency-picker"><button type="button" className="currency-trigger" aria-haspopup="listbox" aria-expanded={currencyOpen} onClick={() => { setCurrencyOpen(!currencyOpen); setCurrencySearch('') }}><span><b>{selectedCurrency.code}</b><span>{selectedCurrency.name}</span></span><strong>{selectedCurrency.symbol}</strong><ChevronDown size={15} /></button>{currencyOpen && <div className="currency-options" role="listbox" aria-label="Select display currency"><input autoFocus aria-label="Search currencies" placeholder="Search code, name, or symbol…" value={currencySearch} onChange={(event) => setCurrencySearch(event.target.value)} />{matchingCurrencies.length ? matchingCurrencies.map((item) => <button type="button" role="option" aria-selected={item.code === currency} key={item.code} onClick={() => { setCurrency(item.code); setCurrencyOpen(false); setCurrencySearch('') }}><b>{item.code}</b><span>{item.name}</span><strong>{item.symbol}</strong></button>) : <p>No matching currencies.</p>}</div>}</div><small>Display preference only; no exchange-rate conversion is performed. Seed amounts retain their original numeric values.</small></label><label>Theme preference<select value={theme} onChange={(e) => setTheme(e.target.value)}><option value="light">Light</option><option value="dark">Dark</option><option value="system">Use system setting</option></select><small>Applies across all pages and is saved with workspace settings.</small></label><label>Report delivery<select value={frequency} onChange={(e) => setFrequency(e.target.value)}><option>Manual / on-demand</option></select><small>Scheduling is not enabled. Reports run only when manually requested.</small></label><div className="settings-actions"><button className="button button-secondary" type="button" onClick={() => { setCurrency('KWD'); setTheme('light'); setCompany('Northstar Garments'); setFrequency('Manual / on-demand') }}>Reset to default</button><button className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button></div></form></Panel><div className="settings-aside"><div className="settings-info"><span className="settings-info-icon"><Sparkles size={19} /></span><h3>Local demo workspace</h3><p>This portfolio app uses fictional sample orders, products and suppliers. No company or customer data is connected.</p><div><span>API</span><b>Local FastAPI service</b></div><div><span>Storage</span><b>SQLite demo database</b></div><div><span>AI assistant</span><b>Deterministic fallback enabled</b></div></div><div className="danger-zone"><div><b>Reset demo data</b><p>Restore the original fictional product catalogue, order history and preferences.</p></div><button className="button button-danger" onClick={reset}><RefreshCw size={14} /> Reset data</button></div></div></div>
    </>}
  </motion.div>
}
