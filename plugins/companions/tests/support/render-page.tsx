import { fakeGateway } from '@hermes-plugins/ui/testing/gateway'
import { render } from '@testing-library/react'
import type { RenderResult } from '@testing-library/react'

import { CompanionsPage } from '../../src/companions-page.tsx'
import type { CompanionsPageProps } from '../../src/companions-page.tsx'
import { fakeCompanions } from './fake-companions.ts'
import { fakeSessions } from './fake-sessions.ts'
import { fakeSpeechSettings } from './fake-speech-settings.ts'
import { fakeStage } from './fake-stage.ts'
import { fakeVoice } from './fake-voice.ts'

/**
 * Lists the two profiles the page's tests pick between.
 * @returns What Hermes answers for its profiles.
 */
export const listProfiles = (): Promise<unknown> =>
  Promise.resolve({ profiles: [{ name: 'default' }, { name: 'coder' }] })

/**
 * Renders the page, with a stand-in for each part the test does not give.
 * @param parts - The parts the test watches or plays by hand.
 * @returns The rendered page.
 */
export function renderPage(parts: Partial<CompanionsPageProps> = {}): RenderResult {
  return render(
    <CompanionsPage
      listProfiles={listProfiles}
      createStage={fakeStage().createStage}
      gateway={fakeGateway()}
      sessions={fakeSessions()}
      companions={fakeCompanions()}
      output={fakeVoice()}
      speechSettings={fakeSpeechSettings()}
      {...parts}
    />,
  )
}
