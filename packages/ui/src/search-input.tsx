import { Input } from '@hermes/plugin-sdk'
import { useId } from 'react'
import type { ReactNode } from 'react'

/** Every search box's placeholder, in Ben's wording. */
const PLACEHOLDER = 'search...'

/** A search box's label and text, and what typing and Enter do. */
export interface SearchInputProps {
  readonly label: string
  readonly value: string | undefined
  readonly onChange: (value: string) => void
  /** Called on Enter, for a search that runs only when submitted. */
  readonly onSubmit?: (() => void) | undefined
}

/**
 * A search box in the Webapp's own input, which reports each change and submits on Enter. A box
 * that submits says so in its accessible description.
 * @param props - The label, the text, and what typing and Enter do.
 * @returns The search box.
 */
export function SearchInput({ label, value, onChange, onSubmit }: SearchInputProps): ReactNode {
  const hintId = useId()
  return (
    <>
      <Input
        type="search"
        aria-label={label}
        aria-describedby={onSubmit === undefined ? undefined : hintId}
        placeholder={PLACEHOLDER}
        value={value ?? ''}
        onChange={(event) => {
          onChange(event.currentTarget.value)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') onSubmit?.()
        }}
      />
      {onSubmit === undefined ? undefined : (
        <span id={hintId} hidden>
          Press Enter to search.
        </span>
      )}
    </>
  )
}
