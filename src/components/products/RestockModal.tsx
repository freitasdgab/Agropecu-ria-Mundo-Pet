import { useMemo, useState } from 'react'
import { Check, Copy, FileSpreadsheet, MessageCircle, Package } from 'lucide-react'
import { Modal } from '../ui/Modal.tsx'
import {
  downloadTextFile,
  escapeCsvCell,
  formatCurrency,
  formatNumber,
  roundMoney,
  roundQuantity,
  todayIsoDate,
} from '../../lib/format.ts'
import type { Product } from '../../types/domain.ts'

interface RestockModalProps {
  open: boolean
  onClose: () => void
  products: Product[]
  storeName: string
}

function defaultOrderQty(product: Product): number {
  const target = Math.max(product.minStock * 2, product.minStock + 1, 1)
  return roundQuantity(Math.max(1, target - product.stock))
}

function buildSupplierWhatsappText(
  storeName: string,
  supplier: string,
  lines: Array<{ product: Product; qty: number }>
): string {
  const textLines = [
    `Olá${supplier !== 'Sem fornecedor' ? `, ${supplier}` : ''}!`,
    `Segue pedido de reposição da *${storeName || 'Agropecuária Mundo Pet'}*:`,
    '',
    ...lines.map(
      ({ product, qty }) =>
        `• ${formatNumber(qty)} ${product.unit} — ${product.name} (${product.sku})`
    ),
    '',
    'Favor confirmar disponibilidade e prazo de entrega. Obrigado!',
  ]
  return `https://wa.me/?text=${encodeURIComponent(textLines.join('\n'))}`
}

