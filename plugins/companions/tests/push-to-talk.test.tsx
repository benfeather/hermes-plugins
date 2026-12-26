// @vitest-environment happy-dom
import { fakeGateway } from '@hermes-plugins/ui/testing/gateway'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { fakeDictation } from './support/fake-dictation.ts'
import { fakeVoice } from './support/fake-voice.ts'
import { renderPage } from './support/render-page.tsx'

let mic = fakeDictation()
vi.mock(import('@hermes/plugin-sdk'), async (original) => ({
  ...(await original()),
  useSurfaceDictation: (options) => mic.use(options),
}))

beforeEach(() => {
  localStorage.clear()
  mic = fakeDictation()
})
afterEach(() => {
  vi.useRealTimers()
})

const message = (): Promise<HTMLTextAreaElement> =>
  screen.findByRole('textbox', { name: 'Message' })
const state = (): string | undefined =>
  document.querySelector<HTMLElement>('.companions')?.dataset['state']
const said = (): string => screen.getByRole('region', { name: 'Transcript' }).textContent
const press = async (label: string): Promise<void> => {
  await userEvent.click(await screen.findByRole('button', { name: label }))
}
async function record(): Promise<void> {
  await press('Speak')
  await screen.findByRole('button', { name: 'Stop and send' })
  await waitFor(() => {
    expect(state()).toBe('listening')
  })
}

it('sends what was said between two clicks, listening until it is sent', async () => {
  const gateway = fakeGateway()
  renderPage({ gateway })
  await record()
  expect(mic.recording()).toBe('default')
  await press('Stop and send')
  expect(mic.recording()).toBeUndefined()
  mic.answer('What is the time?')
  await waitFor(() => {
    expect(gateway.stored()).toMatchObject([
      { profile: 'default', messages: [{ role: 'user', text: 'What is the time?' }] },
    ])
  })
  expect(said()).toContain('What is the time?')
  expect(state()).toBe('thinking')
})

it('sends nothing of a recording with no words, and says no error', async () => {
  const gateway = fakeGateway()
  renderPage({ gateway })
  await record()
  await press('Stop and send')
  mic.answer(' ')
  await screen.findByRole('button', { name: 'Speak' })
  expect(gateway.stored()).toStrictEqual([])
  expect(state()).toBe('idle')
  expect(screen.queryByRole('alert')).toBeNull()
})

it('stops the speech and interrupts the turn before it records, and stays silent while it does', async () => {
  const gateway = fakeGateway()
  const output = fakeVoice()
  const interrupts = vi.spyOn(gateway, 'request')
  renderPage({ gateway, output })
  await userEvent.type(await message(), 'hello{Enter}')
  act(() => {
    gateway.say('The first sentence is here. Second')
  })
  await act(output.make)
  expect(output.playing()).toBe('The first sentence is here.')
  fireEvent.click(screen.getByRole('button', { name: 'Speak' }))
  expect(output.playing()).toBeUndefined()
  expect(mic.recording()).toBeUndefined()
  await screen.findByRole('button', { name: 'Stop and send' })
  expect(interrupts).toHaveBeenLastCalledWith('session.interrupt', expect.anything())
  act(() => {
    gateway.say(' one follows it. And a third.')
    gateway.finish({ status: 'interrupted' })
    gateway.emit('message.start')
    gateway.say('This is another turn. It is')
  })
  await act(output.make)
  expect(output.playing()).toBeUndefined()
  expect(state()).toBe('listening')
})

it('says the microphone was refused, the turn already ended, and still takes a typed message', async () => {
  mic = fakeDictation('denied')
  const gateway = fakeGateway()
  const requests = vi.spyOn(gateway, 'request')
  renderPage({ gateway })
  await userEvent.type(await message(), 'hello{Enter}')
  await press('Speak')
  expect((await screen.findByRole('alert')).textContent).toMatch(/microphone/iu)
  expect(requests).toHaveBeenLastCalledWith('session.interrupt', expect.anything())
  act(() => {
    gateway.finish({ status: 'interrupted' })
  })
  expect(mic.recording()).toBeUndefined()
  expect(state()).toBe('idle')
  await userEvent.type(await message(), 'typed{Enter}')
  expect(said()).toContain('typed')
  expect(screen.queryByRole('alert')).toBeNull()
})

it('says that speech-to-text failed, and still takes a typed message', async () => {
  const gateway = fakeGateway()
  renderPage({ gateway })
  await record()
  await press('Stop and send')
  mic.fail()
  expect((await screen.findByRole('alert')).textContent).toMatch(/speech-to-text/iu)
  expect(state()).toBe('idle')
  await userEvent.type(await message(), 'typed{Enter}')
  expect(said()).toContain('typed')
})

it('gives back the words the gateway did not take', async () => {
  const gateway = fakeGateway()
  renderPage({ gateway })
  await record()
  await press('Stop and send')
  gateway.failNext('session.create', 'The gateway is full.')
  mic.answer('What is the time?')
  await waitFor(async () => {
    expect((await message()).value).toBe('What is the time?')
  })
})

it('drops the recording when another profile is picked', async () => {
  renderPage()
  await record()
  await userEvent.click(screen.getByRole('option', { name: 'coder' }))
  expect(mic.recording()).toBeUndefined()
  expect(state()).toBe('idle')
  await record()
  expect(mic.recording()).toBe('coder')
})

it('listens while the user types, and for a few seconds more', async () => {
  renderPage()
  const box = await message()
  vi.useFakeTimers()
  const type = (value: string): void => {
    fireEvent.change(box, { target: { value } })
  }
  const pass = (seconds: number): void => {
    act(() => {
      vi.advanceTimersByTime(seconds * 1000)
    })
  }
  type('h')
  expect(state()).toBe('listening')
  pass(1.5)
  type('he')
  pass(1.5)
  expect(state()).toBe('listening')
  pass(10)
  expect(state()).toBe('idle')
})

it('keeps talking while the user types over a reply', async () => {
  const gateway = fakeGateway()
  const output = fakeVoice()
  renderPage({ gateway, output })
  await userEvent.type(await message(), 'hello{Enter}')
  act(() => {
    gateway.say('The first sentence is here. Second')
  })
  await act(output.make)
  await userEvent.type(await message(), 'and')
  expect(state()).toBe('talking')
})
