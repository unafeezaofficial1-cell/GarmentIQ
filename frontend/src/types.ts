export type Product = {
  id: number
  sku: string
  name: string
  category: string
  size: string
  colour: string
  price: number
  cost: number
  quantity: number
  reorder_level: number
  supplier: string
  stock_status: 'in_stock' | 'low_stock' | 'out_of_stock'
}

export type DashboardData = {
  period: { start_date: string; end_date: string; previous_start_date: string; previous_end_date: string }
  metrics: {
    revenue: number
    orders: number
    units_sold: number
    inventory_value: number
    low_stock_count: number
    revenue_change_pct: number | null
    orders_change_pct: number | null
    revenue_definition: string
  }
  daily: { date: string; revenue: number; units: number }[]
  order_activity: { date: string; completed: number; processing: number; cancelled: number }[]
  inventory_health: { in_stock: number; low_stock: number; out_of_stock: number }
  categories: { category: string; revenue: number; units: number }[]
  top_products: { product_id: number; name: string; sku: string; units: number; revenue: number }[]
  recent_orders: { id: number; order_number: string; order_date: string; customer: string; status: string; total: number }[]
  inventory_alerts: Product[]
}

export type PageResult<T> = { items: T[]; total: number; page: number; page_size: number }
export type Order = {
  id: number
  order_number: string
  order_date: string
  customer: string
  status: 'completed' | 'processing' | 'cancelled'
  total: number
  items: { product_id: number; sku: string; name: string; quantity: number; unit_price: number }[]
}

export type Insight = {
  type: string
  title: string
  metric: string
  period: string
  reason: string
  recommendation: string
  kind: string
}

export type SalesData = {
  period: { start_date: string; end_date: string; granularity: string }
  trends: { period: string; revenue: number; units: number }[]
  categories: { category: string; revenue: number; units: number }[]
  best_moving: { sku: string; name: string; category: string; units: number; revenue: number; last_sold: string }[]
  slow_moving: { sku: string; name: string; category: string; units: number; last_sold: string | null; days_without_sale: number | null }[]
  target: { monthly_revenue_target: number; current_month_revenue: number; attainment_pct: number; type: string }
}
