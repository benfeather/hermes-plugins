import type { StyleRule } from './styles.ts'

/** The content column's rule: one reading width for every detail pane, centred. */
export const contentColumnRules: readonly StyleRule[] = [
  ['.ui-content-column', 'max-width:48rem;margin:0 auto'],
]
