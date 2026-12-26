import type { ReactNode } from 'react'

import type { CompanionSettings } from '../companion-store.ts'
import type { ConfiguredCompanion } from '../use-companion.ts'

/** What each section of the settings drawer is given: the profile's settings, and how to change them. */
export interface SectionProps {
  readonly settings: CompanionSettings
  readonly setFile: ConfiguredCompanion['setFile']
}

/** One section of the settings drawer. */
export interface Section {
  readonly title: string
  readonly Body: (props: SectionProps) => ReactNode
}
