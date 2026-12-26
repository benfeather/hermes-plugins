import { expect, it } from 'vitest'

import { readMarkers } from '../src/speech/markers.ts'
import { createSentenceReader } from '../src/speech/sentences.ts'
import type { Sentence, SentenceReader } from '../src/speech/sentences.ts'

// What is said of a reply that arrives in pieces of some size, in order
function sentencesOf(reply: string, size = 3): readonly Sentence[] {
  const reader = createSentenceReader()
  const sentences: Sentence[] = []
  for (let end = size; end < reply.length + size; end += size) {
    const ended = end >= reply.length
    const written = readMarkers(reply.slice(0, end), ended)
    sentences.push(...reader.read(written, ended, sentences.length === 0))
  }
  return sentences
}

function said(reply: string, size?: number): readonly string[] {
  return sentencesOf(reply, size).map(({ text }) => text)
}

function read(reader: SentenceReader, text: string, ended: boolean): readonly string[] {
  return reader.read({ text, marks: [] }, ended, true).map((sentence) => sentence.text)
}

it('says each sentence once, in order, however the reply is cut as it arrives', () => {
  const reply =
    'The garden is full of flowers. Are they not yellow? It costs 3.50 e.g. today. Bye for now.'
  const sentences = [
    'The garden is full of flowers.',
    'Are they not yellow?',
    'It costs 3.50 e.g. today.',
    'Bye for now.',
  ]
  for (const size of [1, 3, 7, reply.length]) expect(said(reply, size)).toStrictEqual(sentences)
})

it('has a sentence as soon as the next one starts, and the last one only when the reply ends', () => {
  const reader = createSentenceReader()
  expect(read(reader, 'The garden is full of flowers.', false)).toStrictEqual([])
  const next = 'The garden is full of flowers. And of'
  expect(read(reader, next, false)).toStrictEqual(['The garden is full of flowers.'])
  expect(read(reader, `${next} bees`, true)).toStrictEqual(['And of bees'])
})

it('starts another text after one that ended or was dropped', () => {
  const reader = createSentenceReader()
  read(reader, 'The first text is over.', true)
  expect(read(reader, 'A second one follows. It', false)).toStrictEqual(['A second one follows.'])
  reader.reset()
  expect(read(reader, 'A third one replaces it. It', false)).toStrictEqual([
    'A third one replaces it.',
  ])
})

it('joins a short sentence to the next', () => {
  expect(said('Hi! I am Hermes, your agent. What now?')).toStrictEqual([
    'Hi! I am Hermes, your agent.',
    'What now?',
  ])
})

it('says each line of a list and a heading by itself', () => {
  expect(said('# Fruit\n\nTry these:\n- apples\n* pears\n1. plums\n')).toStrictEqual([
    '# Fruit',
    'Try these:',
    '- apples',
    '* pears',
    '1. plums',
  ])
})

it.each([
  '```sh\nrm -rf x. Then y. Done.\n\nmore\n```',
  '~~~\nLook. Here.\n~~~',
  '| a | b |\n|---|---|\n| One. | Two. |',
])('says nothing of a block: %s', (block) => {
  expect(said(`Run the command below.\n\n${block}\n\nThat is all.`)).toStrictEqual([
    'Run the command below.',
    'That is all.',
  ])
})

it('says nothing of a code block that never closes', () => {
  expect(said('Run this.\n```\nls. Then more.')).toStrictEqual(['Run this.'])
})

it('says a line that opens with inline code', () => {
  expect(said('`ls` lists the files. It is quick.')).toStrictEqual([
    '`ls` lists the files.',
    'It is quick.',
  ])
})

it('keeps a mark and its closing half together, since half of one is read out', () => {
  expect(
    said('**One is the first of them. Two is next.** Three comes last of all. Done now.'),
  ).toStrictEqual([
    '**One is the first of them. Two is next.**',
    'Three comes last of all.',
    'Done now.',
  ])
  expect(
    said('It is *not. Really* what [the docs say. Ever](http://x.y). So 5 * 3 it is.'),
  ).toStrictEqual(['It is *not. Really* what [the docs say. Ever](http://x.y).', 'So 5 * 3 it is.'])
})

it('waits for the other half of a closing mark that is cut as it arrives', () => {
  const reply = 'It was **really quite important.** And then came the next sentence.'
  const reader = createSentenceReader()
  const half = reply.slice(0, reply.indexOf('.*') + 2)
  expect(read(reader, half, false)).toStrictEqual([])
  expect(read(reader, reply, true)).toStrictEqual([
    'It was **really quite important.**',
    'And then came the next sentence.',
  ])
  for (const size of [1, 2, 3, 5]) {
    expect(said(reply, size)).toStrictEqual([
      'It was **really quite important.**',
      'And then came the next sentence.',
    ])
  }
})

