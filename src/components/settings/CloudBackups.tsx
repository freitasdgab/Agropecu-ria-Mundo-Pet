import { useEffect, useState } from 'react'
import { useStore } from '../../context/StoreContext.tsx'
import { runSync } from '../../lib/autoSync.ts'
import { formatDate } from '../../lib/format.ts'
import { supabase } from '../../lib/supabase.ts'

export function CloudBackups() {
  const { refresh } = useStore()
  const [days, setDays] = useState<string[]>([])
  const [message, setMessage] = useState('Carregando...')

  useEffect(() => {
    if (!supabase) {
      setMessage('Disponível com o Supabase configurado.')
      return
    }
    void supabase
      .from('backups')
      .select('day')
      .order('day', { ascending: false })
      .then(({ data, error }) => {
        setDays((data ?? []).map((row) => row.day as string))
        setMessage(
          error ? 'Não foi possível ler os backups.' : data?.length ? '' : 'Nenhum backup ainda.'
        )
      })
  }, [])

  const restore = async (day: string) => {
    if (
      !window.confirm(
        `Voltar os dados para o backup de ${formatDate(day)}? O que foi feito depois será apagado em todos os aparelhos.`
      )
    ) {
      return
    }
    setMessage('Restaurando...')
    try {
      await runSync()
      const { error } = await supabase!.rpc('restore_backup', { p_day: day })
      if (error) throw error
      await runSync()
      await refresh()
      setMessage('Backup restaurado.')
    } catch {
      setMessage('Não foi possível restaurar. Confira a internet.')
    }
  }

  return (
    <div className="mb-4 space-y-2 text-sm">
      <p className="font-semibold text-stone-800">Backup automático, todo dia às 20h</p>
      {message ? <p className="text-stone-500">{message}</p> : null}
      {days.map((day) => (
        <div key={day} className="flex items-center justify-between gap-2">
          <span>{formatDate(day)}</span>
          <button
            type="button"
            onClick={() => void restore(day)}
            className="cursor-pointer rounded-lg border border-stone-300 px-3 py-1 font-semibold"
          >
            Restaurar
          </button>
        </div>
      ))}
    </div>
  )
}
