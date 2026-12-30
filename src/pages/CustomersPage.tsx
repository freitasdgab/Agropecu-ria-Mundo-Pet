import { useMemo, useState, type FormEvent } from 'react'
import {
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  FileSpreadsheet,
  MessageCircle,
  PawPrint,
  Phone,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react'
import { EmptyState } from '../components/ui/EmptyState.tsx'
import { Modal } from '../components/ui/Modal.tsx'
import { useStore } from '../context/StoreContext.tsx'
import {
  PAYMENT_METHOD_LABELS,
  downloadTextFile,
  escapeCsvCell,
  formatCurrency,
  formatDateTime,
  normalizeText,
  roundMoney,
  todayIsoDate,
} from '../lib/format.ts'
import { buildDebtReminderUrl } from '../lib/receipt.ts'
import type { Customer, Sale } from '../types/domain.ts'

interface CustomerFormState {
  name: string
  phone: string
  email: string
  document: string
  address: string
  petInfo: string
  notes: string
}

const EMPTY_FORM: CustomerFormState = {
  name: '',
  phone: '',
  email: '',
  document: '',
  address: '',
  petInfo: '',
  notes: '',
}

interface CustomerMetrics {
  purchaseCount: number
  totalSpent: number
  pendingTotal: number
  pendingCount: number
  lastPurchaseAt?: string
  sales: Sale[]
}

export function CustomersPage() {
  const {
    customers,
    sales,
    settings,
    busy,
    addCustomer,
    editCustomer,
    removeCustomer,
    toggleSalePaid,
  } = useStore()

  const [search, setSearch] = useState('')
  const [onlyPending, setOnlyPending] = useState(false)

  const [formModalOpen, setFormModalOpen] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null)
  const [form, setForm] = useState<CustomerFormState>(EMPTY_FORM)
  const [formError, setFormError] = useState<string | null>(null)

  const [historyCustomer, setHistoryCustomer] = useState<Customer | null>(null)

  const metricsByCustomer = useMemo(() => {
    const map = new Map<string, CustomerMetrics>()
    for (const customer of customers) {
      map.set(customer.id, {
        purchaseCount: 0,
        totalSpent: 0,
        pendingTotal: 0,
        pendingCount: 0,
        sales: [],
      })
    }

    for (const sale of sales) {
      if (!sale.customerId) continue
      const bucket = map.get(sale.customerId)
      if (!bucket) continue
      bucket.sales.push(sale)
      if (sale.status === 'concluida') {
        bucket.purchaseCount += 1
        bucket.totalSpent = roundMoney(bucket.totalSpent + sale.total)
        if (!sale.paid) {
          bucket.pendingCount += 1
          bucket.pendingTotal = roundMoney(bucket.pendingTotal + sale.total)
        }
        if (!bucket.lastPurchaseAt || sale.soldAt > bucket.lastPurchaseAt) {
          bucket.lastPurchaseAt = sale.soldAt
        }
      }
    }

    return map
  }, [customers, sales])

  const totalPendingAll = useMemo(() => {
    let sum = 0
    for (const metrics of metricsByCustomer.values()) {
      sum += metrics.pendingTotal
    }
    return roundMoney(sum)
  }, [metricsByCustomer])

  const filteredCustomers = useMemo(() => {
    const query = normalizeText(search)
    return customers.filter((customer) => {
      const metrics = metricsByCustomer.get(customer.id)
      if (onlyPending && (!metrics || metrics.pendingTotal <= 0)) return false
      if (!query) return true
      const haystack = normalizeText(
        `${customer.name} ${customer.phone} ${customer.email ?? ''} ${customer.petInfo ?? ''} ${
          customer.address ?? ''
        } ${customer.document ?? ''}`
      )
      return haystack.includes(query)
    })
  }, [customers, metricsByCustomer, search, onlyPending])

  const openCreateModal = () => {
    setEditingCustomer(null)
    setForm(EMPTY_FORM)
    setFormError(null)
    setFormModalOpen(true)
  }

  const openEditModal = (customer: Customer) => {
    setEditingCustomer(customer)
    setForm({
      name: customer.name,
      phone: customer.phone,
      email: customer.email ?? '',
      document: customer.document ?? '',
      address: customer.address ?? '',
      petInfo: customer.petInfo ?? '',
      notes: customer.notes ?? '',
    })
    setFormError(null)
    setFormModalOpen(true)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)

    const name = form.name.trim()
    const phone = form.phone.trim()
    if (!name) {
      setFormError('Informe o nome do cliente.')
      return
    }
    if (!phone) {
      setFormError('Informe o telefone ou WhatsApp.')
      return
    }

    try {
      if (editingCustomer) {
        await editCustomer({
          id: editingCustomer.id,
          name,
          phone,
          email: form.email || undefined,
          document: form.document || undefined,
          address: form.address || undefined,
          petInfo: form.petInfo || undefined,
          notes: form.notes || undefined,
        })
      } else {
        await addCustomer({
          name,
          phone,
          email: form.email || undefined,
          document: form.document || undefined,
          address: form.address || undefined,
          petInfo: form.petInfo || undefined,
          notes: form.notes || undefined,
        })
      }
      setFormModalOpen(false)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível salvar o cliente.')
    }
  }

  const handleDelete = (customer: Customer) => {
    const confirmed = window.confirm(
      `Remover "${customer.name}"? As vendas já registradas continuarão no histórico.`
    )
    if (!confirmed) return
    void removeCustomer(customer.id)
  }

  const handleExportCsv = () => {
    const header = [
      'Nome',
      'Telefone',
      'E-mail',
      'CPF/CNPJ',
      'Endereço',
      'Pets / Criação',
      'Compras',
      'Total gasto (R$)',
      'Fiado pendente (R$)',
      'Última compra',
    ]
    const rows = filteredCustomers.map((c) => {
      const m = metricsByCustomer.get(c.id)
      return [
        c.name,
        c.phone,
        c.email ?? '',
        c.document ?? '',
        c.address ?? '',
        c.petInfo ?? '',
        m?.purchaseCount ?? 0,
        (m?.totalSpent ?? 0).toFixed(2).replace('.', ','),
        (m?.pendingTotal ?? 0).toFixed(2).replace('.', ','),
        m?.lastPurchaseAt ? formatDateTime(m.lastPurchaseAt) : '',
      ]
    })
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => escapeCsvCell(cell)).join(';'))
      .join('\r\n')
    downloadTextFile(
      `mundo-pet-clientes-${todayIsoDate()}.csv`,
      `\uFEFF${csv}`,
      'text/csv;charset=utf-8'
    )
  }

  const activeHistoryMetrics = historyCustomer
    ? metricsByCustomer.get(historyCustomer.id)
    : undefined

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Clientes</h1>
          <p className="mt-1 text-sm text-stone-600">
            {customers.length} {customers.length === 1 ? 'cliente cadastrado' : 'clientes cadastrados'}
            {totalPendingAll > 0 ? (
              <>
                {' '}
                ·{' '}
                <span className="font-semibold text-amber-800">
                  {formatCurrency(totalPendingAll)} pendente (fiado)
                </span>
              </>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredCustomers.length === 0}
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
            Novo cliente
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nome, telefone, endereço ou pet/criação..."
            className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pl-9 pr-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
          />
        </div>

        <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 text-sm font-medium text-stone-700">
          <input
            type="checkbox"
            checked={onlyPending}
            onChange={(event) => setOnlyPending(event.target.checked)}
            className="h-4 w-4 rounded border-stone-300 accent-agro-900"
          />
          Com pendência (fiado)
        </label>
      </div>

      {/* List */}
      {filteredCustomers.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="Nenhum cliente encontrado"
          description={
            customers.length === 0
              ? 'Cadastre seus clientes para acompanhar compras recorrentes, informações dos pets e controle de fiado.'
              : 'Tente ajustar a busca ou desmarcar o filtro de pendências.'
          }
          action={
            customers.length === 0 ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-agro-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-agro-800"
              >
                <Plus className="h-4 w-4" />
                Cadastrar cliente
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
          <div className="table-region">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-600">
                <tr>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Contato</th>
                  <th className="px-4 py-3 text-right">Compras</th>
                  <th className="px-4 py-3 text-right">Total gasto</th>
                  <th className="px-4 py-3 text-right">Fiado</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredCustomers.map((customer) => {
                  const metrics = metricsByCustomer.get(customer.id)
                  const hasPending = (metrics?.pendingTotal ?? 0) > 0

                  return (
                    <tr key={customer.id} className="hover:bg-stone-50/80">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-stone-900">{customer.name}</div>
                        {customer.petInfo ? (
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-stone-500">
                            <PawPrint className="h-3 w-3 shrink-0 text-agro-700" />
                            <span>{customer.petInfo}</span>
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-sm text-stone-800">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                          <span>{customer.phone}</span>
                        </div>
                        {customer.address ? (
                          <div className="mt-0.5 text-xs text-stone-500">{customer.address}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <span className="font-medium text-stone-900">
                          {metrics?.purchaseCount ?? 0}
                        </span>
                        {metrics?.lastPurchaseAt ? (
                          <div className="text-[11px] text-stone-500">
                            últ. {formatDateTime(metrics.lastPurchaseAt).split(' ')[0]}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-stone-900 tabular-nums">
                        {formatCurrency(metrics?.totalSpent ?? 0)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {hasPending ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                            <Clock className="h-3 w-3" />
                            {formatCurrency(metrics?.pendingTotal ?? 0)}
                          </span>
                        ) : (
                          <span className="text-xs text-stone-400">Em dia</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {hasPending && metrics ? (
                            <a
                              href={buildDebtReminderUrl(
                                customer.name,
                                customer.phone,
                                metrics.sales.filter((s) => s.status === 'concluida' && !s.paid),
                                metrics.pendingTotal,
                                settings
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Enviar resumo de fiado no WhatsApp"
                              className="inline-flex h-8 cursor-pointer items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-emerald-800 transition hover:bg-emerald-100"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => setHistoryCustomer(customer)}
                            title="Histórico de compras"
                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Histórico
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(customer)}
                            aria-label={`Editar ${customer.name}`}
                            title="Editar cliente"
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDelete(customer)}
                            aria-label={`Excluir ${customer.name}`}
                            title="Excluir cliente"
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
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        title={editingCustomer ? 'Editar cliente' : 'Novo cliente'}
        subtitle="Cadastre dados de contato e informações sobre pets ou criação."
        size="lg"
      >
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          {formError ? (
            <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-800 ring-1 ring-red-200">
              {formError}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700" htmlFor="cli-name">
                Nome completo *
              </label>
              <input
                id="cli-name"
                type="text"
                required
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="Ex.: Mariana Oliveira"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              />
            </div>

            <div>
              <label
                className="mb-1 block text-xs font-semibold text-stone-700"
                htmlFor="cli-phone"
              >
                Telefone / WhatsApp *
              </label>
              <input
                id="cli-phone"
                type="tel"
                required
                value={form.phone}
                onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))}
                placeholder="(11) 99999-0000"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                className="mb-1 block text-xs font-semibold text-stone-700"
                htmlFor="cli-email"
              >
                E-mail
              </label>
              <input
                id="cli-email"
                type="email"
                value={form.email}
                onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
                placeholder="cliente@exemplo.com"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700" htmlFor="cli-doc">
                CPF / CNPJ
              </label>
              <input
                id="cli-doc"
                type="text"
                value={form.document}
                onChange={(event) => setForm((prev) => ({ ...prev, document: event.target.value }))}
                placeholder="Opcional"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              />
            </div>
          </div>

          <div>
            <label
              className="mb-1 block text-xs font-semibold text-stone-700"
              htmlFor="cli-address"
            >
              Endereço / propriedade
            </label>
            <input
              id="cli-address"
              type="text"
              value={form.address}
              onChange={(event) => setForm((prev) => ({ ...prev, address: event.target.value }))}
              placeholder="Rua, número, bairro, sítio ou fazenda..."
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700" htmlFor="cli-pet">
              Pets / Criação
            </label>
            <input
              id="cli-pet"
              type="text"
              value={form.petInfo}
              onChange={(event) => setForm((prev) => ({ ...prev, petInfo: event.target.value }))}
              placeholder="Ex.: 2 cães (Thor e Mel), gata Luna, gado de corte..."
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700" htmlFor="cli-notes">
              Observações
            </label>
            <textarea
              id="cli-notes"
              rows={2}
              value={form.notes}
              onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
              placeholder="Preferência de pagamento, entregas, recorrência..."
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-stone-200 pt-4">
            <button
              type="button"
              onClick={() => setFormModalOpen(false)}
              className="cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className="cursor-pointer rounded-xl bg-agro-900 px-4 py-2 text-sm font-semibold text-white hover:bg-agro-800 disabled:opacity-60"
            >
              {editingCustomer ? 'Salvar alterações' : 'Cadastrar cliente'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Customer Purchase History Modal */}
      <Modal
        open={Boolean(historyCustomer)}
        onClose={() => setHistoryCustomer(null)}
        title={historyCustomer ? `Histórico · ${historyCustomer.name}` : 'Histórico'}
        subtitle={
          historyCustomer
            ? `${historyCustomer.phone}${
                historyCustomer.petInfo ? ` · ${historyCustomer.petInfo}` : ''
              }`
            : undefined
        }
        size="lg"
      >
        {historyCustomer && activeHistoryMetrics ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                <p className="text-xs text-stone-500">Compras</p>
                <p className="mt-0.5 text-lg font-bold text-stone-900 tabular-nums">
                  {activeHistoryMetrics.purchaseCount}
                </p>
              </div>
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                <p className="text-xs text-stone-500">Total gasto</p>
                <p className="mt-0.5 text-lg font-bold text-agro-900 tabular-nums">
                  {formatCurrency(activeHistoryMetrics.totalSpent)}
                </p>
              </div>
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                <p className="text-xs text-stone-500">Fiado pendente</p>
                <p
                  className={`mt-0.5 text-lg font-bold tabular-nums ${
                    activeHistoryMetrics.pendingTotal > 0 ? 'text-amber-800' : 'text-stone-900'
                  }`}
                >
                  {formatCurrency(activeHistoryMetrics.pendingTotal)}
                </p>
              </div>
            </div>

            {historyCustomer.notes ? (
              <p className="rounded-xl bg-agro-50/70 px-3.5 py-2 text-xs text-agro-900">
                <strong>Obs.:</strong> {historyCustomer.notes}
              </p>
            ) : null}

            {activeHistoryMetrics.pendingTotal > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                <span>
                  {activeHistoryMetrics.pendingCount}{' '}
                  {activeHistoryMetrics.pendingCount === 1
                    ? 'compra em aberto'
                    : 'compras em aberto'}{' '}
                  ({formatCurrency(activeHistoryMetrics.pendingTotal)})
                </span>
                <a
                  href={buildDebtReminderUrl(
                    historyCustomer.name,
                    historyCustomer.phone,
                    activeHistoryMetrics.sales.filter(
                      (s) => s.status === 'concluida' && !s.paid
                    ),
                    activeHistoryMetrics.pendingTotal,
                    settings
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Cobrar no WhatsApp
                </a>
              </div>
            ) : null}

            {activeHistoryMetrics.sales.length === 0 ? (
              <div className="rounded-xl bg-stone-50 px-4 py-8 text-center text-sm text-stone-500">
                Nenhuma venda vinculada a este cliente ainda.
              </div>
            ) : (
              <ul className="divide-y divide-stone-200 rounded-xl border border-stone-200">
                {activeHistoryMetrics.sales.map((sale) => (
                  <li key={sale.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-stone-900 tabular-nums">#{sale.code}</span>
                        <span className="text-xs text-stone-500">
                          {formatDateTime(sale.soldAt)}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            sale.status === 'cancelada'
                              ? 'bg-stone-200 text-stone-600 line-through'
                              : sale.paid
                                ? 'bg-agro-50 text-agro-800'
                                : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {PAYMENT_METHOD_LABELS[sale.paymentMethod]}
                          {sale.status === 'cancelada'
                            ? ' · Cancelada'
                            : !sale.paid
                              ? ' · Pendente'
                              : ' · Pago'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-stone-600">
                        {sale.items.map((item) => `${item.quantity}x ${item.productName}`).join(', ')}
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span
                        className={`text-sm font-bold tabular-nums ${
                          sale.status === 'cancelada'
                            ? 'text-stone-400 line-through'
                            : 'text-stone-900'
                        }`}
                      >
                        {formatCurrency(sale.total)}
                      </span>
                      {sale.status === 'concluida' && !sale.paid ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void toggleSalePaid(sale.id, true)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-agro-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-agro-800 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Dar baixa
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
