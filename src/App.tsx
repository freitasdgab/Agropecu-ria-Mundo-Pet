import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  PawPrint,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useStore } from './context/StoreContext.tsx'
import { formatDateTime } from './lib/format.ts'

export default function App() {
  const {
    products,
    customers,
    sales,
    movements,
    lowStockProducts,
    settings,
    loading,
    busy,
    error,
    feedback,
    syncMode,
    populateSeedData,
    downloadBackupJson,
    resetAllData,
    clearFeedback,
  } = useStore()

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
    if (!window.confirm('Deseja apagar todos os dados locais do navegador?')) return
    void resetAllData()
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-agro-900 text-lime-200">
              <PawPrint className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-stone-900">Agropecuária Mundo Pet</h1>
              <p className="text-sm text-stone-600">
                Etapa 2 concluída: banco local (IndexedDB), backup JSON e base Supabase prontos.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-agro-50 px-3 py-1 text-xs font-medium text-agro-800 ring-1 ring-agro-200">
            <Database className="h-3.5 w-3.5" />
            {syncMode === 'supabase' ? 'Supabase configurado' : 'Modo local (offline)'}
          </span>
        </div>

        {feedback ? (
          <div
            role="status"
            className={`mt-5 flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm ${
              feedback.type === 'success'
                ? 'bg-agro-50 text-agro-900 ring-1 ring-agro-200'
                : 'bg-red-50 text-red-800 ring-1 ring-red-200'
            }`}
          >
            <span className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              {feedback.message}
            </span>
            <button
              type="button"
              onClick={clearFeedback}
              className="text-xs font-semibold underline underline-offset-2"
            >
              Fechar
            </button>
          </div>
        ) : null}

        {error && !feedback ? (
          <div className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">
            {error}
          </div>
        ) : null}

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Produtos" value={loading ? '...' : String(products.length)} />
          <StatCard label="Clientes" value={loading ? '...' : String(customers.length)} />
          <StatCard label="Vendas" value={loading ? '...' : String(sales.length)} />
          <StatCard label="Movimentações" value={loading ? '...' : String(movements.length)} />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-50 px-4 py-3 text-xs text-stone-600">
          <span>
            Estoque baixo: <strong className="text-stone-900">{lowStockProducts.length}</strong>{' '}
            {lowStockProducts.length === 1 ? 'item' : 'itens'}
          </span>
          <span>
            Último backup:{' '}
            <strong className="text-stone-900">{formatDateTime(settings.lastBackupAt)}</strong>
          </span>
        </div>

        <div className="mt-6 flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={busy || loading}
            onClick={handleLoadSeed}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-agro-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-agro-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            Carregar dados de exemplo
          </button>

          <button
            type="button"
            disabled={busy || loading}
            onClick={() => void downloadBackupJson()}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            Exportar backup JSON
          </button>

          <button
            type="button"
            disabled={busy || loading}
            onClick={handleReset}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Trash2 className="h-4 w-4" />
            Limpar dados
          </button>
        </div>

        <p className="mt-6 border-t border-stone-200 pt-4 text-xs text-stone-500">
          Próxima parte sugerida (Etapa 3): estrutura de navegação (menu lateral/inferior),
          dashboard inicial e cadastro completo de produtos com controle de estoque.
        </p>
      </div>
    </main>
  )
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5">
      <p className="text-xs font-medium text-stone-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-stone-900 tabular-nums">{value}</p>
    </div>
  )
}
