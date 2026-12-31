import { useState } from 'react'
import { useStore } from '../../context/StoreContext.tsx'
import { formatCurrency, formatDate, roundMoney, todayIsoDate } from '../../lib/format.ts'
import type { Sale } from '../../types/domain.ts'

function localDay(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const sum = (values: number[]) => roundMoney(values.reduce((acc, v) => acc + v, 0))

function weeklyMessage(sales: Sale[]): string {
  const start = new Date()
  start.setDate(start.getDate() - 6)
  const from = localDay(start.toISOString())
  const week = sales.filter((s) => s.status === 'concluida' && localDay(s.soldAt) >= from)
  const days = new Map<string, number>()
  const items = new Map<string, number>()
  for (const sale of week) {
    const day = localDay(sale.soldAt)
    days.set(day, (days.get(day) ?? 0) + sale.total)
    for (const i of sale.items) {
      items.set(i.productName, (items.get(i.productName) ?? 0) + i.quantity)
    }
  }
  const max = Math.max(1, ...days.values())
  const bars = [...days]
    .sort()
    .map(([d, v]) => `${formatDate(d).slice(0, 5)} ${'🟩'.repeat(Math.ceil((v / max) * 8))} ${formatCurrency(v)}`)
  const best = [...days].sort((a, b) => b[1] - a[1])[0]
  const top = [...items].sort((a, b) => b[1] - a[1])[0]
  return [
    '*Resumo dos últimos 7 dias*',
    `Total vendido: ${formatCurrency(sum(week.map((s) => s.total)))} (${week.length} vendas)`,
    `Melhor dia: ${best ? formatDate(best[0]) : '-'}`,
    `Item mais vendido: ${top ? top[0] : '-'}`,
    '',
    ...bars,
  ].join('\n')
}

export function CashClosing() {
  const { sales, expenses } = useStore()
  const [day, setDay] = useState(todayIsoDate())

  const valid = sales.filter((s) => s.status === 'concluida')
  const sold = valid.filter((s) => localDay(s.soldAt) === day)
  const received = valid.filter((s) => s.paid && localDay(s.paidAt ?? s.soldAt) === day)
  const spent = sum(
    expenses
      .filter((e) => e.paid && e.dueDate === day && e.category !== 'Fornecedores')
      .map((e) => e.amount)
  )
  const soon = new Date()
  soon.setDate(soon.getDate() + 5)
  const limit = localDay(soon.toISOString())
  const due = expenses.filter((e) => !e.paid && e.dueDate <= limit)

  const rows = [
    ['Total bruto vendido', sum(sold.map((s) => s.total))],
    ['Lucro líquido', roundMoney(sum(sold.map((s) => s.estimatedProfit)) - spent)],
    ['Dinheiro', sum(received.filter((s) => s.paymentMethod === 'dinheiro').map((s) => s.total))],
    ['Pix', sum(received.filter((s) => s.paymentMethod === 'pix').map((s) => s.total))],
    ['Cartões', sum(received.filter((s) => s.paymentMethod === 'debito' || s.paymentMethod === 'credito').map((s) => s.total))],
    ['Fiado recebido', sum(received.filter((s) => s.paymentMethod === 'fiado').map((s) => s.total))],
  ] as const

  return (
    <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-stone-900">Fechamento do dia · {sold.length} vendas</h2>
        <input
          type="date"
          value={day}
          aria-label="Dia do fechamento"
          onChange={(event) => setDay(event.target.value)}
          className="rounded-lg border border-stone-300 px-2 py-1 text-sm"
        />
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {rows.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-stone-50 p-3">
            <dt className="text-xs text-stone-500">{label}</dt>
            <dd className="text-lg font-bold tabular-nums text-stone-900">{formatCurrency(value)}</dd>
          </div>
        ))}
      </dl>
      {due.length > 0 ? (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          Contas vencendo ou vencidas:{' '}
          {due.map((e) => `${e.description} (${formatDate(e.dueDate)})`).join(', ')}
        </p>
      ) : null}
      <a
        href={`https://wa.me/?text=${encodeURIComponent(weeklyMessage(sales))}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block rounded-xl bg-agro-900 px-4 py-2 text-sm font-semibold text-white"
      >
        Enviar resumo semanal no WhatsApp
      </a>
    </div>
  )
}
