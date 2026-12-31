import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { createSalt, hashPassword, verifyPassword } from '../lib/auth.ts'
import * as db from '../lib/db.ts'
import { downloadTextFile, todayIsoDate } from '../lib/format.ts'
import { createDefaultSettings } from '../lib/seedData.ts'
import { getSyncMode, isSupabaseConfigured } from '../lib/supabase.ts'
import { runSync } from '../lib/autoSync.ts'
import type {
  AppSettings,
  Customer,
  Expense,
  NewCustomerInput,
  NewExpenseInput,
  NewProductInput,
  NewSaleInput,
  Product,
  Sale,
  StockAdjustmentInput,
  StockMovement,
  SyncMode,
  UpdateCustomerInput,
  UpdateExpenseInput,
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
  expenses: Expense[]
  settings: AppSettings
  loading: boolean
  busy: boolean
  error: string | null
  feedback: StoreFeedback | null
  syncMode: SyncMode
  supabaseConfigured: boolean
  lowStockProducts: Product[]
  activeStaff: string
  setActiveStaff: (name: string) => void
  isOwnerAuthenticated: boolean
  loginAsOwner: (password: string) => Promise<boolean>
  logoutOwner: () => void
  setupOwnerPassword: (newPassword: string, currentPassword?: string) => Promise<void>
  disableOwnerAuth: (currentPassword: string) => Promise<void>
  clearFeedback: () => void
  refresh: () => Promise<void>
  addProduct: (input: NewProductInput) => Promise<Product>
  editProduct: (input: UpdateProductInput) => Promise<Product>
  removeProduct: (productId: string) => Promise<void>
  moveStock: (input: StockAdjustmentInput) => Promise<void>
  addCustomer: (input: NewCustomerInput) => Promise<Customer>
  editCustomer: (input: UpdateCustomerInput) => Promise<Customer>
  removeCustomer: (customerId: string) => Promise<void>
  addExpense: (input: NewExpenseInput) => Promise<Expense>
  editExpense: (input: UpdateExpenseInput) => Promise<Expense>
  removeExpense: (expenseId: string) => Promise<void>
  toggleExpensePaid: (expenseId: string, paid: boolean) => Promise<void>
  registerSale: (input: NewSaleInput) => Promise<Sale>
  cancelExistingSale: (saleId: string) => Promise<void>
  toggleSalePaid: (saleId: string, paid: boolean) => Promise<void>
  updateSettings: (partial: Partial<Omit<AppSettings, 'updatedAt'>>) => Promise<void>
  downloadBackupJson: () => Promise<void>
  restoreBackupJson: (rawJson: string) => Promise<void>
  populateSeedData: () => Promise<void>
  downloadAutoBackup: () => Promise<void>
  resetAllData: () => Promise<void>
  syncPushToSupabase: () => Promise<void>
  syncPullFromSupabase: () => Promise<void>
}

const StoreContext = createContext<StoreContextValue | null>(null)

function getErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message
  return 'Ocorreu um erro inesperado.'
}

const OWNER_SESSION_KEY = 'mundo_pet_owner_unlocked'
const ACTIVE_STAFF_KEY = 'mundo_pet_active_staff'