it('cuts a sentence without an end at a pause, the first one sooner', () => {
  const words = 'and on it goes, '.repeat(60)
  const [first, second] = said(words)
  expect(first).toMatch(/,$/u)
  expect(second).toMatch(/,$/u)
  expect(first!.length).toBeLessThan(second!.length)
  expect(said(words).join(' ')).toBe(words.trim())
})

// Each sentence with its emotion, however the reply is cut as it arrives
function felt(reply: string): readonly (readonly [text: string, emotion: string | undefined])[] {
  const [whole, ...pieces] = [reply.length, 1, 3, 7].map((size) =>
    sentencesOf(reply, size).map(({ text, emotion }) => [text, emotion] as const),
  )
  for (const cut of pieces) expect(cut).toStrictEqual(whole)
  return whole!
}

it('gives a sentence the emotion marked at its start, and the next one none', () => {
  expect(
    felt(
      '[face:happy] The garden is full of flowers. Some are yellow today. [face:sad] They will fade.',
    ),
  ).toStrictEqual([
    ['The garden is full of flowers.', 'happy'],
    ['Some are yellow today.', undefined],
    ['They will fade.', 'sad'],
  ])
})

it('says a short sentence by itself when a marker follows it, so that both keep their emotion', () => {
  expect(felt('[face:surprised] Oh! [face:happy] It works.')).toStrictEqual([
    ['Oh!', 'surprised'],
    ['It works.', 'happy'],
  ])
})

it('gives a marker inside a sentence to that sentence, without cutting it', () => {
  expect(felt('1. [face:happy] The garden is [face:sad] full of flowers.')).toStrictEqual([
    ['1. The garden is full of flowers.', 'happy'],
  ])
  expect(
    sentencesOf('**The garden is full. [face:sad] It is late.** Goodbye for now.', 100),
  ).toStrictEqual([
    { text: '**The garden is full. It is late.**', emotion: 'sad', gestures: [] },
    { text: 'Goodbye for now.', emotion: undefined, gestures: [] },
  ])
})

it('holds the emotion through every piece of a sentence that is cut for its length', () => {
  const long = `${'and on it goes, '.repeat(30)}until the end.`
  const sentences = sentencesOf(`[face:relaxed] ${long} Something else follows it.`)
  expect(sentences.length).toBeGreaterThan(2)
  expect(sentences.slice(0, -1).every(({ emotion }) => emotion === 'relaxed')).toBe(true)
  expect(sentences.at(-1)).toStrictEqual({
    text: 'Something else follows it.',
    emotion: undefined,
    gestures: [],
  })
})

// Each sentence with its gestures, however the reply is cut as it arrives
function gestured(reply: string): readonly (readonly [text: string, gestures: string])[] {
  const [whole, ...pieces] = [reply.length, 1, 3, 7].map((size) =>
    sentencesOf(reply, size).map(({ text, gestures }) => [text, gestures.join(' ')] as const),
  )
  for (const cut of pieces) expect(cut).toStrictEqual(whole)
  return whole!
}

it('gives each of two sentences its own gesture, however short, and the next one none', () => {
  expect(
    gestured('[gesture:nod] Yes. [gesture:shake-head] No. [face:sad] It was never here at all.'),
  ).toStrictEqual([
    ['Yes.', 'nod'],
    ['No.', 'shake-head'],
    ['It was never here at all.', ''],
  ])
})

it('gives a sentence both its emotion and its gesture, in either order', () => {
  const both = { text: 'It works.', emotion: 'happy', gestures: ['nod'] }
  expect(sentencesOf('[face:happy] [gesture:nod] It works.')).toStrictEqual([both])
  expect(sentencesOf('[gesture:nod] [face:happy] It works.')).toStrictEqual([both])
})

it('gives a gesture marked after the last sentence to that sentence', () => {
  expect(gestured('It is very late today. That is quite right. [gesture:nod]')).toStrictEqual([
    ['It is very late today.', ''],
    ['That is quite right.', 'nod'],
  ])
})

it('gives a gesture to one piece of a sentence that is cut for its length', () => {
  const long = `${'and on it goes, '.repeat(30)}until the end.`
  const sentences = sentencesOf(`[gesture:nod] ${long}`)
  expect(sentences.length).toBeGreaterThan(1)
  expect(sentences.flatMap(({ gestures }) => gestures)).toStrictEqual(['nod'])
  expect(sentences[0]!.gestures).toStrictEqual(['nod'])
})
