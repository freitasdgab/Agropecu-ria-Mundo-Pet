import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  Edit3,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react'
import { CashClosing } from '../components/cash/CashClosing.tsx'
import { EmptyState } from '../components/ui/EmptyState.tsx'
import { Modal } from '../components/ui/Modal.tsx'
import { useStore } from '../context/StoreContext.tsx'
import {
  EXPENSE_CATEGORIES,
  downloadTextFile,
  escapeCsvCell,
  formatCurrency,
  formatDate,
  formatMonthLabel,
  normalizeText,
  roundMoney,
  todayIsoDate,
  toYearMonth,
} from '../lib/format.ts'
import type { Expense, ExpenseCategory } from '../types/domain.ts'

interface ExpenseFormState {
  description: string
  category: ExpenseCategory
  supplier: string
  amount: string
  dueDate: string
  paid: boolean
  notes: string
}

function createEmptyForm(): ExpenseFormState {
  return {
    description: '',
    category: 'Fornecedores',
    supplier: '',
    amount: '',
    dueDate: todayIsoDate(),
    paid: true,
    notes: '',
  }
}

function parseAmount(value: string): number {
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

export function CashFlowPage() {
  const {
    sales,
    expenses,
    products,
    busy,
    addExpense,
    editExpense,
    removeExpense,
    toggleExpensePaid,
  } = useStore()

  const [selectedMonth, setSelectedMonth] = useState(() => todayIsoDate().slice(0, 7))
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('todas')
  const [statusFilter, setStatusFilter] = useState<'todas' | 'paga' | 'pendente'>('todas')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)
  const [form, setForm] = useState<ExpenseFormState>(() => createEmptyForm())
  const [formError, setFormError] = useState<string | null>(null)

  const supplierSuggestions = useMemo(() => {
    const names = new Set<string>()
    for (const product of products) {
      if (product.supplier.trim()) names.add(product.supplier.trim())
    }
    for (const expense of expenses) {
      if (expense.supplier?.trim()) names.add(expense.supplier.trim())
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [products, expenses])

  const monthSummary = useMemo(() => {
    const monthSales = sales.filter(
      (sale) => sale.status === 'concluida' && toYearMonth(sale.soldAt) === selectedMonth
    )
    // Entradas contam no mês em que o dinheiro entrou (importa para o fiado)
    const paidSalesTotal = roundMoney(
      sales
        .filter(
          (s) =>
            s.status === 'concluida' &&
            s.paid &&
            toYearMonth(s.paidAt ?? s.soldAt) === selectedMonth
        )
        .reduce((acc, s) => acc + s.total, 0)
    )
    const pendingSalesTotal = roundMoney(
      monthSales.filter((s) => !s.paid).reduce((acc, s) => acc + s.total, 0)
    )
    const grossProfitTotal = roundMoney(
      monthSales.reduce((acc, s) => acc + s.estimatedProfit, 0)
    )

    const monthExpenses = expenses.filter((e) => e.dueDate.slice(0, 7) === selectedMonth)
    const paidExpensesTotal = roundMoney(
      monthExpenses.filter((e) => e.paid).reduce((acc, e) => acc + e.amount, 0)
    )
    const pendingExpensesTotal = roundMoney(
      monthExpenses.filter((e) => !e.paid).reduce((acc, e) => acc + e.amount, 0)
    )
    const supplierTotal = roundMoney(
      monthExpenses
        .filter((e) => e.category === 'Fornecedores')
        .reduce((acc, e) => acc + e.amount, 0)
    )
    const otherExpensesTotal = roundMoney(
      monthExpenses
        .filter((e) => e.category !== 'Fornecedores')
        .reduce((acc, e) => acc + e.amount, 0)
    )

    const cashBalance = roundMoney(paidSalesTotal - paidExpensesTotal)
    // O custo dos produtos já foi descontado no lucro de cada venda,
    // então a compra de fornecedores não entra de novo aqui
    const netProfitEstimate = roundMoney(grossProfitTotal - otherExpensesTotal)

    const categoryTotals = EXPENSE_CATEGORIES.map((category) => ({
      category,
      total: roundMoney(
        monthExpenses
          .filter((e) => e.category === category)
          .reduce((acc, e) => acc + e.amount, 0)
      ),
    })).filter((entry) => entry.total > 0)

    return {
      monthExpenses,
      paidSalesTotal,
      pendingSalesTotal,
      paidExpensesTotal,
      pendingExpensesTotal,
      supplierTotal,
      otherExpensesTotal,
      cashBalance,
      netProfitEstimate,
      categoryTotals,
    }
  }, [sales, expenses, selectedMonth])

  const filteredExpenses = useMemo(() => {
    const query = normalizeText(search)
    return monthSummary.monthExpenses.filter((expense) => {
      if (categoryFilter !== 'todas' && expense.category !== categoryFilter) return false
      if (statusFilter === 'paga' && !expense.paid) return false
      if (statusFilter === 'pendente' && expense.paid) return false
      if (!query) return true
      return normalizeText(
        `${expense.description} ${expense.category} ${expense.supplier ?? ''} ${expense.notes ?? ''}`
      ).includes(query)
    })
  }, [monthSummary.monthExpenses, search, categoryFilter, statusFilter])

  const openCreateModal = (defaultCategory: ExpenseCategory = 'Fornecedores') => {
    setEditingExpense(null)
    setForm({ ...createEmptyForm(), category: defaultCategory })
    setFormError(null)
    setModalOpen(true)
  }

  const openEditModal = (expense: Expense) => {
    setEditingExpense(expense)
    setForm({
      description: expense.description,
      category: expense.category,
      supplier: expense.supplier ?? '',
      amount: toInputText(expense.amount),
      dueDate: expense.dueDate,
      paid: expense.paid,
      notes: expense.notes ?? '',
    })
    setFormError(null)
    setModalOpen(true)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)

    const description = form.description.trim()
    if (!description) {
      setFormError('Informe a descrição da despesa ou pagamento.')
      return
    }
    const amount = parseAmount(form.amount)
    if (amount <= 0) {
      setFormError('Informe um valor maior que zero.')
      return
    }
    if (!form.dueDate) {
      setFormError('Informe a data de vencimento/pagamento.')
      return
    }

    try {
      if (editingExpense) {
        await editExpense({
          id: editingExpense.id,
          description,
          category: form.category,
          supplier: form.supplier || undefined,
          amount,
          dueDate: form.dueDate,
          paid: form.paid,
          notes: form.notes || undefined,
        })
      } else {
        await addExpense({
          description,
          category: form.category,
          supplier: form.supplier || undefined,
          amount,
          dueDate: form.dueDate,
          paid: form.paid,
          notes: form.notes || undefined,
        })
      }
      setModalOpen(false)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível salvar.')
    }
  }

  const handleDelete = (expense: Expense) => {
    if (!window.confirm(`Remover "${expense.description}" do fluxo de caixa?`)) return
    void removeExpense(expense.id)
  }

  const handleExportCsv = () => {
    const header = [
      'Data',
      'Descrição',
      'Categoria',
      'Fornecedor',
      'Valor (R$)',
      'Status',
      'Observações',
    ]
    const rows = filteredExpenses.map((e) => [
      formatDate(e.dueDate),
      e.description,
      e.category,
      e.supplier ?? '',
      e.amount.toFixed(2).replace('.', ','),
      e.paid ? 'Pago' : 'Pendente',
      e.notes ?? '',
    ])
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => escapeCsvCell(cell)).join(';'))
      .join('\r\n')
    downloadTextFile(
      `mundo-pet-caixa-${selectedMonth}.csv`,
      `\uFEFF${csv}`,
      'text/csv;charset=utf-8'
    )
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Fluxo de Caixa</h1>
          <p className="mt-1 text-sm text-stone-600">
            Entradas, pagamentos de fornecedores e despesas de {formatMonthLabel(selectedMonth)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={selectedMonth}
            onChange={(event) => setSelectedMonth(event.target.value)}
            aria-label="Selecionar mês"
            className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-800 focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
          />
          <button
            type="button"
            onClick={() => openCreateModal('Fornecedores')}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-agro-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-agro-800"
          >
            <Plus className="h-4 w-4" />
            Nova saída / fornecedor
          </button>
        </div>
      </div>

      <CashClosing />

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <CashCard
          label="Entradas recebidas"
          value={formatCurrency(monthSummary.paidSalesTotal)}
          hint={
            monthSummary.pendingSalesTotal > 0
              ? `Fiado a receber: ${formatCurrency(monthSummary.pendingSalesTotal)}`
              : 'Todas as vendas do mês pagas'
          }
          icon={<ArrowUpCircle className="h-5 w-5 text-agro-700" />}
          accent="bg-agro-50"
        />
        <CashCard
          label="Saídas pagas"
          value={formatCurrency(monthSummary.paidExpensesTotal)}
          hint={`Fornecedores: ${formatCurrency(monthSummary.supplierTotal)}`}
          icon={<ArrowDownCircle className="h-5 w-5 text-red-700" />}
          accent="bg-red-50"
        />
        <CashCard
          label="Saldo do caixa"
          value={formatCurrency(monthSummary.cashBalance)}
          hint={`Outras despesas: ${formatCurrency(monthSummary.otherExpensesTotal)}`}
          icon={
            <Wallet
              className={`h-5 w-5 ${
                monthSummary.cashBalance >= 0 ? 'text-emerald-700' : 'text-red-700'
              }`}
            />
          }
          accent={monthSummary.cashBalance >= 0 ? 'bg-emerald-50' : 'bg-red-50'}
        />
        <CashCard
          label="Contas a pagar"
          value={formatCurrency(monthSummary.pendingExpensesTotal)}
          hint={`Resultado líquido est.: ${formatCurrency(monthSummary.netProfitEstimate)}`}
          icon={<Clock className="h-5 w-5 text-amber-700" />}
          accent={monthSummary.pendingExpensesTotal > 0 ? 'bg-amber-50' : 'bg-stone-100'}
        />
      </div>

      {/* Category chips */}
      {monthSummary.categoryTotals.length > 0 ? (
        <div className="flex flex-wrap gap-2 rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-xs">
          {monthSummary.categoryTotals.map((entry) => (
            <button
              key={entry.category}
              type="button"
              onClick={() =>
                setCategoryFilter((prev) => (prev === entry.category ? 'todas' : entry.category))
              }
              className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition ${
                categoryFilter === entry.category
                  ? 'border-agro-900 bg-agro-900 text-white'
                  : entry.category === 'Fornecedores'
                    ? 'border-amber-200 bg-amber-50 text-amber-950 hover:bg-amber-100'
                    : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
              }`}
            >
              {entry.category}: {formatCurrency(entry.total)}
            </button>
          ))}
        </div>
      ) : null}

      {/* Filters */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por descrição, fornecedor ou observação..."
            className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(event) => setCategoryFilter(event.target.value)}
          aria-label="Filtrar por categoria"
          className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm sm:w-44"
        >
          <option value="todas">Todas categorias</option>
          {EXPENSE_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(event.target.value as 'todas' | 'paga' | 'pendente')
          }
          aria-label="Filtrar por status"
          className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm sm:w-36"
        >
          <option value="todas">Todos status</option>
          <option value="paga">Pagas</option>
          <option value="pendente">Pendentes</option>
        </select>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filteredExpenses.length === 0}
          className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-50"
        >
          <FileSpreadsheet className="h-4 w-4" />
          CSV
        </button>
      </div>

      {/* Expense table */}
      {filteredExpenses.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-6 w-6" />}
          title="Nenhuma saída registrada neste mês"
          description="Lance os pagamentos de fornecedores e demais despesas (aluguel, energia, água, salários) para acompanhar seu caixa real."
          action={
            <button
              type="button"
              onClick={() => openCreateModal('Fornecedores')}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-agro-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-agro-800"
            >
              <Plus className="h-4 w-4" />
              Lançar pagamento
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
          <div className="table-region">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-600">
                <tr>
                  <th className="px-4 py-3">Data</th>
                  <th className="px-4 py-3">Descrição</th>
                  <th className="px-4 py-3">Categoria</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Valor</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredExpenses.map((expense) => (
                  <tr key={expense.id} className="hover:bg-stone-50/80">
                    <td className="px-4 py-3 text-xs text-stone-600 tabular-nums">
                      {formatDate(expense.dueDate)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-stone-900">{expense.description}</p>
                      <div className="text-xs text-stone-500">
                        {expense.supplier ? <span>Fornecedor: {expense.supplier}</span> : null}
                        {expense.supplier && expense.notes ? <span> · </span> : null}
                        {expense.notes ? <span>{expense.notes}</span> : null}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          expense.category === 'Fornecedores'
                            ? 'bg-amber-100 text-amber-950'
                            : 'bg-stone-100 text-stone-700'
                        }`}
                      >
                        {expense.category}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          expense.paid
                            ? 'bg-agro-50 text-agro-900'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {expense.paid ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <Clock className="h-3 w-3" />
                        )}
                        {expense.paid ? 'Pago' : 'Pendente'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-stone-900 tabular-nums">
                      {formatCurrency(expense.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void toggleExpensePaid(expense.id, !expense.paid)}
                          title={expense.paid ? 'Marcar como pendente' : 'Marcar como paga'}
                          className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition disabled:opacity-50 ${
                            expense.paid
                              ? 'text-stone-500 hover:bg-amber-50 hover:text-amber-800'
                              : 'text-agro-800 hover:bg-agro-50'
                          }`}
                        >
                          {expense.paid ? (
                            <Clock className="h-4 w-4" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(expense)}
                          aria-label={`Editar ${expense.description}`}
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDelete(expense)}
                          aria-label={`Excluir ${expense.description}`}
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-red-600 hover:bg-red-50 hover:text-red-800 disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Expense modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingExpense ? 'Editar saída / despesa' : 'Nova saída / pagamento'}
        subtitle="Registre valores pagos a fornecedores e despesas da loja."
        size="md"
      >
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          {formError ? (
            <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-800 ring-1 ring-red-200">
              {formError}
            </div>
          ) : null}

          <div>
            <label
              className="mb-1 block text-xs font-semibold text-stone-700"
              htmlFor="exp-desc"
            >
              Descrição *
            </label>
            <input
              id="exp-desc"
              type="text"
              required
              value={form.description}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, description: event.target.value }))
              }
              placeholder="Ex.: Pedido de ração Golden / Energia / Aluguel"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                className="mb-1 block text-xs font-semibold text-stone-700"
                htmlFor="exp-cat"
              >
                Categoria
              </label>
              <select
                id="exp-cat"
                value={form.category}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, category: event.target.value as ExpenseCategory }))
                }
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm focus:border-agro-600 focus:outline-none"
              >
                {EXPENSE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                className="mb-1 block text-xs font-semibold text-stone-700"
                htmlFor="exp-amount"
              >
                Valor (R$) *
              </label>
              <input
                id="exp-amount"
                type="text"
                inputMode="decimal"
                required
                value={form.amount}
                onChange={(event) => setForm((prev) => ({ ...prev, amount: event.target.value }))}
                placeholder="0,00"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums focus:border-agro-600 focus:outline-none"
              />
            </div>
          </div>

          {form.category === 'Fornecedores' ? (
            <div>
              <label
                className="mb-1 block text-xs font-semibold text-stone-700"
                htmlFor="exp-supplier"
              >
                Fornecedor
              </label>
              <input
                id="exp-supplier"
                type="text"
                list="supplier-suggestions"
                value={form.supplier}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, supplier: event.target.value }))
                }
                placeholder="Ex.: Distribuidora Pet Sul"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none"
              />
              <datalist id="supplier-suggestions">
                {supplierSuggestions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                className="mb-1 block text-xs font-semibold text-stone-700"
                htmlFor="exp-date"
              >
                Data / vencimento *
              </label>
              <input
                id="exp-date"
                type="date"
                required
                value={form.dueDate}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, dueDate: event.target.value }))
                }
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-stone-700">
                <input
                  type="checkbox"
                  checked={form.paid}
                  onChange={(event) => setForm((prev) => ({ ...prev, paid: event.target.checked }))}
                  className="h-4 w-4 rounded border-stone-300 accent-agro-900"
                />
                Já foi pago
              </label>
            </div>
          </div>

          <div>
            <label
              className="mb-1 block text-xs font-semibold text-stone-700"
              htmlFor="exp-notes"
            >
              Observações
            </label>
            <textarea
              id="exp-notes"
              rows={2}
              value={form.notes}
              onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
              placeholder="Boleto, Pix, número da nota..."
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-stone-200 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className="cursor-pointer rounded-xl bg-agro-900 px-4 py-2 text-sm font-semibold text-white hover:bg-agro-800 disabled:opacity-60"
            >
              {editingExpense ? 'Salvar alterações' : 'Registrar saída'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

function CashCard({
  label,
  value,
  hint,
  icon,
  accent,
}: {
  label: string
  value: string
  hint: string
  icon: ReactNode
  accent: string
}) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-stone-500">{label}</p>
          <p className="mt-1.5 text-xl font-bold tracking-tight text-stone-900 tabular-nums sm:text-2xl">
            {value}
          </p>
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${accent}`}>
          {icon}
        </div>
      </div>
      <p className="mt-2 truncate text-xs text-stone-500">{hint}</p>
    </div>
  )
}
