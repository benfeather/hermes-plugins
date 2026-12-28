// The questions of the agent's `clarify` tool, in front of the stand-in gateway.
import { fakeGateway } from '@hermes-plugins/ui/testing/gateway'
import type { FakeGateway, Payload } from '@hermes-plugins/ui/testing/gateway'

/** An answer as the page sent it: `question` is its ID in a set, or that of one asked alone. */
export interface QuestionAnswer {
  readonly question: string
  readonly answer: unknown
}

/** The stand-in gateway, whose turns can also wait for the answer to a question. */
export interface AskingGateway extends FakeGateway {
  /** Has the agent call `clarify`, before its questions are open. */
  readonly startClarify: () => void
  /** Opens a set of questions, `q0` first, of which Hermes sends plugins no event. */
  readonly openSet: (id: string, questions: readonly Payload[]) => void
  /** Asks one question alone, with an event. */
  readonly askAlone: (id: string, request: Payload) => void
  /** Ends a wait with no answer from the page, which may miss the event that says so. */
  readonly withdrawQuestions: (id: string, heard?: boolean) => void
  readonly questionAnswers: () => readonly QuestionAnswer[]
  /** How often a session was opened. */
  readonly resumes: () => number
}

interface OpenSet {
  readonly id: string
  readonly questions: readonly Payload[]
  readonly answers: Map<string, unknown>
}

interface Waits {
  set: OpenSet | undefined
  alone: Payload | undefined
  resumes: number
  readonly answers: QuestionAnswer[]
}

const isPayload = (value: unknown): value is Payload => typeof value === 'object' && value !== null
const payloadsOf = (value: unknown): readonly Payload[] =>
  Array.isArray(value) ? value.filter((item) => isPayload(item)) : []

const UNKNOWN_METHOD = -32_601

function cancelSet(waits: Waits, gateway: FakeGateway, reason: string): void {
  const id = waits.set?.id
  waits.set = undefined
  gateway.emit('request.cancel', { id, method: 'clarify', reason })
}

function settleAlone(waits: Waits, gateway: FakeGateway): void {
  const id = waits.alone?.['prompt_id']
  waits.alone = undefined
  gateway.emit('clarify.settled', { prompt_id: id })
}

function lock(waits: Waits, gateway: FakeGateway, params: Payload): unknown {
  const { set } = waits
  if (set === undefined || set.id !== params['request_id']) return { status: 'expired' }
  const question = String(params['question_id'])
  set.answers.set(question, params['answer'])
  waits.answers.push({ question, answer: params['answer'] })
  const remaining = set.questions
    .map(({ qid }) => String(qid))
    .filter((qid) => !set.answers.has(qid))
  if (remaining.length === 0) cancelSet(waits, gateway, 'resolved')
  return { status: 'ok', remaining }
}

function respond(waits: Waits, gateway: FakeGateway, params: Payload): unknown {
  const id = params['request_id']
  if (waits.alone?.['prompt_id'] !== id) return { status: 'already_resolved', prompt_id: id }
  waits.answers.push({ question: String(id), answer: params['answer'] })
  settleAlone(waits, gateway)
  return { status: 'resolved', prompt_id: id }
}

function openRequests({ set }: Waits): readonly Payload[] {
  if (set === undefined) return []
  const { id, questions, answers } = set
  const locked = answers.size === 0 ? {} : { answers: Object.fromEntries(answers) }
  return [{ id, method: 'clarify', params: { questions, ...locked } }]
}

// The methods the stand-in gateway does not know. A failure a test asked for comes from it first
async function answered(
  waits: Waits,
  gateway: FakeGateway,
  [method, params]: readonly [string, Payload],
): Promise<unknown> {
  try {
    return await gateway.request(method, params)
  } catch (error) {
    const isUnknown = error instanceof Error && 'code' in error && error.code === UNKNOWN_METHOD
    if (isUnknown && method === 'clarify.lock') return lock(waits, gateway, params)
    if (isUnknown && method === 'clarify.respond') return respond(waits, gateway, params)
    throw error
  }
}

/**
 * Creates a gateway with no sessions, whose turns can ask questions.
 * @returns The gateway.
 */
export function askingGateway(): AskingGateway {
  const gateway = fakeGateway()
  const waits: Waits = { set: undefined, alone: undefined, resumes: 0, answers: [] }
  return {
    ...gateway,
    request: async (method, params = {}) => {
      const answer = await answered(waits, gateway, [method, params])
      if (method !== 'session.resume' || !isPayload(answer)) return answer
      waits.resumes += 1
      const alone = waits.alone === undefined ? [] : [waits.alone]
      const prompts = [...payloadsOf(answer['prompts']), ...alone]
      // The Webapp's client lists the prompts among the open requests too
      const projected = alone.map((prompt) => ({ id: prompt['prompt_id'], method: 'clarify' }))
      return { ...answer, prompts, open_requests: [...openRequests(waits), ...projected] }
    },
    startClarify: () => {
      gateway.emit('tool.start', { tool_id: 'ask-1', name: 'clarify' })
    },
    openSet: (id, questions) => {
      const named = questions.map((question, index) => ({ qid: `q${index}`, ...question }))
      waits.set = { id, questions: named, answers: new Map() }
    },
    askAlone: (id, request) => {
      waits.alone = { kind: 'clarify', prompt_id: id, choices: [], ...request }
      gateway.emit('clarify.request', waits.alone)
    },
    withdrawQuestions: (id, heard = true) => {
      if (!heard) waits.set = undefined
      else if (waits.set?.id === id) cancelSet(waits, gateway, 'timeout')
      else settleAlone(waits, gateway)
    },
    questionAnswers: () => waits.answers,
    resumes: () => waits.resumes,
  }
}
