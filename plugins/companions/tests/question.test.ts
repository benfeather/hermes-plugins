import { describe, expect, it } from 'vitest'

import type { Row } from '../src/transcript.ts'
import { answerOf, parseQuestion, parseSet } from '../src/question.ts'
import type { Question } from '../src/question.ts'

const NOW = 1_000_000

const fruit = {
  qid: 'q0',
  question: 'Which fruit?',
  choices: ['Apple', 'Pear'],
  multi_select: true,
}
const name = { qid: 'q1', question: 'What is it called?' }

const set = (params: Row): Row => ({ id: 'srq-1', method: 'clarify', params })
const texts = (questions: readonly Question[]): readonly string[] =>
  questions.map(({ text }) => text)

describe('a question asked alone', () => {
  it('has its choices, and the time Hermes still waits', () => {
    const asked = parseQuestion(
      { prompt_id: 'one', question: 'Which?', choices: ['A', 'B'], timeout_s: 90 },
      NOW,
    )
    expect(asked).toMatchObject({
      requestId: 'one',
      text: 'Which?',
      choices: ['A', 'B'],
      takesSeveral: false,
      endsAt: NOW + 90_000,
    })
  })

  it('counts what is left of a wait that began before the page opened', () => {
    const asked = parseQuestion(
      { prompt_id: 'one', question: 'Which?', timeout_s: 90, remaining_s: 12 },
      NOW,
    )
    expect(asked?.endsAt).toBe(NOW + 12_000)
  })

  it('has no end when Hermes names none', () => {
    expect(parseQuestion({ prompt_id: 'one', question: 'Which?' }, NOW)?.endsAt).toBeUndefined()
  })

  it.each([{ question: 'Which?' }, { prompt_id: 'one' }])(
    'is none without its ID or its words: %j',
    (request) => {
      expect(parseQuestion(request, NOW)).toBeUndefined()
    },
  )
})

describe('a set of questions', () => {
  it('is each of its questions, in order, told apart from those of another set', () => {
    const questions = parseSet(set({ questions: [fruit, name] }))
    expect(questions).toMatchObject([
      { requestId: 'srq-1', questionId: 'q0', takesSeveral: true, position: 1, total: 2 },
      { requestId: 'srq-1', questionId: 'q1', choices: [], position: 2, total: 2 },
    ])
    const [other] = parseSet({ ...set({ questions: [fruit] }), id: 'srq-2' })
    expect(new Set([...questions, other].map((question) => question?.id)).size).toBe(3)
  })

  it('leaves out the questions that already have an answer, a skip included', () => {
    const questions = parseSet(set({ questions: [fruit, name], answers: { q0: null } }))
    expect(questions).toMatchObject([{ text: 'What is it called?', position: 2, total: 2 }])
  })

  it('leaves out a question that could not be answered', () => {
    expect(texts(parseSet(set({ questions: [{ question: 'No ID' }, name] })))).toStrictEqual([
      'What is it called?',
    ])
    expect(parseSet(set({}))).toStrictEqual([])
  })
})

describe('the answer Hermes is sent', () => {
  const alone = parseQuestion({ prompt_id: 'one', question: 'Which?', choices: ['A'] }, NOW)!
  const [several] = parseSet(set({ questions: [fruit] }))

  it('is the one choice, or the words typed instead of it', () => {
    expect(answerOf(alone, ['A'], '')).toBe('A')
    expect(answerOf(alone, [], ' neither ')).toBe('neither')
  })

  it('lists several choices as JSON, with the words typed beside them', () => {
    expect(JSON.parse(answerOf(several!, ['Apple', 'Pear'], 'a "fig"') ?? '')).toStrictEqual([
      'Apple',
      'Pear',
      'a "fig"',
    ])
  })

  it('is none while nothing is chosen or typed', () => {
    expect(answerOf(alone, [], '  ')).toBeUndefined()
    expect(answerOf(several!, [], '')).toBeUndefined()
  })
})
