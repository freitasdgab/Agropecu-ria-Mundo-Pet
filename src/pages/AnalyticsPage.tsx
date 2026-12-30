import { useMemo, useState, type ReactNode } from 'react'
import {
  BarChart3,
  FileSpreadsheet,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { EmptyState } from '../components/ui/EmptyState.tsx'
import { useStore } from '../context/StoreContext.tsx'
import {
  PAYMENT_METHOD_LABELS,
  downloadTextFile,
  escapeCsvCell,
  formatCurrency,
  formatMonthLabel,
  formatNumber,
  roundMoney,
  roundQuantity,
  todayIsoDate,
  toYearMonth,
} from '../lib/format.ts'
import type { PaymentMethod, ProductCategory } from '../types/domain.ts'

const PERIOD_OPTIONS = [3, 6, 12] as const
type PeriodMonths = (typeof PERIOD_OPTIONS)[number]

const PIE_COLORS = ['#14532d', '#257745', '#59b279', '#eab308', '#0ea5e9']

function getMonthKeys(count: number): string[] {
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

export function AnalyticsPage() {
  const { sales, products } = useStore()
  const [periodMonths, setPeriodMonths] = useState<PeriodMonths>(6)

  const analysis = useMemo(() => {
    const monthKeys = getMonthKeys(periodMonths)
    const keySet = new Set(monthKeys)

    const productCategoryMap = new Map<string, ProductCategory>()
    for (const product of products) {
      productCategoryMap.set(product.id, product.category)
    }

    const monthlyMap = new Map<string, { revenue: number; profit: number; count: number }>()
    for (const key of monthKeys) {
      monthlyMap.set(key, { revenue: 0, profit: 0, count: 0 })
    }

    const paymentMap = new Map<PaymentMethod, { revenue: number; count: number }>()
    const categoryMap = new Map<string, { revenue: number; quantity: number }>()
    const productRankMap = new Map<
      string,
      { name: string; category: string; unit: string; quantity: number; revenue: number; profit: number }
    >()
    const customerRankMap = new Map<string, { name: string; count: number; total: number }>()

    const activeSales = sales.filter((sale) => {
      if (sale.status !== 'concluida') return false
      return keySet.has(toYearMonth(sale.soldAt))
    })

    let totalRevenue = 0
    let totalProfit = 0
    let pendingFiado = 0

    for (const sale of activeSales) {
      const monthKey = toYearMonth(sale.soldAt)
      const monthBucket = monthlyMap.get(monthKey)
      if (monthBucket) {
        monthBucket.revenue = roundMoney(monthBucket.revenue + sale.total)
        monthBucket.profit = roundMoney(monthBucket.profit + sale.estimatedProfit)
        monthBucket.count += 1
      }

      totalRevenue = roundMoney(totalRevenue + sale.total)
      totalProfit = roundMoney(totalProfit + sale.estimatedProfit)
      if (!sale.paid) {
        pendingFiado = roundMoney(pendingFiado + sale.total)
      }

      const paymentBucket = paymentMap.get(sale.paymentMethod) ?? { revenue: 0, count: 0 }
      paymentBucket.revenue = roundMoney(paymentBucket.revenue + sale.total)
      paymentBucket.count += 1
      paymentMap.set(sale.paymentMethod, paymentBucket)

      const customerKey = sale.customerId ?? `anon:${sale.customerName}`
      const customerBucket = customerRankMap.get(customerKey) ?? {
        name: sale.customerName,
        count: 0,
        total: 0,
      }
      customerBucket.count += 1
      customerBucket.total = roundMoney(customerBucket.total + sale.total)
      customerRankMap.set(customerKey, customerBucket)

      const discountRatio = sale.subtotal > 0 ? sale.discount / sale.subtotal : 0

      for (const item of sale.items) {
        const netRevenue = roundMoney(item.subtotal * (1 - discountRatio))
        const itemCost = roundMoney(item.unitCost * item.quantity)
        const netProfit = roundMoney(netRevenue - itemCost)
        const category = productCategoryMap.get(item.productId) ?? 'Outro'

        const catBucket = categoryMap.get(category) ?? { revenue: 0, quantity: 0 }
        catBucket.revenue = roundMoney(catBucket.revenue + netRevenue)
        catBucket.quantity = roundQuantity(catBucket.quantity + item.quantity)
        categoryMap.set(category, catBucket)

        const prodBucket = productRankMap.get(item.productId) ?? {
          name: item.productName,
          category,
          unit: item.unit,
          quantity: 0,
          revenue: 0,
          profit: 0,
        }
        prodBucket.quantity = roundQuantity(prodBucket.quantity + item.quantity)
        prodBucket.revenue = roundMoney(prodBucket.revenue + netRevenue)
        prodBucket.profit = roundMoney(prodBucket.profit + netProfit)
        productRankMap.set(item.productId, prodBucket)
      }
    }

    const monthlySeries = monthKeys.map((key) => {
      const bucket = monthlyMap.get(key) ?? { revenue: 0, profit: 0, count: 0 }
      return {
        monthKey: key,
        month: formatMonthLabel(key),
        faturamento: bucket.revenue,
        lucro: bucket.profit,
        vendas: bucket.count,
      }
    })

    const paymentSeries = Array.from(paymentMap.entries())
      .map(([method, data]) => ({
        method,
        name: PAYMENT_METHOD_LABELS[method],
        value: data.revenue,
        count: data.count,
        percent: totalRevenue > 0 ? (data.revenue / totalRevenue) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value)

    const categorySeries = Array.from(categoryMap.entries())
      .map(([category, data]) => ({
        category,
        faturamento: data.revenue,
        quantidade: data.quantity,
      }))
      .sort((a, b) => b.faturamento - a.faturamento)

    const topProducts = Array.from(productRankMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10)

    const topCustomers = Array.from(customerRankMap.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 5)

    const averageTicket =
      activeSales.length > 0 ? roundMoney(totalRevenue / activeSales.length) : 0
    const averageMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0

    return {
      saleCount: activeSales.length,
      totalRevenue,
      totalProfit,
      pendingFiado,
      averageTicket,
      averageMargin,
      monthlySeries,
      paymentSeries,
      categorySeries,
      topProducts,
      topCustomers,
    }
  }, [sales, products, periodMonths])

  const handleExportMonthlyCsv = () => {
    const header = ['Mês', 'Vendas concluídas', 'Faturamento (R$)', 'Lucro estimado (R$)']
    const rows = analysis.monthlySeries.map((row) => [
      row.month,
      row.vendas,
      row.faturamento.toFixed(2).replace('.', ','),
      row.lucro.toFixed(2).replace('.', ','),
    ])
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => escapeCsvCell(cell)).join(';'))
      .join('\r\n')
    downloadTextFile(
      `mundo-pet-analise-${periodMonths}m-${todayIsoDate()}.csv`,
      `\uFEFF${csv}`,
      'text/csv;charset=utf-8'
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Análise Mensal</h1>
          <p className="mt-1 text-sm text-stone-600">
            Desempenho de faturamento, lucro, categorias e produtos nos últimos {periodMonths}{' '}
            meses
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1 shadow-xs">
            {PERIOD_OPTIONS.map((months) => (
              <button
                key={months}
                type="button"
                onClick={() => setPeriodMonths(months)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  periodMonths === months
                    ? 'bg-agro-900 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {months} meses
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportMonthlyCsv}
            disabled={analysis.saleCount === 0}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Faturamento no período"
          value={formatCurrency(analysis.totalRevenue)}
          hint={`${analysis.saleCount} ${analysis.saleCount === 1 ? 'venda concluída' : 'vendas concluídas'}`}
          icon={<TrendingUp className="h-5 w-5 text-agro-700" />}
          accent="bg-agro-50"
        />
        <MetricCard
          label="Lucro estimado"
          value={formatCurrency(analysis.totalProfit)}
          hint={`Margem média: ${formatNumber(analysis.averageMargin, 1)}%`}
          icon={<Wallet className="h-5 w-5 text-emerald-700" />}
          accent="bg-emerald-50"
        />
        <MetricCard
          label="Ticket médio"
          value={formatCurrency(analysis.averageTicket)}
          hint={`Média mensal: ${formatCurrency(
            periodMonths > 0 ? analysis.totalRevenue / periodMonths : 0
          )}`}
          icon={<BarChart3 className="h-5 w-5 text-sky-700" />}
          accent="bg-sky-50"
        />
        <MetricCard
          label="Fiado em aberto"
          value={formatCurrency(analysis.pendingFiado)}
          hint={
            analysis.pendingFiado > 0
              ? 'Referente às vendas do período'
              : 'Tudo recebido no período'
          }
          icon={<Users className="h-5 w-5 text-amber-700" />}
          accent={analysis.pendingFiado > 0 ? 'bg-amber-50' : 'bg-stone-100'}
        />
      </div>

      {analysis.saleCount === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="Sem vendas concluídas neste período"
          description="Registre vendas na aba Vendas ou carregue os dados de exemplo em Configurações para visualizar os gráficos e rankings."
        />
      ) : (
        <>
          {/* Revenue & Profit chart */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-stone-900">Faturamento × Lucro por mês</h2>
                <p className="text-xs text-stone-500">
                  Considera apenas vendas concluídas (descontando cancelamentos)
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-stone-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#14532d]" />
                  Faturamento
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#59b279]" />
                  Lucro estimado
                </span>
              </div>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analysis.monthlySeries}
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
                    width={62}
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
                  <Bar
                    dataKey="faturamento"
                    fill="#14532d"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={42}
                  />
                  <Bar dataKey="lucro" fill="#59b279" radius={[6, 6, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Payment & Category charts */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <h2 className="text-base font-bold text-stone-900">Formas de pagamento</h2>
              <p className="text-xs text-stone-500">Participação no faturamento do período</p>

              <div className="mt-4 grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={analysis.paymentSeries}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={48}
                        outerRadius={78}
                        paddingAngle={2}
                      >
                        {analysis.paymentSeries.map((entry, index) => (
                          <Cell
                            key={entry.method}
                            fill={PIE_COLORS[index % PIE_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) => formatCurrency(Number(value ?? 0))}
                        contentStyle={{
                          borderRadius: '12px',
                          borderColor: '#e7e5e4',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <ul className="space-y-2.5">
                  {analysis.paymentSeries.map((entry, index) => (
                    <li
                      key={entry.method}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: PIE_COLORS[index % PIE_COLORS.length] }}
                        />
                        <span className="truncate font-medium text-stone-800">{entry.name}</span>
                      </span>
                      <span className="shrink-0 text-right tabular-nums">
                        <span className="block font-semibold text-stone-900">
                          {formatCurrency(entry.value)}
                        </span>
                        <span className="text-[11px] text-stone-500">
                          {formatNumber(entry.percent, 1)}% · {entry.count}x
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <h2 className="text-base font-bold text-stone-900">Receita por categoria</h2>
              <p className="text-xs text-stone-500">Desempenho das linhas de produto</p>

              <div className="mt-4 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analysis.categorySeries}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e7e5e4" />
                    <XAxis
                      type="number"
                      tick={{ fill: '#78716c', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(value) => `R$ ${Math.round(Number(value))}`}
                    />
                    <YAxis
                      type="category"
                      dataKey="category"
                      tick={{ fill: '#44403c', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      width={96}
                    />
                    <Tooltip
                      formatter={(value) => [formatCurrency(Number(value ?? 0)), 'Receita']}
                      contentStyle={{
                        borderRadius: '12px',
                        borderColor: '#e7e5e4',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="faturamento" fill="#257745" radius={[0, 6, 6, 0]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Rankings */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-2">
              <div className="mb-3 flex items-center gap-2">
                <Trophy className="h-4 w-4 text-agro-800" />
                <h2 className="text-base font-bold text-stone-900">Produtos mais vendidos</h2>
              </div>

              <div className="table-region">
                <table className="w-full min-w-[540px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-xs font-semibold text-stone-500">
                      <th className="pb-2.5 pr-2">#</th>
                      <th className="pb-2.5 pr-3">Produto</th>
                      <th className="pb-2.5 pr-3 text-right">Qtd.</th>
                      <th className="pb-2.5 pr-3 text-right">Faturamento</th>
                      <th className="pb-2.5 text-right">Lucro est.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {analysis.topProducts.map((item, index) => (
                      <tr key={`${item.name}-${index}`} className="hover:bg-stone-50/70">
                        <td className="py-2.5 pr-2 font-bold text-stone-400 tabular-nums">
                          {index + 1}
                        </td>
                        <td className="py-2.5 pr-3">
                          <p className="font-medium text-stone-900">{item.name}</p>
                          <p className="text-[11px] text-stone-500">{item.category}</p>
                        </td>
                        <td className="py-2.5 pr-3 text-right text-stone-700 tabular-nums">
                          {formatNumber(item.quantity)} {item.unit}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-semibold text-stone-900 tabular-nums">
                          {formatCurrency(item.revenue)}
                        </td>
                        <td className="py-2.5 text-right font-semibold text-agro-800 tabular-nums">
                          {formatCurrency(item.profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="mb-3 flex items-center gap-2">
                <Users className="h-4 w-4 text-agro-800" />
                <h2 className="text-base font-bold text-stone-900">Principais clientes</h2>
              </div>

              <ul className="divide-y divide-stone-100">
                {analysis.topCustomers.map((customer, index) => (
                  <li
                    key={`${customer.name}-${index}`}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-agro-50 text-xs font-bold text-agro-900">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-stone-900">
                          {customer.name}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {customer.count} {customer.count === 1 ? 'compra' : 'compras'}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-sm font-bold text-stone-900 tabular-nums">
                      {formatCurrency(customer.total)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  )
}

function MetricCard({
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
