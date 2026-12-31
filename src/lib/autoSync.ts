import { openDatabase } from './db.ts'
import { supabase } from './supabase.ts'

const STORES = ['products', 'customers', 'sales', 'movements', 'expenses', 'meta']
const STATE_KEY = 'syncState'
const PAGE = 200

type Row = { store: string; id: string; data: any; deleted: boolean; updated_at?: string }
/** hashes: o que já está igual na nuvem. cursor: última mudança recebida. */
type State = { hashes: Record<string, string>; cursor: string }

const stable = (v: any): string =>
  v && typeof v === 'object'
    ? Array.isArray(v)
      ? `[${v.map(stable)}]`
      : `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${k}:${stable(v[k])}`)}}`
    : JSON.stringify(v)

function hash(value: unknown): string {
  const text = stable(value)
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0
  return `${h}-${text.length}`
}

const wait = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

const done = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })

const keyOf = (store: string, record: any): string => (store === 'meta' ? record.key : record.id)
const synced = (store: string, id: string) => store !== 'meta' || id === 'settings'

async function readState(): Promise<State | undefined> {
  const db = await openDatabase()
  return (await wait(db.transaction('meta').objectStore('meta').get(STATE_KEY)))?.value
}

async function saveState(state: State) {
  const db = await openDatabase()
  const tx = db.transaction('meta', 'readwrite')
  tx.objectStore('meta').put({ key: STATE_KEY, value: state })
  await done(tx)
}

/** Envia o que mudou (ou foi apagado) neste aparelho. */
async function push(state: State) {
  const db = await openDatabase()
  const rows: Row[] = []
  const present = new Set<string>()
  for (const store of STORES) {
    for (const record of await wait<any[]>(db.transaction(store).objectStore(store).getAll())) {
      const id = keyOf(store, record)
      if (!synced(store, id)) continue
      present.add(`${store}/${id}`)
      if (state.hashes[`${store}/${id}`] !== hash(record)) {
        rows.push({ store, id, data: record, deleted: false })
      }
    }
  }
  for (const key of Object.keys(state.hashes)) {
    if (present.has(key)) continue
    const [store, id] = key.split('/')
    rows.push({ store, id, data: null, deleted: true })
  }
  for (let i = 0; i < rows.length; i += 50) {
    const batch = rows.slice(i, i + 50)
    const { error } = await supabase!.from('sync_records').upsert(batch, { onConflict: 'store,id' })
    if (error) throw new Error(error.message)
    for (const row of batch) {
      if (row.deleted) delete state.hashes[`${row.store}/${row.id}`]
      else state.hashes[`${row.store}/${row.id}`] = hash(row.data)
    }
    await saveState(state)
  }
}

/** Recebe o que mudou na nuvem. Devolve quantos registros mudaram aqui. */
async function pull(state: State, first: boolean): Promise<number> {
  // margem de 1 minuto para não perder gravações feitas ao mesmo tempo
  const since = new Date(Math.max(0, Date.parse(state.cursor) - 60_000)).toISOString()
  let changed = 0
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase!
      .from('sync_records')
      .select('*')
      .gte('updated_at', since)
      .order('updated_at')
      .order('id')
      .range(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    const db = await openDatabase()
    const tx = db.transaction(STORES, 'readwrite')
    for (const row of data as Row[]) {
      const key = `${row.store}/${row.id}`
      const store = tx.objectStore(row.store)
      const local: any = await wait(store.get(row.id))
      // mudança local ainda não enviada: não sobrescrever
      const dirty = local ? state.hashes[key] !== hash(local) : key in state.hashes
      if (!first && dirty) continue
      if (row.deleted) {
        if (local) {
          store.delete(row.id)
          changed++
        }
        delete state.hashes[key]
      } else {
        if (!local || hash(local) !== hash(row.data)) {
          store.put(row.data)
          changed++
        }
        state.hashes[key] = hash(row.data)
      }
      if (row.updated_at! > state.cursor) state.cursor = row.updated_at!
    }
    await done(tx)
    await saveState(state)
    if (data.length < PAGE) return changed
  }
}

let running: Promise<number> | null = null

export function runSync(): Promise<number> {
  if (!supabase || !navigator.onLine) return Promise.resolve(0)
  running ??= (async () => {
    const saved = await readState()
    const state = saved ?? { hashes: {}, cursor: new Date(0).toISOString() }
    // 1ª vez no aparelho: a nuvem vale mais, depois envia o que só existe aqui
    if (!saved) {
      const changed = await pull(state, true)
      await push(state)
      return changed
    }
    await push(state)
    return pull(state, false)
  })().finally(() => {
    running = null
  })
  return running
}
