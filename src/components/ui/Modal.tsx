import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface ModalProps {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  size?: 'sm' | 'md' | 'lg' | 'xl'
  children: ReactNode
}

const SIZE_CLASSES: Record<NonNullable<ModalProps['size']>, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  size = 'lg',
  children,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open) {
      if (!dialog.open) {
        dialog.showModal()
      }
    } else if (dialog.open) {
      dialog.close()
    }
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          onClose()
        }
      }}
      className={`m-auto w-[calc(100%-1.5rem)] rounded-2xl border border-stone-200 bg-white p-0 text-stone-900 shadow-2xl ${SIZE_CLASSES[size]}`}
    >
      <div className="flex items-start justify-between gap-4 border-b border-stone-200 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-stone-900">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-sm text-stone-500">{subtitle}</p> : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar janela"
          className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-stone-500 transition hover:bg-stone-100 hover:text-stone-800"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="max-h-[calc(88dvh-5rem)] overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
        {children}
      </div>
    </dialog>
  )
}
