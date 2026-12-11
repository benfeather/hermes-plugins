import type { KeyboardEvent, ReactNode } from 'react'

import { TABS } from './location.ts'
import type { Tab } from './location.ts'

/** Each tab's label in the tab bar. */
export const TAB_LABELS: Readonly<Record<Tab, string>> = {
  profile: 'Profile',
  sessions: 'Sessions',
  conclusions: 'Conclusions',
  dreams: 'Dreams',
  search: 'Search',
}

const STEPS: Readonly<Record<string, (index: number) => number>> = {
  ArrowRight: (index) => (index + 1) % TABS.length,
  ArrowLeft: (index) => (index - 1 + TABS.length) % TABS.length,
  Home: () => 0,
  End: () => TABS.length - 1,
}

/** The tab bar's selected tab, and what selecting another does. */
export interface PageTabsProps {
  readonly value: Tab
  readonly onChange: (tab: Tab) => void
}

/**
 * The page's tab bar, in the markup and classes of the Webapp's own page tabs, which its SDK does
 * not export. Arrow keys, Home and End move and select, as there.
 * @param props - The selected tab, and what selecting another does.
 * @returns The tab bar.
 */
export function PageTabs({ value, onChange }: PageTabsProps): ReactNode {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const step = STEPS[event.key]
    if (step === undefined) return
    event.preventDefault()
    const target = step(TABS.indexOf(value))
    // A one-tab slice, rather than an index that the type checker can't prove in range
    for (const next of TABS.slice(target, target + 1)) {
      onChange(next)
      event.currentTarget.querySelector<HTMLElement>(`[data-tab-id="${next}"]`)?.focus()
    }
  }
  return (
    <div className="portal-page-tabs" data-variant="underline">
      <div
        role="tablist"
        aria-label="Memory pages"
        className="portal-page-tabs-list"
        onKeyDown={onKeyDown}
      >
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={tab === value}
            tabIndex={tab === value ? 0 : -1}
            data-tab-id={tab}
            onClick={() => {
              onChange(tab)
            }}
          >
            <span className="portal-page-tab-content">
              <span className="portal-page-tab-label">{TAB_LABELS[tab]}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
