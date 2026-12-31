import type {
  AppSettings,
  Customer,
  DatabaseSnapshot,
  Expense,
  ExpenseCategory,
  PaymentMethod,
  Product,
  ProductCategory,
  ProductUnit,
  Sale,
  SaleItem,
  SaleStatus,
  StockMovement,
  StockMovementType,
} from '../types/domain.ts'
import { createDefaultSettings } from './seedData.ts'
import { supabase } from './supabase.ts'

interface ProductRow {
  id: string
  sku: string
  name: string
  category: string
  unit: string
  cost_price: number | string
  sale_price: number | string
  stock: number | string
  min_stock: number | string
  supplier: string
  photo: string | null
  expiry_date: string | null
  notes: string | null
  active: boolean
  created_at: string
  updated_at: string
}

interface CustomerRow {
  id: string
  name: string
  phone: string
  email: string | null
  document: string | null
  address: string | null
  pet_info: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

interface SaleRow {
  id: string
  code: number
  customer_id: string | null
  customer_name: string
  subtotal: number | string
  discount: number | string
  total: number | string
  estimated_profit: number | string
  payment_method: string
  paid: boolean
  paid_at: string | null
  status: string
  seller_name: string | null
  notes: string | null
  sold_at: string
  created_at: string
  updated_at: string
}

interface SaleItemRow {
  sale_id: string
  product_id: string | null
  product_name: string
  unit: string
  quantity: number | string
  unit_price: number | string
  unit_cost: number | string
  subtotal: number | string
}

interface MovementRow {
  id: string
  product_id: string | null
  product_name: string
  type: string
  quantity: number | string
  previous_stock: number | string
  new_stock: number | string
  reason: string
  sale_id: string | null
  created_at: string
}

interface ExpenseRow {
  id: string
  description: string
  category: string
  supplier: string | null
  amount: number | string
  due_date: string
  paid: boolean
  notes: string | null
  created_at: string
  updated_at: string
}

interface SettingsRow {
  id: number
  store_name: string
  store_phone: string
  store_city: string
  low_stock_alert_enabled: boolean
  staff_names: string[] | null
  owner_auth_enabled: boolean | null
  owner_password_hash: string | null
  owner_password_salt: string | null
  last_backup_at: string | null
  updated_at: string
}

function requireClient() {
  if (!supabase) {
    throw new Error(
      'Supabase não configurado. Preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env.'
    )
  }
  return supabase
}

function toNum(value: number | string | null | undefined): number {
  const parsed = Number(value ?? 0)
  return Number.isFinite(parsed) ? parsed : 0
}

function formatSupabaseError(context: string, message: string): Error {
  return new Error(`Falha ao ${context} no Supabase: ${message}`)
}

export async function pushSnapshotToSupabase(snapshot: DatabaseSnapshot): Promise<void> {
  const client = requireClient()

  const validProductIds = new Set(snapshot.products.map((p) => p.id))
  const validCustomerIds = new Set(snapshot.customers.map((c) => c.id))
  const validSaleIds = new Set(snapshot.sales.map((s) => s.id))

  if (snapshot.products.length > 0) {
    const productRows: ProductRow[] = snapshot.products.map((p) => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      category: p.category,
      unit: p.unit,
      cost_price: p.costPrice,
      sale_price: p.salePrice,
      stock: p.stock,
      min_stock: p.minStock,
      supplier: p.supplier,
      photo: p.photo ?? null,
      expiry_date: p.expiryDate ?? null,
      notes: p.notes ?? null,
      active: p.active,
      created_at: p.createdAt,
      updated_at: p.updatedAt,
    }))
    const { error } = await client.from('products').upsert(productRows, { onConflict: 'id' })
    if (error) throw formatSupabaseError('enviar produtos', error.message)
  }

  if (snapshot.customers.length > 0) {
    const customerRows: CustomerRow[] = snapshot.customers.map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      email: c.email ?? null,
      document: c.document ?? null,
      address: c.address ?? null,
      pet_info: c.petInfo ?? null,
      notes: c.notes ?? null,
      created_at: c.createdAt,
      updated_at: c.updatedAt,
    }))
    const { error } = await client.from('customers').upsert(customerRows, { onConflict: 'id' })
    if (error) throw formatSupabaseError('enviar clientes', error.message)
  }

  if (snapshot.sales.length > 0) {
    const saleRows: SaleRow[] = snapshot.sales.map((s) => ({
      id: s.id,
      code: s.code,
      customer_id:
        s.customerId && validCustomerIds.has(s.customerId) ? s.customerId : null,
      customer_name: s.customerName,
      subtotal: s.subtotal,
      discount: s.discount,
      total: s.total,
      estimated_profit: s.estimatedProfit,
      payment_method: s.paymentMethod,
      paid: s.paid,
      paid_at: s.paidAt ?? null,
      status: s.status,
      seller_name: s.sellerName ?? null,
      notes: s.notes ?? null,
      sold_at: s.soldAt,
      created_at: s.createdAt,
      updated_at: s.updatedAt,
    }))
    const { error: salesError } = await client.from('sales').upsert(saleRows, { onConflict: 'id' })
    if (salesError) throw formatSupabaseError('enviar vendas', salesError.message)

    const saleIds = snapshot.sales.map((s) => s.id)
    const { error: delError } = await client.from('sale_items').delete().in('sale_id', saleIds)
    if (delError) throw formatSupabaseError('atualizar itens das vendas', delError.message)

    const itemRows: SaleItemRow[] = snapshot.sales.flatMap((s) =>
      s.items.map((item) => ({
        sale_id: s.id,
        product_id:
          item.productId && validProductIds.has(item.productId) ? item.productId : null,
        product_name: item.productName,
        unit: item.unit,
        quantity: item.quantity,
        unit_price: item.unitPrice,
        unit_cost: item.unitCost,
        subtotal: item.subtotal,
      }))
    )
    if (itemRows.length > 0) {
      const { error: itemsError } = await client.from('sale_items').insert(itemRows)
      if (itemsError) throw formatSupabaseError('enviar itens das vendas', itemsError.message)
    }
  }

  if (snapshot.movements.length > 0) {
    const movementRows: MovementRow[] = snapshot.movements.map((m) => ({
      id: m.id,
      product_id: m.productId && validProductIds.has(m.productId) ? m.productId : null,
      product_name: m.productName,
      type: m.type,
      quantity: m.quantity,
      previous_stock: m.previousStock,
      new_stock: m.newStock,
      reason: m.reason,
      sale_id: m.saleId && validSaleIds.has(m.saleId) ? m.saleId : null,
      created_at: m.createdAt,
    }))
    const { error } = await client
      .from('stock_movements')
      .upsert(movementRows, { onConflict: 'id' })
    if (error) throw formatSupabaseError('enviar movimentações', error.message)
  }

  if (snapshot.expenses.length > 0) {
    const expenseRows: ExpenseRow[] = snapshot.expenses.map((e) => ({
      id: e.id,
      description: e.description,
      category: e.category,
      supplier: e.supplier ?? null,
      amount: e.amount,
      due_date: e.dueDate,
      paid: e.paid,
      notes: e.notes ?? null,
      created_at: e.createdAt,
      updated_at: e.updatedAt,
    }))
    const { error } = await client.from('expenses').upsert(expenseRows, { onConflict: 'id' })
    if (error) throw formatSupabaseError('enviar despesas', error.message)
  }

  const settingsRow: SettingsRow = {
    id: 1,
    store_name: snapshot.settings.storeName,
    store_phone: snapshot.settings.storePhone,
    store_city: snapshot.settings.storeCity,
    low_stock_alert_enabled: snapshot.settings.lowStockAlertEnabled,
    staff_names: snapshot.settings.staffNames,
    owner_auth_enabled: snapshot.settings.ownerAuthEnabled,
    owner_password_hash: snapshot.settings.ownerPasswordHash ?? null,
    owner_password_salt: snapshot.settings.ownerPasswordSalt ?? null,
    last_backup_at: snapshot.settings.lastBackupAt ?? null,
    updated_at: snapshot.settings.updatedAt,
  }
  const { error: settingsError } = await client
    .from('app_settings')
    .upsert(settingsRow, { onConflict: 'id' })
  if (settingsError) throw formatSupabaseError('enviar configurações', settingsError.message)
}

