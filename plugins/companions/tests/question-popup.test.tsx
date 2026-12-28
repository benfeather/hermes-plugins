// @vitest-environment happy-dom
import type { Payload } from '@hermes-plugins/ui/testing/gateway'
import { act, screen, waitFor, within } from '@testing-library/react'
import type { RenderResult } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { CurrentSessions } from '../src/current-sessions.ts'
import { askingGateway } from './support/fake-questions.ts'
import type { AskingGateway } from './support/fake-questions.ts'
import { fakeSessions } from './support/fake-sessions.ts'
import { fakeVoice } from './support/fake-voice.ts'
import type { FakeVoice } from './support/fake-voice.ts'
import { renderPage } from './support/render-page.tsx'

beforeEach(() => {
  localStorage.clear()
})
afterEach(() => {
  vi.useRealTimers()
})

const colour: Payload = { question: 'Which colour?', choices: ['Red', 'Green'] }
const fruit: Payload = {
  question: 'Which fruit?',
  choices: ['Apple', 'Pear', 'Plum'],
  multi_select: true,
}
const naming: Payload = { question: 'What is it called?' }

interface Asked {
  readonly gateway: AskingGateway
  readonly output: FakeVoice
  readonly sessions: CurrentSessions
  readonly page: RenderResult
}

const popup = (): HTMLElement | null => screen.queryByRole('dialog')
const own = (): HTMLElement => within(popup()!).getByRole('textbox')
const message = (): HTMLElement => screen.getByRole('textbox', { name: 'Message' })
const state = (): string | undefined =>
  document.querySelector<HTMLElement>('.companions')?.dataset['state']
const waits = (): boolean =>
  screen
    .queryAllByRole('status')
    .some(({ textContent }) => textContent === 'The agent is waiting for your answer')
const press = async (name: string): Promise<void> => {
  await userEvent.click(within(popup()!).getByRole('button', { name }))
}
const shows = async (words: string): Promise<void> => {
  await waitFor(() => {
    expect(popup()?.textContent).toContain(words)
  })
}

async function settled(): Promise<void> {
  await new Promise((resolve) => {
    setImmediate(resolve)
  })
}

async function running(): Promise<Asked> {
  const gateway = askingGateway()
  const output = fakeVoice()
  const sessions = fakeSessions()
  const page = renderPage({ gateway, output, sessions })
  await userEvent.type(await screen.findByRole('textbox', { name: 'Message' }), 'hello{Enter}')
  return { gateway, output, sessions, page }
}

async function asked(...questions: readonly Payload[]): Promise<Asked> {
  const parts = await running()
  parts.gateway.openSet('set', questions)
  await act(async () => {
    parts.gateway.startClarify()
    await Promise.resolve()
  })
  await shows(String(questions[0]?.['question']))
  return parts
}

it('answers with the choice that is pressed, closes, and hears the rest of the turn', async () => {
  const { gateway } = await asked(colour)
  await press('Green')
  expect(gateway.questionAnswers()).toStrictEqual([{ question: 'q0', answer: 'Green' }])
  expect(popup()).toBeNull()
  expect(state()).toBe('thinking')
  act(() => {
    gateway.emit('tool.complete', { tool_id: 'ask-1', name: 'clarify' })
    gateway.say('Green it is.')
    gateway.finish()
  })
  expect(screen.getByRole('region', { name: 'Transcript' }).textContent).toContain('Green it is.')
})

it('takes an answer of the user’s own instead of a choice', async () => {
  const { gateway } = await asked(colour)
  await userEvent.type(own(), 'a dark blue{Enter}')
  expect(gateway.questionAnswers()).toStrictEqual([{ question: 'q0', answer: 'a dark blue' }])
  expect(popup()).toBeNull()
})

