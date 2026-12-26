// The gateway's requests for the user's permission to run a tool, read into the page's own terms.
import { rowOf, rowsOf } from './rows.ts'
import { stringOf } from './transcript.ts'
import type { Row } from './transcript.ts'

/** One thing the user should know before they answer. */
export interface Fact {
  readonly label: string
  readonly text: string
}

/** A scheduled job that a request asks to save. */
export interface Job {
  readonly index: number
  readonly name: string
  readonly summary: string
}

/** A tool call that waits for the user's permission. */
export interface Approval {
  readonly id: string
  /** What the tool will run, with its secrets blanked by Hermes. Empty when it runs no command. */
  readonly command: string
  readonly description: string
  readonly facts: readonly Fact[]
  readonly jobs: readonly Job[]
  /** The answers Hermes takes, in the order the page offers them. */
  readonly choices: readonly string[]
}

const CHOICES = ['once', 'session', 'always', 'deny']

const MACHINES: Readonly<Record<string, string>> = {
  local: 'The machine Hermes runs on',
  device: 'Your own computer',
}

const TARGETS: Readonly<Record<string, string>> = {
  send: 'Sends to',
  draft: 'Drafts for',
  delete: 'Deletes in',
}

function namesOf(value: unknown): string {
  return Array.isArray(value) ? value.filter((name) => typeof name === 'string').join(', ') : ''
}

function undoOf(reversible: unknown): string {
  if (typeof reversible !== 'boolean') return 'Hermes cannot tell'
  return reversible ? 'Yes' : 'No'
}

// What a call to a connected app will do. Hermes says what it could not read, and so does the page
function effectFacts(effect: Row): readonly Fact[] {
  return [
    {
      label: TARGETS[stringOf(effect, 'action')] ?? 'Affects',
      text: namesOf(effect['recipients']) || 'Recipients Hermes could not read',
    },
    { label: 'Acts as', text: stringOf(effect, 'account') || 'The signed-in account' },
    { label: 'Can be undone', text: undoOf(effect['reversible']) },
    { label: 'Not read by Hermes', text: namesOf(effect['unreadable']) },
  ]
}

function factsOf(request: Row): readonly Fact[] {
  const effect = rowOf(request['effect'])
  const machine = stringOf(request, 'runs_on')
  const facts = [
    ...(effect === undefined ? [] : effectFacts(effect)),
    { label: 'Runs on', text: MACHINES[machine] ?? machine },
    { label: 'Why it asks', text: stringOf(request, 'why') },
  ]
  return facts.filter(({ text }) => text !== '')
}

function choicesOf(value: unknown): readonly string[] {
  const offered = Array.isArray(value) ? value.filter((choice) => typeof choice === 'string') : []
  const known = CHOICES.filter((choice) => offered.includes(choice))
  return [...known, ...offered.filter((choice) => !known.includes(choice))]
}

/**
 * Reads a request for the user's permission.
 * @param request - The payload of an `approval.request`, or one of a resumed session's prompts.
 * @returns The request, or undefined for one without the ID that an answer names.
 */
export function parseApproval(request: Row): Approval | undefined {
  const id = stringOf(request, 'prompt_id')
  if (id === '') return undefined
  return {
    id,
    command: stringOf(request, 'command'),
    description: stringOf(request, 'description'),
    facts: factsOf(request),
    jobs: rowsOf(request['jobs']).map((job) => ({
      index: Number(job['index']),
      name: stringOf(job, 'name'),
      summary: stringOf(job, 'summary'),
    })),
    choices: choicesOf(request['choices']),
  }
}
