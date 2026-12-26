// @vitest-environment happy-dom
import { fakeGateway } from '@hermes-plugins/ui/testing/gateway'
import type { FakeGateway } from '@hermes-plugins/ui/testing/gateway'
import { act, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { expect, it } from 'vitest'

import { createSpeechSettings } from '../src/settings/speech-settings.ts'
import type { SpeechSettings } from '../src/settings/speech-settings.ts'
import { fakeSpeechSettings } from './support/fake-speech-settings.ts'
import { fakeVoice } from './support/fake-voice.ts'
import type { FakeVoice } from './support/fake-voice.ts'
import { renderPage } from './support/render-page.tsx'

interface Page {
  readonly output: FakeVoice
  readonly gateway: FakeGateway
  readonly speechSettings: SpeechSettings
}

function open(speechSettings = fakeSpeechSettings()): Page {
  const page = { output: fakeVoice(), gateway: fakeGateway(), speechSettings }
  renderPage(page)
  return page
}

const press = async (name: string): Promise<void> => {
  await userEvent.click(await screen.findByRole('button', { name }))
}
const pick = async (profile: string): Promise<void> => {
  await userEvent.click(await screen.findByRole('option', { name: profile }))
}
const field = (): Promise<HTMLInputElement> => screen.findByRole('combobox', { name: 'Voice' })
const spokenStyle = (): Promise<HTMLInputElement> => screen.findByRole('switch')
const make = async (output: FakeVoice, error?: Error): Promise<void> => {
  await waitFor(() => {
    expect(output.asked).not.toHaveLength(0)
  })
  await act(() => output.make(error))
}

it('keeps a voice for the picked profile only', async () => {
  const { speechSettings } = open()
  await press('Companion settings')
  await userEvent.type(await field(), ' ryan {Enter}')
  await pick('coder')
  await press('Companion settings')
  expect((await field()).value).toBe('')
  await expect(speechSettings.readVoice('default')).resolves.toMatchObject({ voice: 'ryan' })
  await pick('default')
  await press('Companion settings')
  expect((await field()).value).toBe('ryan')
  await userEvent.clear(await field())
  await userEvent.tab()
  await expect(speechSettings.readVoice('default')).resolves.toMatchObject({ voice: undefined })
})

it("suggests the provider's voices", async () => {
  open()
  await press('Companion settings')
  await waitFor(async () => {
    const listed = [...((await field()).list?.options ?? [])].map(({ value }) => value)
    expect(listed).toStrictEqual(['aria', 'ryan'])
  })
})

it('asks for an ID when the provider cannot list its voices', async () => {
  open({ ...fakeSpeechSettings(), listVoices: () => Promise.resolve([]) })
  await press('Companion settings')
  expect((await field()).list?.options).toHaveLength(0)
  expect(screen.getByRole('region', { name: 'Voice' }).textContent).toMatch(/Type the ID/u)
})

it('previews the chosen voice once it is kept, and sends the agent nothing', async () => {
  const { output, gateway, speechSettings } = open()
  await press('Companion settings')
  await userEvent.type(await field(), 'ryan')
  await press('Preview voice')
  await expect(speechSettings.readVoice('default')).resolves.toMatchObject({ voice: 'ryan' })
  await make(output)
  expect(output.asked).toHaveLength(1)
  expect(output.asked[0]?.[0]).toBe('default')
  expect(output.playing()).toBe(output.asked[0]?.[1])
  expect(gateway.stored()).toHaveLength(0)
})

it('says why a preview failed', async () => {
  const { output } = open()
  await press('Companion settings')
  await press('Preview voice')
  await make(output, new Error('There is no such voice.'))
  expect((await screen.findByRole('alert')).textContent).toBe('There is no such voice.')
})

it('says why a voice was not kept, and tries again', async () => {
  const kept = fakeSpeechSettings()
  let isDown = true
  const { output } = open({
    ...kept,
    chooseVoice: (...chosen) =>
      isDown ? Promise.reject(new Error('The backend is down.')) : kept.chooseVoice(...chosen),
  })
  await press('Companion settings')
  await userEvent.type(await field(), 'ryan')
  await press('Preview voice')
  expect((await screen.findByRole('alert')).textContent).toBe('The backend is down.')
  expect(output.asked).toHaveLength(0)
  isDown = false
  await press('Preview voice')
  await expect(kept.readVoice('default')).resolves.toMatchObject({ voice: 'ryan' })
})

it('never talks over a turn, or once the drawer is closed', async () => {
  const { output } = open()
  await press('Companion settings')
  await press('Preview voice')
  await press('Companion settings')
  await make(output)
  expect(output.played).toStrictEqual([])

  await press('Companion settings')
  await press('Preview voice')
  await userEvent.type(screen.getByRole('textbox', { name: /message/iu }), 'Hi{Enter}')
  await make(output)
  expect(output.played).toStrictEqual([])
  expect(await screen.findByRole('button', { name: 'Preview voice' })).toHaveProperty(
    'disabled',
    true,
  )
})

it('says why no voice can be picked, and still previews the configured one', async () => {
  const refusal = 'This provider has one voice.'
  const { output } = open(
    fakeSpeechSettings({ default: { provider: 'neutts', voice: undefined, refusal } }),
  )
  await press('Companion settings')
  expect(await screen.findByText(refusal)).toBeInstanceOf(HTMLElement)
  expect(screen.queryByRole('combobox', { name: 'Voice' })).toBeNull()
  await press('Preview voice')
  await make(output)
  expect(output.playing()).toBe(output.asked[0]?.[1])
})

it('asks for spoken-style replies per profile, off until it is switched on', async () => {
  open()
  await press('Companion settings')
  expect((await spokenStyle()).checked).toBe(false)
  await userEvent.click(await spokenStyle())
  await waitFor(async () => {
    expect((await spokenStyle()).checked).toBe(true)
  })
  const section = screen.getByRole('region', { name: 'Spoken style' })
  expect(within(section).getByText(/next conversation/u)).toBeInstanceOf(HTMLElement)
  await pick('coder')
  await press('Companion settings')
  expect((await spokenStyle()).checked).toBe(false)
})

it('leaves the switch as it was when the change is refused', async () => {
  open({
    ...fakeSpeechSettings(),
    setSpokenStyle: () => Promise.reject(new Error('The backend is down.')),
  })
  await press('Companion settings')
  await userEvent.click(await spokenStyle())
  expect((await screen.findByRole('alert')).textContent).toBe('The backend is down.')
  expect((await spokenStyle()).checked).toBe(false)
})

it('reads what the backend sends, and refuses what it cannot read', async () => {
  const answers: Readonly<Record<string, unknown>> = {
    voice: { provider: 'edge', voice: null, refusal: null },
    voices: [{ id: 'aria', label: 'Aria' }],
    'spoken-style': { on: true },
  }
  const paths: string[] = []
  const good = createSpeechSettings((path) => {
    paths.push(path)
    return Promise.resolve(answers[/[^/]*(?=\?)/u.exec(path)?.[0] ?? ''])
  })
  await expect(good.readVoice('a/b')).resolves.toStrictEqual({
    provider: 'edge',
    voice: undefined,
    refusal: undefined,
  })
  await expect(good.listVoices('a/b')).resolves.toStrictEqual(answers['voices'])
  await expect(good.readSpokenStyle('a/b')).resolves.toBe(true)
  expect(paths.every((path) => path.includes('a%2Fb') && path.endsWith('?profile='))).toBe(true)
  const bad = createSpeechSettings(() => Promise.resolve({ provider: 1, voice: 2, refusal: 3 }))
  const reads = [bad.readVoice, bad.listVoices, bad.readSpokenStyle]
  const errors = await Promise.allSettled(reads.map((read) => read('coder')))
  expect(errors.map(({ status }) => status)).toStrictEqual(['rejected', 'rejected', 'rejected'])
})