it('takes an open answer, once there is one', async () => {
  const { gateway } = await asked(naming)
  await userEvent.type(own(), '  {Enter}')
  expect(gateway.questionAnswers()).toStrictEqual([])
  expect(within(popup()!).getByRole('button', { name: 'Answer' })).toHaveProperty('disabled', true)
  await userEvent.type(own(), 'Biscuit')
  await press('Answer')
  expect(gateway.questionAnswers()).toStrictEqual([{ question: 'q0', answer: 'Biscuit' }])
})

it('takes several choices at once, and one of the user’s own beside them', async () => {
  const { gateway } = await asked(fruit)
  const pick = async (name: string): Promise<void> => {
    await userEvent.click(within(popup()!).getByRole('checkbox', { name }))
  }
  await pick('Plum')
  await pick('Pear')
  await pick('Apple')
  await pick('Pear')
  await userEvent.type(own(), 'Fig')
  expect(gateway.questionAnswers()).toStrictEqual([])
  await press('Answer')
  const [answer] = gateway.questionAnswers()
  expect(JSON.parse(String(answer?.answer))).toStrictEqual(['Apple', 'Plum', 'Fig'])
})

it('asks a set one question after another, each from nothing, and any of them can be skipped', async () => {
  const { gateway } = await asked(colour, naming, { question: 'Why?' })
  expect(popup()?.textContent).toContain('1 of 3')
  await press('Red')
  await shows('What is it called?')
  expect(popup()?.textContent).toContain('2 of 3')
  await userEvent.type(own(), 'half an ans')
  await press('Skip')
  await shows('Why?')
  expect(own()).toHaveProperty('value', '')
  expect(document.activeElement).toBe(popup())
  await userEvent.type(own(), 'because{Enter}')
  expect(popup()).toBeNull()
  expect(gateway.questionAnswers()).toStrictEqual([
    { question: 'q0', answer: 'Red' },
    { question: 'q1', answer: null },
    { question: 'q2', answer: 'because' },
  ])
})

it('answers or skips a question that is asked alone, and says how long Hermes waits', async () => {
  const { gateway } = await running()
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  act(() => {
    gateway.askAlone('one', { ...colour, timeout_s: 90 })
  })
  const left = (): string | null => within(popup()!).getByRole('timer').textContent
  expect(left()).toContain('1:30')
  act(() => {
    vi.advanceTimersByTime(25_000)
  })
  expect(left()).toContain('1:05')
  vi.useRealTimers()
  await press('Red')
  act(() => {
    gateway.askAlone('two', naming)
  })
  expect(within(popup()!).queryByRole('timer')).toBeNull()
  await press('Skip')
  expect(popup()).toBeNull()
  expect(gateway.questionAnswers()).toStrictEqual([
    { question: 'one', answer: 'Red' },
    { question: 'two', answer: '' },
  ])
})

it('finds a set that opened only after the page looked for it, and then looks no more', async () => {
  const { gateway } = await running()
  await act(async () => {
    gateway.startClarify()
    await settled()
  })
  expect(popup()).toBeNull()
  gateway.openSet('set', [colour])
  act(() => {
    gateway.emit('sessions.changed')
  })
  await shows('Which colour?')
  const looks = gateway.resumes()
  await press('Red')
  await act(async () => {
    gateway.emit('sessions.changed')
    await settled()
  })
  expect(gateway.resumes()).toBe(looks)
})

it('leaves at once when Hermes withdraws it, and does not come back', async () => {
  const { gateway } = await asked(colour, naming)
  act(() => {
    gateway.withdrawQuestions('set')
  })
  expect(popup()).toBeNull()
  act(() => {
    gateway.askAlone('one', naming)
  })
  expect(popup()).not.toBeNull()
  act(() => {
    gateway.withdrawQuestions('one')
  })
  expect(popup()).toBeNull()
  expect(state()).toBe('thinking')
})

