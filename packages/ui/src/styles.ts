import { contentColumnRules } from './content-column-rules.ts'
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

/** One CSS rule as `[selector, declarations]`: a single selector, which `scopeRules` scopes under
 * a plugin's root, and in which `&` names the root itself. A `fallback` rule weighs nothing, so any
 * of the Webapp's own rules for the same element wins. */
export type StyleRule = readonly [selector: string, declarations: string, weight?: 'fallback']

const ruleGroups: readonly (readonly StyleRule[])[] = [
  contentColumnRules,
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
 * CSS rules scoped under a plugin's root, so they style only that plugin's elements, and weigh as
 * much as the library's own rules, which come first.
 * @param rootClass - The selector of the plugin's root element, as `.wiki-browser`.
 * @param rules - The rules to scope.
 * @returns The rules' CSS text.
 */
export function scopeRules(rootClass: string, rules: readonly StyleRule[]): string {
  return rules
    .map(([selector, declarations, weight]) => {
      if (weight === 'fallback') return `:where(${rootClass}) :where(${selector}){${declarations}}`
      const scoped = selector.includes('&')
        ? selector.replaceAll('&', rootClass)
        : `${rootClass} ${selector}`
      return `${scoped}{${declarations}}`
    })
    .join('\n')
}

/**
 * The library's CSS with every rule scoped under the plugin's root, so copies from different library
 * versions on one page never style each other's elements.
 * @param rootClass - The selector of the plugin's root element, as `.wiki-browser`.
 * @returns The style sheet's text.
 */
export function uiStyles(rootClass: string): string {
  return scopeRules(rootClass, ruleGroups.flat())
}
