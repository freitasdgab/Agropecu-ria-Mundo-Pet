import { useEffect, useState, type FormEvent } from 'react'
import { Lock } from 'lucide-react'
import { Modal } from '../ui/Modal.tsx'

interface OwnerLoginModalProps {
  open: boolean
  onClose: () => void
  onSubmitPassword: (password: string) => Promise<boolean>
}

export function OwnerLoginModal({ open, onClose, onSubmitPassword }: OwnerLoginModalProps) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (open) {
      setPassword('')
      setError(null)
    }
  }, [open])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!password) {
      setError('Digite a senha do dono.')
      return
    }
    setSubmitting(true)
    try {
      const ok = await onSubmitPassword(password)
      if (!ok) {
        setError('Senha incorreta. Tente novamente.')
        return
      }
      setPassword('')
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao validar a senha.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Acesso exclusivo do dono"
      subtitle="Digite sua senha para abrir Fluxo de Caixa, Análise Mensal e Configurações."
      size="sm"
    >
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
        {error ? (
          <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-800 ring-1 ring-red-200">
            {error}
          </div>
        ) : null}

        <div>
          <label
            className="mb-1 block text-xs font-semibold text-stone-700"
            htmlFor="owner-login-password"
          >
            Senha do dono
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              id="owner-login-password"
              type="password"
              autoFocus
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••"
              className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100"
            />
          </div>
        </div>

        <p className="text-xs text-stone-500">
          Proteção local para uso no balcão da loja. Para segurança completa entre vários
          dispositivos, utilize Supabase Auth.
        </p>

        <div className="flex justify-end gap-2.5 border-t border-stone-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="cursor-pointer rounded-xl bg-agro-900 px-4 py-2 text-sm font-semibold text-white hover:bg-agro-800 disabled:opacity-60"
          >
            {submitting ? 'Verificando...' : 'Entrar como dono'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
