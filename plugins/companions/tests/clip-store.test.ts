import { expect, it } from 'vitest'

import type { Rest } from '../src/backend.ts'
import { createClipStore } from '../src/clip-store.ts'

const rows = [
  { id: '1', path: '/clip-files/1', state: 'idle', gesture: null },
  { id: '2', path: '/clip-files/2', state: null, gesture: 'nod' },
]
const clips = [
  { id: '1', path: '/clip-files/1', use: { state: 'idle' } },
  { id: '2', path: '/clip-files/2', use: { gesture: 'nod' } },
]

const answering =
  (answer: unknown): Rest =>
  () =>
    Promise.resolve(answer)

it('reads what each clip is for', async () => {
  await expect(createClipStore(answering(rows)).readClips('coder')).resolves.toStrictEqual(clips)
})

it('asks for each change under a name that is not the one Hermes takes', async () => {
  const calls: unknown[] = []
  const store = createClipStore((path, options) => {
    calls.push([options?.method ?? 'GET', path, options?.body])
    return Promise.resolve(rows)
  })
  await store.addClip('my coder', { gesture: 'a b' }, new File(['x'], 'nod.vrma'))
  await store.changeClip('my coder', '2', { state: 'talking' })
  await store.deleteClip('my coder', '2')
  expect(calls).toStrictEqual([
    ['POST', '/clips/my%20coder?gesture=a+b&profile=', undefined],
    ['PUT', '/clips/my%20coder/2?profile=', { state: 'talking' }],
    ['DELETE', '/clips/my%20coder/2?profile=', undefined],
  ])
})

it('says why the backend refused a change', async () => {
  const body = JSON.stringify({ detail: 'There is a gesture named nod already.' })
  const refusing: Rest = () => Promise.reject(Object.assign(new Error('409'), { body }))
  await expect(
    createClipStore(refusing).changeClip('coder', '2', { gesture: 'nod' }),
  ).rejects.toThrow('There is a gesture named nod already.')
})

it.each([
  { detail: 'Not Found' },
  [{ ...rows[0], state: 'dancing' }],
  [{ ...rows[0], path: 1 }],
  [{ id: '1' }],
])('refuses an answer that is no list of clips: %j', async (answer) => {
  await expect(createClipStore(answering(answer)).readClips('coder')).rejects.toThrow(/malformed/u)
})
