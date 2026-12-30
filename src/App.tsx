import { useState } from 'react'
import { PawPrint } from 'lucide-react'
import { OwnerLoginModal } from './components/auth/OwnerLoginModal.tsx'
import { AppShell, OWNER_ONLY_TABS, type AppTab } from './components/layout/AppShell.tsx'
import { FeedbackToast } from './components/ui/FeedbackToast.tsx'
import { useStore } from './context/StoreContext.tsx'
import { AnalyticsPage } from './pages/AnalyticsPage.tsx'
import { CashFlowPage } from './pages/CashFlowPage.tsx'
import { CustomersPage } from './pages/CustomersPage.tsx'
import { DashboardPage } from './pages/DashboardPage.tsx'
import { ProductsPage } from './pages/ProductsPage.tsx'
import { SalesPage } from './pages/SalesPage.tsx'
import { SettingsPage } from './pages/SettingsPage.tsx'

export default function App() {
  const {
    settings,
    lowStockProducts,
    loading,
    feedback,
    syncMode,
    activeStaff,
    isOwnerAuthenticated,
    loginAsOwner,
    logoutOwner,
    clearFeedback,
  } = useStore()

  const [activeTab, setActiveTab] = useState<AppTab>('dashboard')
  const [openNewProductSignal, setOpenNewProductSignal] = useState(0)
  const [ownerModalOpen, setOwnerModalOpen] = useState(false)
  const [pendingOwnerTab, setPendingOwnerTab] = useState<AppTab | null>(null)

  const handleSelectTab = (tab: AppTab) => {
    if (settings.ownerAuthEnabled && !isOwnerAuthenticated && OWNER_ONLY_TABS.has(tab)) {
      setPendingOwnerTab(tab)
      setOwnerModalOpen(true)
      return
    }
    setActiveTab(tab)
  }

  const handleOwnerLogin = async (password: string): Promise<boolean> => {
    const ok = await loginAsOwner(password)
    if (ok && pendingOwnerTab) {
      setActiveTab(pendingOwnerTab)
      setPendingOwnerTab(null)
    }
    return ok
  }

  const handleOwnerLogout = () => {
    logoutOwner()
    if (OWNER_ONLY_TABS.has(activeTab)) {
      setActiveTab('dashboard')
    }
  }

  const handleOpenNewProduct = () => {
    setActiveTab('produtos')
    setOpenNewProductSignal((prev) => prev + 1)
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
        onSelectTab={handleSelectTab}
        storeName={settings.storeName}
        lowStockCount={settings.lowStockAlertEnabled ? lowStockProducts.length : 0}
        syncMode={syncMode}
        activeStaff={activeStaff}
        ownerAuthEnabled={settings.ownerAuthEnabled}
        isOwnerAuthenticated={isOwnerAuthenticated}
        onRequestOwnerLogin={() => {
          setPendingOwnerTab(null)
          setOwnerModalOpen(true)
        }}
        onOwnerLogout={handleOwnerLogout}
      >
        {activeTab === 'dashboard' ? (
          <DashboardPage
            onNavigate={handleSelectTab}
            onOpenNewProduct={handleOpenNewProduct}
          />
        ) : null}

        {activeTab === 'vendas' ? <SalesPage /> : null}

        {activeTab === 'produtos' ? (
          <ProductsPage openNewSignal={openNewProductSignal} />
        ) : null}

        {activeTab === 'clientes' ? <CustomersPage /> : null}

        {activeTab === 'caixa' && isOwnerAuthenticated ? <CashFlowPage /> : null}

        {activeTab === 'analise' && isOwnerAuthenticated ? <AnalyticsPage /> : null}

        {activeTab === 'configuracoes' && isOwnerAuthenticated ? <SettingsPage /> : null}
      </AppShell>

      <OwnerLoginModal
        open={ownerModalOpen}
        onClose={() => {
          setOwnerModalOpen(false)
          setPendingOwnerTab(null)
        }}
        onSubmitPassword={handleOwnerLogin}
      />

      <FeedbackToast feedback={feedback} onClose={clearFeedback} />
    </>
  )
}
