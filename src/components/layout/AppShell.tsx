import type { ReactNode } from 'react'
import {
  BarChart3,
  Database,
  Download,
  LayoutDashboard,
  Lock,
  LogOut,
  Package,
  PawPrint,
  Settings,
  ShoppingCart,
  Users,
  Wallet,
  WifiOff,
  type LucideIcon,
} from 'lucide-react'
import { supabase } from '../../lib/supabase.ts'
import { useNetworkStatus } from '../../hooks/useNetworkStatus.ts'
import type { SyncMode } from '../../types/domain.ts'

export type AppTab =
  | 'dashboard'
  | 'vendas'
  | 'produtos'
  | 'clientes'
  | 'caixa'
  | 'analise'
  | 'configuracoes'

export const OWNER_ONLY_TABS: ReadonlySet<AppTab> = new Set<AppTab>([
  'caixa',
  'analise',
  'configuracoes',
])

interface NavItem {
  id: AppTab
  label: string
  shortLabel: string
  icon: LucideIcon
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Painel', shortLabel: 'Painel', icon: LayoutDashboard },
  { id: 'vendas', label: 'Vendas', shortLabel: 'Vendas', icon: ShoppingCart },
  { id: 'produtos', label: 'Produtos e Estoque', shortLabel: 'Estoque', icon: Package },
  { id: 'clientes', label: 'Clientes', shortLabel: 'Clientes', icon: Users },
  { id: 'caixa', label: 'Fluxo de Caixa', shortLabel: 'Caixa', icon: Wallet },
  { id: 'analise', label: 'Análise Mensal', shortLabel: 'Análise', icon: BarChart3 },
  { id: 'configuracoes', label: 'Configurações', shortLabel: 'Config.', icon: Settings },
]

interface AppShellProps {
  activeTab: AppTab
  onSelectTab: (tab: AppTab) => void
  storeName: string
  lowStockCount: number
  syncMode: SyncMode
  activeStaff: string
  ownerAuthEnabled: boolean
  isOwnerAuthenticated: boolean
  onRequestOwnerLogin: () => void
  onOwnerLogout: () => void
  children: ReactNode
}

