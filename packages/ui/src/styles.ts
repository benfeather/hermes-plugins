import { dateRangeRules } from './date-range-rules.ts'
import { filterBarRules } from './filter-bar-rules.ts'
import { iconButtonRules, iconButtonTouchRules } from './icon-button-rules.ts'
import { markdownRules } from './markdown-rules.ts'
import { pageTabsRules } from './page-tabs-rules.ts'
import { pickerRules } from './picker-rules.ts'
import { rowListRules } from './row-list-rules.ts'
import { sidebarLayoutNarrowRules, sidebarLayoutRules } from './sidebar-layout-rules.ts'
import { statesRules } from './states-rules.ts'
import { topBarNarrowRules, topBarRules } from './top-bar-rules.ts'

/** One CSS rule as `[selector, declarations]`: a single selector, which `scopeRules` scopes under
 * a plugin's root, and in which `&` names the root itself. A `fallback` rule weighs nothing, so any
 * of the Webapp's own rules for the same element wins. */
export type StyleRule = readonly [selector: string, declarations: string, weight?: 'fallback']

/** The condition under which a page is too narrow for a sidebar beside its detail: a container
 * query on the plugin's root, which the Webapp's own chrome leaves narrower than the viewport. */
export const NARROW_PAGE = '@container ui-page (width < 48rem)'

/** The condition under which a pointer is a finger, as the Webapp's own, which then gives its
 * buttons, selects and tabs a 44px target. Width says nothing about the pointer, so a narrow
 * desktop window keeps the compact controls. */
export const COARSE_POINTER = '@media (hover:none),(pointer:coarse)'

// The plugin root is the container NARROW_PAGE measures
const rootRules: readonly StyleRule[] = [['&', 'container:ui-page/inline-size']]

const ruleGroups: readonly (readonly StyleRule[])[] = [
  rootRules,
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

const narrowGroups: readonly (readonly StyleRule[])[] = [
  sidebarLayoutNarrowRules,
  topBarNarrowRules,
]

const touchGroups: readonly (readonly StyleRule[])[] = [iconButtonTouchRules]

/**
 * CSS rules scoped under a plugin's root, so they style only that plugin's elements, and weigh as
 * much as the library's own rules, which come first.
 * @param rootClass - The selector of the plugin's root element, as `.wiki-browser`.
 * @param rules - The rules to scope.
 * @param condition - The at-rule they apply under, as `NARROW_PAGE`, when not always.
 * @returns The rules' CSS text.
 */
export function scopeRules(
  rootClass: string,
  rules: readonly StyleRule[],
  condition?: string,
): string {
  const css = rules
    .map(([selector, declarations, weight]) => {
      if (weight === 'fallback') return `:where(${rootClass}) :where(${selector}){${declarations}}`
      const scoped = selector.includes('&')
        ? selector.replaceAll('&', rootClass)
        : `${rootClass} ${selector}`
      return `${scoped}{${declarations}}`
    })
    .join('\n')
  return condition === undefined ? css : `${condition}{${css}}`
}

/**
 * The library's CSS with every rule scoped under the plugin's root, so copies from different library
 * versions on one page never style each other's elements.
 * @param rootClass - The selector of the plugin's root element, as `.wiki-browser`.
 * @returns The style sheet's text.
 */
export function uiStyles(rootClass: string): string {
  return [
    scopeRules(rootClass, ruleGroups.flat()),
    scopeRules(rootClass, narrowGroups.flat(), NARROW_PAGE),
    scopeRules(rootClass, touchGroups.flat(), COARSE_POINTER),
  ].join('\n')
}
