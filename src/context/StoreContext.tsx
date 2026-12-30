import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import * as db from '../lib/db.ts'
import { downloadTextFile, todayIsoDate } from '../lib/format.ts'
import { createDefaultSettings } from '../lib/seedData.ts'
import { getSyncMode, isSupabaseConfigured } from '../lib/supabase.ts'
import { pullSnapshotFromSupabase, pushSnapshotToSupabase } from '../lib/sync.ts'
import type {
  AppSettings,
  Customer,
  NewCustomerInput,
  NewProductInput,
  NewSaleInput,
  Product,
  Sale,
  StockAdjustmentInput,
  StockMovement,
  SyncMode,
  UpdateCustomerInput,
  UpdateProductInput,
} from '../types/domain.ts'

export interface StoreFeedback {
  type: 'success' | 'error'
  message: string
}

interface StoreContextValue {
  products: Product[]
  customers: Customer[]
  sales: Sale[]
  movements: StockMovement[]
  settings: AppSettings
  loading: boolean
  busy: boolean
  error: string | null
  feedback: StoreFeedback | null
  syncMode: SyncMode
  supabaseConfigured: boolean
  lowStockProducts: Product[]
  clearFeedback: () => void
  refresh: () => Promise<void>
  addProduct: (input: NewProductInput) => Promise<Product>
  editProduct: (input: UpdateProductInput) => Promise<Product>
  removeProduct: (productId: string) => Promise<void>
  moveStock: (input: StockAdjustmentInput) => Promise<void>
  addCustomer: (input: NewCustomerInput) => Promise<Customer>
  editCustomer: (input: UpdateCustomerInput) => Promise<Customer>
  removeCustomer: (customerId: string) => Promise<void>
  registerSale: (input: NewSaleInput) => Promise<Sale>
  cancelExistingSale: (saleId: string) => Promise<void>
  toggleSalePaid: (saleId: string, paid: boolean) => Promise<void>
  updateSettings: (partial: Partial<Omit<AppSettings, 'updatedAt'>>) => Promise<void>
  downloadBackupJson: () => Promise<void>
  restoreBackupJson: (rawJson: string) => Promise<void>
  populateSeedData: () => Promise<void>
  resetAllData: () => Promise<void>
  syncPushToSupabase: () => Promise<void>
  syncPullFromSupabase: () => Promise<void>
}

const StoreContext = createContext<StoreContextValue | null>(null)

function getErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message
  return 'Ocorreu um erro inesperado.'
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [sales, setSales] = useState<Sale[]>([])
  const [movements, setMovements] = useState<StockMovement[]>([])
  const [settings, setSettings] = useState<AppSettings>(() => createDefaultSettings())
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<StoreFeedback | null>(null)

  const syncMode = getSyncMode()

  const applySnapshot = useCallback(
    (snapshot: Awaited<ReturnType<typeof db.loadSnapshot>>) => {
      setProducts(snapshot.products)
      setCustomers(snapshot.customers)
      setSales(snapshot.sales)
      setMovements(snapshot.movements)
      setSettings(snapshot.settings)
    },
    []
  )

  const refresh = useCallback(async () => {
    try {
      setError(null)
      const snapshot = await db.loadSnapshot()
      applySnapshot(snapshot)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [applySnapshot])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => setFeedback(null), 4000)
    return () => window.clearTimeout(timer)
  }, [feedback])

  const clearFeedback = useCallback(() => setFeedback(null), [])

  const runMutation = useCallback(
    async <T,>(action: () => Promise<T>, successMessage: string): Promise<T> => {
      setBusy(true)
      setError(null)
      try {
        const result = await action()
        const snapshot = await db.loadSnapshot()
        applySnapshot(snapshot)
        setFeedback({ type: 'success', message: successMessage })
        return result
      } catch (err) {
        const message = getErrorMessage(err)
        setError(message)
        setFeedback({ type: 'error', message })
        throw err
      } finally {
        setBusy(false)
      }
    },
    [applySnapshot]
  )

  const addProduct = useCallback(
    (input: NewProductInput) =>
      runMutation(() => db.createProduct(input), 'Produto cadastrado com sucesso.'),
    [runMutation]
  )

  const editProduct = useCallback(
    (input: UpdateProductInput) =>
      runMutation(() => db.updateProduct(input), 'Produto atualizado com sucesso.'),
    [runMutation]
  )

  const removeProduct = useCallback(
    (productId: string) =>
      runMutation(() => db.deleteProduct(productId), 'Produto removido.'),
    [runMutation]
  )

  const moveStock = useCallback(
    async (input: StockAdjustmentInput) => {
      await runMutation(() => db.adjustStock(input), 'Estoque atualizado com sucesso.')
    },
    [runMutation]
  )

  const addCustomer = useCallback(
    (input: NewCustomerInput) =>
      runMutation(() => db.createCustomer(input), 'Cliente cadastrado com sucesso.'),
    [runMutation]
  )

  const editCustomer = useCallback(
    (input: UpdateCustomerInput) =>
      runMutation(() => db.updateCustomer(input), 'Cliente atualizado com sucesso.'),
    [runMutation]
  )

  const removeCustomer = useCallback(
    (customerId: string) =>
      runMutation(() => db.deleteCustomer(customerId), 'Cliente removido.'),
    [runMutation]
  )

  const registerSale = useCallback(
    (input: NewSaleInput) =>
      runMutation(() => db.createSale(input), 'Venda registrada e estoque atualizado.'),
    [runMutation]
  )

  const cancelExistingSale = useCallback(
    async (saleId: string) => {
      await runMutation(
        () => db.cancelSale(saleId),
        'Venda cancelada e itens devolvidos ao estoque.'
      )
    },
    [runMutation]
  )

  const toggleSalePaid = useCallback(
    async (saleId: string, paid: boolean) => {
      await runMutation(
        () => db.setSalePaidStatus(saleId, paid),
        paid ? 'Venda marcada como paga.' : 'Venda marcada como pendente.'
      )
    },
    [runMutation]
  )

  const updateSettings = useCallback(
    async (partial: Partial<Omit<AppSettings, 'updatedAt'>>) => {
      await runMutation(() => db.saveSettings(partial), 'Configurações salvas.')
    },
    [runMutation]
  )

  const downloadBackupJson = useCallback(async () => {
    await runMutation(async () => {
      const payload = await db.exportBackup()
      const filename = `mundo-pet-backup-${todayIsoDate()}.json`
      downloadTextFile(filename, JSON.stringify(payload, null, 2), 'application/json')
    }, 'Backup JSON exportado com sucesso.')
  }, [runMutation])

  const restoreBackupJson = useCallback(
    async (rawJson: string) => {
      await runMutation(() => db.importBackup(rawJson), 'Backup restaurado com sucesso.')
    },
    [runMutation]
  )

  const populateSeedData = useCallback(async () => {
    await runMutation(() => db.loadSeedData(), 'Dados de exemplo carregados.')
  }, [runMutation])

  const resetAllData = useCallback(async () => {
    await runMutation(() => db.clearAllData(), 'Todos os dados locais foram limpos.')
  }, [runMutation])

  const syncPushToSupabase = useCallback(async () => {
    await runMutation(async () => {
      const snapshot = await db.loadSnapshot()
      await pushSnapshotToSupabase(snapshot)
    }, 'Dados enviados para o Supabase com sucesso.')
  }, [runMutation])

  const syncPullFromSupabase = useCallback(async () => {
    await runMutation(async () => {
      const remote = await pullSnapshotFromSupabase()
      await db.replaceSnapshot(remote)
    }, 'Dados baixados do Supabase com sucesso.')
  }, [runMutation])

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.active && p.stock <= p.minStock),
    [products]
  )

  const value = useMemo<StoreContextValue>(
    () => ({
      products,
      customers,
      sales,
      movements,
      settings,
      loading,
      busy,
      error,
      feedback,
      syncMode,
      supabaseConfigured: isSupabaseConfigured,
      lowStockProducts,
      clearFeedback,
      refresh,
      addProduct,
      editProduct,
      removeProduct,
      moveStock,
      addCustomer,
      editCustomer,
      removeCustomer,
      registerSale,
      cancelExistingSale,
      toggleSalePaid,
      updateSettings,
      downloadBackupJson,
      restoreBackupJson,
      populateSeedData,
      resetAllData,
      syncPushToSupabase,
      syncPullFromSupabase,
    }),
    [
      products,
      customers,
      sales,
      movements,
      settings,
      loading,
      busy,
      error,
      feedback,
      syncMode,
      lowStockProducts,
      clearFeedback,
      refresh,
      addProduct,
      editProduct,
      removeProduct,
      moveStock,
      addCustomer,
      editCustomer,
      removeCustomer,
      registerSale,
      cancelExistingSale,
      toggleSalePaid,
      updateSettings,
      downloadBackupJson,
      restoreBackupJson,
      populateSeedData,
      resetAllData,
      syncPushToSupabase,
      syncPullFromSupabase,
    ]
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext)
  if (!ctx) {
    throw new Error('useStore deve ser usado dentro de <StoreProvider>.')
  }
  return ctx
}