export function AppShell({
  activeTab,
  onSelectTab,
  storeName,
  lowStockCount,
  syncMode,
  activeStaff,
  ownerAuthEnabled,
  isOwnerAuthenticated,
  onRequestOwnerLogin,
  onOwnerLogout,
  children,
}: AppShellProps) {
  const { isOnline, canInstall, promptInstall } = useNetworkStatus()

  const isLocked = (tab: AppTab) =>
    ownerAuthEnabled && !isOwnerAuthenticated && OWNER_ONLY_TABS.has(tab)

  return (
    <div className="min-h-dvh bg-[#f6f8f6] text-stone-900 lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col lg:bg-agro-950 lg:text-white">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-agro-800 text-lime-200 ring-1 ring-white/10">
            <PawPrint className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight text-white">{storeName}</p>
            <p className="text-xs text-agro-200/80">Gestão Agro & Pet</p>
          </div>
        </div>

        <nav aria-label="Menu principal" className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isActive = activeTab === item.id
            const showAlert = item.id === 'produtos' && lowStockCount > 0

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition ${
                  isActive
                    ? 'bg-agro-800 text-white shadow-sm ring-1 ring-white/10'
                    : 'text-agro-100/80 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {showAlert ? (
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-stone-950 tabular-nums">
                    {lowStockCount}
                  </span>
                ) : isLocked(item.id) ? (
                  <Lock className="h-3.5 w-3.5 text-agro-300/80" />
                ) : null}
              </button>
            )
          })}
        </nav>

        <div className="space-y-2 border-t border-white/10 px-4 py-4">
          <div className="rounded-xl bg-white/5 px-3 py-2 text-xs text-agro-100/90">
            Atendente: <strong className="text-white">{activeStaff}</strong>
          </div>

          {ownerAuthEnabled ? (
            isOwnerAuthenticated ? (
              <button
                type="button"
                onClick={onOwnerLogout}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-agro-100 transition hover:bg-white/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sair do modo dono
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequestOwnerLogin}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-stone-950 transition hover:bg-amber-300"
              >
                <Lock className="h-3.5 w-3.5" />
                Entrar como dono
              </button>
            )
          ) : null}

          {canInstall ? (
            <button
              type="button"
              onClick={() => void promptInstall()}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-lime-300 px-3 py-2 text-xs font-bold text-agro-950 transition hover:bg-lime-200"
            >
              <Download className="h-3.5 w-3.5" />
              Instalar aplicativo
            </button>
          ) : null}

          {!isOnline ? (
            <div className="flex items-center gap-2 rounded-xl bg-amber-500/20 px-3 py-2 text-xs text-amber-200">
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span>Sem internet (offline)</span>
            </div>
          ) : null}

          <div className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-xs text-agro-100/90">
            <Database className="h-3.5 w-3.5 shrink-0 text-lime-300" />
            <span>
              {syncMode === 'supabase' ? 'Supabase configurado' : 'Modo local (offline)'}
            </span>
          </div>

          {supabase ? (
            <button
              type="button"
              onClick={() => void supabase?.auth.signOut({ scope: 'local' })}
              className="w-full cursor-pointer rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-agro-100 hover:bg-white/10"
            >
              Sair da conta
            </button>
          ) : null}
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-stone-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-agro-900 text-lime-200">
            <PawPrint className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-stone-900">{storeName}</p>
            <p className="text-[11px] text-stone-500">
              {syncMode === 'supabase' ? 'Supabase' : 'Modo local offline'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {supabase ? (
            <button
              type="button"
              onClick={() => void supabase?.auth.signOut({ scope: 'local' })}
              className="cursor-pointer text-[11px] font-semibold text-stone-500 underline"
            >
              Sair da conta
            </button>
          ) : null}
          {ownerAuthEnabled ? (
            isOwnerAuthenticated ? (
              <button
                type="button"
                onClick={onOwnerLogout}
                title="Sair do modo dono"
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-700"
              >
                <LogOut className="h-3 w-3" />
                Sair
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequestOwnerLogin}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-stone-950"
              >
                <Lock className="h-3 w-3" />
                Dono
              </button>
            )
          ) : null}
          {canInstall ? (
            <button
              type="button"
              onClick={() => void promptInstall()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-agro-900 px-2.5 py-1 text-xs font-semibold text-white"
            >
              <Download className="h-3 w-3" />
              Instalar
            </button>
          ) : null}
          {!isOnline ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-900">
              <WifiOff className="h-3 w-3" />
              Offline
            </span>
          ) : null}
          {lowStockCount > 0 ? (
            <button
              type="button"
              onClick={() => onSelectTab('produtos')}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900"
            >
              <span>{lowStockCount} baixo</span>
            </button>
          ) : null}
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 px-4 pb-24 pt-5 sm:px-6 lg:ml-64 lg:px-8 lg:pb-10 lg:pt-7">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>

      {/* Mobile bottom nav */}
      <nav
        aria-label="Navegação móvel"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-7 border-t border-stone-200 bg-white/95 px-0.5 pb-[max(0.25rem,env(safe-area-inset-bottom))] pt-1 backdrop-blur lg:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const isActive = activeTab === item.id
          const showAlert = item.id === 'produtos' && lowStockCount > 0

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition ${
                isActive ? 'text-agro-900' : 'text-stone-500'
              }`}
            >
              <span
                className={`relative flex h-7 w-7 items-center justify-center rounded-lg ${
                  isActive ? 'bg-agro-100 text-agro-900' : ''
                }`}
              >
                <Icon className="h-4 w-4" />
                {showAlert ? (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-bold text-white">
                    {lowStockCount}
                  </span>
                ) : isLocked(item.id) ? (
                  <Lock className="absolute -right-1 -top-1 h-3 w-3 text-amber-600" />
                ) : null}
              </span>
              <span className="truncate">{item.shortLabel}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
