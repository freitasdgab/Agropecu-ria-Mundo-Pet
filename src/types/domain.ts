export type PaymentMethod = 'pix' | 'dinheiro' | 'debito' | 'credito' | 'fiado'

export type ProductUnit =
  | 'un'
  | 'kg'
  | 'g'
  | 'L'
  | 'ml'
  | 'saco'
  | 'caixa'
  | 'pacote'
  | 'frasco'

export type ProductCategory =
  | 'Ração'
  | 'Medicamento'
  | 'Higiene'
  | 'Acessório'
  | 'Agropecuária'
  | 'Suplemento'
  | 'Sementes'
  | 'Outro'

export type StockMovementType =
  | 'entrada'
  | 'saida'
  | 'ajuste'
  | 'venda'
  | 'cancelamento'

export type SaleStatus = 'concluida' | 'cancelada'

export type SyncMode = 'local' | 'supabase'

export interface Product {
  id: string
  sku: string
  name: string
  category: ProductCategory
  unit: ProductUnit
  costPrice: number
  salePrice: number
  stock: number
  minStock: number
  supplier: string
  expiryDate?: string
  notes?: string
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface StockMovement {
  id: string
  productId: string
  productName: string
  type: StockMovementType
  quantity: number
  previousStock: number
  newStock: number
  reason: string
  saleId?: string
  createdAt: string
}

export interface Customer {
  id: string
  name: string
  phone: string
  email?: string
  document?: string
  address?: string
  petInfo?: string
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface SaleItem {
  productId: string
  productName: string
  unit: ProductUnit
  quantity: number
  unitPrice: number
  unitCost: number
  subtotal: number
}

export interface Sale {
  id: string
  code: number
  customerId?: string
  customerName: string
  items: SaleItem[]
  subtotal: number
  discount: number
  total: number
  estimatedProfit: number
  paymentMethod: PaymentMethod
  paid: boolean
  status: SaleStatus
  notes?: string
  soldAt: string
  createdAt: string
  updatedAt: string
}

export interface AppSettings {
  storeName: string
  storePhone: string
  storeCity: string
  lowStockAlertEnabled: boolean
  lastBackupAt?: string
  updatedAt: string
}

export interface DatabaseSnapshot {
  products: Product[]
  customers: Customer[]
  sales: Sale[]
  movements: StockMovement[]
  settings: AppSettings
}

export interface BackupPayload extends DatabaseSnapshot {
  app: 'agropecuaria-mundo-pet'
  version: 1
  exportedAt: string
}

export interface NewProductInput {
  sku: string
  name: string
  category: ProductCategory
  unit: ProductUnit
  costPrice: number
  salePrice: number
  stock: number
  minStock: number
  supplier: string
  expiryDate?: string
  notes?: string
  active?: boolean
}

export interface UpdateProductInput extends Partial<Omit<NewProductInput, 'stock'>> {
  id: string
}

export interface StockAdjustmentInput {
  productId: string
  type: Exclude<StockMovementType, 'venda' | 'cancelamento'>
  quantity: number
  reason: string
}

export interface NewCustomerInput {
  name: string
  phone: string
  email?: string
  document?: string
  address?: string
  petInfo?: string
  notes?: string
}

export interface UpdateCustomerInput extends Partial<NewCustomerInput> {
  id: string
}

export interface NewSaleItemInput {
  productId: string
  quantity: number
  unitPrice?: number
}

export interface NewSaleInput {
  customerId?: string
  customerName?: string
  items: NewSaleItemInput[]
  discount?: number
  paymentMethod: PaymentMethod
  paid?: boolean
  notes?: string
  soldAt?: string
}
