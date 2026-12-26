// @vitest-environment happy-dom
import { screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { expect, it } from 'vitest'

import { defaultCompanion } from '../src/companion.ts'
import type { State } from '../src/companion.ts'
import type { CompanionStore } from '../src/companion-store.ts'
import { fakeCompanions } from './support/fake-companions.ts'
import { fakeStage } from './support/fake-stage.ts'
import type { FakeStage } from './support/fake-stage.ts'
import { renderPage } from './support/render-page.tsx'

const file = (name: string): File => new File(['a clip'], name)
const nod = { gesture: 'nod' }

async function open(companions: CompanionStore = fakeCompanions()): Promise<FakeStage> {
  const stage = fakeStage()
  renderPage({ createStage: stage.createStage, companions })
  await openDrawer()
  return stage
}

async function openDrawer(): Promise<void> {
  await userEvent.click(await screen.findByRole('button', { name: 'Companion settings' }))
  await screen.findByRole('region', { name: 'Clips' })
}
const pickProfile = async (profile: string): Promise<void> => {
  await userEvent.click(await screen.findByRole('option', { name: profile }))
}
const row = (name: string): Promise<HTMLElement> => screen.findByRole('listitem', { name })
const newClip = (): HTMLElement => screen.getByRole('group', { name: 'New clip' })
const useFor = async (within_: HTMLElement, use: string): Promise<void> => {
  await userEvent.click(within(within_).getByRole('option', { name: use }))
}
const nameField = (within_: HTMLElement): HTMLElement =>
  within(within_).getByRole('textbox', { name: 'Gesture name' })
const upload = async (clip: File): Promise<void> => {
  await userEvent.upload(within(newClip()).getByLabelText('Upload clip'), clip)
}
const press = async (name: string): Promise<void> => {
  await userEvent.click(await screen.findByRole('button', { name }))
}
const clipsOf = (stage: FakeStage, state: State): readonly string[] =>
  stage.shown.map(({ clips }) => clips[state])
const DEFAULT_IDLE = defaultCompanion.clips.idle

it("replaces a state's clip on its profile's stage only, and brings the default back", async () => {
  const stage = await open()
  await useFor(newClip(), 'Idle')
  await upload(file('calm.vrma'))
  await row('the idle clip')
  await pickProfile('coder')
  await waitFor(() => {
    expect(clipsOf(stage, 'idle')).toStrictEqual([
      DEFAULT_IDLE,
      '/clip-files/calm.vrma',
      DEFAULT_IDLE,
    ])
  })
  // The other states keep their defaults, `listening` too, though its default is the idle clip
  expect(stage.shown[1]?.clips).toStrictEqual({
    ...defaultCompanion.clips,
    idle: '/clip-files/calm.vrma',
  })
  await pickProfile('default')
  await openDrawer()
  await press('Delete the idle clip')
  await waitFor(() => {
    expect(clipsOf(stage, 'idle').slice(3)).toStrictEqual(['/clip-files/calm.vrma', DEFAULT_IDLE])
  })
  expect(screen.queryByRole('listitem', { name: 'the idle clip' })).toBeNull()
})

it('adds a named gesture and plays it, without loading the avatar again', async () => {
  const stage = await open()
  await userEvent.type(nameField(newClip()), ' nod ')
  await upload(file('yes.vrma'))
  await press('Play nod')
  await press('Play nod')
  expect(stage.gestures).toStrictEqual(['/clip-files/yes.vrma', '/clip-files/yes.vrma'])
  expect(stage.shown).toHaveLength(1)
  expect(nameField(newClip())).toHaveProperty('value', '')
})

it('takes an .fbx as it takes a .vrma', async () => {
  const stage = await open()
  await userEvent.type(nameField(newClip()), 'wave')
  await upload(file('hello.fbx'))
  await press('Play wave')
  expect(stage.gestures).toStrictEqual(['/clip-files/hello.fbx'])
})

it('renames a gesture, and says why a name is refused', async () => {
  const companions = fakeCompanions()
  await companions.addClip('default', nod, file('yes.vrma'))
  await companions.addClip('default', { gesture: 'wave' }, file('hello.vrma'))
  await open(companions)
  await userEvent.type(nameField(await row('nod')), '-twice{Enter}')
  await userEvent.clear(nameField(await row('nod-twice')))
  await userEvent.type(nameField(await row('nod-twice')), 'wave')
  await userEvent.tab()
  expect((await within(await row('nod-twice')).findByRole('alert')).textContent).toMatch(/taken/u)
  const uses = (await companions.readClips('default')).map(({ use }) => use)
  expect(uses).toContainEqual({ gesture: 'nod-twice' })
})

it('assigns a gesture to a state, and makes it a gesture again once it is named', async () => {
  const companions = fakeCompanions()
  await companions.addClip('default', nod, file('yes.vrma'))
  const stage = await open(companions)
  await useFor(await row('nod'), 'Talking')
  const talking = await row('the talking clip')
  expect(clipsOf(stage, 'talking').at(-1)).toBe('/clip-files/yes.vrma')
  await useFor(talking, 'Gesture')
  expect(await row('the talking clip')).toBe(talking)
  await userEvent.clear(nameField(talking))
  await userEvent.type(nameField(talking), 'agree{Enter}')
  await row('agree')
  expect(clipsOf(stage, 'talking').at(-1)).toBe(defaultCompanion.clips.talking)
})

it('keeps a clip where it was when the state it is given to has one', async () => {
  const companions = fakeCompanions()
  await companions.addClip('default', { state: 'idle' }, file('calm.vrma'))
  await companions.addClip('default', nod, file('yes.vrma'))
  await open(companions)
  await useFor(await row('nod'), 'Idle')
  expect((await within(await row('nod')).findByRole('alert')).textContent).toMatch(/taken/u)
  expect(nameField(await row('nod'))).toHaveProperty('value', 'nod')
})

it('says why a file was refused, and keeps the name for another try', async () => {
  await open()
  await userEvent.type(nameField(newClip()), 'nod')
  await upload(new File([], 'empty.vrma'))
  expect((await screen.findByRole('alert')).textContent).toBe('empty.vrma is empty.')
  await upload(file('yes.vrma'))
  await row('nod')
  expect(screen.queryByRole('alert')).toBeNull()
})

it('keeps a clip that is added while an avatar uploads', async () => {
  const store = fakeCompanions()
  const { promise, resolve } = Promise.withResolvers<void>()
  await open({
    ...store,
    setFile: async (...change) => {
      await promise
      return store.setFile(...change)
    },
  })
  await userEvent.upload(screen.getByLabelText('Upload avatar'), new File(['a model'], 'mio.vrm'))
  await userEvent.type(nameField(newClip()), 'nod')
  await upload(file('yes.vrma'))
  await row('nod')
  resolve()
  await screen.findByText('mio.vrm')
  expect(await row('nod')).toBeInstanceOf(HTMLElement)
})
