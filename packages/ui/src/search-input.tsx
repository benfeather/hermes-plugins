import { Input } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

/** A search box's label and text, and what typing and Enter do. */
export interface SearchInputProps {
  readonly label: string
  readonly placeholder: string
  readonly value: string | undefined
  readonly onChange: (value: string) => void
  /** Called on Enter, for a search that runs only when submitted. */
  readonly onSubmit?: (() => void) | undefined
}

/**
 * A search box in the Webapp's own input, which reports each change and submits on Enter.
 * @param props - The label, the text, and what typing and Enter do.
 * @returns The search box.
 */
export function SearchInput({
  label,
  placeholder,
  value,
  onChange,
  onSubmit,
}: SearchInputProps): ReactNode {
  return (
    <Input
      type="search"
      aria-label={label}
      placeholder={placeholder}
      value={value ?? ''}
      onChange={(event) => {
        onChange(event.currentTarget.value)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') onSubmit?.()
      }}
    />
  )
}
