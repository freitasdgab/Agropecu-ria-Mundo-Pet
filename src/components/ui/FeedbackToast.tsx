import { AlertTriangle, CheckCircle2, X } from 'lucide-react'
import type { StoreFeedback } from '../../context/StoreContext.tsx'

interface FeedbackToastProps {
  feedback: StoreFeedback | null
  onClose: () => void
}

export function FeedbackToast({ feedback, onClose }: FeedbackToastProps) {
  if (!feedback) return null

  const isSuccess = feedback.type === 'success'

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 lg:bottom-6"
    >
      <div
        className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-medium shadow-lg ${
          isSuccess
            ? 'border-agro-200 bg-agro-900 text-white'
            : 'border-red-300 bg-red-700 text-white'
        }`}
      >
        {isSuccess ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-lime-300" />
        ) : (
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-100" />
        )}
        <span>{feedback.message}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar aviso"
          className="ml-1 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg text-white/80 transition hover:bg-white/15 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
