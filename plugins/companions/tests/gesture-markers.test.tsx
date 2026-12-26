// @vitest-environment happy-dom
import { fakeGateway } from '@hermes-plugins/ui/testing/gateway'
import { act, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'

import type { CompanionStore } from '../src/companion-store.ts'
import { fakeCompanions } from './support/fake-companions.ts'
import { fakeStage } from './support/fake-stage.ts'
import type { FakeStage } from './support/fake-stage.ts'
import { fakeVoice } from './support/fake-voice.ts'
import type { FakeVoice } from './support/fake-voice.ts'
import { renderPage } from './support/render-page.tsx'

const NOD = '/defaults/clips/yes'
const SHAKE = '/defaults/clips/no'
const file = (name: string): File => new File(['a clip'], name)

interface Page {
  readonly stage: FakeStage
  readonly output: FakeVoice
}

beforeEach(() => {
  localStorage.clear()
})

const transcript = (): string => screen.getByRole('region', { name: 'Transcript' }).textContent
const subtitle = (): string => document.querySelector('.companions-subtitle')?.textContent ?? ''

// Asks something on a page, whose whole reply arrives in pieces that split every marker
async function answered(
  reply: string,
  companions: CompanionStore = fakeCompanions(),
): Promise<Page> {
  const page = { stage: fakeStage(), output: fakeVoice() }
  const gateway = fakeGateway()
  renderPage({ createStage: page.stage.createStage, gateway, output: page.output, companions })
  await userEvent.type(await screen.findByRole('textbox'), 'hello{Enter}')
  for (const piece of reply.match(/.{1,5}/gu) ?? []) {
    act(() => {
      gateway.say(piece)
    })
    expect(transcript()).not.toMatch(/\[|gesture/u)
  }
  act(() => {
    gateway.finish()
  })
  return page
}

// Hears the rest of a reply: each sentence with the gestures that were played by its end
async function hearAll({ stage, output }: Page): Promise<readonly unknown[]> {
  const heard: unknown[] = []
  await act(output.make)
  while (output.playing() !== undefined) {
    expect(subtitle()).toBe(output.playing())
    const line = output.playing()
    // oxlint-disable-next-line no-await-in-loop -- one sentence is heard after another
    await act(output.make)
    heard.push([line, ...stage.gestures])
    // oxlint-disable-next-line no-await-in-loop -- one sentence is heard after another
    await act(output.end)
  }
  expect(transcript()).not.toMatch(/\[|gesture/u)
  return heard
}

it('plays each gesture once, as the sentence it is marked in starts to be heard', async () => {
  const page = await answered(
    'Let me have a look at it. [gesture:nod] Yes. [face:sad] [gesture:shake-head] No. It never was.',
  )
  expect(page.stage.gestures).toStrictEqual([])
  await expect(hearAll(page)).resolves.toStrictEqual([
    ['Let me have a look at it.'],
    ['Yes.', NOD],
    ['No. It never was.', NOD, SHAKE],
  ])
})

it('plays the first gesture of a sentence that the companion has, and ignores the others', async () => {
  const page = await answered('[gesture:constructor] Well. [gesture:no-such] [gesture:nod] Yes.')
  await expect(hearAll(page)).resolves.toStrictEqual([['Well.'], ['Yes.', NOD]])
})

it("plays the profile's own gesture, in place of a default one of that name", async () => {
  const companions = fakeCompanions()
  await companions.addClip('default', { gesture: 'nod' }, file('bow.vrma'))
  await companions.addClip('default', { gesture: 'wave' }, file('wave.vrma'))
  await companions.addClip('coder', { gesture: 'shrug' }, file('shrug.vrma'))
  const page = await answered(
    '[gesture:nod] Yes. [gesture:wave] Bye. [gesture:shrug] Oh.',
    companions,
  )
  await expect(hearAll(page)).resolves.toStrictEqual([
    ['Yes.', '/clip-files/bow.vrma'],
    ['Bye.', '/clip-files/bow.vrma', '/clip-files/wave.vrma'],
    ['Oh.', '/clip-files/bow.vrma', '/clip-files/wave.vrma'],
  ])
})

it('plays no gesture whose clip was deleted while the reply was heard', async () => {
  const companions = fakeCompanions()
  await companions.addClip('default', { gesture: 'wave' }, file('wave.vrma'))
  const page = await answered('[gesture:wave] Hello. [gesture:wave] Bye.', companions)
  await act(page.output.make)
  expect(page.stage.gestures).toStrictEqual(['/clip-files/wave.vrma'])
  await userEvent.click(screen.getByRole('button', { name: 'Companion settings' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Delete wave' }))
  await act(page.output.make)
  await act(page.output.end)
  expect(page.output.playing()).toBe('Bye.')
  expect(page.stage.gestures).toHaveLength(1)
})
