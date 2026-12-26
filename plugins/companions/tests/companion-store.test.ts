import { expect, it } from 'vitest'

import type { Rest } from '../src/backend.ts'
import { createCompanionStore } from '../src/companion-store.ts'

const details = { name: 'Mio', authors: ['Ann'], licence: { allowRedistribution: false } }
const configured = { avatar: { path: '/files/1', details }, backdrop: { path: '/files/2' } }

// The backend's routes, which answer with what was asked of them
function answering(answer: unknown): { readonly rest: Rest; readonly calls: string[] } {
  const calls: string[] = []
  return {
    calls,
    rest: (path, options) => {
      calls.push(`${options?.method ?? 'GET'} ${path}`)
      return Promise.resolve(answer)
    },
  }
}

it('reads what a profile configured, and nothing for the defaults', async () => {
  const own = createCompanionStore(answering(configured).rest)
  await expect(own.read('coder')).resolves.toStrictEqual(configured)
  const none = createCompanionStore(answering({ avatar: null, backdrop: null }).rest)
  await expect(none.read('coder')).resolves.toStrictEqual({
    avatar: undefined,
    backdrop: undefined,
  })
})

it('uploads a file of a profile, and deletes it to reset', async () => {
  const { rest, calls } = answering(configured)
  const store = createCompanionStore(rest)
  await store.setFile('my coder', 'avatar', new File(['x'], 'mio.vrm'))
  await store.setFile('my coder', 'backdrop', undefined)
  expect(calls).toStrictEqual([
    'POST /companions/my%20coder/avatar?profile=',
    'DELETE /companions/my%20coder/backdrop?profile=',
  ])
})

it.each([
  { detail: 'Not Found' },
  { avatar: { path: '/files/1' }, backdrop: null },
  { avatar: { path: 1, details }, backdrop: null },
  { avatar: { path: '/files/1', details: { ...details, authors: 'Ann' } }, backdrop: null },
])('refuses an answer that is no companion: %j', async (answer) => {
  await expect(createCompanionStore(answering(answer).rest).read('coder')).rejects.toThrow(
    /malformed/u,
  )
})
