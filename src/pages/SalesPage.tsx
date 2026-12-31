import { useMemo, useState } from 'react'
import {
  Ban,
  CheckCircle2,
  Clock,
  Eye,
  FileSpreadsheet,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingCart,
  Trash2,
} from 'lucide-react'
import { EmptyState } from '../components/ui/EmptyState.tsx'
import { QuantityInput } from '../components/sales/QuantityInput.tsx'
import { Modal } from '../components/ui/Modal.tsx'
import { useStore } from '../context/StoreContext.tsx'
import {
  PAYMENT_METHOD_LABELS,
  PRODUCT_CATEGORIES,
  downloadTextFile,
  escapeCsvCell,
  formatCurrency,
  formatDateTime,
  formatNumber,
  normalizeText,
  roundMoney,
  roundQuantity,
  todayIsoDate,
} from '../lib/format.ts'
import { buildWhatsappShareUrl, printSaleReceipt } from '../lib/receipt.ts'
import type { PaymentMethod, Product, Sale } from '../types/domain.ts'

interface CartItem {
  productId: string
  quantity: number
  unitPriceText: string
}

function parseDecimal(value: string): number {
  const trimmed = value.trim()
  if (!trimmed) return 0
  const normalized = trimmed.includes(',')
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : 0
}

function toInputText(value: number): string {
  return value.toFixed(2).replace('.', ',')
}

const PAYMENT_METHODS: PaymentMethod[] = ['pix', 'dinheiro', 'debito', 'credito', 'fiado']

