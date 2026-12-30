import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  ArrowUpDown,
  ClipboardList,
  Edit3,
  FileSpreadsheet,
  Package,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { RestockModal } from '../components/products/RestockModal.tsx'
import { EmptyState } from '../components/ui/EmptyState.tsx'
import { Modal } from '../components/ui/Modal.tsx'
import { useStore } from '../context/StoreContext.tsx'
import {
  MOVEMENT_TYPE_LABELS,
  PRODUCT_CATEGORIES,
  PRODUCT_UNITS,
  downloadTextFile,
  escapeCsvCell,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  normalizeText,
  roundQuantity,
  todayIsoDate,
} from '../lib/format.ts'
import type {
  Product,
  ProductCategory,
  ProductUnit,
  StockMovementType,
} from '../types/domain.ts'

interface ProductsPageProps {
  openNewSignal: number
}

interface ProductFormState {
  sku: string
  name: string
  category: ProductCategory
  unit: ProductUnit
  costPrice: string
  salePrice: string
  stock: string
  minStock: string
  supplier: string
  expiryDate: string
  notes: string
  active: boolean
}

const EMPTY_FORM: ProductFormState = {
  sku: '',
  name: '',
  category: 'Ração',
  unit: 'un',
  costPrice: '',
  salePrice: '',
  stock: '0',
  minStock: '5',
  supplier: '',
  expiryDate: '',
  notes: '',
  active: true,
}

type ManualMovementType = Exclude<StockMovementType, 'venda' | 'cancelamento'>

function isExpiringSoon(expiryDate: string | undefined): boolean {
  if (!expiryDate) return false
  const target = new Date(`${expiryDate}T12:00:00`).getTime()
  if (Number.isNaN(target)) return false
  const diffDays = (target - Date.now()) / (1000 * 60 * 60 * 24)
  return diffDays <= 30
}

function parseNumberInput(value: string): number {
  const trimmed = value.trim()
  if (!trimmed) return 0
  const normalized = trimmed.includes(',')
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : 0
}

function formatInputDecimal(value: number): string {
  return String(value).replace('.', ',')
}

