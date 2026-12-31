import type {
  AppSettings,
  BackupPayload,
  Customer,
  DatabaseSnapshot,
  Expense,
  NewCustomerInput,
  NewExpenseInput,
  NewProductInput,
  NewSaleInput,
  Product,
  Sale,
  SaleItem,
  StockAdjustmentInput,
  StockMovement,
  UpdateCustomerInput,
  UpdateExpenseInput,
  UpdateProductInput,
} from '../types/domain.ts'
import { createId, roundMoney, roundQuantity } from './format.ts'
import { buildSeedSnapshot, createDefaultSettings } from './seedData.ts'

const DB_NAME = 'agropecuaria_mundo_pet'
const DB_VERSION = 2

const STORES = {
  products: 'products',
  customers: 'customers',
  sales: 'sales',
  movements: 'movements',
  expenses: 'expenses',
  meta: 'meta',
} as const

const SETTINGS_KEY = 'settings'

interface MetaRecord<T = unknown> {
  key: string
  value: T
}

let dbPromise: Promise<IDBDatabase> | null = null

export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB não está disponível neste navegador.'))
      return
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORES.products)) {
        db.createObjectStore(STORES.products, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(STORES.customers)) {
        db.createObjectStore(STORES.customers, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(STORES.sales)) {
        db.createObjectStore(STORES.sales, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(STORES.movements)) {
        db.createObjectStore(STORES.movements, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(STORES.expenses)) {
        db.createObjectStore(STORES.expenses, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(STORES.meta)) {
        db.createObjectStore(STORES.meta, { keyPath: 'key' })
      }
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => {
      dbPromise = null
      reject(request.error ?? new Error('Falha ao abrir banco de dados local.'))
    }
  })

  return dbPromise
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Erro na operação do banco local.'))
  })
}

function waitForTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('Falha na transação do banco local.'))
    tx.onabort = () => reject(tx.error ?? new Error('Transação cancelada.'))
  })
}