export function RestockModal({ open, onClose, products, storeName }: RestockModalProps) {
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, number>>({})
  const [copiedSupplier, setCopiedSupplier] = useState<string | null>(null)

  const lowStockActive = useMemo(
    () =>
      products
        .filter((product) => product.active && product.stock <= product.minStock)
        .sort((a, b) => a.supplier.localeCompare(b.supplier, 'pt-BR')),
    [products]
  )

  const grouped = useMemo(() => {
    const map = new Map<string, Array<{ product: Product; qty: number; lineCost: number }>>()
    for (const product of lowStockActive) {
      const supplier = product.supplier.trim() || 'Sem fornecedor'
      const qty = qtyOverrides[product.id] ?? defaultOrderQty(product)
      const lineCost = roundMoney(qty * product.costPrice)
      const list = map.get(supplier) ?? []
      list.push({ product, qty, lineCost })
      map.set(supplier, list)
    }
    return Array.from(map.entries()).map(([supplier, lines]) => ({
      supplier,
      lines,
      totalCost: roundMoney(lines.reduce((acc, line) => acc + line.lineCost, 0)),
    }))
  }, [lowStockActive, qtyOverrides])

  const grandTotal = useMemo(
    () => roundMoney(grouped.reduce((acc, group) => acc + group.totalCost, 0)),
    [grouped]
  )

  const setLineQty = (productId: string, rawValue: string) => {
    const normalized = rawValue.trim().replace(',', '.')
    const parsed = Number(normalized)
    if (!Number.isFinite(parsed) || parsed < 0) return
    setQtyOverrides((prev) => ({
      ...prev,
      [productId]: roundQuantity(parsed),
    }))
  }

  const handleCopySupplier = async (
    supplier: string,
    lines: Array<{ product: Product; qty: number }>
  ) => {
    const text = [
      `Pedido de reposição — ${storeName} (${supplier})`,
      ...lines.map(
        ({ product, qty }) =>
          `- ${formatNumber(qty)} ${product.unit} | ${product.sku} | ${product.name}`
      ),
    ].join('\n')

    try {
      await navigator.clipboard.writeText(text)
      setCopiedSupplier(supplier)
      window.setTimeout(() => setCopiedSupplier(null), 2000)
    } catch {
      window.alert('Não foi possível copiar automaticamente neste navegador.')
    }
  }

  const handleExportCsv = () => {
    const header = [
      'Fornecedor',
      'SKU',
      'Produto',
      'Unidade',
      'Estoque Atual',
      'Estoque Mínimo',
      'Qtd. Sugerida',
      'Custo Unit. (R$)',
      'Total Est. (R$)',
    ]
    const rows = grouped.flatMap((group) =>
      group.lines.map(({ product, qty, lineCost }) => [
        group.supplier,
        product.sku,
        product.name,
        product.unit,
        String(product.stock).replace('.', ','),
        String(product.minStock).replace('.', ','),
        String(qty).replace('.', ','),
        product.costPrice.toFixed(2).replace('.', ','),
        lineCost.toFixed(2).replace('.', ','),
      ])
    )
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => escapeCsvCell(cell)).join(';'))
      .join('\r\n')
    downloadTextFile(
      `mundo-pet-lista-compras-${todayIsoDate()}.csv`,
      `\uFEFF${csv}`,
      'text/csv;charset=utf-8'
    )
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Lista de compras (reposição)"
      subtitle={
        lowStockActive.length > 0
          ? `${lowStockActive.length} ${
              lowStockActive.length === 1 ? 'item abaixo' : 'itens abaixo'
            } do mínimo · Custo estimado: ${formatCurrency(grandTotal)}`
          : 'Sugestão automática agrupada por fornecedor'
      }
      size="xl"
    >
      {grouped.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl bg-stone-50 px-6 py-10 text-center">
          <Package className="mb-2 h-7 w-7 text-agro-700" />
          <p className="text-sm font-semibold text-stone-900">Nada para repor agora</p>
          <p className="mt-1 text-xs text-stone-500">
            Todos os produtos ativos estão acima do estoque mínimo configurado.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-agro-50 px-4 py-3 text-sm">
            <span className="text-agro-900">
              Estimativa total de compra:{' '}
              <strong className="tabular-nums">{formatCurrency(grandTotal)}</strong>
            </span>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-agro-300 bg-white px-3 py-1.5 text-xs font-semibold text-agro-900 hover:bg-agro-100"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Exportar CSV
            </button>
          </div>

          {grouped.map((group) => (
            <section
              key={group.supplier}
              className="overflow-hidden rounded-xl border border-stone-200"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50 px-4 py-2.5">
                <div>
                  <h3 className="text-sm font-bold text-stone-900">{group.supplier}</h3>
                  <p className="text-xs text-stone-500">
                    {group.lines.length} {group.lines.length === 1 ? 'item' : 'itens'} · Subtotal
                    est.: <strong className="text-stone-800">{formatCurrency(group.totalCost)}</strong>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopySupplier(group.supplier, group.lines)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                  >
                    {copiedSupplier === group.supplier ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-agro-700" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar
                      </>
                    )}
                  </button>
                  <a
                    href={buildSupplierWhatsappText(storeName, group.supplier, group.lines)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp
                  </a>
                </div>
              </div>

              <div className="table-region">
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead className="border-b border-stone-100 text-stone-500">
                    <tr>
                      <th className="px-4 py-2">Produto</th>
                      <th className="px-3 py-2 text-right">Atual / Mín.</th>
                      <th className="px-3 py-2 text-right">Pedir</th>
                      <th className="px-4 py-2 text-right">Custo est.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {group.lines.map(({ product, qty, lineCost }) => (
                      <tr key={product.id}>
                        <td className="px-4 py-2.5">
                          <span className="font-semibold text-stone-900">{product.name}</span>
                          <span className="ml-2 font-mono text-[11px] text-stone-400">
                            {product.sku}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-stone-600">
                          {formatNumber(product.stock)} / {formatNumber(product.minStock)}{' '}
                          {product.unit}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={qty}
                            onChange={(event) => setLineQty(product.id, event.target.value)}
                            aria-label={`Quantidade a pedir de ${product.name}`}
                            className="w-20 rounded-lg border border-stone-300 px-2 py-1 text-right text-xs font-bold tabular-nums focus:border-agro-600 focus:outline-none"
                          />
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-stone-900 tabular-nums">
                          {formatCurrency(lineCost)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
    </Modal>
  )
}
