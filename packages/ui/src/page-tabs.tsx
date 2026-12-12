import type { KeyboardEvent, ReactNode } from 'react'

/** One tab of a tab bar: the value it selects and its label. */
export interface PageTab<T extends string> {
  readonly id: T
  readonly label: string
}

/** A tab bar's tabs, the selected one, and what selecting another does. */
export interface PageTabsProps<T extends string> {
  /** The tab list's accessible name. */
  readonly label: string
  readonly tabs: readonly PageTab<T>[]
  readonly value: T
  readonly onChange: (tab: T) => void
}

const STEPS: Readonly<Record<string, (index: number, count: number) => number>> = {
  ArrowRight: (index, count) => (index + 1) % count,
  ArrowLeft: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (_, count) => count - 1,
}

/**
 * A page's tab bar, in the markup and classes of the Webapp's own page tabs, which its SDK does
 * not export. Arrow keys, Home and End move and select, as there.
 * @param props - The tabs, the selected one, and what selecting another does.
 * @returns The tab bar.
 */
export function PageTabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
}: PageTabsProps<T>): ReactNode {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const step = STEPS[event.key]
    const index = tabs.findIndex((tab) => tab.id === value)
    const next = step === undefined ? undefined : tabs[step(index, tabs.length)]
    if (next === undefined) return
    event.preventDefault()
    onChange(next.id)
    event.currentTarget.querySelector<HTMLElement>(`[data-tab-id="${next.id}"]`)?.focus()
  }
  return (
    <div className="portal-page-tabs" data-variant="underline">
      <div
        role="tablist"
        aria-label={label}
        className="portal-page-tabs-list"
        onKeyDown={onKeyDown}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === value}
            tabIndex={tab.id === value ? 0 : -1}
            data-tab-id={tab.id}
            onClick={() => {
              onChange(tab.id)
            }}
          >
            <span className="portal-page-tab-content">
              <span className="portal-page-tab-label">{tab.label}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
