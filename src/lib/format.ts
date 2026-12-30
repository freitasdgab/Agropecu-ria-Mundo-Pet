import type {
  ExpenseCategory,
  PaymentMethod,
  ProductCategory,
  ProductUnit,
  StockMovementType,
} from '../types/domain.ts'

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Fornecedores',
  'Aluguel',
  'Energia',
  'Água',
  'Internet',
  'Salários',
  'Impostos',
  'Manutenção',
  'Outros',
]

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  'Ração',
  'Medicamento',
  'Higiene',
  'Acessório',
  'Agropecuária',
  'Suplemento',
  'Sementes',
  'Outro',
]

export const PRODUCT_UNITS: ProductUnit[] = [
  'un',
  'kg',
  'g',
  'L',
  'ml',
  'saco',
  'caixa',
  'pacote',
  'frasco',
]

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: 'Pix',
  dinheiro: 'Dinheiro',
  debito: 'Cartão Débito',
  credito: 'Cartão Crédito',
  fiado: 'Fiado / A Prazo',
}

export const MOVEMENT_TYPE_LABELS: Record<StockMovementType, string> = {
  entrada: 'Entrada',
  saida: 'Saída',
  ajuste: 'Ajuste',
  venda: 'Venda',
  cancelamento: 'Cancelamento',
}

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
})

const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

const monthFormatter = new Intl.DateTimeFormat('pt-BR', {
  month: 'short',
  year: 'numeric',
})

export function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0
  return currencyFormatter.format(safe)
}

export function formatNumber(value: number, maxFractionDigits = 2): string {
  const safe = Number.isFinite(value) ? value : 0
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: maxFractionDigits }).format(safe)
}

export function formatDate(iso: string | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  if (Number.isNaN(date.getTime())) return '—'
  return dateFormatter.format(date)
}

export function formatDateTime(iso: string | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return dateTimeFormatter.format(date)
}

export function formatMonthLabel(yearMonth: string): string {
  const [year, month] = yearMonth.split('-').map(Number)
  if (!year || !month) return yearMonth
  return monthFormatter.format(new Date(year, month - 1, 1)).replace('.', '')
}

export function toYearMonth(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}

export function todayIsoDate(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function roundQuantity(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value)
  if (text.includes(';') || text.includes('"') || text.includes('\n')) {
    return `"${text.replace(/"/g, '""')}"`
  }
  return text
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
