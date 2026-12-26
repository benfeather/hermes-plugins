// @vitest-environment happy-dom
import { fakeGateway } from '@hermes-plugins/ui/testing/gateway'
import { act, render, screen, within } from '@testing-library/react'
import type { RenderResult } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'

import { CompanionsPage } from '../src/companions-page.tsx'
import { defaultCompanion } from '../src/companion.ts'
import { fakeSessions } from './support/fake-sessions.ts'
import { fakeVoice } from './support/fake-voice.ts'
import { silence } from './support/vowel.ts'
import { fakeStage } from './support/fake-stage.ts'
import type { FakeStage } from './support/fake-stage.ts'

const listProfiles = (): Promise<unknown> =>
  Promise.resolve({ profiles: [{ name: 'default' }, { name: 'coder' }] })

beforeEach(() => {
  localStorage.clear()
})

function open(
  stage: FakeStage,
  list = listProfiles,
  gateway = fakeGateway(),
  output = fakeVoice(),
): RenderResult {
  return render(
    <CompanionsPage
      listProfiles={list}
      createStage={stage.createStage}
      gateway={gateway}
      sessions={fakeSessions()}
      output={output}
    />,
  )
}

it('shows the default companion, and says it is loading until it shows', async () => {
  const stage = fakeStage()
  open(stage)
  expect(await screen.findByRole('status')).toHaveProperty('textContent', 'Loading the avatar…')
  expect(stage.shown).toStrictEqual([defaultCompanion])
  await act(async () => {
    stage.finish()
    await Promise.resolve()
  })
  expect(screen.queryByRole('status')).toBeNull()
})

it('lists the profiles, and keeps the avatar on the stage when another one is picked', async () => {
  const stage = fakeStage()
  open(stage)
  await userEvent.click(await screen.findByRole('option', { name: 'coder' }))
  expect(screen.getByRole('combobox', { name: 'Profile' }).textContent).toBe('coder')
  expect(stage.shown).toStrictEqual([defaultCompanion])
})

it('says why the avatar did not load', async () => {
  const stage = fakeStage()
  open(stage)
  await screen.findByRole('option', { name: 'coder' })
  await act(async () => {
    stage.finish(new Error('The backend answered 404.'))
    await Promise.resolve()
  })
  expect(screen.getByRole('alert').textContent).toBe('The backend answered 404.')
})

it('says why the profiles did not load', async () => {
  const stage = fakeStage()
  open(stage, () => Promise.resolve({ profiles: [{}] }))
  expect((await screen.findByRole('alert')).textContent).toMatch(/malformed profile/u)
})

it('frees the stage when the page closes', async () => {
  const stage = fakeStage()
  const page = open(stage)
  await screen.findByRole('option', { name: 'coder' })
  expect(stage.live()).toBe(1)
  page.unmount()
  expect(stage.live()).toBe(0)
})

const message = (): HTMLTextAreaElement => screen.getByRole('textbox', { name: 'Message' })
const transcript = (): HTMLElement => screen.getByRole('region', { name: 'Transcript' })

it('sends what the user typed on Enter, and follows the reply on the stage, below it and beside it', async () => {
  const stage = fakeStage()
  const gateway = fakeGateway()
  const output = fakeVoice(silence)
  open(stage, listProfiles, gateway, output)
  await userEvent.type(await screen.findByRole('textbox'), 'hello{Shift>}{Enter}{/Shift}you{Enter}')
  expect(gateway.stored()).toMatchObject([
    { profile: 'default', messages: [{ role: 'user', text: 'hello\nyou' }] },
  ])
  expect(message().value).toBe('')
  act(() => {
    gateway.say('The first sentence is here. Second')
  })
  expect(transcript().textContent).toContain('The first sentence is here. Second')
  expect(stage.heard()).toBeUndefined()
  await act(output.make)
  expect(document.querySelector('.companions-subtitle')?.textContent).toBe(
    'The first sentence is here.',
  )
  expect(stage.heard()).toBe(silence)
  act(() => {
    gateway.finish()
  })
  await act(output.end)
  await act(output.make)
  await act(output.end)
  expect(document.querySelector('.companions-subtitle')).toBeNull()
  expect(stage.states).toStrictEqual(['idle', 'thinking', 'talking', 'thinking', 'talking', 'idle'])
})

it('says why the voice failed, and still shows the reply', async () => {
  const gateway = fakeGateway()
  const output = fakeVoice()
  open(fakeStage(), listProfiles, gateway, output)
  await userEvent.type(await screen.findByRole('textbox'), 'hello{Enter}')
  act(() => {
    gateway.say('The first sentence is here.')
    gateway.finish()
  })
  await act(() => output.make(new Error('The voice is away.')))
  expect(screen.getByRole('alert').textContent).toBe('The voice is away.')
  expect(transcript().textContent).toContain('The first sentence is here.')
})

it('names a running tool in the transcript', async () => {
  const gateway = fakeGateway()
  open(fakeStage(), listProfiles, gateway)
  await userEvent.type(await screen.findByRole('textbox'), 'look{Enter}')
  act(() => {
    gateway.emit('tool.start', { tool_id: '1', name: 'terminal' })
  })
  expect(within(transcript()).getByText(/terminal/u).textContent).toMatch(/running/u)
  act(() => {
    gateway.emit('tool.complete', { tool_id: '1', name: 'terminal' })
  })
  expect(within(transcript()).getByText(/terminal/u).textContent).not.toMatch(/running/u)
})

it('gives back a message that was not taken, and says why', async () => {
  const gateway = fakeGateway()
  open(fakeStage(), listProfiles, gateway)
  gateway.failNext('prompt.submit', 'The gateway is full.')
  await userEvent.type(await screen.findByRole('textbox'), 'hello{Enter}')
  expect((await screen.findByRole('alert')).textContent).toBe('The gateway is full.')
  expect(message().value).toBe('hello')
})

it('shows each profile its own conversation', async () => {
  const gateway = fakeGateway()
  open(fakeStage(), listProfiles, gateway)
  await userEvent.type(await screen.findByRole('textbox'), 'for default{Enter}')
  await userEvent.click(screen.getByRole('option', { name: 'coder' }))
  expect(transcript().textContent).not.toContain('for default')
  await userEvent.type(message(), 'for coder{Enter}')
  await userEvent.click(screen.getByRole('option', { name: 'default' }))
  expect(await within(transcript()).findByText('for default')).toBeInstanceOf(HTMLElement)
  expect(transcript().textContent).not.toContain('for coder')
})

it('empties the transcript for a new conversation', async () => {
  open(fakeStage())
  await userEvent.type(await screen.findByRole('textbox'), 'old{Enter}')
  expect(transcript().textContent).toContain('old')
  await userEvent.click(screen.getByRole('button', { name: 'New conversation' }))
  expect(transcript().textContent).not.toContain('old')
})

it('folds the transcript away, and remembers it', async () => {
  const page = open(fakeStage())
  await userEvent.click(await screen.findByRole('button', { name: 'Transcript' }))
  expect(screen.queryByRole('region', { name: 'Transcript' })).toBeNull()
  page.unmount()
  open(fakeStage())
  const toggle = await screen.findByRole('button', { name: 'Transcript' })
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
})
