import { useState } from 'react'

/** Miniatura que amplia ao tocar. */
export function ProductPhoto({ src, name }: { src?: string; name: string }) {
  const [open, setOpen] = useState(false)
  if (!src) return null
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Ampliar foto de ${name}`}>
        <img src={src} alt={name} className="h-12 w-12 cursor-pointer rounded-lg object-cover" />
      </button>
      {open ? (
        <div
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6"
        >
          <img src={src} alt={name} className="max-h-full max-w-full rounded-2xl" />
        </div>
      ) : null}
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
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs">
      <ProductPhoto src={value} name="produto" />
      <label className="font-semibold text-stone-700">
        Foto do produto
        <input
          type="file"
          accept="image/*"
          className="mt-1 block"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void shrink(file).then(onChange)
          }}
        />
      </label>
      {value ? (
        <button type="button" onClick={() => onChange('')} className="cursor-pointer underline">
          Remover foto
        </button>
      ) : null}
    </div>
  )
}
