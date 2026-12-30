import { useState } from 'react'
import {
  BarChart3,
  Download,
  PawPrint,
  Settings,
  ShoppingCart,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react'
import { AppShell, type AppTab } from './components/layout/AppShell.tsx'
import { EmptyState } from './components/ui/EmptyState.tsx'
import { FeedbackToast } from './components/ui/FeedbackToast.tsx'
import { useStore } from './context/StoreContext.tsx'
import { formatDateTime } from './lib/format.ts'
import { DashboardPage } from './pages/DashboardPage.tsx'
import { ProductsPage } from './pages/ProductsPage.tsx'

export default function App() {
  const {
    settings,
    products,
    customers,
    sales,
    lowStockProducts,
    loading,
    busy,
    feedback,
    syncMode,
    clearFeedback,
    populateSeedData,
    downloadBackupJson,
    resetAllData,
  } = useStore()

  const [activeTab, setActiveTab] = useState<AppTab>('dashboard')
  const [openNewProductSignal, setOpenNewProductSignal] = useState(0)

  const handleOpenNewProduct = () => {
    setActiveTab('produtos')
    setOpenNewProductSignal((prev) => prev + 1)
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
    if (!window.confirm('Deseja apagar todos os dados locais do navegador?')) return
    void resetAllData()
  }

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#f6f8f6] p-6">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-agro-900 text-lime-200">
          <PawPrint className="h-6 w-6 animate-pulse" />
        </div>
        <p className="mt-3 text-sm font-medium text-stone-600">Carregando dados da loja...</p>
      </div>
    )
  }

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        storeName={settings.storeName}
        lowStockCount={lowStockProducts.length}
        syncMode={syncMode}
      >
        {activeTab === 'dashboard' ? (
          <DashboardPage
            onNavigate={setActiveTab}
            onOpenNewProduct={handleOpenNewProduct}
          />
        ) : null}

        {activeTab === 'produtos' ? (
          <ProductsPage openNewSignal={openNewProductSignal} />
        ) : null}

        {activeTab === 'vendas' ? (
          <EmptyState
            icon={<ShoppingCart className="h-6 w-6" />}
            title="Módulo de Vendas (Etapa 4)"
            description="Na próxima etapa serão implementados o PDV/carrinho, descontos, formas de pagamento (Pix, dinheiro, cartão e fiado) e histórico com estorno."
          />
        ) : null}

        {activeTab === 'clientes' ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="Módulo de Clientes (Etapa 4)"
            description="Na próxima etapa serão implementados o cadastro completo de clientes, informações dos pets, saldo fiado e histórico de compras."
          />
        ) : null}

        {activeTab === 'analise' ? (
          <EmptyState
            icon={<BarChart3 className="h-6 w-6" />}
            title="Análise Mensal (Etapa 5)"
            description="Na Etapa 5 entrarão os gráficos completos de receita, lucro por categoria, formas de pagamento e ranking de produtos mais vendidos."
          />
        ) : null}

        {activeTab === 'configuracoes' ? (
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-stone-900">Configurações</h1>
              <p className="mt-1 text-sm text-stone-600">
                Gerenciamento de dados locais e backup. As preferências completas e importação
                entram na Etapa 5.
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2.5 text-stone-900">
                <Settings className="h-5 w-5 text-agro-800" />
                <h2 className="text-base font-bold">Dados locais e backup</h2>
              </div>
              <p className="mt-1 text-xs text-stone-500">
                Último backup exportado:{' '}
                <strong className="text-stone-800">{formatDateTime(settings.lastBackupAt)}</strong>
              </p>

              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleLoadSeed}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-agro-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-agro-800 disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4" />
                  Carregar dados de exemplo
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void downloadBackupJson()}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 transition hover:bg-stone-50 disabled:opacity-60"
                >
                  <Download className="h-4 w-4" />
                  Exportar backup JSON
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleReset}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                >
                  <Trash2 className="h-4 w-4" />
                  Limpar dados locais
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </AppShell>

      <FeedbackToast feedback={feedback} onClose={clearFeedback} />
    </>
  )
}