export async function loadSnapshot(): Promise<DatabaseSnapshot> {
  const db = await openDatabase()
  const tx = db.transaction(
    [
      STORES.products,
      STORES.customers,
      STORES.sales,
      STORES.movements,
      STORES.expenses,
      STORES.meta,
    ],
    'readonly'
  )

  const [products, customers, sales, movements, expenses, settingsRecord] = await Promise.all([
    requestToPromise(tx.objectStore(STORES.products).getAll() as IDBRequest<Product[]>),
    requestToPromise(tx.objectStore(STORES.customers).getAll() as IDBRequest<Customer[]>),
    requestToPromise(tx.objectStore(STORES.sales).getAll() as IDBRequest<Sale[]>),
    requestToPromise(tx.objectStore(STORES.movements).getAll() as IDBRequest<StockMovement[]>),
    requestToPromise(tx.objectStore(STORES.expenses).getAll() as IDBRequest<Expense[]>),
    requestToPromise(
      tx.objectStore(STORES.meta).get(SETTINGS_KEY) as IDBRequest<MetaRecord<AppSettings> | undefined>
    ),
  ])

  await waitForTransaction(tx)

  const defaults = createDefaultSettings()
  const mergedSettings: AppSettings = {
    ...defaults,
    ...(settingsRecord?.value ?? {}),
    staffNames:
      settingsRecord?.value?.staffNames && settingsRecord.value.staffNames.length > 0
        ? settingsRecord.value.staffNames
        : defaults.staffNames,
    ownerAuthEnabled: settingsRecord?.value?.ownerAuthEnabled ?? false,
  }

  return {
    // Todos os produtos usam o mesmo padrão: unidade
    products: products.map((p): Product => ({ ...p, unit: 'un', minStock: 3 })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    customers: customers.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    sales: sales.sort((a, b) => b.soldAt.localeCompare(a.soldAt)),
    movements: movements.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    expenses: expenses.sort((a, b) => b.dueDate.localeCompare(a.dueDate)),
    settings: mergedSettings,
  }
}

export async function createProduct(input: NewProductInput): Promise<Product> {
  const db = await openDatabase()
  const now = new Date().toISOString()
  const initialStock = roundQuantity(Math.max(0, input.stock))

  const product: Product = {
    id: createId(),
    sku: input.sku.trim().toUpperCase(),
    name: input.name.trim(),
    category: input.category,
    unit: 'un',
    costPrice: roundMoney(Math.max(0, input.costPrice)),
    salePrice: roundMoney(Math.max(0, input.salePrice)),
    stock: initialStock,
    minStock: roundQuantity(Math.max(0, input.minStock)),
    supplier: input.supplier.trim(),
    photo: input.photo || undefined,
    expiryDate: input.expiryDate?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
    active: input.active ?? true,
    createdAt: now,
    updatedAt: now,
  }

  const tx = db.transaction([STORES.products, STORES.movements], 'readwrite')
  tx.objectStore(STORES.products).put(product)

  if (initialStock > 0) {
    const movement: StockMovement = {
      id: createId(),
      productId: product.id,
      productName: product.name,
      type: 'entrada',
      quantity: initialStock,
      previousStock: 0,
      newStock: initialStock,
      reason: 'Estoque inicial no cadastro',
      createdAt: now,
    }
    tx.objectStore(STORES.movements).put(movement)
  }

  await waitForTransaction(tx)
  return product
}

export async function updateProduct(input: UpdateProductInput): Promise<Product> {
  const db = await openDatabase()
  const tx = db.transaction(STORES.products, 'readwrite')
  const store = tx.objectStore(STORES.products)
  const existing = (await requestToPromise(store.get(input.id))) as Product | undefined

  if (!existing) {
    tx.abort()
    throw new Error('Produto não encontrado.')
  }

  const updated: Product = {
    ...existing,
    sku: input.sku !== undefined ? input.sku.trim().toUpperCase() : existing.sku,
    name: input.name !== undefined ? input.name.trim() : existing.name,
    category: input.category ?? existing.category,
    unit: 'un',
    costPrice:
      input.costPrice !== undefined ? roundMoney(Math.max(0, input.costPrice)) : existing.costPrice,
    salePrice:
      input.salePrice !== undefined ? roundMoney(Math.max(0, input.salePrice)) : existing.salePrice,
    minStock:
      input.minStock !== undefined ? roundQuantity(Math.max(0, input.minStock)) : existing.minStock,
    supplier: input.supplier !== undefined ? input.supplier.trim() : existing.supplier,
    photo: input.photo !== undefined ? input.photo || undefined : existing.photo,
    expiryDate:
      input.expiryDate !== undefined ? input.expiryDate.trim() || undefined : existing.expiryDate,
    notes: input.notes !== undefined ? input.notes.trim() || undefined : existing.notes,
    active: input.active ?? existing.active,
    updatedAt: new Date().toISOString(),
  }

  store.put(updated)
  await waitForTransaction(tx)
  return updated
}

export async function deleteProduct(productId: string): Promise<void> {
  const db = await openDatabase()
  const tx = db.transaction(STORES.products, 'readwrite')
  tx.objectStore(STORES.products).delete(productId)
  await waitForTransaction(tx)
}

export async function adjustStock(input: StockAdjustmentInput): Promise<{
  product: Product
  movement: StockMovement
}> {
  if (!Number.isFinite(input.quantity) || input.quantity < 0) {
    throw new Error('Quantidade inválida.')
  }
  if (input.type !== 'ajuste' && input.quantity <= 0) {
    throw new Error('Informe uma quantidade maior que zero.')
  }

  const db = await openDatabase()
  const tx = db.transaction([STORES.products, STORES.movements], 'readwrite')
  const productStore = tx.objectStore(STORES.products)
  const existing = (await requestToPromise(productStore.get(input.productId))) as
    | Product
    | undefined

  if (!existing) {
    tx.abort()
    throw new Error('Produto não encontrado.')
  }

  const previousStock = existing.stock
  let newStock = previousStock

  if (input.type === 'entrada') {
    newStock = roundQuantity(previousStock + input.quantity)
  } else if (input.type === 'saida') {
    newStock = roundQuantity(previousStock - input.quantity)
    if (newStock < 0) {
      tx.abort()
      throw new Error(`Estoque insuficiente para ${existing.name} (disponível: ${previousStock}).`)
    }
  } else {
    newStock = roundQuantity(input.quantity)
  }

  const now = new Date().toISOString()
  const updated: Product = {
    ...existing,
    stock: newStock,
    updatedAt: now,
  }

  const movement: StockMovement = {
    id: createId(),
    productId: existing.id,
    productName: existing.name,
    type: input.type,
    quantity: roundQuantity(input.quantity),
    previousStock,
    newStock,
    reason: input.reason.trim() || 'Movimentação manual de estoque',
    createdAt: now,
  }

  productStore.put(updated)
  tx.objectStore(STORES.movements).put(movement)
  await waitForTransaction(tx)

  return { product: updated, movement }
}

export async function createCustomer(input: NewCustomerInput): Promise<Customer> {
  const db = await openDatabase()
  const now = new Date().toISOString()
  const customer: Customer = {
    id: createId(),
    name: input.name.trim(),
    phone: input.phone.trim(),
    email: input.email?.trim() || undefined,
    document: input.document?.trim() || undefined,
    address: input.address?.trim() || undefined,
    petInfo: input.petInfo?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  }

  const tx = db.transaction(STORES.customers, 'readwrite')
  tx.objectStore(STORES.customers).put(customer)
  await waitForTransaction(tx)
  return customer
}

export async function updateCustomer(input: UpdateCustomerInput): Promise<Customer> {
  const db = await openDatabase()
  const tx = db.transaction(STORES.customers, 'readwrite')
  const store = tx.objectStore(STORES.customers)
  const existing = (await requestToPromise(store.get(input.id))) as Customer | undefined

  if (!existing) {
    tx.abort()
    throw new Error('Cliente não encontrado.')
  }

  const updated: Customer = {
    ...existing,
    name: input.name !== undefined ? input.name.trim() : existing.name,
    phone: input.phone !== undefined ? input.phone.trim() : existing.phone,
    email: input.email !== undefined ? input.email.trim() || undefined : existing.email,
    document: input.document !== undefined ? input.document.trim() || undefined : existing.document,
    address: input.address !== undefined ? input.address.trim() || undefined : existing.address,
    petInfo: input.petInfo !== undefined ? input.petInfo.trim() || undefined : existing.petInfo,
    notes: input.notes !== undefined ? input.notes.trim() || undefined : existing.notes,
    updatedAt: new Date().toISOString(),
  }

  store.put(updated)
  await waitForTransaction(tx)
  return updated
}

export async function deleteCustomer(customerId: string): Promise<void> {
  const db = await openDatabase()
  const tx = db.transaction(STORES.customers, 'readwrite')
  tx.objectStore(STORES.customers).delete(customerId)
  await waitForTransaction(tx)
}

export async function createSale(input: NewSaleInput): Promise<Sale> {
  if (input.items.length === 0) {
    throw new Error('Adicione pelo menos um item na venda.')
  }

  const db = await openDatabase()
  const tx = db.transaction(
    [STORES.products, STORES.customers, STORES.sales, STORES.movements],
    'readwrite'
  )

  const productStore = tx.objectStore(STORES.products)
  const customerStore = tx.objectStore(STORES.customers)
  const saleStore = tx.objectStore(STORES.sales)
  const movementStore = tx.objectStore(STORES.movements)

  const existingSales = (await requestToPromise(saleStore.getAll())) as Sale[]
  const nextCode = existingSales.reduce((max, sale) => Math.max(max, sale.code), 1000) + 1

  let customerName = input.customerName?.trim() || 'Consumidor final'
  if (input.customerId) {
    const customer = (await requestToPromise(customerStore.get(input.customerId))) as
      | Customer
      | undefined
    if (customer) {
      customerName = customer.name
    }
  }

  // Merge duplicate product lines so stock validation is accurate
  const quantityByProduct = new Map<string, { quantity: number; unitPrice?: number }>()
  for (const line of input.items) {
    if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
      tx.abort()
      throw new Error('Quantidade de item inválida.')
    }
    const prev = quantityByProduct.get(line.productId)
    quantityByProduct.set(line.productId, {
      quantity: roundQuantity((prev?.quantity ?? 0) + line.quantity),
      unitPrice: line.unitPrice ?? prev?.unitPrice,
    })
  }

  const now = new Date().toISOString()
  const saleId = createId()
  const soldAt = input.soldAt ? new Date(input.soldAt).toISOString() : now

  const saleItems: SaleItem[] = []
  const movements: StockMovement[] = []
  const updatedProducts: Product[] = []

  for (const [productId, line] of quantityByProduct.entries()) {
    const product = (await requestToPromise(productStore.get(productId))) as Product | undefined
    if (!product) {
      tx.abort()
      throw new Error('Um dos produtos da venda não foi encontrado.')
    }

    const nextStock = roundQuantity(product.stock - line.quantity)
    if (nextStock < 0) {
      tx.abort()
      throw new Error(
        `Estoque insuficiente para ${product.name} (disponível: ${product.stock} ${product.unit}).`
      )
    }

    const unitPrice = roundMoney(Math.max(0, line.unitPrice ?? product.salePrice))
    saleItems.push({
      productId: product.id,
      productName: product.name,
      unit: product.unit,
      quantity: line.quantity,
      unitPrice,
      unitCost: product.costPrice,
      subtotal: roundMoney(unitPrice * line.quantity),
    })

    updatedProducts.push({
      ...product,
      stock: nextStock,
      updatedAt: now,
    })

    movements.push({
      id: createId(),
      productId: product.id,
      productName: product.name,
      type: 'venda',
      quantity: line.quantity,
      previousStock: product.stock,
      newStock: nextStock,
      reason: `Venda #${nextCode}`,
      saleId,
      createdAt: now,
    })
  }

  const subtotal = roundMoney(saleItems.reduce((acc, item) => acc + item.subtotal, 0))
  const discount = roundMoney(Math.min(Math.max(0, input.discount ?? 0), subtotal))
  const total = roundMoney(subtotal - discount)
  const totalCost = roundMoney(
    saleItems.reduce((acc, item) => acc + item.unitCost * item.quantity, 0)
  )

  const paid = input.paid ?? input.paymentMethod !== 'fiado'

  const sale: Sale = {
    id: saleId,
    code: nextCode,
    customerId: input.customerId,
    customerName,
    items: saleItems,
    subtotal,
    discount,
    total,
    estimatedProfit: roundMoney(total - totalCost),
    paymentMethod: input.paymentMethod,
    paid,
    paidAt: paid ? soldAt : undefined,
    status: 'concluida',
    sellerName: input.sellerName?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
    soldAt,
    createdAt: now,
    updatedAt: now,
  }

  for (const product of updatedProducts) {
    productStore.put(product)
  }
  for (const movement of movements) {
    movementStore.put(movement)
  }
  saleStore.put(sale)

  await waitForTransaction(tx)
  return sale
}

