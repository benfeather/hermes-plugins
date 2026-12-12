import { dateRangeRules } from './date-range-rules.ts'
import { filterBarRules } from './filter-bar-rules.ts'
import { iconButtonRules } from './icon-button-rules.ts'
import { markdownRules } from './markdown-rules.ts'
import { pageTabsRules } from './page-tabs-rules.ts'
import { pickerRules } from './picker-rules.ts'
import { rowListRules } from './row-list-rules.ts'
import { sidebarLayoutRules } from './sidebar-layout-rules.ts'
import { statesRules } from './states-rules.ts'
import { topBarRules } from './top-bar-rules.ts'

/** One CSS rule as `[selector, declarations]`: a single selector, which `uiStyles` scopes. A
 * `fallback` rule weighs nothing, so any of the Webapp's own rules for the same element wins. */
export type StyleRule = readonly [selector: string, declarations: string, weight?: 'fallback']

// One group per component module, in name order
const ruleGroups: readonly (readonly StyleRule[])[] = [
  dateRangeRules,
  filterBarRules,
  iconButtonRules,
  markdownRules,
  pageTabsRules,
  pickerRules,
  rowListRules,
  sidebarLayoutRules,
  statesRules,
  topBarRules,
]

/**
 * The library's CSS with every rule scoped under the plugin's root, so copies from different library
 * versions on one page never style each other's elements.
 * @param rootClass - The selector of the plugin's root element, as `.wiki-browser`.
 * @returns The style sheet's text.
 */
export function uiStyles(rootClass: string): string {
  return ruleGroups
    .flat()
    .map(([selector, declarations, weight]) =>
      weight === 'fallback'
        ? `:where(${rootClass}) :where(${selector}){${declarations}}`
        : `${rootClass} ${selector}{${declarations}}`,
    )
    .join('\n')
}