export function ProductsPage({ openNewSignal }: ProductsPageProps) {
  const {
    products,
    movements,
    settings,
    lowStockProducts,
    busy,
    addProduct,
    editProduct,
    removeProduct,
    moveStock,
  } = useStore()

  const [subTab, setSubTab] = useState<'catalogo' | 'movimentacoes'>('catalogo')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('todas')
  const [onlyLowStock, setOnlyLowStock] = useState(false)
  const [onlyExpiring, setOnlyExpiring] = useState(false)
  const [movementFilter, setMovementFilter] = useState<string>('todos')

  const [productModalOpen, setProductModalOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM)
  const [formError, setFormError] = useState<string | null>(null)

  const [stockModalProduct, setStockModalProduct] = useState<Product | null>(null)
  const [movementType, setMovementType] = useState<ManualMovementType>('entrada')
  const [movementQty, setMovementQty] = useState('1')
  const [movementReason, setMovementReason] = useState('')
  const [stockError, setStockError] = useState<string | null>(null)
  const [restockModalOpen, setRestockModalOpen] = useState(false)

  const openCreateModal = () => {
    setEditingProduct(null)
    setForm(EMPTY_FORM)
    setFormError(null)
    setProductModalOpen(true)
  }

  useEffect(() => {
    if (openNewSignal > 0) {
      openCreateModal()
    }
  }, [openNewSignal])

  const openEditModal = (product: Product) => {
    setEditingProduct(product)
    setForm({
      sku: product.sku,
      name: product.name,
      category: product.category,
      unit: product.unit,
      costPrice: formatInputDecimal(product.costPrice),
      salePrice: formatInputDecimal(product.salePrice),
      stock: formatInputDecimal(product.stock),
      minStock: formatInputDecimal(product.minStock),
      supplier: product.supplier,
      expiryDate: product.expiryDate ?? '',
      notes: product.notes ?? '',
      active: product.active,
    })
    setFormError(null)
    setProductModalOpen(true)
  }

  const openStockModal = (product: Product) => {
    setStockModalProduct(product)
    setMovementType('entrada')
    setMovementQty('1')
    setMovementReason('')
    setStockError(null)
  }

  const expiringCount = useMemo(
    () => products.filter((product) => product.active && isExpiringSoon(product.expiryDate)).length,
    [products]
  )

  const filteredProducts = useMemo(() => {
    const query = normalizeText(search)
    return products.filter((product) => {
      if (categoryFilter !== 'todas' && product.category !== categoryFilter) return false
      if (onlyLowStock && product.stock > product.minStock) return false
      if (onlyExpiring && !isExpiringSoon(product.expiryDate)) return false
      if (!query) return true

      const haystack = normalizeText(
        `${product.sku} ${product.name} ${product.category} ${product.supplier}`
      )
      return haystack.includes(query)
    })
  }, [products, search, categoryFilter, onlyLowStock, onlyExpiring])

  const filteredMovements = useMemo(() => {
    const query = normalizeText(search)
    return movements.filter((movement) => {
      if (movementFilter !== 'todos' && movement.type !== movementFilter) return false
      if (!query) return true
      return normalizeText(`${movement.productName} ${movement.reason}`).includes(query)
    })
  }, [movements, search, movementFilter])

  const stockPreview = useMemo(() => {
    if (!stockModalProduct) return 0
    const qty = parseNumberInput(movementQty)
    if (movementType === 'entrada') return roundQuantity(stockModalProduct.stock + qty)
    if (movementType === 'saida') return roundQuantity(stockModalProduct.stock - qty)
    return roundQuantity(qty)
  }, [stockModalProduct, movementType, movementQty])

  const handleSubmitProduct = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)

    const name = form.name.trim()
    const sku = form.sku.trim()
    if (!name) {
      setFormError('Informe o nome do produto.')
      return
    }
    if (!sku) {
      setFormError('Informe o código (SKU).')
      return
    }

    const costPrice = parseNumberInput(form.costPrice)
    const salePrice = parseNumberInput(form.salePrice)
    const minStock = parseNumberInput(form.minStock)
    const stock = parseNumberInput(form.stock)

    if (costPrice < 0 || salePrice < 0 || minStock < 0 || stock < 0) {
      setFormError('Os valores numéricos não podem ser negativos.')
      return
    }

    try {
      if (editingProduct) {
        await editProduct({
          id: editingProduct.id,
          sku,
          name,
          category: form.category,
          unit: form.unit,
          costPrice,
          salePrice,
          minStock,
          supplier: form.supplier,
          expiryDate: form.expiryDate || undefined,
          notes: form.notes || undefined,
          active: form.active,
        })
      } else {
        await addProduct({
          sku,
          name,
          category: form.category,
          unit: form.unit,
          costPrice,
          salePrice,
          stock,
          minStock,
          supplier: form.supplier,
          expiryDate: form.expiryDate || undefined,
          notes: form.notes || undefined,
          active: form.active,
        })
      }
      setProductModalOpen(false)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível salvar o produto.')
    }
  }

  const handleSubmitStock = async (event: FormEvent) => {
    event.preventDefault()
    if (!stockModalProduct) return
    setStockError(null)

    const qty = parseNumberInput(movementQty)
    if (movementType !== 'ajuste' && qty <= 0) {
      setStockError('Informe uma quantidade maior que zero.')
      return
    }
    if (qty < 0) {
      setStockError('A quantidade não pode ser negativa.')
      return
    }
    if (movementType === 'saida' && qty > stockModalProduct.stock) {
      setStockError(
        `Saldo insuficiente (disponível: ${formatNumber(stockModalProduct.stock)} ${
          stockModalProduct.unit
        }).`
      )
      return
    }

    try {
      await moveStock({
        productId: stockModalProduct.id,
        type: movementType,
        quantity: qty,
        reason: movementReason,
      })
      setStockModalProduct(null)
    } catch (err) {
      setStockError(err instanceof Error ? err.message : 'Falha ao atualizar o estoque.')
    }
  }

  const handleDeleteProduct = (product: Product) => {
    const confirmed = window.confirm(
      `Remover "${product.name}" do catálogo? O histórico de vendas e movimentações já registradas será mantido.`
    )
    if (!confirmed) return
    void removeProduct(product.id)
  }

  const handleExportCsv = () => {
    const header = [
      'SKU',
      'Produto',
      'Categoria',
      'Unidade',
      'Estoque',
      'Estoque Mínimo',
      'Custo (R$)',
      'Venda (R$)',
      'Fornecedor',
      'Validade',
      'Ativo',
    ]
    const rows = filteredProducts.map((p) => [
      p.sku,
      p.name,
      p.category,
      p.unit,
      String(p.stock).replace('.', ','),
      String(p.minStock).replace('.', ','),
      p.costPrice.toFixed(2).replace('.', ','),
      p.salePrice.toFixed(2).replace('.', ','),
      p.supplier,
      p.expiryDate ?? '',
      p.active ? 'Sim' : 'Não',
    ])
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => escapeCsvCell(cell)).join(';'))
      .join('\r\n')
    downloadTextFile(
      `mundo-pet-produtos-${todayIsoDate()}.csv`,
      `\uFEFF${csv}`,
      'text/csv;charset=utf-8'
    )
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Produtos e Estoque</h1>
          <p className="mt-1 text-sm text-stone-600">
            {products.length} {products.length === 1 ? 'produto cadastrado' : 'produtos cadastrados'}{' '}
            ·{' '}
            <span className={lowStockProducts.length > 0 ? 'font-semibold text-amber-800' : ''}>
              {lowStockProducts.length} com estoque baixo
            </span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setRestockModalOpen(true)}
            disabled={lowStockProducts.length === 0}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-950 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ClipboardList className="h-4 w-4" />
            Lista de compras ({lowStockProducts.length})
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredProducts.length === 0}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-stone-800 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-agro-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-agro-800"
          >
            <Plus className="h-4 w-4" />
            Novo produto
          </button>
        </div>
      </div>

      {/* Sub-tabs & filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-stone-100 p-1">
            <button
              type="button"
              onClick={() => setSubTab('catalogo')}
              className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${
                subTab === 'catalogo'
                  ? 'bg-white text-agro-900 shadow-2xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Catálogo ({products.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('movimentacoes')}
              className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${
                subTab === 'movimentacoes'
                  ? 'bg-white text-agro-900 shadow-2xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Movimentações ({movements.length})
            </button>
          </div>

          {subTab === 'catalogo' ? (
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-stone-700">
                <input
                  type="checkbox"
                  checked={onlyLowStock}
                  onChange={(event) => setOnlyLowStock(event.target.checked)}
                  className="h-4 w-4 rounded border-stone-300 accent-agro-900"
                />
                Estoque baixo ({lowStockProducts.length})
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-stone-700">
                <input
                  type="checkbox"
                  checked={onlyExpiring}
                  onChange={(event) => setOnlyExpiring(event.target.checked)}
                  className="h-4 w-4 rounded border-stone-300 accent-amber-600"
                />
                Vencendo / vencidos ({expiringCount})
              </label>
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={
                subTab === 'catalogo'
                  ? 'Buscar por nome, SKU, categoria ou fornecedor...'
                  : 'Buscar por produto ou motivo...'
              }
              className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pl-9 pr-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
            />
          </div>

          {subTab === 'catalogo' ? (
            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              aria-label="Filtrar por categoria"
              className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-800 focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100 sm:w-52"
            >
              <option value="todas">Todas as categorias</option>
              {PRODUCT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={movementFilter}
              onChange={(event) => setMovementFilter(event.target.value)}
              aria-label="Filtrar por tipo de movimentação"
              className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-800 focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100 sm:w-52"
            >
              <option value="todos">Todos os tipos</option>
              {(Object.keys(MOVEMENT_TYPE_LABELS) as StockMovementType[]).map((type) => (
                <option key={type} value={type}>
                  {MOVEMENT_TYPE_LABELS[type]}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Catalog content */}
      {subTab === 'catalogo' ? (
        filteredProducts.length === 0 ? (
          <EmptyState
            icon={<Package className="h-6 w-6" />}
            title="Nenhum produto encontrado"
            description={
              products.length === 0
                ? 'Cadastre o primeiro produto da agropecuária para começar o controle de estoque.'
                : 'Tente limpar os filtros ou buscar por outro termo.'
            }
            action={
              products.length === 0 ? (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-agro-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-agro-800"
                >
                  <Plus className="h-4 w-4" />
                  Cadastrar produto
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
            <div className="table-region">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-600">
                  <tr>
                    <th className="px-4 py-3">Produto</th>
                    <th className="px-4 py-3">Categoria</th>
                    <th className="px-4 py-3">Estoque</th>
                    <th className="px-4 py-3 text-right">Custo</th>
                    <th className="px-4 py-3 text-right">Venda</th>
                    <th className="px-4 py-3 text-right">Margem</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredProducts.map((product) => {
                    const isZero = product.stock <= 0
                    const isLow = product.stock <= product.minStock
                    const marginPercent =
                      product.salePrice > 0
                        ? ((product.salePrice - product.costPrice) / product.salePrice) * 100
                        : 0
                    const expiring = isExpiringSoon(product.expiryDate)

                    return (
                      <tr
                        key={product.id}
                        className={`hover:bg-stone-50/80 ${!product.active ? 'opacity-60' : ''}`}
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-stone-900">{product.name}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-stone-500">
                            <span className="font-mono">{product.sku}</span>
                            {product.supplier ? <span>· {product.supplier}</span> : null}
                            {!product.active ? (
                              <span className="rounded bg-stone-200 px-1.5 py-0.5 text-[10px] font-semibold text-stone-700">
                                Inativo
                              </span>
                            ) : null}
                            {product.expiryDate ? (
                              <span
                                className={`inline-flex items-center gap-1 ${
                                  expiring ? 'font-semibold text-amber-800' : ''
                                }`}
                              >
                                {expiring ? <AlertTriangle className="h-3 w-3" /> : null}
                                Val.: {formatDate(product.expiryDate)}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-700">
                            {product.category}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                              isZero
                                ? 'bg-red-100 text-red-800'
                                : isLow
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-agro-50 text-agro-900'
                            }`}
                          >
                            {formatNumber(product.stock)} {product.unit}
                          </span>
                          <div className="mt-0.5 text-[11px] text-stone-500">
                            mín. {formatNumber(product.minStock)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right text-stone-600 tabular-nums">
                          {formatCurrency(product.costPrice)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-stone-900 tabular-nums">
                          {formatCurrency(product.salePrice)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <span
                            className={`text-xs font-semibold ${
                              marginPercent >= 25
                                ? 'text-agro-800'
                                : marginPercent >= 10
                                  ? 'text-stone-700'
                                  : 'text-red-700'
                            }`}
                          >
                            {formatNumber(marginPercent, 1)}%
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openStockModal(product)}
                              title="Movimentar estoque"
                              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-agro-200 bg-agro-50 px-2.5 text-xs font-semibold text-agro-900 transition hover:bg-agro-100"
                            >
                              <ArrowUpDown className="h-3.5 w-3.5" />
                              Estoque
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(product)}
                              aria-label={`Editar ${product.name}`}
                              title="Editar produto"
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDeleteProduct(product)}
                              aria-label={`Excluir ${product.name}`}
                              title="Excluir produto"
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-red-600 transition hover:bg-red-50 hover:text-red-800 disabled:opacity-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : filteredMovements.length === 0 ? (
        <EmptyState
          icon={<ArrowUpDown className="h-6 w-6" />}
          title="Nenhuma movimentação registrada"
          description="As entradas, saídas, ajustes, vendas e cancelamentos aparecem automaticamente aqui."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
          <div className="table-region">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-600">
                <tr>
                  <th className="px-4 py-3">Data</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3">Produto</th>
                  <th className="px-4 py-3 text-right">Qtd.</th>
                  <th className="px-4 py-3 text-right">Saldo</th>
                  <th className="px-4 py-3">Motivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredMovements.map((movement) => {
                  const isInbound =
                    movement.type === 'entrada' || movement.type === 'cancelamento'
                  return (
                    <tr key={movement.id} className="hover:bg-stone-50/70">
                      <td className="px-4 py-3 text-xs text-stone-500">
                        {formatDateTime(movement.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            isInbound
                              ? 'bg-agro-50 text-agro-900'
                              : movement.type === 'ajuste'
                                ? 'bg-sky-50 text-sky-900'
                                : 'bg-amber-50 text-amber-900'
                          }`}
                        >
                          {isInbound ? (
                            <ArrowUpCircle className="h-3 w-3" />
                          ) : movement.type === 'ajuste' ? (
                            <ArrowUpDown className="h-3 w-3" />
                          ) : (
                            <ArrowDownCircle className="h-3 w-3" />
                          )}
                          {MOVEMENT_TYPE_LABELS[movement.type]}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-stone-900">
                        {movement.productName}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-stone-900">
                        {formatNumber(movement.quantity)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-stone-600 tabular-nums">
                        {formatNumber(movement.previousStock)} →{' '}
                        <strong className="text-stone-900">
                          {formatNumber(movement.newStock)}
                        </strong>
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-600">{movement.reason}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit product modal */}
      <Modal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editingProduct ? 'Editar produto' : 'Novo produto'}
        subtitle={
          editingProduct
            ? 'Para alterar a quantidade em estoque, use o botão Estoque.'
            : 'O estoque inicial gera automaticamente uma entrada no histórico.'
        }
        size="lg"
      >
        <form onSubmit={(event) => void handleSubmitProduct(event)} className="space-y-4">
          {formError ? (
            <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-800 ring-1 ring-red-200">
              {formError}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700" htmlFor="prod-sku">
                SKU / Código *
              </label>
              <input
                id="prod-sku"
                type="text"
                required
                value={form.sku}
                onChange={(event) => setForm((prev) => ({ ...prev, sku: event.target.value }))}
                placeholder="Ex.: RAC-010"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm uppercase focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-stone-700" htmlFor="prod-name">
                Nome do produto *
              </label>
              <input
                id="prod-name"
                type="text"
                required
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="Ex.: Ração Cães Adultos 15kg"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700" htmlFor="prod-cat">
                Categoria
              </label>
              <select
                id="prod-cat"
                value={form.category}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, category: event.target.value as ProductCategory }))
                }
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              >
                {PRODUCT_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700" htmlFor="prod-unit">
                Unidade
              </label>
              <select
                id="prod-unit"
                value={form.unit}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, unit: event.target.value as ProductUnit }))
                }
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              >
                {PRODUCT_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                className="mb-1 block text-xs font-semibold text-stone-700"
                htmlFor="prod-expiry"
              >
                Validade
              </label>
              <input
                id="prod-expiry"
                type="date"
                value={form.expiryDate}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, expiryDate: event.target.value }))
                }
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700" htmlFor="prod-cost">
                Custo (R$)
              </label>
              <input
                id="prod-cost"
                type="text"
                inputMode="decimal"
                value={form.costPrice}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, costPrice: event.target.value }))
                }
                placeholder="0,00"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700" htmlFor="prod-sale">
                Venda (R$)
              </label>
              <input
                id="prod-sale"
                type="text"
                inputMode="decimal"
                value={form.salePrice}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, salePrice: event.target.value }))
                }
                placeholder="0,00"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              />
            </div>

            {!editingProduct ? (
              <div>
                <label
                  className="mb-1 block text-xs font-semibold text-stone-700"
                  htmlFor="prod-stock"
                >
                  Estoque inicial
                </label>
                <input
                  id="prod-stock"
                  type="text"
                  inputMode="decimal"
                  value={form.stock}
                  onChange={(event) => setForm((prev) => ({ ...prev, stock: event.target.value }))}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
                />
              </div>
            ) : (
              <div>
                <span className="mb-1 block text-xs font-semibold text-stone-700">
                  Estoque atual
                </span>
                <div className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm font-semibold text-stone-700 tabular-nums">
                  {formatNumber(editingProduct.stock)} {editingProduct.unit}
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700" htmlFor="prod-min">
                Estoque mínimo
              </label>
              <input
                id="prod-min"
                type="text"
                inputMode="decimal"
                value={form.minStock}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, minStock: event.target.value }))
                }
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                className="mb-1 block text-xs font-semibold text-stone-700"
                htmlFor="prod-supplier"
              >
                Fornecedor
              </label>
              <input
                id="prod-supplier"
                type="text"
                value={form.supplier}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, supplier: event.target.value }))
                }
                placeholder="Ex.: Distribuidora Pet Sul"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-stone-700">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, active: event.target.checked }))
                  }
                  className="h-4 w-4 rounded border-stone-300 accent-agro-900"
                />
                Produto ativo para venda
              </label>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700" htmlFor="prod-notes">
              Observações
            </label>
            <textarea
              id="prod-notes"
              rows={2}
              value={form.notes}
              onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
              placeholder="Sabor, dosagem, lote ou detalhes internos..."
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-stone-200 pt-4">
            <button
              type="button"
              onClick={() => setProductModalOpen(false)}
              className="cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className="cursor-pointer rounded-xl bg-agro-900 px-4 py-2 text-sm font-semibold text-white hover:bg-agro-800 disabled:opacity-60"
            >
              {editingProduct ? 'Salvar alterações' : 'Cadastrar produto'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Stock movement modal */}
      <Modal
        open={Boolean(stockModalProduct)}
        onClose={() => setStockModalProduct(null)}
        title="Movimentar estoque"
        subtitle={
          stockModalProduct
            ? `${stockModalProduct.name} · Atual: ${formatNumber(stockModalProduct.stock)} ${
                stockModalProduct.unit
              }`
            : undefined
        }
        size="md"
      >
        {stockModalProduct ? (
          <form onSubmit={(event) => void handleSubmitStock(event)} className="space-y-4">
            {stockError ? (
              <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-800 ring-1 ring-red-200">
                {stockError}
              </div>
            ) : null}

            <div className="grid grid-cols-3 gap-2">
              {(['entrada', 'saida', 'ajuste'] as ManualMovementType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setMovementType(type)}
                  className={`cursor-pointer rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                    movementType === type
                      ? 'border-agro-900 bg-agro-900 text-white'
                      : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  {MOVEMENT_TYPE_LABELS[type]}
                </button>
              ))}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700" htmlFor="mov-qty">
                {movementType === 'ajuste'
                  ? `Novo saldo (${stockModalProduct.unit})`
                  : `Quantidade (${stockModalProduct.unit})`}
              </label>
              <input
                id="mov-qty"
                type="text"
                inputMode="decimal"
                required
                value={movementQty}
                onChange={(event) => setMovementQty(event.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl bg-stone-50 px-3.5 py-2.5 text-sm">
              <span className="text-stone-600">Saldo resultante:</span>
              <span
                className={`font-bold tabular-nums ${
                  stockPreview < 0
                    ? 'text-red-700'
                    : stockPreview <= stockModalProduct.minStock
                      ? 'text-amber-800'
                      : 'text-agro-900'
                }`}
              >
                {formatNumber(stockPreview)} {stockModalProduct.unit}
              </span>
            </div>

            <div>
              <label
                className="mb-1 block text-xs font-semibold text-stone-700"
                htmlFor="mov-reason"
              >
                Motivo / observação
              </label>
              <input
                id="mov-reason"
                type="text"
                value={movementReason}
                onChange={(event) => setMovementReason(event.target.value)}
                placeholder="Ex.: Compra fornecedor, avaria, contagem física..."
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              />
            </div>

            <div className="flex justify-end gap-2.5 border-t border-stone-200 pt-4">
              <button
                type="button"
                onClick={() => setStockModalProduct(null)}
                className="cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="cursor-pointer rounded-xl bg-agro-900 px-4 py-2 text-sm font-semibold text-white hover:bg-agro-800 disabled:opacity-60"
              >
                Confirmar movimentação
              </button>
            </div>
          </form>
        ) : null}
      </Modal>
      <RestockModal
        open={restockModalOpen}
        onClose={() => setRestockModalOpen(false)}
        products={products}
        storeName={settings.storeName}
      />
    </div>
  )
}