export async function cancelSale(saleId: string): Promise<Sale> {
  const db = await openDatabase()
  const tx = db.transaction([STORES.sales, STORES.products, STORES.movements], 'readwrite')
  const saleStore = tx.objectStore(STORES.sales)
  const productStore = tx.objectStore(STORES.products)
  const movementStore = tx.objectStore(STORES.movements)

  const sale = (await requestToPromise(saleStore.get(saleId))) as Sale | undefined
  if (!sale) {
    tx.abort()
    throw new Error('Venda não encontrada.')
  }
  if (sale.status === 'cancelada') {
    tx.abort()
    throw new Error('Esta venda já está cancelada.')
  }

  const now = new Date().toISOString()

  for (const item of sale.items) {
    const product = (await requestToPromise(productStore.get(item.productId))) as
      | Product
      | undefined
    if (!product) continue

    const newStock = roundQuantity(product.stock + item.quantity)
    productStore.put({
      ...product,
      stock: newStock,
      updatedAt: now,
    })

    const movement: StockMovement = {
      id: createId(),
      productId: product.id,
      productName: product.name,
      type: 'cancelamento',
      quantity: item.quantity,
      previousStock: product.stock,
      newStock,
      reason: `Cancelamento da venda #${sale.code}`,
      saleId: sale.id,
      createdAt: now,
    }
    movementStore.put(movement)
  }

  const cancelled: Sale = {
    ...sale,
    status: 'cancelada',
    updatedAt: now,
  }
  saleStore.put(cancelled)

  await waitForTransaction(tx)
  return cancelled
}

