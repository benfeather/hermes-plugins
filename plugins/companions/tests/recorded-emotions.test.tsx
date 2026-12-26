// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { fakeGateway } from '@hermes-plugins/ui/testing/gateway'
import type { FakeGateway } from '@hermes-plugins/ui/testing/gateway'
import { act, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'

import { fakeSessions } from './support/fake-sessions.ts'
import { fakeStage } from './support/fake-stage.ts'
import type { FakeStage } from './support/fake-stage.ts'
import { fakeVoice } from './support/fake-voice.ts'
import type { FakeVoice } from './support/fake-voice.ts'
import { renderPage } from './support/render-page.tsx'

// The text of each `message.delta` of a reply, as Hermes 1.1.1 sent them for scripts/slow-model.py
function recorded(): readonly string[] {
  const file = path.join(import.meta.dirname, 'fixtures/emotions.json')
  const pieces: unknown = JSON.parse(readFileSync(file, 'utf8'))
  if (!Array.isArray(pieces)) throw new TypeError('The recording is not a list of pieces.')
  return pieces.map(String)
}

interface Page {
  readonly stage: FakeStage
  readonly gateway: FakeGateway
  readonly output: FakeVoice
  /** The transcript after each piece of the reply. */
  readonly seen: readonly string[]
}

beforeEach(() => {
  localStorage.clear()
})

// Asks something on a page, and streams a reply to it
async function answered(pieces: readonly string[]): Promise<Page> {
  const seen: string[] = []
  const page = { stage: fakeStage(), gateway: fakeGateway(), output: fakeVoice() }
  renderPage({ createStage: page.stage.createStage, gateway: page.gateway, output: page.output })
  await userEvent.type(await screen.findByRole('textbox'), 'hello{Enter}')
  for (const piece of pieces) {
    act(() => {
      page.gateway.say(piece)
    })
    seen.push(transcript())
  }
  return { ...page, seen }
}

const transcript = (): string => screen.getByRole('region', { name: 'Transcript' }).textContent
const subtitle = (): string | undefined =>
  document.querySelector('.companions-subtitle')?.textContent

// Hears the rest of a reply: each sentence with the emotion on the face while it sounds
async function hearAll({ stage, output }: Page): Promise<readonly unknown[]> {
  const heard: unknown[] = []
  await act(output.make)
  while (output.playing() !== undefined) {
    expect(subtitle()).toBe(output.playing())
    heard.push([output.playing(), stage.emotion()])
    // oxlint-disable-next-line no-await-in-loop -- one sentence is heard after another
    await act(output.make)
    // oxlint-disable-next-line no-await-in-loop -- one sentence is heard after another
    await act(output.end)
  }
  return heard
}

const SENTENCES = [
  ['Oh good, the build is green again!', 'happy'],
  ['Every test has passed since this morning.', undefined],
  ['Sadly, the old server did not make it.', 'sad'],
  ['Someone unplugged it without asking!', 'angry'],
  ['Wait, it is running after all?', 'surprised'],
  ['I knew it all along, of course.', undefined],
  ['Then we can all take the rest of the day off.', 'relaxed'],
]

it.each([
  ['with every marker split', recorded()],
  [
    'word by word',
    recorded()
      .join('')
      .split(/(?<= )/u),
  ],
  ['whole', [recorded().join('')]],
])(
  'shows each emotion of a reply that arrives %s while its sentence is heard, and no marker anywhere',
  async (_, pieces) => {
    const page = await answered(pieces)
    expect(page.seen.filter((text) => /\[|face|\]/u.test(text))).toStrictEqual([])
    act(() => {
      page.gateway.finish()
    })
    await expect(hearAll(page)).resolves.toStrictEqual(SENTENCES)
    expect(page.stage.emotion()).toBeUndefined()
    const said = page.output.asked.map(([, sentence]) => sentence)
    expect(said).toStrictEqual(SENTENCES.map(([sentence]) => sentence))
    expect(transcript()).toContain(said[0])
    expect(transcript()).not.toContain('face:')
  },
)

it('takes out an unknown marker, and keeps text that only looks like one', async () => {
  const page = await answered(['[face:sm', 'ug] Set tags[face:end] and [this] first.'])
  act(() => {
    page.gateway.finish()
  })
  await expect(hearAll(page)).resolves.toStrictEqual([
    ['Set tags[face:end] and [this] first.', undefined],
  ])
  expect(transcript()).toContain('Set tags[face:end] and [this] first.')
})

it('eases to neutral when the user cuts the reply off', async () => {
  const page = await answered(['[face:happy] The garden is full of flowers. And'])
  await act(page.output.make)
  expect(page.stage.emotion()).toBe('happy')
  await userEvent.type(screen.getByRole('textbox', { name: 'Message' }), 'stop{Enter}')
  expect(page.stage.emotion()).toBeUndefined()
})

it('shows no marker of a reply that was stored with one', async () => {
  const gateway = fakeGateway()
  const created = await gateway.request('session.create', { profile: 'default' })
  expect(created).toMatchObject({ stored_session_id: 'stored-1' })
  gateway.store('stored-1', { role: 'user', text: 'hello' })
  gateway.store('stored-1', { role: 'assistant', text: '[face:happy] It works. [face:sa' })
  renderPage({ gateway, sessions: fakeSessions({ default: 'stored-1' }) })
  await screen.findByText(/It works\./u)
  expect(transcript()).not.toContain('happy')
})
