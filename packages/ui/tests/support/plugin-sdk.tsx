// A stand-in for the Webapp's plugin SDK, which only the Webapp supplies, for the plugins' tests.
import { createContext, use, useMemo } from 'react'
import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'

import type { SurfaceDictation } from '@hermes/plugin-sdk'

import { fakeGateway } from './gateway.ts'

export { Markdown as Streamdown } from './markdown.tsx'

export const ROUTES_AREA = 'routes'
export const SIDEBAR_NAV_AREA = 'sidebar-nav'

const { request, onEvent } = fakeGateway()

export const host = {
  request,
  onEvent,
  navigate: (path: string): void => {
    window.location.hash = `#${path}`
  },
  profiles: {
    list: (): Promise<unknown> =>
      Promise.resolve({ profiles: [{ name: 'default' }, { name: 'coder' }] }),
  },
}

export interface Picked {
  readonly value: string
  readonly onValueChange: (value: string) => void
  readonly disabled: boolean
}

const PickedContext = createContext<Picked>({ value: '', onValueChange: () => {}, disabled: false })

export function Select({
  value,
  onValueChange,
  disabled = false,
  children,
}: Partial<Pick<Picked, 'disabled'>> &
  Omit<Picked, 'disabled'> & { readonly children?: ReactNode }): ReactNode {
  const picked = useMemo(
    () => ({ value, onValueChange, disabled }),
    [value, onValueChange, disabled],
  )
  return <PickedContext value={picked}>{children}</PickedContext>
}

export function SelectTrigger(props: ButtonHTMLAttributes<HTMLButtonElement>): ReactNode {
  const { disabled } = use(PickedContext)
  return <button type="button" role="combobox" disabled={disabled} {...props} />
}

export function SelectValue({ placeholder }: { readonly placeholder?: ReactNode }): ReactNode {
  return use(PickedContext).value || placeholder
}

export function SelectContent({ children }: { readonly children?: ReactNode }): ReactNode {
  return <div role="listbox">{children}</div>
}

export function SelectItem({
  value,
  children,
}: {
  readonly value: string
  readonly children?: ReactNode
}): ReactNode {
  const picked = use(PickedContext)
  return (
    <div
      role="option"
      aria-selected={picked.value === value}
      tabIndex={-1}
      onClick={() => {
        if (!picked.disabled) picked.onValueChange(value)
      }}
      onKeyDown={() => {}}
    >
      {children}
    </div>
  )
}

export function EmptyState({
  title,
  description,
}: {
  readonly title?: ReactNode
  readonly description?: ReactNode
}): ReactNode {
  return (
    <div data-testid="empty-state">
      <p>{title}</p>
      <p>{description}</p>
    </div>
  )
}

export function Button({
  variant: _variant,
  size: _size,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  readonly variant?: string
  readonly size?: string
}): ReactNode {
  return <button type="button" {...props} />
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>): ReactNode {
  return <input {...props} />
}

export function Skeleton(props: HTMLAttributes<HTMLDivElement>): ReactNode {
  return <div {...props} />
}

// Nobody speaks into it: a test that records brings its own
export function useSurfaceDictation(): SurfaceDictation {
  return { status: 'idle', dictate: () => {}, stopAndSend: () => {} }
}

export function Codicon({
  name,
  ...props
}: HTMLAttributes<HTMLElement> & { readonly name: string }): ReactNode {
  return <i data-codicon={name} {...props} />
}
