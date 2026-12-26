// @vitest-environment happy-dom
import { fakeGateway } from '@hermes-plugins/ui/testing/gateway'
import { render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { defaultCompanion } from '../src/companion.ts'
import type { CompanionStore } from '../src/companion-store.ts'
import { CompanionsPage } from '../src/companions-page.tsx'
import { fakeCompanions } from './support/fake-companions.ts'
import { fakeSessions } from './support/fake-sessions.ts'
import { fakeStage } from './support/fake-stage.ts'
import type { FakeStage } from './support/fake-stage.ts'

const mio = new File(['a model'], 'mio.vrm')
const beach = new File(['an image'], 'beach.png', { type: 'image/png' })
const own = {
  avatar: { path: '/files/coder.vrm', details: { name: 'Rin', authors: [], licence: {} } },
  backdrop: undefined,
}

const listProfiles = (): Promise<unknown> =>
  Promise.resolve({ profiles: [{ name: 'default' }, { name: 'coder' }] })

function open(companions: CompanionStore): FakeStage {
  const stage = fakeStage()
  render(
    <CompanionsPage
      listProfiles={listProfiles}
      createStage={stage.createStage}
      gateway={fakeGateway()}
      sessions={fakeSessions()}
      companions={companions}
    />,
  )
  return stage
}

const drawer = (): HTMLElement => screen.getByRole('region', { name: 'Companion settings' })
const pick = async (profile: string): Promise<void> => {
  await userEvent.click(await screen.findByRole('option', { name: profile }))
}
const openDrawer = async (): Promise<void> => {
  await userEvent.click(await screen.findByRole('button', { name: 'Companion settings' }))
  await within(drawer()).findByRole('region', { name: 'Avatar' })
}
const upload = async (what: string, file: File): Promise<void> => {
  await userEvent.upload(within(drawer()).getByLabelText(`Upload ${what}`), file)
}
const avatars = (stage: FakeStage): readonly string[] => stage.shown.map(({ avatar }) => avatar)

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(() => Promise.resolve(new Response('an image'))),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it("shows an uploaded avatar on its profile's stage only, with what its file says", async () => {
  const stage = open(fakeCompanions())
  await openDrawer()
  await upload('avatar', mio)
  expect(await within(drawer()).findByText('mio.vrm')).toBeInstanceOf(HTMLElement)
  expect(drawer().textContent).toMatch(/Ann.*Redistribution.*Not allowed/u)
  await pick('coder')
  await pick('default')
  await waitFor(() => {
    expect(avatars(stage)).toStrictEqual([
      defaultCompanion.avatar,
      '/files/mio.vrm',
      defaultCompanion.avatar,
      '/files/mio.vrm',
    ])
  })
})

it('never shows the default avatar to a profile that has its own', async () => {
  const stage = open(fakeCompanions({ default: own }))
  await waitFor(() => {
    expect(avatars(stage)).toStrictEqual(['/files/coder.vrm'])
  })
})

it('returns to the default avatar on a reset', async () => {
  const stage = open(fakeCompanions({ default: own }))
  await openDrawer()
  await userEvent.click(screen.getByRole('button', { name: 'Reset avatar' }))
  await waitFor(() => {
    expect(avatars(stage)).toStrictEqual(['/files/coder.vrm', defaultCompanion.avatar])
  })
  expect(screen.queryByRole('button', { name: 'Reset avatar' })).toBeNull()
})

it('puts a backdrop behind the stage without loading the avatar again', async () => {
  const stage = open(fakeCompanions())
  await openDrawer()
  await upload('backdrop', beach)
  const image = await screen.findByRole('presentation')
  expect(image.getAttribute('src')).toMatch(/^blob:/u)
  expect(avatars(stage)).toHaveLength(1)
  await userEvent.click(screen.getByRole('button', { name: 'Reset backdrop' }))
  await waitFor(() => {
    expect(screen.queryByRole('presentation')).toBeNull()
  })
})

it('says why a backdrop did not load', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(() => Promise.resolve(new Response('', { status: 404 }))),
  )
  open(fakeCompanions({ default: { avatar: undefined, backdrop: { path: '/files/gone' } } }))
  expect((await screen.findByRole('alert')).textContent).toMatch(/404/u)
})

it('says why a file was refused, and keeps the avatar', async () => {
  const stage = open(fakeCompanions())
  await openDrawer()
  await upload('avatar', new File([], 'empty.vrm'))
  expect((await screen.findByRole('alert')).textContent).toBe('empty.vrm is empty.')
  expect(avatars(stage)).toStrictEqual([defaultCompanion.avatar])
  await upload('avatar', mio)
  expect(screen.queryByRole('alert')).toBeNull()
})

it('keeps an upload that ends after another profile is picked off its stage', async () => {
  const store = fakeCompanions()
  const { promise, resolve } = Promise.withResolvers<void>()
  const stage = open({
    ...store,
    setFile: async (...change) => {
      await promise
      return store.setFile(...change)
    },
  })
  await openDrawer()
  await upload('avatar', mio)
  expect(within(drawer()).getByRole('status').textContent).toContain('mio.vrm')
  await pick('coder')
  resolve()
  await openDrawer()
  expect(avatars(stage)).toStrictEqual([defaultCompanion.avatar])
})

it('shows the default avatar when the settings cannot be read, and says why', async () => {
  const stage = open({
    ...fakeCompanions(),
    read: () => Promise.reject(new Error('The backend is down.')),
  })
  expect((await screen.findByRole('alert')).textContent).toBe('The backend is down.')
  expect(avatars(stage)).toStrictEqual([defaultCompanion.avatar])
})
