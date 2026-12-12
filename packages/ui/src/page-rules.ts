import type { StyleRule } from './styles.ts'

/** The plugin root's rule: it is the container whose width `NARROW_PAGE` measures. */
export const pageRules: readonly StyleRule[] = [['&', 'container:ui-page/inline-size']]
