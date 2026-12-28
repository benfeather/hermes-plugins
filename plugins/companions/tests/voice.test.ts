import { expect, it } from 'vitest'

import { createVoice } from '../src/speech/voice.ts'

it('has the backend speak as the profile, and gives the bytes of its audio', async () => {
  const asked: unknown[] = []
  const voice = createVoice((path, options) => {
    asked.push([path, options])
    return Promise.resolve({ spoken: 'Hi.', audio: btoa('\u0000\u00FFa') })
  })
  const { spoken, audio } = await voice('coder', '**Hi.**')
  expect(spoken).toBe('Hi.')
  expect([...new Uint8Array(audio)]).toStrictEqual([0, 255, 97])
  const body = { companion: 'coder', text: '**Hi.**' }
  expect(asked).toStrictEqual([['/speech?profile=', { method: 'POST', body }]])
})

it('refuses an answer that is no speech', async () => {
  const voice = createVoice(() => Promise.resolve({ detail: 'Not Found' }))
  await expect(voice('coder', 'Hi.')).rejects.toThrow(/malformed/u)
})

it('says why Hermes could not speak, in its words alone', async () => {
  const body = JSON.stringify({ detail: 'The "voice" is away.' })
  const refusal = Object.assign(new Error(`502: ${body}`), { body })
  const voice = createVoice(() => Promise.reject(refusal))
  await expect(voice('coder', 'Hi.')).rejects.toThrow(/^The "voice" is away\.$/u)
})
