import { useState, type ChangeEvent } from 'react'
import { createPortal } from 'react-dom'
import { Camera, Upload, X } from 'lucide-react'

/** Quadradinho com a foto; ao tocar, abre na tela com um X para fechar. */
export function ProductPhoto({ src, name }: { src?: string; name: string }) {
  const [open, setOpen] = useState(false)
  const box = 'h-10 w-10 shrink-0 rounded-lg'
  if (!src) {
    return (
      <span className={`${box} flex items-center justify-center bg-stone-100 text-stone-400`}>
        <Camera className="h-4 w-4" />
      </span>
    )
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Ampliar foto de ${name}`}
        className={`${box} cursor-pointer overflow-hidden`}
      >
        <img src={src} alt={name} className="h-full w-full object-cover" />
      </button>
      {open
        ? createPortal(
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4">
              <img src={src} alt={name} className="max-h-full w-full max-w-lg object-contain" />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fechar foto"
                className="absolute right-4 top-12 cursor-pointer rounded-full bg-white p-2 text-stone-900"
              >
                <X className="h-6 w-6" />
              </button>
            </div>,
            document.body
          )
        : null}
    </>
  )
}

/** Reduz a foto para não encher o armazenamento do navegador. */
async function shrink(file: File): Promise<string> {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, 600 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.8)
}

export function PhotoField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const button =
    'inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 font-semibold text-stone-700'
  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) void shrink(file).then(onChange)
    event.target.value = ''
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <ProductPhoto src={value} name="produto" />
      <label className={button}>
        <Camera className="h-4 w-4" />
        Tirar foto
        <input type="file" accept="image/*" capture="environment" onChange={pick} className="hidden" />
      </label>
      <label className={button}>
        <Upload className="h-4 w-4" />
        Enviar imagem
        <input type="file" accept="image/*" onChange={pick} className="hidden" />
      </label>
      {value ? (
        <button type="button" onClick={() => onChange('')} className="cursor-pointer underline">
          Remover foto
        </button>
      ) : null}
    </div>
  )
}
