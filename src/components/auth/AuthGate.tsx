import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { PawPrint } from 'lucide-react'
import { supabase } from '../../lib/supabase.ts'

const inputClass =
  'w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus:border-agro-600 focus:outline-none focus:ring-2 focus:ring-agro-100'

/** Só mostra o sistema para quem entrou. Sem Supabase no .env, não há login. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(supabase ? null : true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session))
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    setSubmitting(true)
    setError(null)
    const result = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (result.error) setError('Não foi possível entrar. Confira e-mail, senha e internet.')
    else setPassword('')
    setSubmitting(false)
  }

  if (signedIn) return <>{children}</>
  if (signedIn === null) return null

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#f6f8f6] p-4">
      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="w-full max-w-sm space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-xs"
      >
        <div className="flex flex-col items-center gap-2">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-agro-900 text-lime-200">
            <PawPrint className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-stone-900">Agropecuária Mundo Pet</h1>
        </div>
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        <input
          type="email"
          required
          autoComplete="username"
          placeholder="E-mail"
          aria-label="E-mail"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={inputClass}
        />
        <input
          type="password"
          required
          autoComplete="current-password"
          placeholder="Senha"
          aria-label="Senha"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className={inputClass}
        />
        <button
          type="submit"
          disabled={submitting}
          className="w-full cursor-pointer rounded-xl bg-agro-900 py-2.5 text-sm font-semibold text-white hover:bg-agro-800 disabled:opacity-60"
        >
          {submitting ? 'Entrando...' : 'Entrar'}
        </button>
      </form>
    </div>
  )
}
