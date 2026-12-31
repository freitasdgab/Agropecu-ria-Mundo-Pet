import { useState } from 'react'
import { formatNumber, roundQuantity } from '../../lib/format.ts'

interface QuantityInputProps {
  value: number
  label: string
  onCommit: (quantity: number) => void
}

/** Campo de quantidade que aceita valores quebrados, como 1,5 (kg). */
export function QuantityInput({ value, label, onCommit }: QuantityInputProps) {
  const [draft, setDraft] = useState<string | null>(null)

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={label}
      value={draft ?? formatNumber(value, 3).replace(/\./g, '')}
      onFocus={(event) => event.target.select()}
      onChange={(event) => {
        const text = event.target.value
        setDraft(text)
        const quantity = roundQuantity(Number(text.trim().replace(',', '.')))
        if (Number.isFinite(quantity) && quantity > 0) onCommit(quantity)
      }}
      onBlur={() => setDraft(null)}
      className="w-16 px-1 py-1 text-center text-sm font-bold tabular-nums focus:outline-none"
    />
  )
}