export async function setSalePaidStatus(saleId: string, paid: boolean): Promise<Sale> {
  const db = await openDatabase()
  const tx = db.transaction(STORES.sales, 'readwrite')
  const saleStore = tx.objectStore(STORES.sales)
  const sale = (await requestToPromise(saleStore.get(saleId))) as Sale | undefined

  if (!sale) {
    tx.abort()
    throw new Error('Venda não encontrada.')
  }

  const now = new Date().toISOString()
  const updated: Sale = {
    ...sale,
    paid,
    paidAt: paid ? now : undefined,
    updatedAt: now,
  }
  saleStore.put(updated)
  await waitForTransaction(tx)
  return updated
}

export async function createExpense(input: NewExpenseInput): Promise<Expense> {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Informe um valor maior que zero.')
  }

  const db = await openDatabase()
  const now = new Date().toISOString()
  const expense: Expense = {
    id: createId(),
    description: input.description.trim(),
    category: input.category,
    supplier: input.supplier?.trim() || undefined,
    amount: roundMoney(input.amount),
    dueDate: input.dueDate,
    paid: input.paid ?? true,
    notes: input.notes?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  }

  const tx = db.transaction(STORES.expenses, 'readwrite')
  tx.objectStore(STORES.expenses).put(expense)
  await waitForTransaction(tx)
  return expense
}