export function SalesPage() {
  const {
    products,
    customers,
    sales,
    settings,
    busy,
    registerSale,
    cancelExistingSale,
    toggleSalePaid,
  } = useStore()

  const [subTab, setSubTab] = useState<'nova' | 'historico'>('nova')

  // POS / New sale state
  const [productSearch, setProductSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('todas')
  const [cart, setCart] = useState<CartItem[]>([])
  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix')
  const [paid, setPaid] = useState(true)
  const [discountText, setDiscountText] = useState('')
  const [cashReceivedText, setCashReceivedText] = useState('')
  const [saleDate, setSaleDate] = useState(todayIsoDate())
  const [notes, setNotes] = useState('')
  const [posError, setPosError] = useState<string | null>(null)

  // History state
  const [historySearch, setHistorySearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'todas' | 'concluida' | 'cancelada'>('todas')
  const [paymentFilter, setPaymentFilter] = useState<string>('todos')
  const [onlyPending, setOnlyPending] = useState(false)
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null)
  const [lastCompletedSale, setLastCompletedSale] = useState<Sale | null>(null)

  const customerPhoneMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const customer of customers) {
      map.set(customer.id, customer.phone)
    }
    return map
  }, [customers])

  const productMap = useMemo(() => {
    const map = new Map<string, Product>()
    for (const product of products) map.set(product.id, product)
    return map
  }, [products])

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of cart) map.set(item.productId, item.quantity)
    return map
  }, [cart])

  const catalogProducts = useMemo(() => {
    const query = normalizeText(productSearch)
    return products.filter((product) => {
      if (!product.active) return false
      if (categoryFilter !== 'todas' && product.category !== categoryFilter) return false
      if (!query) return true
      return normalizeText(`${product.sku} ${product.name} ${product.category}`).includes(query)
    })
  }, [products, productSearch, categoryFilter])

  const cartTotals = useMemo(() => {
    let subtotal = 0
    let totalCost = 0

    const enriched = cart
      .map((item) => {
        const product = productMap.get(item.productId)
        if (!product) return null
        const unitPrice = Math.max(0, parseDecimal(item.unitPriceText))
        const lineSubtotal = roundMoney(unitPrice * item.quantity)
        subtotal += lineSubtotal
        totalCost += product.costPrice * item.quantity
        return {
          ...item,
          product,
          unitPrice,
          lineSubtotal,
        }
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null)

    subtotal = roundMoney(subtotal)
    const rawDiscount = Math.max(0, parseDecimal(discountText))
    const discount = roundMoney(Math.min(rawDiscount, subtotal))
    const total = roundMoney(subtotal - discount)
    const estimatedProfit = roundMoney(total - totalCost)

    return { enriched, subtotal, discount, total, estimatedProfit }
  }, [cart, productMap, discountText])

  const addToCart = (product: Product) => {
    setPosError(null)
    if (product.stock <= 0) {
      setPosError(`"${product.name}" está sem estoque disponível.`)
      return
    }
    setCart((prev) => {
      const existing = prev.find((item) => item.productId === product.id)
      if (!existing) {
        return [
          ...prev,
          {
            productId: product.id,
            quantity: Math.min(1, product.stock),
            unitPriceText: toInputText(product.salePrice),
          },
        ]
      }
      const nextQty = roundQuantity(existing.quantity + 1)
      if (nextQty > product.stock) {
        setPosError(
          `Limite de estoque atingido para "${product.name}" (${formatNumber(product.stock)} ${
            product.unit
          }).`
        )
        return prev
      }
      return prev.map((item) =>
        item.productId === product.id ? { ...item, quantity: nextQty } : item
      )
    })
  }

  const updateCartQty = (productId: string, delta: number) => {
    setPosError(null)
    const product = productMap.get(productId)
    if (!product) return

    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId) return item
          const nextQty = roundQuantity(item.quantity + delta)
          if (nextQty <= 0) return null
          if (nextQty > product.stock) {
            setPosError(
              `Estoque máximo para "${product.name}": ${formatNumber(product.stock)} ${
                product.unit
              }.`
            )
            return item
          }
          return { ...item, quantity: nextQty }
        })
        .filter((item): item is CartItem => item !== null)
    )
  }

  const setCartQty = (productId: string, quantity: number) => {
    const product = productMap.get(productId)
    if (!product) return
    setPosError(
      quantity > product.stock
        ? `Estoque máximo para "${product.name}": ${formatNumber(product.stock, 3)}.`
        : null
    )
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId
          ? { ...item, quantity: Math.min(quantity, product.stock) }
          : item
      )
    )
  }

  const updateCartPrice = (productId: string, unitPriceText: string) => {
    setCart((prev) =>
      prev.map((item) => (item.productId === productId ? { ...item, unitPriceText } : item))
    )
  }

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId))
  }

  const handlePaymentMethodChange = (method: PaymentMethod) => {
    setPaymentMethod(method)
    setPaid(method !== 'fiado')
  }

  const clearCart = () => {
    setCart([])
    setDiscountText('')
    setCashReceivedText('')
    setNotes('')
    setSelectedCustomerId('')
    setPaymentMethod('pix')
    setPaid(true)
    setSaleDate(todayIsoDate())
    setPosError(null)
  }

  const handleFinalizeSale = async () => {
    setPosError(null)
    if (cartTotals.enriched.length === 0) {
      setPosError('Adicione pelo menos um produto no carrinho.')
      return
    }

    const now = new Date()
    const timePart = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
      2,
      '0'
    )}:00`
    const soldAt = saleDate ? new Date(`${saleDate}T${timePart}`).toISOString() : now.toISOString()

    try {
      const created = await registerSale({
        customerId: selectedCustomerId || undefined,
        items: cartTotals.enriched.map((line) => ({
          productId: line.productId,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
        })),
        discount: cartTotals.discount,
        paymentMethod,
        paid,
        notes: notes || undefined,
        soldAt,
      })
      clearCart()
      setLastCompletedSale(created)
    } catch (err) {
      setPosError(err instanceof Error ? err.message : 'Não foi possível finalizar a venda.')
    }
  }

  // History filtering
  const filteredSales = useMemo(() => {
    const query = normalizeText(historySearch)
    return sales.filter((sale) => {
      if (statusFilter !== 'todas' && sale.status !== statusFilter) return false
      if (paymentFilter !== 'todos' && sale.paymentMethod !== paymentFilter) return false
      if (onlyPending && (sale.paid || sale.status !== 'concluida')) return false
      if (!query) return true
      const itemNames = sale.items.map((item) => item.productName).join(' ')
      return normalizeText(`#${sale.code} ${sale.customerName} ${itemNames}`).includes(query)
    })
  }, [sales, historySearch, statusFilter, paymentFilter, onlyPending])

  const historySummary = useMemo(() => {
    const active = filteredSales.filter((sale) => sale.status === 'concluida')
    return {
      count: active.length,
      revenue: roundMoney(active.reduce((acc, sale) => acc + sale.total, 0)),
      profit: roundMoney(active.reduce((acc, sale) => acc + sale.estimatedProfit, 0)),
    }
  }, [filteredSales])

  const handleCancelSale = async (sale: Sale) => {
    const confirmed = window.confirm(
      `Cancelar a venda #${sale.code}? Os itens serão devolvidos automaticamente ao estoque.`
    )
    if (!confirmed) return
    await cancelExistingSale(sale.id)
    setSelectedSale((current) =>
      current && current.id === sale.id ? { ...current, status: 'cancelada' } : current
    )
  }

  const handleTogglePaid = async (sale: Sale) => {
    const nextPaid = !sale.paid
    await toggleSalePaid(sale.id, nextPaid)
    setSelectedSale((current) =>
      current && current.id === sale.id ? { ...current, paid: nextPaid } : current
    )
  }

  const handleExportCsv = () => {
    const header = [
      'Código',
      'Data',
      'Cliente',
      'Itens',
      'Subtotal (R$)',
      'Desconto (R$)',
      'Total (R$)',
      'Lucro est. (R$)',
      'Pagamento',
      'Pago',
      'Status',
      'Observações',
    ]
    const rows = filteredSales.map((sale) => [
      `#${sale.code}`,
      formatDateTime(sale.soldAt),
      sale.customerName,
      sale.items.map((item) => `${item.quantity}x ${item.productName}`).join(' | '),
      sale.subtotal.toFixed(2).replace('.', ','),
      sale.discount.toFixed(2).replace('.', ','),
      sale.total.toFixed(2).replace('.', ','),
      sale.estimatedProfit.toFixed(2).replace('.', ','),
      PAYMENT_METHOD_LABELS[sale.paymentMethod],
      sale.paid ? 'Sim' : 'Não',
      sale.status === 'concluida' ? 'Concluída' : 'Cancelada',
      sale.notes ?? '',
    ])
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => escapeCsvCell(cell)).join(';'))
      .join('\r\n')
    downloadTextFile(
      `mundo-pet-vendas-${todayIsoDate()}.csv`,
      `\uFEFF${csv}`,
      'text/csv;charset=utf-8'
    )
  }

  const cashChange = useMemo(() => {
    if (paymentMethod !== 'dinheiro') return null
    const received = parseDecimal(cashReceivedText)
    if (received <= 0) return null
    return roundMoney(received - cartTotals.total)
  }, [paymentMethod, cashReceivedText, cartTotals.total])

  const pendingCount = useMemo(
    () => sales.filter((sale) => sale.status === 'concluida' && !sale.paid).length,
    [sales]
  )

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Vendas</h1>
          <p className="mt-1 text-sm text-stone-600">
            Registro rápido com baixa automática de estoque
            {pendingCount > 0 ? (
              <>
                {' '}
                ·{' '}
                <span className="font-semibold text-amber-800">
                  {pendingCount} {pendingCount === 1 ? 'pendência' : 'pendências'} em fiado
                </span>
              </>
            ) : null}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setSubTab('nova')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
              subTab === 'nova'
                ? 'bg-agro-900 text-white'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <ShoppingCart className="h-4 w-4" />
            Nova venda
          </button>
          <button
            type="button"
            onClick={() => setSubTab('historico')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
              subTab === 'historico'
                ? 'bg-agro-900 text-white'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Receipt className="h-4 w-4" />
            Histórico ({sales.length})
          </button>
        </div>
      </div>

      {/* POS view */}
      {subTab === 'nova' ? (
        <div className="mx-auto flex max-w-3xl flex-col gap-5">
          {/* Product picker */}
          <section className="space-y-3">
            <div className="flex flex-col gap-2.5 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  value={productSearch}
                  onChange={(event) => setProductSearch(event.target.value)}
                  placeholder="Buscar produto por nome ou SKU..."
                  className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
                aria-label="Filtrar por categoria"
                className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm sm:w-44 focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              >
                <option value="todas">Todas categorias</option>
                {PRODUCT_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            {catalogProducts.length === 0 ? (
              <EmptyState
                icon={<Package className="h-6 w-6" />}
                title="Nenhum produto ativo disponível"
                description="Cadastre produtos ativos na aba Produtos e Estoque para começar a vender."
              />
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {catalogProducts.map((product) => {
                  const inCartQty = cartQtyMap.get(product.id) ?? 0
                  const outOfStock = product.stock <= 0
                  const remaining = roundQuantity(product.stock - inCartQty)

                  return (
                    <button
                      key={product.id}
                      type="button"
                      disabled={outOfStock}
                      onClick={() => addToCart(product)}
                      className={`group flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 text-left transition ${
                        outOfStock
                          ? 'cursor-not-allowed border-stone-200 bg-stone-50 opacity-60'
                          : inCartQty > 0
                            ? 'border-agro-400 bg-agro-50/60 shadow-2xs'
                            : 'border-stone-200 bg-white hover:border-agro-300 hover:shadow-2xs'
                      }`}
                    >
                      <div>
                        {product.photo ? (
                          <img src={product.photo} alt="" className="mb-2 h-24 w-full rounded-xl object-cover" />
                        ) : null}
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold leading-snug text-stone-900">
                            {product.name}
                          </p>
                          {inCartQty > 0 ? (
                            <span className="shrink-0 rounded-full bg-agro-900 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                              {formatNumber(inCartQty)}x
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs text-stone-500">
                          {product.sku} · {product.category}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-base font-bold text-agro-900 tabular-nums">
                          {formatCurrency(product.salePrice)}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                            outOfStock
                              ? 'bg-red-100 text-red-800'
                              : remaining <= product.minStock
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-stone-100 text-stone-700'
                          }`}
                        >
                          {outOfStock
                            ? 'Sem estoque'
                            : `Saldo: ${formatNumber(product.stock)} ${product.unit}`}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          {/* Cart panel */}
          <aside>
            <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-3">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="h-5 w-5 text-agro-800" />
                  <h2 className="text-base font-bold text-stone-900">Carrinho</h2>
                  <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-700 tabular-nums">
                    {cartTotals.enriched.length}
                  </span>
                </div>
                {cart.length > 0 ? (
                  <button
                    type="button"
                    onClick={clearCart}
                    className="cursor-pointer text-xs font-semibold text-red-700 hover:underline"
                  >
                    Limpar
                  </button>
                ) : null}
              </div>

              {posError ? (
                <div className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-800 ring-1 ring-red-200">
                  {posError}
                </div>
              ) : null}

              {lastCompletedSale && cart.length === 0 ? (
                <div className="space-y-2.5 rounded-xl border border-agro-200 bg-agro-50 p-3.5 text-xs text-agro-950">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">
                      Venda #{lastCompletedSale.code} registrada ({formatCurrency(lastCompletedSale.total)})
                    </span>
                    <button
                      type="button"
                      onClick={() => setLastCompletedSale(null)}
                      className="cursor-pointer font-semibold text-agro-800 underline"
                    >
                      Fechar
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const opened = printSaleReceipt(lastCompletedSale, settings)
                        if (!opened) {
                          window.alert(
                            'O navegador bloqueou a janela de impressão. Permita pop-ups para imprimir o recibo.'
                          )
                        }
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 font-semibold text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Imprimir recibo
                    </button>
                    <a
                      href={buildWhatsappShareUrl(
                        lastCompletedSale,
                        settings,
                        lastCompletedSale.customerId
                          ? customerPhoneMap.get(lastCompletedSale.customerId)
                          : undefined
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-agro-900 px-2.5 py-1.5 font-semibold text-white hover:bg-agro-800"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp
                    </a>
                  </div>
                </div>
              ) : null}

              {cartTotals.enriched.length === 0 ? (
                <div className="rounded-xl bg-stone-50 px-4 py-8 text-center text-sm text-stone-500">
                  Toque nos produtos acima para adicionar à venda.
                </div>
              ) : (
                <ul className="max-h-72 divide-y divide-stone-100 overflow-y-auto pr-1">
                  {cartTotals.enriched.map((line) => (
                    <li key={line.productId} className="space-y-2 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-stone-900">{line.product.name}</p>
                        <button
                          type="button"
                          onClick={() => removeFromCart(line.productId)}
                          aria-label={`Remover ${line.product.name}`}
                          className="cursor-pointer rounded-lg p-1 text-stone-400 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center rounded-xl border border-stone-300 bg-white">
                          <button
                            type="button"
                            onClick={() => updateCartQty(line.productId, -1)}
                            aria-label="Diminuir quantidade"
                            className="cursor-pointer px-2 py-1 text-stone-700 hover:bg-stone-100"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <QuantityInput
                            value={line.quantity}
                            label={`Quantidade de ${line.product.name}`}
                            onCommit={(quantity) => setCartQty(line.productId, quantity)}
                          />
                          <button
                            type="button"
                            onClick={() => updateCartQty(line.productId, 1)}
                            aria-label="Aumentar quantidade"
                            className="cursor-pointer px-2 py-1 text-stone-700 hover:bg-stone-100"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-stone-500">R$</span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={line.unitPriceText}
                            onChange={(event) =>
                              updateCartPrice(line.productId, event.target.value)
                            }
                            aria-label={`Preço unitário de ${line.product.name}`}
                            className="w-20 rounded-lg border border-stone-300 px-2 py-1 text-right text-xs font-medium tabular-nums focus:border-agro-600 focus:outline-none"
                          />
                        </div>

                        <span className="text-sm font-bold text-stone-900 tabular-nums">
                          {formatCurrency(line.lineSubtotal)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {/* Checkout fields */}
              <div className="space-y-3 border-t border-stone-200 pt-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      className="mb-1 block text-xs font-semibold text-stone-700"
                      htmlFor="sale-customer"
                    >
                      Cliente
                    </label>
                    <select
                      id="sale-customer"
                      value={selectedCustomerId}
                      onChange={(event) => setSelectedCustomerId(event.target.value)}
                      className="w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-sm focus:border-agro-600 focus:outline-none"
                    >
                      <option value="">Consumidor final</option>
                      {customers.map((customer) => (
                        <option key={customer.id} value={customer.id}>
                          {customer.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      className="mb-1 block text-xs font-semibold text-stone-700"
                      htmlFor="sale-date"
                    >
                      Data
                    </label>
                    <input
                      id="sale-date"
                      type="date"
                      value={saleDate}
                      onChange={(event) => setSaleDate(event.target.value)}
                      className="w-full rounded-xl border border-stone-300 px-2.5 py-2 text-sm focus:border-agro-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-stone-700">
                    Forma de pagamento
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {PAYMENT_METHODS.map((method) => (
                      <button
                        key={method}
                        type="button"
                        onClick={() => handlePaymentMethodChange(method)}
                        className={`cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                          paymentMethod === method
                            ? 'border-agro-900 bg-agro-900 text-white'
                            : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        {PAYMENT_METHOD_LABELS[method]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      className="mb-1 block text-xs font-semibold text-stone-700"
                      htmlFor="sale-discount"
                    >
                      Desconto (R$)
                    </label>
                    <input
                      id="sale-discount"
                      type="text"
                      inputMode="decimal"
                      value={discountText}
                      onChange={(event) => setDiscountText(event.target.value)}
                      placeholder="0,00"
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums focus:border-agro-600 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-end pb-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-stone-700">
                      <input
                        type="checkbox"
                        checked={paid}
                        onChange={(event) => setPaid(event.target.checked)}
                        className="h-4 w-4 rounded border-stone-300 accent-agro-900"
                      />
                      Venda paga
                    </label>
                  </div>
                </div>

                <input
                  type="text"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Observações (opcional)..."
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none"
                />
              </div>

              {/* Totals */}
              <div className="space-y-1.5 rounded-xl bg-stone-50 p-3.5 text-sm">
                <div className="flex justify-between text-stone-600">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatCurrency(cartTotals.subtotal)}</span>
                </div>
                {cartTotals.discount > 0 ? (
                  <div className="flex justify-between text-amber-800">
                    <span>Desconto</span>
                    <span className="tabular-nums">- {formatCurrency(cartTotals.discount)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between border-t border-stone-200 pt-1.5 text-lg font-bold text-stone-900">
                  <span>Total</span>
                  <span className="tabular-nums">{formatCurrency(cartTotals.total)}</span>
                </div>
                <div className="flex justify-between text-xs text-stone-500">
                  <span>Lucro estimado</span>
                  <span className="font-semibold text-agro-800 tabular-nums">
                    {formatCurrency(cartTotals.estimatedProfit)}
                  </span>
                </div>

                {paymentMethod === 'dinheiro' && cartTotals.total > 0 ? (
                  <div className="mt-2 space-y-1.5 border-t border-stone-200 pt-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="sale-cash-received"
                        className="text-xs font-semibold text-stone-700"
                      >
                        Valor recebido (R$)
                      </label>
                      <input
                        id="sale-cash-received"
                        type="text"
                        inputMode="decimal"
                        value={cashReceivedText}
                        onChange={(event) => setCashReceivedText(event.target.value)}
                        placeholder={toInputText(cartTotals.total)}
                        className="w-24 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-right text-xs font-semibold tabular-nums focus:border-agro-600 focus:outline-none"
                      />
                    </div>
                    {cashChange !== null ? (
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className={cashChange >= 0 ? 'text-agro-900' : 'text-red-700'}>
                          {cashChange >= 0 ? 'Troco' : 'Faltam'}
                        </span>
                        <span
                          className={`tabular-nums ${
                            cashChange >= 0 ? 'text-agro-900' : 'text-red-700'
                          }`}
                        >
                          {formatCurrency(Math.abs(cashChange))}
                        </span>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                disabled={busy || cartTotals.enriched.length === 0}
                onClick={() => void handleFinalizeSale()}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-agro-900 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-agro-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                Finalizar venda
              </button>
            </div>
          </aside>
        </div>
      ) : (
        /* History view */
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  value={historySearch}
                  onChange={(event) => setHistorySearch(event.target.value)}
                  placeholder="Buscar por #código, cliente ou produto..."
                  className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(event.target.value as 'todas' | 'concluida' | 'cancelada')
                }
                aria-label="Filtrar por status"
                className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm sm:w-40"
              >
                <option value="todas">Todos status</option>
                <option value="concluida">Concluídas</option>
                <option value="cancelada">Canceladas</option>
              </select>

              <select
                value={paymentFilter}
                onChange={(event) => setPaymentFilter(event.target.value)}
                aria-label="Filtrar por forma de pagamento"
                className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm sm:w-44"
              >
                <option value="todos">Todos pagamentos</option>
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {PAYMENT_METHOD_LABELS[method]}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3 text-xs text-stone-600">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-stone-700">
                <input
                  type="checkbox"
                  checked={onlyPending}
                  onChange={(event) => setOnlyPending(event.target.checked)}
                  className="h-4 w-4 rounded border-stone-300 accent-agro-900"
                />
                Apenas pendentes (fiado)
              </label>

              <div className="flex flex-wrap items-center gap-4">
                <span>
                  Concluídas: <strong className="text-stone-900">{historySummary.count}</strong>
                </span>
                <span>
                  Receita:{' '}
                  <strong className="text-stone-900 tabular-nums">
                    {formatCurrency(historySummary.revenue)}
                  </strong>
                </span>
                <span>
                  Lucro est.:{' '}
                  <strong className="text-agro-900 tabular-nums">
                    {formatCurrency(historySummary.profit)}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={filteredSales.length === 0}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  CSV
                </button>
              </div>
            </div>
          </div>

          {filteredSales.length === 0 ? (
            <EmptyState
              icon={<Receipt className="h-6 w-6" />}
              title="Nenhuma venda encontrada"
              description="Registre sua primeira venda na aba Nova venda ou ajuste os filtros."
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
              <div className="table-region">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-600">
                    <tr>
                      <th className="px-4 py-3">Venda</th>
                      <th className="px-4 py-3">Data</th>
                      <th className="px-4 py-3">Cliente</th>
                      <th className="px-4 py-3">Pagamento</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredSales.map((sale) => (
                      <tr key={sale.id} className="hover:bg-stone-50/80">
                        <td className="px-4 py-3">
                          <span className="font-bold text-stone-900 tabular-nums">
                            #{sale.code}
                          </span>
                          <div className="text-[11px] text-stone-500">
                            {sale.items.length} {sale.items.length === 1 ? 'item' : 'itens'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-stone-600">
                          {formatDateTime(sale.soldAt)}
                        </td>
                        <td className="px-4 py-3 font-medium text-stone-900">
                          {sale.customerName}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              sale.status === 'cancelada'
                                ? 'bg-stone-200 text-stone-600 line-through'
                                : sale.paid
                                  ? 'bg-agro-50 text-agro-900'
                                  : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {sale.status !== 'cancelada' && !sale.paid ? (
                              <Clock className="h-3 w-3" />
                            ) : null}
                            {PAYMENT_METHOD_LABELS[sale.paymentMethod]}
                            {sale.status === 'cancelada'
                              ? ' · Cancelada'
                              : !sale.paid
                                ? ' · Pendente'
                                : ''}
                          </span>
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-bold tabular-nums ${
                            sale.status === 'cancelada'
                              ? 'text-stone-400 line-through'
                              : 'text-stone-900'
                          }`}
                        >
                          {formatCurrency(sale.total)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setSelectedSale(sale)}
                              title="Ver detalhes"
                              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Detalhes
                            </button>
                            {sale.status === 'concluida' ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleTogglePaid(sale)}
                                  title={sale.paid ? 'Marcar como pendente' : 'Marcar como paga'}
                                  className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition disabled:opacity-50 ${
                                    sale.paid
                                      ? 'text-stone-500 hover:bg-amber-50 hover:text-amber-800'
                                      : 'text-agro-800 hover:bg-agro-50'
                                  }`}
                                >
                                  {sale.paid ? (
                                    <Clock className="h-4 w-4" />
                                  ) : (
                                    <CheckCircle2 className="h-4 w-4" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleCancelSale(sale)}
                                  title="Cancelar e devolver ao estoque"
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-red-600 transition hover:bg-red-50 hover:text-red-800 disabled:opacity-50"
                                >
                                  <Ban className="h-4 w-4" />
                                </button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sale details modal */}
      <Modal
        open={Boolean(selectedSale)}
        onClose={() => setSelectedSale(null)}
        title={selectedSale ? `Venda #${selectedSale.code}` : 'Detalhes da venda'}
        subtitle={
          selectedSale
            ? `${selectedSale.customerName} · ${formatDateTime(selectedSale.soldAt)}`
            : undefined
        }
        size="md"
      >
        {selectedSale ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-700">
                {PAYMENT_METHOD_LABELS[selectedSale.paymentMethod]}
              </span>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                  selectedSale.status === 'cancelada'
                    ? 'bg-stone-200 text-stone-700'
                    : selectedSale.paid
                      ? 'bg-agro-100 text-agro-900'
                      : 'bg-amber-100 text-amber-900'
                }`}
              >
                {selectedSale.status === 'cancelada'
                  ? 'Cancelada (estoque estornado)'
                  : selectedSale.paid
                    ? 'Pago'
                    : 'Pagamento pendente'}
              </span>
            </div>

            <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
              {selectedSale.items.map((item) => (
                <li
                  key={`${selectedSale.id}-${item.productId}`}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-medium text-stone-900">{item.productName}</p>
                    <p className="text-xs text-stone-500">
                      {formatNumber(item.quantity)} {item.unit} × {formatCurrency(item.unitPrice)}
                    </p>
                  </div>
                  <span className="font-semibold text-stone-900 tabular-nums">
                    {formatCurrency(item.subtotal)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="space-y-1.5 rounded-xl bg-stone-50 p-3.5 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatCurrency(selectedSale.subtotal)}</span>
              </div>
              {selectedSale.discount > 0 ? (
                <div className="flex justify-between text-amber-800">
                  <span>Desconto</span>
                  <span className="tabular-nums">- {formatCurrency(selectedSale.discount)}</span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-stone-200 pt-1.5 text-base font-bold text-stone-900">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(selectedSale.total)}</span>
              </div>
              <div className="flex justify-between text-xs text-stone-500">
                <span>Lucro estimado</span>
                <span className="font-semibold text-agro-800 tabular-nums">
                  {formatCurrency(selectedSale.estimatedProfit)}
                </span>
              </div>
            </div>

            {selectedSale.notes ? (
              <p className="rounded-xl bg-agro-50/70 px-3.5 py-2 text-xs text-agro-900">
                <strong>Obs.:</strong> {selectedSale.notes}
              </p>
            ) : null}

            <div className="flex flex-wrap justify-end gap-2 border-t border-stone-200 pt-4">
              <a
                href={buildWhatsappShareUrl(
                  selectedSale,
                  settings,
                  selectedSale.customerId
                    ? customerPhoneMap.get(selectedSale.customerId)
                    : undefined
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp
              </a>

              <button
                type="button"
                onClick={() => {
                  const opened = printSaleReceipt(selectedSale, settings)
                  if (!opened) {
                    window.alert(
                      'O navegador bloqueou a janela de impressão. Permita pop-ups para imprimir o recibo.'
                    )
                  }
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50"
              >
                <Printer className="h-4 w-4" />
                Imprimir recibo
              </button>

              {selectedSale.status === 'concluida' ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleTogglePaid(selectedSale)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-50"
                  >
                    {selectedSale.paid ? (
                      <>
                        <Clock className="h-4 w-4" />
                        Marcar pendente
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-agro-800" />
                        Dar baixa no pagamento
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCancelSale(selectedSale)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    <Ban className="h-4 w-4" />
                    Cancelar venda
                  </button>
                </>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
