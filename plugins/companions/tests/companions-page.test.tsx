// @vitest-environment happy-dom
import { act, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { expect, it } from 'vitest'

import { CompanionsPage } from '../src/companions-page.tsx'
import { defaultCompanion } from '../src/companion.ts'
import { fakeStage } from './support/fake-stage.ts'

const listProfiles = (): Promise<unknown> =>
  Promise.resolve({ profiles: [{ name: 'default' }, { name: 'coder' }] })

it('shows the default companion, and says it is loading until it shows', async () => {
  const stage = fakeStage()
  render(<CompanionsPage listProfiles={listProfiles} createStage={stage.createStage} />)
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
  render(<CompanionsPage listProfiles={listProfiles} createStage={stage.createStage} />)
  await userEvent.click(await screen.findByRole('option', { name: 'coder' }))
  expect(screen.getByRole('combobox', { name: 'Profile' }).textContent).toBe('coder')
  expect(stage.shown).toStrictEqual([defaultCompanion])
})

it('says why the avatar did not load', async () => {
  const stage = fakeStage()
  render(<CompanionsPage listProfiles={listProfiles} createStage={stage.createStage} />)
  await screen.findByRole('option', { name: 'coder' })
  await act(async () => {
    stage.finish(new Error('The backend answered 404.'))
    await Promise.resolve()
  })
  expect(screen.getByRole('alert').textContent).toBe('The backend answered 404.')
})

it('says why the profiles did not load', async () => {
  const stage = fakeStage()
  render(
    <CompanionsPage
      listProfiles={() => Promise.resolve({ profiles: [{}] })}
      createStage={stage.createStage}
    />,
  )
  expect((await screen.findByRole('alert')).textContent).toMatch(/malformed profile/u)
})

it('frees the stage when the page closes', async () => {
  const stage = fakeStage()
  const page = render(
    <CompanionsPage listProfiles={listProfiles} createStage={stage.createStage} />,
  )
  await screen.findByRole('option', { name: 'coder' })
  expect(stage.live()).toBe(1)
  page.unmount()
  expect(stage.live()).toBe(0)
})
