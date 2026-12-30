import type { AppSettings, Sale } from '../types/domain.ts'
import {
  PAYMENT_METHOD_LABELS,
  formatCurrency,
  formatDateTime,
  formatNumber,
} from './format.ts'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function buildReceiptHtml(sale: Sale, settings: AppSettings): string {
  const storeName = escapeHtml(settings.storeName || 'Agropecuária Mundo Pet')
  const storeMeta = [settings.storeCity, settings.storePhone]
    .map((part) => part.trim())
    .filter(Boolean)
    .map(escapeHtml)
    .join(' · ')

  const itemsRows = sale.items
    .map(
      (item) => `
      <tr>
        <td class="item-name">
          ${escapeHtml(item.productName)}
          <div class="item-sub">${escapeHtml(formatNumber(item.quantity))} ${escapeHtml(item.unit)} × ${escapeHtml(formatCurrency(item.unitPrice))}</div>
        </td>
        <td class="right">${escapeHtml(formatCurrency(item.subtotal))}</td>
      </tr>`
    )
    .join('')

  const statusText =
    sale.status === 'cancelada'
      ? 'CANCELADA'
      : sale.paid
        ? 'PAGO'
        : 'PAGAMENTO PENDENTE'

  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <title>Recibo Venda #${sale.code}</title>
    <style>
      * { box-sizing: border-box; }
      body {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        color: #1c1917;
        margin: 0;
        padding: 16px;
        background: #fff;
      }
      .receipt {
        max-width: 340px;
        margin: 0 auto;
      }
      .center { text-align: center; }
      .right { text-align: right; white-space: nowrap; }
      h1 { font-size: 16px; margin: 0 0 4px; }
      .muted { font-size: 11px; color: #57534e; margin: 2px 0; }
      .divider { border-top: 1px dashed #a8a29e; margin: 10px 0; }
      .meta { font-size: 12px; margin: 3px 0; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      td { padding: 4px 0; vertical-align: top; }
      .item-name { padding-right: 8px; }
      .item-sub { font-size: 10px; color: #57534e; }
      .totals { font-size: 12px; }
      .totals td { padding: 2px 0; }
      .grand-total td { font-size: 15px; font-weight: 700; padding-top: 6px; }
      .badge {
        display: inline-block;
        margin-top: 6px;
        padding: 2px 8px;
        border: 1px solid #44403c;
        border-radius: 999px;
        font-size: 10px;
        font-weight: 700;
      }
      .notes { font-size: 11px; margin-top: 8px; color: #44403c; }
      .actions { margin-top: 16px; text-align: center; }
      .actions button {
        padding: 8px 14px;
        font-size: 12px;
        font-weight: 600;
        border: 1px solid #14532d;
        background: #14532d;
        color: #fff;
        border-radius: 8px;
        cursor: pointer;
      }
      @media print {
        body { padding: 0; }
        .actions { display: none; }
      }
    </style>
  </head>
  <body>
    <div class="receipt">
      <div class="center">
        <h1>${storeName}</h1>
        ${storeMeta ? `<p class="muted">${storeMeta}</p>` : ''}
        <p class="muted">Comprovante não fiscal</p>
      </div>

      <div class="divider"></div>

      <p class="meta"><strong>Venda:</strong> #${sale.code}</p>
      <p class="meta"><strong>Data:</strong> ${escapeHtml(formatDateTime(sale.soldAt))}</p>
      <p class="meta"><strong>Cliente:</strong> ${escapeHtml(sale.customerName)}</p>

      <div class="divider"></div>

      <table>
        <tbody>
          ${itemsRows}
        </tbody>
      </table>

      <div class="divider"></div>

      <table class="totals">
        <tbody>
          <tr>
            <td>Subtotal</td>
            <td class="right">${escapeHtml(formatCurrency(sale.subtotal))}</td>
          </tr>
          ${
            sale.discount > 0
              ? `<tr><td>Desconto</td><td class="right">- ${escapeHtml(formatCurrency(sale.discount))}</td></tr>`
              : ''
          }
          <tr class="grand-total">
            <td>TOTAL</td>
            <td class="right">${escapeHtml(formatCurrency(sale.total))}</td>
          </tr>
        </tbody>
      </table>

      <div class="divider"></div>

      <p class="meta"><strong>Pagamento:</strong> ${escapeHtml(PAYMENT_METHOD_LABELS[sale.paymentMethod])}</p>
      <div class="center">
        <span class="badge">${statusText}</span>
      </div>

      ${sale.notes ? `<p class="notes"><strong>Obs.:</strong> ${escapeHtml(sale.notes)}</p>` : ''}

      <p class="center muted" style="margin-top: 14px;">Obrigado pela preferência!</p>

      <div class="actions">
        <button type="button" onclick="window.print()">Imprimir comprovante</button>
      </div>
    </div>
  </body>
</html>`
}

export function printSaleReceipt(sale: Sale, settings: AppSettings): boolean {
  const popup = window.open('', '_blank', 'width=420,height=640')
  if (!popup) return false

  popup.document.open()
  popup.document.write(buildReceiptHtml(sale, settings))
  popup.document.close()
  popup.focus()
  window.setTimeout(() => {
    try {
      popup.print()
    } catch {
      // User can still click the print button inside the receipt window
    }
  }, 200)
  return true
}

export function buildWhatsappShareUrl(
  sale: Sale,
  settings: AppSettings,
  customerPhone?: string
): string {
  const statusText =
    sale.status === 'cancelada'
      ? 'Cancelada'
      : sale.paid
        ? 'Pago'
        : 'Pagamento pendente'

  const lines = [
    `*${settings.storeName || 'Agropecuária Mundo Pet'}*`,
    `Comprovante não fiscal — Venda #${sale.code}`,
    `Data: ${formatDateTime(sale.soldAt)}`,
    `Cliente: ${sale.customerName}`,
    '',
    '*Itens:*',
    ...sale.items.map(
      (item) =>
        `• ${formatNumber(item.quantity)} ${item.unit} ${item.productName} — ${formatCurrency(item.subtotal)}`
    ),
    '',
    `Subtotal: ${formatCurrency(sale.subtotal)}`,
  ]

  if (sale.discount > 0) {
    lines.push(`Desconto: - ${formatCurrency(sale.discount)}`)
  }
  lines.push(`*Total: ${formatCurrency(sale.total)}*`)
  lines.push(`Pagamento: ${PAYMENT_METHOD_LABELS[sale.paymentMethod]} (${statusText})`)
  if (sale.notes) {
    lines.push(`Obs.: ${sale.notes}`)
  }
  lines.push('', 'Obrigado pela preferência!')

  const rawDigits = (customerPhone ?? '').replace(/\D/g, '')
  const phone =
    rawDigits.length === 10 || rawDigits.length === 11 ? `55${rawDigits}` : rawDigits

  const encoded = encodeURIComponent(lines.join('\n'))
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`
}

export function buildDebtReminderUrl(
  customerName: string,
  customerPhone: string,
  pendingSales: Sale[],
  totalPending: number,
  settings: AppSettings
): string {
  const lines = [
    `Olá, ${customerName}!`,
    `Passando para compartilhar o resumo das compras em aberto na *${settings.storeName || 'Agropecuária Mundo Pet'}*:`,
    '',
    ...pendingSales.map(
      (sale) => `• Venda #${sale.code} (${formatDateTime(sale.soldAt).split(' ')[0]}) — ${formatCurrency(sale.total)}`
    ),
    '',
    `*Total em aberto: ${formatCurrency(totalPending)}*`,
    '',
    'Qualquer dúvida estamos à disposição. Obrigado!',
  ]

  const rawDigits = customerPhone.replace(/\D/g, '')
  const phone =
    rawDigits.length === 10 || rawDigits.length === 11 ? `55${rawDigits}` : rawDigits

  const encoded = encodeURIComponent(lines.join('\n'))
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`
}
