import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Database,
  Download,
  FileSpreadsheet,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import { useStore } from '../context/StoreContext.tsx'
import {
  PAYMENT_METHOD_LABELS,
  downloadTextFile,
  escapeCsvCell,
  formatDateTime,
  todayIsoDate,
} from '../lib/format.ts'

export function SettingsPage() {
  const {
    products,
    customers,
    sales,
    movements,
    settings,
    busy,
    syncMode,
    updateSettings,
    downloadBackupJson,
    restoreBackupJson,
    populateSeedData,
    resetAllData,
    syncPushToSupabase,
    syncPullFromSupabase,
  } = useStore()

  const [storeName, setStoreName] = useState(settings.storeName)
  const [storePhone, setStorePhone] = useState(settings.storePhone)
  const [storeCity, setStoreCity] = useState(settings.storeCity)
  const [lowStockAlertEnabled, setLowStockAlertEnabled] = useState(
    settings.lowStockAlertEnabled
  )

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    setStoreName(settings.storeName)
    setStorePhone(settings.storePhone)
    setStoreCity(settings.storeCity)
    setLowStockAlertEnabled(settings.lowStockAlertEnabled)
  }, [settings])

  const handleSaveSettings = async (event: FormEvent) => {
    event.preventDefault()
    await updateSettings({
      storeName: storeName.trim() || 'Agropecuária Mundo Pet',
      storePhone: storePhone.trim(),
      storeCity: storeCity.trim(),
      lowStockAlertEnabled,
    })
  }

  const handleImportFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const confirmed = window.confirm(
      `Restaurar o backup "${file.name}"? Os dados locais atuais serão substituídos.`
    )
    if (!confirmed) return

    const rawJson = await file.text()
    try {
      await restoreBackupJson(rawJson)
    } catch {
      // Feedback already surfaced via StoreContext
    }
  }

  const handleLoadSeed = () => {
    const hasData = products.length > 0 || customers.length > 0 || sales.length > 0
    if (
      hasData &&
      !window.confirm('Isso substituirá os dados locais atuais pelos dados de exemplo. Continuar?')
    ) {
      return
    }
    void populateSeedData()
  }

  const handleReset = () => {
    const confirmed = window.confirm(
      'Deseja apagar TODOS os dados locais do navegador (produtos, clientes, vendas e histórico)? Recomendamos exportar um backup JSON antes.'
    )
    if (!confirmed) return
    void resetAllData()
  }

  const exportProductsCsv = () => {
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
    const rows = products.map((p) => [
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

  const exportCustomersCsv = () => {
    const header = ['Nome', 'Telefone', 'E-mail', 'CPF/CNPJ', 'Endereço', 'Pets / Criação', 'Obs.']
    const rows = customers.map((c) => [
      c.name,
      c.phone,
      c.email ?? '',
      c.document ?? '',
      c.address ?? '',
      c.petInfo ?? '',
      c.notes ?? '',
    ])
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => escapeCsvCell(cell)).join(';'))
      .join('\r\n')
    downloadTextFile(
      `mundo-pet-clientes-${todayIsoDate()}.csv`,
      `\uFEFF${csv}`,
      'text/csv;charset=utf-8'
    )
  }

  const exportSalesCsv = () => {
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
    ]
    const rows = sales.map((s) => [
      `#${s.code}`,
      formatDateTime(s.soldAt),
      s.customerName,
      s.items.map((item) => `${item.quantity}x ${item.productName}`).join(' | '),
      s.subtotal.toFixed(2).replace('.', ','),
      s.discount.toFixed(2).replace('.', ','),
      s.total.toFixed(2).replace('.', ','),
      s.estimatedProfit.toFixed(2).replace('.', ','),
      PAYMENT_METHOD_LABELS[s.paymentMethod],
      s.paid ? 'Sim' : 'Não',
      s.status === 'concluida' ? 'Concluída' : 'Cancelada',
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">Configurações</h1>
        <p className="mt-1 text-sm text-stone-600">
          Preferências da loja, backup e restauração local (JSON), exportações CSV e status do
          Supabase
        </p>
      </div>

      {/* Store profile */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <Building2 className="h-5 w-5 text-agro-800" />
          <h2 className="text-base font-bold text-stone-900">Dados da loja</h2>
        </div>

        <form onSubmit={(event) => void handleSaveSettings(event)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                className="mb-1 block text-xs font-semibold text-stone-700"
                htmlFor="cfg-name"
              >
                Nome exibido
              </label>
              <input
                id="cfg-name"
                type="text"
                value={storeName}
                onChange={(event) => setStoreName(event.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              />
            </div>

            <div>
              <label
                className="mb-1 block text-xs font-semibold text-stone-700"
                htmlFor="cfg-phone"
              >
                Telefone / WhatsApp
              </label>
              <input
                id="cfg-phone"
                type="tel"
                value={storePhone}
                onChange={(event) => setStorePhone(event.target.value)}
                placeholder="(11) 99999-0000"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              />
            </div>

            <div>
              <label
                className="mb-1 block text-xs font-semibold text-stone-700"
                htmlFor="cfg-city"
              >
                Cidade / unidade
              </label>
              <input
                id="cfg-city"
                type="text"
                value={storeCity}
                onChange={(event) => setStoreCity(event.target.value)}
                placeholder="Ex.: Matriz"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
              />
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-stone-700">
            <input
              type="checkbox"
              checked={lowStockAlertEnabled}
              onChange={(event) => setLowStockAlertEnabled(event.target.checked)}
              className="h-4 w-4 rounded border-stone-300 accent-agro-900"
            />
            Destacar alertas de estoque baixo no menu e no painel
          </label>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-agro-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-agro-800 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              Salvar configurações
            </button>
          </div>
        </form>
      </section>

      {/* Backup JSON & summary */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-agro-800" />
            <div>
              <h2 className="text-base font-bold text-stone-900">Backup e restauração (JSON)</h2>
              <p className="text-xs text-stone-500">
                Último backup:{' '}
                <strong className="text-stone-800">{formatDateTime(settings.lastBackupAt)}</strong>
              </p>
            </div>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <SummaryPill label="Produtos" count={products.length} />
          <SummaryPill label="Clientes" count={customers.length} />
          <SummaryPill label="Vendas" count={sales.length} />
          <SummaryPill label="Movimentações" count={movements.length} />
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void downloadBackupJson()}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-agro-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-agro-800 disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            Exportar backup JSON
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 transition hover:bg-stone-50 disabled:opacity-60"
          >
            <Upload className="h-4 w-4" />
            Importar backup JSON
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(event) => void handleImportFileChange(event)}
            className="hidden"
          />
        </div>
      </section>

      {/* CSV exports */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-3 flex items-center gap-2.5">
          <FileSpreadsheet className="h-5 w-5 text-agro-800" />
          <div>
            <h2 className="text-base font-bold text-stone-900">Exportar planilhas (CSV)</h2>
            <p className="text-xs text-stone-500">
              Arquivos UTF-8 separados por ponto e vírgula, prontos para abrir no Excel
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={products.length === 0}
            onClick={exportProductsCsv}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Produtos ({products.length})
          </button>
          <button
            type="button"
            disabled={customers.length === 0}
            onClick={exportCustomersCsv}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Clientes ({customers.length})
          </button>
          <button
            type="button"
            disabled={sales.length === 0}
            onClick={exportSalesCsv}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Vendas ({sales.length})
          </button>
        </div>
      </section>

      {/* Supabase cloud status */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-stone-900">Sincronização na nuvem (Supabase)</h2>
            <p className="mt-1 text-sm text-stone-600">
              {syncMode === 'supabase'
                ? 'As variáveis de ambiente do Supabase estão preenchidas. O schema SQL está em supabase/schema.sql.'
                : 'O app está operando 100% offline no navegador (IndexedDB). Quando criar seu projeto no Supabase, preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env e execute supabase/schema.sql.'}
            </p>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              syncMode === 'supabase'
                ? 'bg-agro-50 text-agro-900 ring-1 ring-agro-200'
                : 'bg-stone-100 text-stone-700 ring-1 ring-stone-200'
            }`}
          >
            {syncMode === 'supabase' ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <Database className="h-3.5 w-3.5" />
            )}
            {syncMode === 'supabase' ? 'Configurado' : 'Modo local'}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={busy || syncMode !== 'supabase'}
            onClick={() => {
              if (
                !window.confirm(
                  'Enviar os dados locais atuais para o Supabase? Registros com o mesmo ID serão atualizados.'
                )
              ) {
                return
              }
              void syncPushToSupabase()
            }}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-agro-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-agro-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CloudUpload className="h-4 w-4" />
            Enviar para o Supabase
          </button>

          <button
            type="button"
            disabled={busy || syncMode !== 'supabase'}
            onClick={() => {
              if (
                !window.confirm(
                  'Baixar os dados do Supabase e substituir os dados locais deste navegador?'
                )
              ) {
                return
              }
              void syncPullFromSupabase()
            }}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CloudDownload className="h-4 w-4" />
            Baixar do Supabase
          </button>
        </div>
      </section>

      {/* Maintenance / danger zone */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-3 flex items-center gap-2.5">
          <AlertTriangle className="h-5 w-5 text-amber-700" />
          <h2 className="text-base font-bold text-stone-900">Dados de exemplo e manutenção</h2>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={handleLoadSeed}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-agro-300 bg-agro-50 px-4 py-2.5 text-sm font-semibold text-agro-900 transition hover:bg-agro-100 disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            Carregar dados de exemplo
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleReset}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
          >
            <Trash2 className="h-4 w-4" />
            Limpar todos os dados locais
          </button>
        </div>
      </section>
    </div>
  )
}

function SummaryPill({ label, count }: { label: string; count: number }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5">
      <p className="text-xs text-stone-500">{label}</p>
      <p className="mt-0.5 text-xl font-bold text-stone-900 tabular-nums">{count}</p>
    </div>
  )
}
