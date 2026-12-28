import { ErrorMessage, IconButton, StatusMessage } from '@hermes-plugins/ui'
import { useId, useState } from 'react'
import type { ReactNode } from 'react'

import type { ConfiguredCompanion } from '../use-companion.ts'
import { avatarSection } from './avatar-section.tsx'
import { backdropSection } from './backdrop-section.tsx'
import { clipsSection } from './clips-section.tsx'
import type { Section } from './section.ts'
import { spokenStyleSection } from './spoken-style-section.tsx'
import { voiceSection } from './voice-section.tsx'

const sections: readonly Section[] = [
  avatarSection,
  backdropSection,
  clipsSection,
  voiceSection,
  spokenStyleSection,
]

function SettingsPanel({
  id,
  configured,
}: SettingsDrawerProps & { readonly id: string }): ReactNode {
  const { settings, setFile } = configured
  return (
    <section
      id={id}
      aria-label="Companion settings"
      className="companions-settings companions-surface"
    >
      {settings === undefined ? (
        <StatusMessage>Loading the settings…</StatusMessage>
      ) : (
        sections.map(({ title, Body }) => (
          <section key={title} aria-label={title}>
            <h2>{title}</h2>
            <Body settings={settings} setFile={setFile} />
          </section>
        ))
      )}
    </section>
  )
}

/** The companion the drawer shows and changes. */
export interface SettingsDrawerProps {
  readonly configured: ConfiguredCompanion
}

/**
 * The button that opens the settings of the picked profile's companion, and the drawer it opens.
 * @param props - The companion.
 * @returns The button, with the drawer or the reason there are no settings to show.
 */
export function SettingsDrawer({ configured }: SettingsDrawerProps): ReactNode {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="companions-configure">
      <IconButton
        icon="settings-gear"
        label="Companion settings"
        expanded={open}
        controls={id}
        onClick={() => {
          setOpen(!open)
        }}
      />
      {configured.error !== undefined && (
        <div className="companions-settings companions-surface">
          <ErrorMessage>{configured.error}</ErrorMessage>
        </div>
      )}
      {open && configured.error === undefined && <SettingsPanel id={id} configured={configured} />}
    </div>
  )
}
