import { PawPrint } from 'lucide-react'

export default function App() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-agro-900 text-lime-200">
          <PawPrint className="h-8 w-8" />
        </div>
        <h1 className="text-xl font-bold text-stone-900">Agropecuária Mundo Pet</h1>
        <p className="mt-2 text-sm text-stone-600">
          Etapa 1 concluída: base do projeto configurada (React, TypeScript, Tailwind CSS e PWA).
        </p>
      </div>
    </main>
  )
}