export function StoreProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [sales, setSales] = useState<Sale[]>([])
  const [movements, setMovements] = useState<StockMovement[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [settings, setSettings] = useState<AppSettings>(() => createDefaultSettings())
  const [activeStaff, setActiveStaffState] = useState<string>(() => {
    try {
      return window.localStorage.getItem(ACTIVE_STAFF_KEY) || 'Dono'
    } catch {
      return 'Dono'
    }
  })
  const [ownerUnlocked, setOwnerUnlocked] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(OWNER_SESSION_KEY) === '1'
    } catch {
      return false
    }
  })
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
      setExpenses(snapshot.expenses)
      setSettings(snapshot.settings)
      setActiveStaffState((prev) =>
        snapshot.settings.staffNames.includes(prev)
          ? prev
          : snapshot.settings.staffNames[0] ?? 'Dono'
      )
    },
    []
  )

  const setActiveStaff = useCallback((name: string) => {
    setActiveStaffState(name)
    try {
      window.localStorage.setItem(ACTIVE_STAFF_KEY, name)
    } catch {
      // ignore storage errors
    }
  }, [])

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

  useEffect(() => {
    const run = () => void db.runAutoBackup().catch(() => undefined)
    run()
    const timer = window.setInterval(run, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const downloadAutoBackup = useCallback(async () => {
    const backup = await db.getAutoBackup()
    if (!backup) {
      setFeedback({ type: 'error', message: 'Ainda não há backup automático salvo.' })
      return
    }
    downloadTextFile(
      `mundo-pet-auto-${backup.savedAt.slice(0, 10)}.json`,
      backup.json,
      'application/json'
    )
  }, [])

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
        void runSync().catch(() => undefined)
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

  const addExpense = useCallback(
    (input: NewExpenseInput) =>
      runMutation(() => db.createExpense(input), 'Despesa registrada no caixa.'),
    [runMutation]
  )

  const editExpense = useCallback(
    (input: UpdateExpenseInput) =>
      runMutation(() => db.updateExpense(input), 'Despesa atualizada.'),
    [runMutation]
  )

  const removeExpense = useCallback(
    (expenseId: string) =>
      runMutation(() => db.deleteExpense(expenseId), 'Despesa removida.'),
    [runMutation]
  )

  const toggleExpensePaid = useCallback(
    async (expenseId: string, paid: boolean) => {
      await runMutation(
        () => db.setExpensePaidStatus(expenseId, paid),
        paid ? 'Despesa marcada como paga.' : 'Despesa marcada como pendente.'
      )
    },
    [runMutation]
  )

  const loginAsOwner = useCallback(
    async (password: string): Promise<boolean> => {
      const ok = await verifyPassword(
        password,
        settings.ownerPasswordSalt,
        settings.ownerPasswordHash
      )
      if (ok) {
        setOwnerUnlocked(true)
        try {
          window.sessionStorage.setItem(OWNER_SESSION_KEY, '1')
        } catch {
          // ignore
        }
        setFeedback({ type: 'success', message: 'Acesso do dono liberado.' })
      }
      return ok
    },
    [settings.ownerPasswordHash, settings.ownerPasswordSalt]
  )

  const logoutOwner = useCallback(() => {
    setOwnerUnlocked(false)
    try {
      window.sessionStorage.removeItem(OWNER_SESSION_KEY)
    } catch {
      // ignore
    }
    setFeedback({ type: 'success', message: 'Modo equipe ativado (áreas do dono bloqueadas).' })
  }, [])

  const setupOwnerPassword = useCallback(
    async (newPassword: string, currentPassword?: string) => {
      if (newPassword.trim().length < 4) {
        throw new Error('A senha do dono precisa ter pelo menos 4 caracteres.')
      }
      if (settings.ownerAuthEnabled && settings.ownerPasswordHash) {
        const valid = await verifyPassword(
          currentPassword ?? '',
          settings.ownerPasswordSalt,
          settings.ownerPasswordHash
        )
        if (!valid) {
          throw new Error('Senha atual incorreta.')
        }
      }
      const salt = createSalt()
      const hash = await hashPassword(newPassword, salt)
      await runMutation(
        () =>
          db.saveSettings({
            ownerAuthEnabled: true,
            ownerPasswordSalt: salt,
            ownerPasswordHash: hash,
          }),
        'Login do dono configurado com sucesso.'
      )
      setOwnerUnlocked(true)
      try {
        window.sessionStorage.setItem(OWNER_SESSION_KEY, '1')
      } catch {
        // ignore
      }
    },
    [runMutation, settings.ownerAuthEnabled, settings.ownerPasswordHash, settings.ownerPasswordSalt]
  )

  const disableOwnerAuth = useCallback(
    async (currentPassword: string) => {
      if (settings.ownerAuthEnabled && settings.ownerPasswordHash) {
        const valid = await verifyPassword(
          currentPassword,
          settings.ownerPasswordSalt,
          settings.ownerPasswordHash
        )
        if (!valid) {
          throw new Error('Senha atual incorreta.')
        }
      }
      await runMutation(
        () =>
          db.saveSettings({
            ownerAuthEnabled: false,
            ownerPasswordSalt: undefined,
            ownerPasswordHash: undefined,
          }),
        'Login do dono desativado.'
      )
      setOwnerUnlocked(false)
      try {
        window.sessionStorage.removeItem(OWNER_SESSION_KEY)
      } catch {
        // ignore
      }
    },
    [runMutation, settings.ownerAuthEnabled, settings.ownerPasswordHash, settings.ownerPasswordSalt]
  )

  const isOwnerAuthenticated = !settings.ownerAuthEnabled || ownerUnlocked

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
      await runSync()
    }, 'Sincronizado.')
  }, [runMutation])

  const syncPullFromSupabase = syncPushToSupabase

  useEffect(() => {
    if (loading) return
    let lastError = ''
    const run = () =>
      void runSync()
        .then((changed) => {
          lastError = ''
          if (changed > 0) return refresh()
        })
        .catch((err) => {
          const message = `Falha ao sincronizar: ${getErrorMessage(err)}`
          if (message !== lastError) setFeedback({ type: 'error', message })
          lastError = message
        })
    run()
    const timer = window.setInterval(run, 10_000)
    window.addEventListener('online', run)
    document.addEventListener('visibilitychange', run)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('online', run)
      document.removeEventListener('visibilitychange', run)
    }
  }, [loading, refresh])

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
      expenses,
      settings,
      loading,
      busy,
      error,
      feedback,
      syncMode,
      supabaseConfigured: isSupabaseConfigured,
      lowStockProducts,
      activeStaff,
      setActiveStaff,
      isOwnerAuthenticated,
      loginAsOwner,
      logoutOwner,
      setupOwnerPassword,
      disableOwnerAuth,
      clearFeedback,
      refresh,
      addProduct,
      editProduct,
      removeProduct,
      moveStock,
      addCustomer,
      editCustomer,
      removeCustomer,
      addExpense,
      editExpense,
      removeExpense,
      toggleExpensePaid,
      registerSale,
      cancelExistingSale,
      toggleSalePaid,
      updateSettings,
      downloadBackupJson,
      restoreBackupJson,
      populateSeedData,
      downloadAutoBackup,
      resetAllData,
      syncPushToSupabase,
      syncPullFromSupabase,
    }),
    [
      products,
      customers,
      sales,
      movements,
      expenses,
      settings,
      loading,
      busy,
      error,
      feedback,
      syncMode,
      lowStockProducts,
      activeStaff,
      setActiveStaff,
      isOwnerAuthenticated,
      loginAsOwner,
      logoutOwner,
      setupOwnerPassword,
      disableOwnerAuth,
      clearFeedback,
      refresh,
      addProduct,
      editProduct,
      removeProduct,
      moveStock,
      addCustomer,
      editCustomer,
      removeCustomer,
      addExpense,
      editExpense,
      removeExpense,
      toggleExpensePaid,
      registerSale,
      cancelExistingSale,
      toggleSalePaid,
      updateSettings,
      downloadBackupJson,
      restoreBackupJson,
      populateSeedData,
      downloadAutoBackup,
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