export async function updateExpense(input: UpdateExpenseInput): Promise<Expense> {
  const db = await openDatabase()
  const tx = db.transaction(STORES.expenses, 'readwrite')
  const store = tx.objectStore(STORES.expenses)
  const existing = (await requestToPromise(store.get(input.id))) as Expense | undefined

  if (!existing) {
    tx.abort()
    throw new Error('Despesa não encontrada.')
  }

  const nextAmount =
    input.amount !== undefined ? roundMoney(Math.max(0, input.amount)) : existing.amount
  if (nextAmount <= 0) {
    tx.abort()
    throw new Error('Informe um valor maior que zero.')
  }

  const updated: Expense = {
    ...existing,
    description:
      input.description !== undefined ? input.description.trim() : existing.description,
    category: input.category ?? existing.category,
    supplier:
      input.supplier !== undefined ? input.supplier.trim() || undefined : existing.supplier,
    amount: nextAmount,
    dueDate: input.dueDate ?? existing.dueDate,
    paid: input.paid ?? existing.paid,
    notes: input.notes !== undefined ? input.notes.trim() || undefined : existing.notes,
    updatedAt: new Date().toISOString(),
  }

  store.put(updated)
  await waitForTransaction(tx)
  return updated
}

export async function setExpensePaidStatus(expenseId: string, paid: boolean): Promise<Expense> {
  const db = await openDatabase()
  const tx = db.transaction(STORES.expenses, 'readwrite')
  const store = tx.objectStore(STORES.expenses)
  const existing = (await requestToPromise(store.get(expenseId))) as Expense | undefined

  if (!existing) {
    tx.abort()
    throw new Error('Despesa não encontrada.')
  }

  const updated: Expense = {
    ...existing,
    paid,
    updatedAt: new Date().toISOString(),
  }
  store.put(updated)
  await waitForTransaction(tx)
  return updated
}

export async function deleteExpense(expenseId: string): Promise<void> {
  const db = await openDatabase()
  const tx = db.transaction(STORES.expenses, 'readwrite')
  tx.objectStore(STORES.expenses).delete(expenseId)
  await waitForTransaction(tx)
}

export async function saveSettings(
  partial: Partial<Omit<AppSettings, 'updatedAt'>>
): Promise<AppSettings> {
  const db = await openDatabase()
  const tx = db.transaction(STORES.meta, 'readwrite')
  const store = tx.objectStore(STORES.meta)
  const existing = (await requestToPromise(store.get(SETTINGS_KEY))) as
    | MetaRecord<AppSettings>
    | undefined

  const updated: AppSettings = {
    ...(existing?.value ?? createDefaultSettings()),
    ...partial,
    updatedAt: new Date().toISOString(),
  }

  store.put({ key: SETTINGS_KEY, value: updated } satisfies MetaRecord<AppSettings>)
  await waitForTransaction(tx)
  return updated
}

export async function replaceSnapshot(snapshot: DatabaseSnapshot): Promise<void> {
  const db = await openDatabase()
  const tx = db.transaction(
    [
      STORES.products,
      STORES.customers,
      STORES.sales,
      STORES.movements,
      STORES.expenses,
      STORES.meta,
    ],
    'readwrite'
  )

  const productStore = tx.objectStore(STORES.products)
  const customerStore = tx.objectStore(STORES.customers)
  const saleStore = tx.objectStore(STORES.sales)
  const movementStore = tx.objectStore(STORES.movements)
  const expenseStore = tx.objectStore(STORES.expenses)
  const metaStore = tx.objectStore(STORES.meta)

  productStore.clear()
  customerStore.clear()
  saleStore.clear()
  movementStore.clear()
  expenseStore.clear()

  for (const product of snapshot.products) productStore.put(product)
  for (const customer of snapshot.customers) customerStore.put(customer)
  for (const sale of snapshot.sales) saleStore.put(sale)
  for (const movement of snapshot.movements) movementStore.put(movement)
  for (const expense of snapshot.expenses ?? []) expenseStore.put(expense)
  metaStore.put({ key: SETTINGS_KEY, value: snapshot.settings } satisfies MetaRecord<AppSettings>)

  await waitForTransaction(tx)
}

