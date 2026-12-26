import { expect, it } from 'vitest'

import { createSpeech } from '../src/speech/speech.ts'
import type { Speech } from '../src/speech/speech.ts'
import { fakeVoice } from './support/fake-voice.ts'
import type { FakeVoice } from './support/fake-voice.ts'

const ONE = 'The first sentence is here.'
const TWO = 'The second one follows it.'
const THREE = 'The third one is the last.'

interface Spoken extends Omit<Speech, 'read'>, FakeVoice {
  /** Reads on in a text without markers. */
  readonly read: (text: string, ended: boolean) => void
  /** The sentence shown at each change. */
  readonly shown: readonly (string | undefined)[]
}

function speech(): Spoken {
  const fake = fakeVoice()
  const shown: (string | undefined)[] = []
  const created = createSpeech({
    say: (sentence) => fake.voice('coder', sentence),
    speaker: fake.speaker,
    onChange: () => {
      shown.push(created.sentence())
    },
  })
  const read = (text: string, ended: boolean): void => {
    created.read({ text, marks: [] }, ended)
  }
  return { ...created, ...fake, shown, read }
}

it('says a sentence while the text after it is still being written', async () => {
  const { read, make, playing, sentence } = speech()
  read(`${ONE} The sec`, false)
  await make()
  expect(playing()).toBe(ONE)
  expect(sentence()).toBe(ONE)
})

it('says the sentences in order, whichever is made first, without a break between two', async () => {
  const { read, make, end, played, shown, pending } = speech()
  read(`${ONE} ${TWO} ${THREE}`, true)
  await make()
  await make()
  await end()
  expect(played).toStrictEqual([ONE, TWO])
  await end()
  expect(pending()).toBe(true)
  await make()
  await end()
  expect(played).toStrictEqual([ONE, TWO, THREE])
  expect(shown).toStrictEqual([ONE, TWO, undefined, THREE, undefined])
  expect(pending()).toBe(false)
})

it('has only the next sentence made while one is heard', async () => {
  const { read, make, end, asked } = speech()
  read(`${ONE} ${TWO} ${THREE}`, true)
  expect(asked).toHaveLength(2)
  await make()
  expect(asked).toHaveLength(2)
  await end()
  expect(asked).toHaveLength(3)
})

it('stops at once, and plays nothing more, made or not', async () => {
  const { read, make, stop, playing, played, sentence, pending } = speech()
  read(`${ONE} ${TWO} ${THREE}`, true)
  await make()
  stop()
  expect(playing()).toBeUndefined()
  expect(sentence()).toBeUndefined()
  expect(pending()).toBe(false)
  await make()
  expect(played).toStrictEqual([ONE])
})

it('says what follows a stop, though the sentence before it is still being made', async () => {
  const { read, make, stop, played } = speech()
  read(ONE, true)
  stop()
  read(TWO, true)
  await make()
  expect(played).toStrictEqual([])
  await make()
  expect(played).toStrictEqual([TWO])
})

it('skips a sentence with nothing to say', async () => {
  const { read, make, played, shown } = speech()
  read(`---\n${ONE}`, true)
  await make()
  await make()
  expect(played).toStrictEqual([ONE])
  expect(shown.filter((line) => line !== undefined)).toStrictEqual([ONE])
})

it('shows what the voice says, without its marks', async () => {
  const { read, make, sentence } = speech()
  read(`**${ONE}**`, true)
  await make()
  expect(sentence()).toBe(ONE)
})

it('says why the voice failed, and nothing more until it is stopped', async () => {
  const { read, make, stop, asked, failure, pending, played } = speech()
  read(ONE, false)
  read(`${ONE} ${TWO} ${THREE}`, false)
  await make(new Error('The voice is away.'))
  expect(failure()?.message).toBe('The voice is away.')
  expect(pending()).toBe(false)
  const before = asked.length
  read(`${ONE} ${TWO} ${THREE}`, true)
  expect(asked).toHaveLength(before)
  await make()
  expect(played).toStrictEqual([])
  stop()
  expect(failure()).toBeUndefined()
  read(TWO, true)
  await make()
  expect(played).toStrictEqual([TWO])
})
