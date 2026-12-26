import { host, ROUTES_AREA, SIDEBAR_NAV_AREA } from '@hermes/plugin-sdk'
import type { DesktopPlugin } from '@hermes/plugin-sdk'

import { CompanionsPage } from './companions-page.tsx'
import { createCompanionStore } from './companion-store.ts'
import { createCurrentSessions } from './current-sessions.ts'
import { createSpeechSettings } from './settings/speech-settings.ts'
import { createSpeaker } from './speech/speaker.ts'
import { createVoice } from './speech/voice.ts'
import { createStage } from './stage/stage.ts'
import { companionsStyles } from './styles.ts'

const COMPANIONS_PATH = '/companions'

/** The Companions page and its sidebar entry. */
const plugin: DesktopPlugin = {
  id: 'companions',
  name: 'Companions',
  defaultEnabled: true,
  register(ctx) {
    const style = document.createElement('style')
    style.textContent = companionsStyles
    document.head.append(style)
    ctx.onDispose(() => {
      style.remove()
    })
    const sessions = createCurrentSessions(ctx.rest)
    const companions = createCompanionStore(ctx.rest)
    const speechSettings = createSpeechSettings(ctx.rest)
    const output = { voice: createVoice(ctx.rest), speaker: createSpeaker() }
    ctx.registerMany([
      {
        id: 'page',
        area: ROUTES_AREA,
        data: { path: COMPANIONS_PATH },
        render: () => (
          <CompanionsPage
            listProfiles={host.profiles.list}
            createStage={createStage}
            gateway={host}
            sessions={sessions}
            companions={companions}
            output={output}
            speechSettings={speechSettings}
          />
        ),
      },
      {
        id: 'nav',
        area: SIDEBAR_NAV_AREA,
        data: { path: COMPANIONS_PATH, label: 'Companions', codicon: 'person' },
      },
    ])
  },
}

// Hermes loads a desktop plugin from its module's default export
export default plugin