export async function exportBackup(): Promise<BackupPayload> {
  const snapshot = await loadSnapshot()
  const exportedAt = new Date().toISOString()
  const updatedSettings = await saveSettings({ lastBackupAt: exportedAt })

  return {
    app: 'agropecuaria-mundo-pet',
    version: 2,
    exportedAt,
    products: snapshot.products,
    customers: snapshot.customers,
    sales: snapshot.sales,
    movements: snapshot.movements,
    expenses: snapshot.expenses,
    settings: updatedSettings,
  }
}

export async function importBackup(rawJson: string): Promise<DatabaseSnapshot> {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    throw new Error('Arquivo JSON inválido.')
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Formato de backup inválido.')
  }

  const candidate = parsed as Partial<BackupPayload>
  if (
    candidate.app !== 'agropecuaria-mundo-pet' ||
    (candidate.version !== 1 && candidate.version !== 2)
  ) {
    throw new Error('Este arquivo não é um backup compatível do Agropecuária Mundo Pet.')
  }
  if (
    !Array.isArray(candidate.products) ||
    !Array.isArray(candidate.customers) ||
    !Array.isArray(candidate.sales) ||
    !Array.isArray(candidate.movements)
  ) {
    throw new Error('O backup está incompleto ou corrompido.')
  }

  const defaults = createDefaultSettings()
  const snapshot: DatabaseSnapshot = {
    products: candidate.products,
    customers: candidate.customers,
    sales: candidate.sales,
    movements: candidate.movements,
    expenses: Array.isArray(candidate.expenses) ? candidate.expenses : [],
    settings: {
      ...defaults,
      ...(candidate.settings ?? {}),
      staffNames:
        candidate.settings?.staffNames && candidate.settings.staffNames.length > 0
          ? candidate.settings.staffNames
          : defaults.staffNames,
      ownerAuthEnabled: candidate.settings?.ownerAuthEnabled ?? false,
      updatedAt: new Date().toISOString(),
    },
  }

  await replaceSnapshot(snapshot)
  return loadSnapshot()
}

export async function loadSeedData(): Promise<DatabaseSnapshot> {
  const seed = buildSeedSnapshot()
  await replaceSnapshot(seed)
  return loadSnapshot()
}

export async function clearAllData(): Promise<DatabaseSnapshot> {
  const empty: DatabaseSnapshot = {
    products: [],
    customers: [],
    sales: [],
    movements: [],
    expenses: [],
    settings: createDefaultSettings(),
  }
  await replaceSnapshot(empty)
  return loadSnapshot()
}

const AUTO_BACKUP_KEY = 'autoBackup'

export async function getAutoBackup(): Promise<{ savedAt: string; json: string } | undefined> {
  const db = await openDatabase()
  const store = db.transaction(STORES.meta, 'readonly').objectStore(STORES.meta)
  const record = await requestToPromise(store.get(AUTO_BACKUP_KEY))
  return record?.value
}

/** Salva uma cópia por dia a partir das 20h (ou na próxima abertura do site). */
export async function runAutoBackup(): Promise<void> {
  const slot = new Date()
  if (slot.getHours() < 20) slot.setDate(slot.getDate() - 1)
  slot.setHours(20, 0, 0, 0)
  const last = await getAutoBackup()
  if (last && new Date(last.savedAt) >= slot) return
  const snapshot = await loadSnapshot()
  if (snapshot.products.length === 0 && snapshot.sales.length === 0) return
  const savedAt = new Date().toISOString()
  const json = JSON.stringify({
    app: 'agropecuaria-mundo-pet',
    version: 2,
    exportedAt: savedAt,
    ...snapshot,
  })
  const db = await openDatabase()
  const tx = db.transaction(STORES.meta, 'readwrite')
  tx.objectStore(STORES.meta).put({ key: AUTO_BACKUP_KEY, value: { savedAt, json } })
  await waitForTransaction(tx)
}
