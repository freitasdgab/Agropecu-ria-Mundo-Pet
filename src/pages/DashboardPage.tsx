import { useMemo, useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Clock,
  Download,
  Package,
  Plus,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { AppTab } from '../components/layout/AppShell.tsx'
import { useStore } from '../context/StoreContext.tsx'
import {
  PAYMENT_METHOD_LABELS,
  formatCurrency,
  formatDateTime,
  formatMonthLabel,
  formatNumber,
  roundMoney,
  toYearMonth,
} from '../lib/format.ts'

interface DashboardPageProps {
  onNavigate: (tab: AppTab) => void
  onOpenNewProduct: () => void
}

function getLastMonthsKeys(count: number): string[] {
  const keys: string[] = []
  const now = new Date()
  for (let i = count - 1; i >= 0; i -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    keys.push(`${year}-${month}`)
  }
  return keys
}

export function DashboardPage({ onNavigate, onOpenNewProduct }: DashboardPageProps) {
  const {
    products,
    customers,
    sales,
    settings,
    lowStockProducts,
    busy,
    populateSeedData,
    downloadBackupJson,
  } = useStore()

  const [backupReminderDismissed, setBackupReminderDismissed] = useState(false)

  const currentMonthKey = toYearMonth(new Date().toISOString())

  const stats = useMemo(() => {
    const activeSales = sales.filter((s) => s.status === 'concluida')
    const monthSales = activeSales.filter((s) => toYearMonth(s.soldAt) === currentMonthKey)

    const monthRevenue = roundMoney(monthSales.reduce((acc, s) => acc + s.total, 0))
    const monthProfit = roundMoney(monthSales.reduce((acc, s) => acc + s.estimatedProfit, 0))
    const averageTicket =
      monthSales.length > 0 ? roundMoney(monthRevenue / monthSales.length) : 0

    const pendingFiadoSales = activeSales.filter((s) => !s.paid)
    const pendingFiadoTotal = roundMoney(
      pendingFiadoSales.reduce((acc, s) => acc + s.total, 0)
    )

    const stockValue = roundMoney(
      products
        .filter((p) => p.active)
        .reduce((acc, p) => acc + p.stock * p.costPrice, 0)
    )

    const monthKeys = getLastMonthsKeys(6)
    const revenueMap = new Map<string, { revenue: number; profit: number }>()
    for (const key of monthKeys) {
      revenueMap.set(key, { revenue: 0, profit: 0 })
    }
    for (const sale of activeSales) {
      const key = toYearMonth(sale.soldAt)
      const bucket = revenueMap.get(key)
      if (!bucket) continue
      bucket.revenue = roundMoney(bucket.revenue + sale.total)
      bucket.profit = roundMoney(bucket.profit + sale.estimatedProfit)
    }

    const monthlySeries = monthKeys.map((key) => {
      const bucket = revenueMap.get(key) ?? { revenue: 0, profit: 0 }
      return {
        month: formatMonthLabel(key),
        faturamento: bucket.revenue,
        lucro: bucket.profit,
      }
    })

    const expiringSoonCount = products.filter((product) => {
      if (!product.active || !product.expiryDate) return false
      const target = new Date(`${product.expiryDate}T12:00:00`).getTime()
      if (Number.isNaN(target)) return false
      return (target - Date.now()) / (1000 * 60 * 60 * 24) <= 30
    }).length

    return {
      monthCount: monthSales.length,
      monthRevenue,
      monthProfit,
      averageTicket,
      pendingFiadoCount: pendingFiadoSales.length,
      pendingFiadoTotal,
      stockValue,
      expiringSoonCount,
      monthlySeries,
      recentSales: sales.slice(0, 5),
    }
  }, [sales, products, currentMonthKey])

  const isStoreEmpty = products.length === 0 && customers.length === 0 && sales.length === 0

  const needsBackupReminder = useMemo(() => {
    if (isStoreEmpty || backupReminderDismissed) return false
    if (!settings.lastBackupAt) return true
    const last = new Date(settings.lastBackupAt).getTime()
    if (Number.isNaN(last)) return true
    return (Date.now() - last) / (1000 * 60 * 60 * 24) >= 7
  }, [isStoreEmpty, backupReminderDismissed, settings.lastBackupAt])

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Painel inicial</h1>
          <p className="mt-1 text-sm text-stone-600">
            Resumo de {formatMonthLabel(currentMonthKey)} · {products.length} produtos ·{' '}
            {customers.length} clientes
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenNewProduct}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-agro-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-agro-800"
          >
            <Plus className="h-4 w-4" />
            Novo produto
          </button>
          <button
            type="button"
            onClick={() => onNavigate('vendas')}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 transition hover:bg-stone-50"
          >
            <ShoppingCart className="h-4 w-4" />
            Vendas
          </button>
        </div>
      </div>

      {/* Onboarding banner when empty */}
      {isStoreEmpty ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-agro-200 bg-agro-50 p-5">
          <div className="max-w-xl">
            <h2 className="text-base font-bold text-agro-950">
              Sua loja ainda está sem dados cadastrados
            </h2>
            <p className="mt-1 text-sm text-agro-900/80">
              Cadastre seu primeiro produto ou carregue um conjunto de exemplo (ração, medicamentos,
              clientes e vendas) para explorar o painel e o estoque.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void populateSeedData()}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-agro-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-agro-800 disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            Carregar dados de exemplo
          </button>
        </div>
      ) : null}

      {/* Backup reminder banner */}
      {needsBackupReminder ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <div className="flex items-center gap-2.5">
            <Download className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              {settings.lastBackupAt
                ? 'Faz mais de 7 dias desde o último backup JSON.'
                : 'Seus dados estão salvos apenas neste navegador. Que tal exportar um backup JSON?'}{' '}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void downloadBackupJson()}
              className="cursor-pointer rounded-xl bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
            >
              Exportar agora
            </button>
            <button
              type="button"
              onClick={() => setBackupReminderDismissed(true)}
              className="cursor-pointer px-2 py-1 text-xs font-semibold text-amber-900 underline"
            >
              Lembrar depois
            </button>
          </div>
        </div>
      ) : null}

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Faturamento do mês"
          value={formatCurrency(stats.monthRevenue)}
          hint={`${stats.monthCount} ${stats.monthCount === 1 ? 'venda concluída' : 'vendas concluídas'}`}
          icon={<TrendingUp className="h-5 w-5 text-agro-700" />}
          accent="bg-agro-50"
        />
        <KpiCard
          label="Lucro estimado do mês"
          value={formatCurrency(stats.monthProfit)}
          hint={`Ticket médio: ${formatCurrency(stats.averageTicket)}`}
          icon={<Wallet className="h-5 w-5 text-emerald-700" />}
          accent="bg-emerald-50"
        />
        <KpiCard
          label="Estoque baixo"
          value={`${lowStockProducts.length} ${lowStockProducts.length === 1 ? 'item' : 'itens'}`}
          hint={`Capital em estoque: ${formatCurrency(stats.stockValue)}`}
          icon={
            <AlertTriangle
              className={`h-5 w-5 ${
                lowStockProducts.length > 0 ? 'text-amber-700' : 'text-stone-500'
              }`}
            />
          }
          accent={lowStockProducts.length > 0 ? 'bg-amber-50' : 'bg-stone-100'}
        />
        <KpiCard
          label="Recebimentos pendentes"
          value={formatCurrency(stats.pendingFiadoTotal)}
          hint={
            stats.pendingFiadoCount > 0
              ? `${stats.pendingFiadoCount} ${
                  stats.pendingFiadoCount === 1 ? 'venda fiado' : 'vendas fiado'
                }`
              : 'Nenhuma pendência'
          }
          icon={<Clock className="h-5 w-5 text-sky-700" />}
          accent="bg-sky-50"
        />
      </div>

      {/* Main grid: chart + low stock alerts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-stone-900">Faturamento últimos 6 meses</h2>
              <p className="text-xs text-stone-500">Vendas concluídas vs. lucro estimado</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analise')}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-agro-800 hover:underline"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Ver análise
            </button>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stats.monthlySeries}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e7e5e4" />
                <XAxis
                  dataKey="month"
                  tick={{ fill: '#57534e', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#78716c', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                  tickFormatter={(value) => `R$ ${Math.round(Number(value))}`}
                />
                <Tooltip
                  formatter={(value, name) => [
                    formatCurrency(Number(value ?? 0)),
                    name === 'faturamento' ? 'Faturamento' : 'Lucro estimado',
                  ]}
                  contentStyle={{
                    borderRadius: '12px',
                    borderColor: '#e7e5e4',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="faturamento" fill="#14532d" radius={[6, 6, 0, 0]} maxBarSize={36} />
                <Bar dataKey="lucro" fill="#59b279" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="flex flex-col rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-stone-900">Alertas de reposição</h2>
            <button
              type="button"
              onClick={() => onNavigate('produtos')}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-agro-800 hover:underline"
            >
              Estoque
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {lowStockProducts.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl bg-stone-50 px-4 py-8 text-center">
              <Package className="mb-2 h-6 w-6 text-agro-700" />
              <p className="text-sm font-medium text-stone-800">Estoque em dia</p>
              <p className="mt-0.5 text-xs text-stone-500">
                Nenhum produto abaixo do estoque mínimo.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-stone-100">
              {lowStockProducts.slice(0, 6).map((product) => {
                const isZero = product.stock <= 0
                return (
                  <li key={product.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-stone-900">{product.name}</p>
                      <p className="text-xs text-stone-500">
                        Mínimo: {formatNumber(product.minStock)} {product.unit}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                        isZero
                          ? 'bg-red-100 text-red-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {formatNumber(product.stock)} {product.unit}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}

          {lowStockProducts.length > 6 ? (
            <p className="mt-2 text-xs text-stone-500">
              + {lowStockProducts.length - 6} outros produtos com estoque baixo.
            </p>
          ) : null}

          {stats.expiringSoonCount > 0 ? (
            <button
              type="button"
              onClick={() => onNavigate('produtos')}
              className="mt-3 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100"
            >
              <span className="inline-flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                {stats.expiringSoonCount}{' '}
                {stats.expiringSoonCount === 1
                  ? 'produto vencendo em até 30 dias'
                  : 'produtos vencendo em até 30 dias'}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </section>
      </div>

      {/* Recent sales + quick shortcuts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-stone-900">Vendas recentes</h2>
            <button
              type="button"
              onClick={() => onNavigate('vendas')}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-agro-800 hover:underline"
            >
              Ver todas
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {stats.recentSales.length === 0 ? (
            <div className="rounded-xl bg-stone-50 px-4 py-8 text-center text-sm text-stone-500">
              Nenhuma venda registrada ainda.
            </div>
          ) : (
            <div className="table-region">
              <table className="w-full min-w-[480px] text-left text-sm">
                <thead>
                  <tr className="border-b border-stone-200 text-xs font-semibold text-stone-500">
                    <th className="pb-2.5 pr-3">Venda</th>
                    <th className="pb-2.5 pr-3">Cliente</th>
                    <th className="pb-2.5 pr-3">Pagamento</th>
                    <th className="pb-2.5 pr-3">Data</th>
                    <th className="pb-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {stats.recentSales.map((sale) => (
                    <tr key={sale.id} className="hover:bg-stone-50/70">
                      <td className="py-2.5 pr-3 font-semibold text-stone-900 tabular-nums">
                        #{sale.code}
                      </td>
                      <td className="py-2.5 pr-3 text-stone-700">{sale.customerName}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                            sale.status === 'cancelada'
                              ? 'bg-stone-200 text-stone-600 line-through'
                              : sale.paid
                                ? 'bg-agro-50 text-agro-800'
                                : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {PAYMENT_METHOD_LABELS[sale.paymentMethod]}
                          {!sale.paid && sale.status !== 'cancelada' ? ' · Pendente' : ''}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-stone-500">
                        {formatDateTime(sale.soldAt)}
                      </td>
                      <td
                        className={`py-2.5 text-right font-semibold tabular-nums ${
                          sale.status === 'cancelada'
                            ? 'text-stone-400 line-through'
                            : 'text-stone-900'
                        }`}
                      >
                        {formatCurrency(sale.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <h2 className="mb-3 text-base font-bold text-stone-900">Atalhos rápidos</h2>
          <div className="space-y-2.5">
            <ShortcutButton
              icon={<Package className="h-4 w-4 text-agro-800" />}
              title="Produtos e estoque"
              description="Cadastrar itens, ajustar saldo e ver histórico"
              onClick={() => onNavigate('produtos')}
            />
            <ShortcutButton
              icon={<Users className="h-4 w-4 text-agro-800" />}
              title="Clientes"
              description="Consultar contatos, pets e compras"
              onClick={() => onNavigate('clientes')}
            />
            <ShortcutButton
              icon={<ShoppingCart className="h-4 w-4 text-agro-800" />}
              title="Vendas"
              description="Registrar saídas e acompanhar pagamentos"
              onClick={() => onNavigate('vendas')}
            />
          </div>
        </section>
      </div>
    </div>
  )
}

function KpiCard({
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

function ShortcutButton({
  icon,
  title,
  description,
  onClick,
}: {
  icon: ReactNode
  title: string
  description: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/70 px-3.5 py-3 text-left transition hover:border-agro-200 hover:bg-agro-50/60"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white shadow-2xs ring-1 ring-stone-200">
          {icon}
        </div>
        <div>
          <p className="text-sm font-semibold text-stone-900">{title}</p>
          <p className="text-xs text-stone-500">{description}</p>
        </div>
      </div>
      <ArrowRight className="h-4 w-4 shrink-0 text-stone-400" />
    </button>
  )
}
