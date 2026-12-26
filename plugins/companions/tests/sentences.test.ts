import { expect, it } from 'vitest'

import { createSentenceReader } from '../src/speech/sentences.ts'

// What is said of a reply that arrives in pieces of some size, in order
function said(reply: string, size = 3): readonly string[] {
  const reader = createSentenceReader()
  const sentences: string[] = []
  for (let end = size; end < reply.length + size; end += size) {
    sentences.push(...reader.read(reply.slice(0, end), end >= reply.length, sentences.length === 0))
  }
  return sentences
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
  expect(reader.read('The garden is full of flowers.', false, true)).toStrictEqual([])
  const next = 'The garden is full of flowers. And of'
  expect(reader.read(next, false, true)).toStrictEqual(['The garden is full of flowers.'])
  expect(reader.read(`${next} bees`, true, true)).toStrictEqual(['And of bees'])
})

it('starts another text after one that ended or was dropped', () => {
  const reader = createSentenceReader()
  reader.read('The first text is over.', true, true)
  expect(reader.read('A second one follows. It', false, true)).toStrictEqual([
    'A second one follows.',
  ])
  reader.reset()
  expect(reader.read('A third one replaces it. It', false, true)).toStrictEqual([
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

it('cuts a sentence without an end at a pause, the first one sooner', () => {
  const words = 'and on it goes, '.repeat(60)
  const [first, second] = said(words)
  expect(first).toMatch(/,$/u)
  expect(second).toMatch(/,$/u)
  expect(first!.length).toBeLessThan(second!.length)
  expect(said(words).join(' ')).toBe(words.trim())
})