it('goes when its turn ends, when a message interrupts it, and with a new conversation', async () => {
  const { gateway } = await asked(colour)
  act(() => {
    gateway.finish()
  })
  expect(popup()).toBeNull()
  await userEvent.type(message(), 'again{Enter}')
  act(() => {
    gateway.askAlone('one', colour)
  })
  await userEvent.type(message(), 'never mind{Enter}')
  expect(popup()).toBeNull()
  act(() => {
    gateway.askAlone('two', colour)
  })
  await userEvent.click(screen.getByRole('button', { name: 'New conversation' }))
  expect(popup()).toBeNull()
  expect(gateway.questionAnswers()).toStrictEqual([])
})

it('stays when a message that would have interrupted the turn was not taken', async () => {
  const { gateway } = await asked(colour)
  gateway.failNext('session.interrupt', 'The gateway is not connected.')
  await userEvent.type(message(), 'never mind{Enter}')
  expect(screen.getByRole('alert').textContent).toBe('The gateway is not connected.')
  await shows('Which colour?')
})

it('stays with what was typed, and says why, when the answer did not reach Hermes', async () => {
  const { gateway } = await asked(naming)
  gateway.failNext('clarify.lock', 'The gateway is not connected.')
  await userEvent.type(own(), 'Biscuit{Enter}')
  expect(screen.getByRole('alert').textContent).toBe('The gateway is not connected.')
  expect(own()).toHaveProperty('value', 'Biscuit')
  await press('Answer')
  expect(popup()).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('closes, the rest of its set too, on an answer that Hermes no longer waits for', async () => {
  const { gateway } = await asked(colour, naming)
  gateway.withdrawQuestions('set', false)
  await press('Red')
  expect(popup()).toBeNull()
  expect(gateway.questionAnswers()).toStrictEqual([])
})

it('shows what is still open of a set when the page reopens', async () => {
  const { gateway, sessions, page } = await asked(colour, naming)
  await press('Red')
  await shows('What is it called?')
  page.unmount()
  renderPage({ gateway, sessions })
  await shows('What is it called?')
  expect(state()).toBe('thinking')
  await userEvent.type(own(), 'Biscuit{Enter}')
  expect(gateway.questionAnswers()).toHaveLength(2)
  expect(popup()).toBeNull()
})

it('shows a question asked alone once when the page reopens, with what is left of its wait', async () => {
  const { gateway, sessions, page } = await running()
  act(() => {
    gateway.askAlone('one', { ...colour, timeout_s: 90, remaining_s: 61 })
  })
  page.unmount()
  renderPage({ gateway, sessions })
  await shows('Which colour?')
  expect(within(popup()!).getByRole('timer').textContent).toMatch(/1:0[01]/u)
  await press('Skip')
  expect(popup()).toBeNull()
})

it('keeps the avatar thinking and the text box waiting while the question is said aloud', async () => {
  const { gateway, output } = await asked(colour, naming)
  await act(output.make)
  expect(output.playing()).toBe('Which colour?')
  expect(state()).toBe('thinking')
  expect(waits()).toBe(true)
  await press('Red')
  expect(output.playing()).toBeUndefined()
  await act(output.make)
  expect(output.playing()).toBe('What is it called?')
  act(() => {
    gateway.withdrawQuestions('set')
  })
  expect(waits()).toBe(false)
})

it('takes the focus as it opens, off the answers, and gives it back as it closes', async () => {
  await asked(colour)
  expect(document.activeElement).toBe(popup())
  await userEvent.keyboard(' {Enter}{Escape}')
  expect(popup()).not.toBeNull()
  await userEvent.tab()
  await userEvent.keyboard('{Enter}')
  expect(popup()).toBeNull()
  await waitFor(() => {
    expect(document.activeElement).toBe(message())
  })
})

it('takes the second press of a double click for neither question', async () => {
  const { gateway } = await asked(colour, { question: 'Which shade?', choices: ['Red', 'Pink'] })
  await userEvent.dblClick(within(popup()!).getByRole('button', { name: 'Red' }))
  await shows('Which shade?')
  expect(gateway.questionAnswers()).toStrictEqual([{ question: 'q0', answer: 'Red' }])
})