export async function pullSnapshotFromSupabase(): Promise<DatabaseSnapshot> {
  const client = requireClient()

  const [
    productsRes,
    customersRes,
    salesRes,
    saleItemsRes,
    movementsRes,
    expensesRes,
    settingsRes,
  ] = await Promise.all([
    client.from('products').select('*').order('name', { ascending: true }),
    client.from('customers').select('*').order('name', { ascending: true }),
    client.from('sales').select('*').order('sold_at', { ascending: false }),
    client.from('sale_items').select('*'),
    client.from('stock_movements').select('*').order('created_at', { ascending: false }),
    client.from('expenses').select('*').order('due_date', { ascending: false }),
    client.from('app_settings').select('*').eq('id', 1).maybeSingle(),
  ])

  if (productsRes.error) throw formatSupabaseError('carregar produtos', productsRes.error.message)
  if (customersRes.error)
    throw formatSupabaseError('carregar clientes', customersRes.error.message)
  if (salesRes.error) throw formatSupabaseError('carregar vendas', salesRes.error.message)
  if (saleItemsRes.error)
    throw formatSupabaseError('carregar itens das vendas', saleItemsRes.error.message)
  if (movementsRes.error)
    throw formatSupabaseError('carregar movimentações', movementsRes.error.message)
  if (expensesRes.error) throw formatSupabaseError('carregar despesas', expensesRes.error.message)
  if (settingsRes.error)
    throw formatSupabaseError('carregar configurações', settingsRes.error.message)

  const products: Product[] = ((productsRes.data ?? []) as ProductRow[]).map((row) => ({
    id: row.id,
    sku: row.sku,
    name: row.name,
    category: row.category as ProductCategory,
    unit: row.unit as ProductUnit,
    costPrice: toNum(row.cost_price),
    salePrice: toNum(row.sale_price),
    stock: toNum(row.stock),
    minStock: toNum(row.min_stock),
    supplier: row.supplier,
    photo: row.photo ?? undefined,
    expiryDate: row.expiry_date ?? undefined,
    notes: row.notes ?? undefined,
    active: row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))

  const customers: Customer[] = ((customersRes.data ?? []) as CustomerRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email ?? undefined,
    document: row.document ?? undefined,
    address: row.address ?? undefined,
    petInfo: row.pet_info ?? undefined,
    notes: row.notes ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))

  const itemsBySale = new Map<string, SaleItem[]>()
  for (const row of (saleItemsRes.data ?? []) as SaleItemRow[]) {
    const list = itemsBySale.get(row.sale_id) ?? []
    list.push({
      productId: row.product_id ?? '',
      productName: row.product_name,
      unit: row.unit as ProductUnit,
      quantity: toNum(row.quantity),
      unitPrice: toNum(row.unit_price),
      unitCost: toNum(row.unit_cost),
      subtotal: toNum(row.subtotal),
    })
    itemsBySale.set(row.sale_id, list)
  }

  const sales: Sale[] = ((salesRes.data ?? []) as SaleRow[]).map((row) => ({
    id: row.id,
    code: row.code,
    customerId: row.customer_id ?? undefined,
    customerName: row.customer_name,
    items: itemsBySale.get(row.id) ?? [],
    subtotal: toNum(row.subtotal),
    discount: toNum(row.discount),
    total: toNum(row.total),
    estimatedProfit: toNum(row.estimated_profit),
    paymentMethod: row.payment_method as PaymentMethod,
    paid: row.paid,
    paidAt: row.paid_at ?? undefined,
    status: row.status as SaleStatus,
    sellerName: row.seller_name ?? undefined,
    notes: row.notes ?? undefined,
    soldAt: row.sold_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))

  const movements: StockMovement[] = ((movementsRes.data ?? []) as MovementRow[]).map((row) => ({
    id: row.id,
    productId: row.product_id ?? '',
    productName: row.product_name,
    type: row.type as StockMovementType,
    quantity: toNum(row.quantity),
    previousStock: toNum(row.previous_stock),
    newStock: toNum(row.new_stock),
    reason: row.reason,
    saleId: row.sale_id ?? undefined,
    createdAt: row.created_at,
  }))

  const expenses: Expense[] = ((expensesRes.data ?? []) as ExpenseRow[]).map((row) => ({
    id: row.id,
    description: row.description,
    category: row.category as ExpenseCategory,
    supplier: row.supplier ?? undefined,
    amount: toNum(row.amount),
    dueDate: row.due_date,
    paid: row.paid,
    notes: row.notes ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))

  const defaults = createDefaultSettings()
  const settingsRow = settingsRes.data as SettingsRow | null
  const settings: AppSettings = settingsRow
    ? {
        storeName: settingsRow.store_name,
        storePhone: settingsRow.store_phone,
        storeCity: settingsRow.store_city,
        lowStockAlertEnabled: settingsRow.low_stock_alert_enabled,
        staffNames:
          Array.isArray(settingsRow.staff_names) && settingsRow.staff_names.length > 0
            ? settingsRow.staff_names
            : defaults.staffNames,
        ownerAuthEnabled: Boolean(settingsRow.owner_auth_enabled),
        ownerPasswordHash: settingsRow.owner_password_hash ?? undefined,
        ownerPasswordSalt: settingsRow.owner_password_salt ?? undefined,
        lastBackupAt: settingsRow.last_backup_at ?? undefined,
        updatedAt: settingsRow.updated_at,
      }
    : defaults

  return { products, customers, sales, movements, expenses, settings }
}
