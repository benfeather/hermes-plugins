import type { StyleRule } from './styles.ts'
import { theme } from './theme.ts'

/** The picker's rules: a select of bounded width beside its label, whose small muted style every
 * labelled control shares. */
export const pickerRules: readonly StyleRule[] = [
  ['.ui-picker', 'display:flex;align-items:center;gap:.5rem'],
  ['.ui-field-label', `color:${theme.tertiaryText};font-size:${theme.metaSize}`],
  ['.ui-picker-trigger', 'min-width:9rem;max-width:16rem'],
]
