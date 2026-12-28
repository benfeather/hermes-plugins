// What the agent asks with its `clarify` tool. Hermes asks one question alone, or several as a set.
import { rowOf, rowsOf } from './rows.ts'
import { readMarkers } from './speech/markers.ts'
import { stringOf } from './transcript.ts'
import type { Row } from './transcript.ts'

/** The tool the agent asks the user a question with. */
export const QUESTION_TOOL = 'clarify'

/** A question that the turn waits for the user to answer. */
export interface Question {
  /** Tells it apart from every other question. */
  readonly id: string
  /** What Hermes withdraws: the question asked alone, or the whole set it is in. */
  readonly requestId: string
  /** Its ID within its set, or undefined for a question asked alone. */
  readonly questionId: string | undefined
  readonly text: string
  /** The answers the agent suggests. The user may always type another. */
  readonly choices: readonly string[]
  readonly takesSeveral: boolean
  /** Its place in its set, from 1. */
  readonly position: number
  readonly total: number
  /** When Hermes stops waiting, on this machine's clock, or undefined when it does not say. */
  readonly endsAt: number | undefined
}

function partsOf(request: Row): Pick<Question, 'text' | 'choices' | 'takesSeveral'> {
  const offered = request['choices']
  const choices = Array.isArray(offered)
    ? offered.filter((choice) => typeof choice === 'string' && choice.trim() !== '')
    : []
  return {
    text: readMarkers(stringOf(request, 'question'), true).text.trim(),
    choices: [...new Set(choices)],
    takesSeveral: request['multi_select'] === true && choices.length > 0,
  }
}

// Hermes' own deadline is on its clock, which may not be this machine's
function endOf(request: Row, now: number): number | undefined {
  const left = request['remaining_s'] ?? request['timeout_s']
  return typeof left === 'number' ? now + left * 1000 : undefined
}

/**
 * Reads a question asked alone.
 * @param request - The payload of a `clarify.request`, or one of a resumed session's prompts.
 * @param now - The time it arrived, in milliseconds.
 * @returns The question, or undefined for one that says nothing or cannot be answered.
 */
export function parseQuestion(request: Row, now: number): Question | undefined {
  const id = stringOf(request, 'prompt_id')
  const parts = partsOf(request)
  if (id === '' || parts.text === '') return undefined
  const place = { questionId: undefined, position: 1, total: 1 }
  return { ...parts, ...place, id, requestId: id, endsAt: endOf(request, now) }
}

/**
 * Reads the questions of a set that still have no answer. Hermes does not say how long it waits for one.
 * @param request - One of a resumed session's open requests.
 * @returns The questions, in the agent's order.
 */
export function parseSet(request: Row): readonly Question[] {
  const requestId = stringOf(request, 'id')
  const params = rowOf(request['params']) ?? {}
  const answered = rowOf(params['answers']) ?? {}
  const asked = rowsOf(params['questions'])
  return asked
    .map((row, index) => {
      const questionId = stringOf(row, 'qid')
      const id = `${requestId}/${questionId}`
      const place = { id, requestId, questionId, position: index + 1, total: asked.length }
      return Object.assign(partsOf(row), place, { endsAt: undefined })
    })
    .filter(
      ({ questionId, text }) =>
        questionId !== '' && text !== '' && !Object.hasOwn(answered, questionId),
    )
}

/**
 * Words an answer as Hermes takes it.
 * @param question - The question.
 * @param chosen - The choices the user made.
 * @param typed - What they typed: instead of one choice, or beside several.
 * @returns The answer, or undefined while there is none.
 */
export function answerOf(
  question: Question,
  chosen: readonly string[],
  typed: string,
): string | undefined {
  const own = typed.trim()
  if (!question.takesSeveral) return own || chosen[0]
  const all = own === '' ? chosen : [...chosen, own]
  return all.length === 0 ? undefined : JSON.stringify(all)
}
