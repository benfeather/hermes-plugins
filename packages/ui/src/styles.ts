import { dateRangeRules } from './date-range-rules.ts'
import { filterBarRules } from './filter-bar-rules.ts'
import { iconButtonRules } from './icon-button-rules.ts'
import { markdownRules } from './markdown-rules.ts'
import { pickerRules } from './picker-rules.ts'

/** One CSS rule as `[selector, declarations]`: a single selector, which `uiStyles` scopes. */
export type StyleRule = readonly [selector: string, declarations: string]

// One group per component module, in name order
const ruleGroups: readonly (readonly StyleRule[])[] = [
  dateRangeRules,
  filterBarRules,
  iconButtonRules,
  markdownRules,
  pickerRules,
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
    .map(([selector, declarations]) => `${rootClass} ${selector}{${declarations}}`)
    .join('\n')
}
