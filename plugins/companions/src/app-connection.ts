// What the agent waits for when it asks the user to connect apps: with `manage_connections`, or with
// `manage_catalog` for plugins and skills. Hermes sends the whole request afresh with each change.
import type { Fact } from './approval.ts'
import { rowOf, rowsOf } from './rows.ts'
import { stringOf } from './transcript.ts'
import type { Row } from './transcript.ts'

/** A value an app needs before it can be connected, such as its key. */
export interface AppConnectionField {
  readonly name: string
  readonly label: string
  readonly required: boolean
  readonly secret: boolean
  readonly preset: string
}

/** One app the agent asks the user to connect, or to change the connection of. */
export interface AppConnectionTarget {
  /** What Hermes knows it by. */
  readonly name: string
  readonly title: string
  readonly kind: string
  readonly action: string
  /** Where it has got to, in Hermes' words. */
  readonly state: string
  /** What Hermes says of its state, such as why it failed. */
  readonly detail: string
  /** The page the user signs in on, once Hermes has it. */
  readonly link: string | undefined
  readonly fields: readonly AppConnectionField[]
  readonly facts: readonly Fact[]
}

/** A turn's wait for the user to connect apps. */
export interface AppConnection {
  readonly id: string
  /** Counts the changes, so that an older one that arrives late is dropped. */
  readonly seq: number
  /** The apps, none when the agent asks which ones the user wants. */
  readonly targets: readonly AppConnectionTarget[]
  /** The names of the apps it suggests when it asks which. */
  readonly suggested: readonly string[]
}

/** What the user can do about an app. Nothing, while Hermes works or once it is over. */
export type AppConnectionStep = 'approve' | 'open' | 'retry' | 'work' | 'none'

/** An answer as `connection.respond` takes it, or the name of an app whose sign-in starts again. */
export type AppConnectionReply = { readonly result: Row } | { readonly again: string }

const MADE_BY_CATALOG: ReadonlySet<string> = new Set(['plugin', 'skill'])

/**
 * Words the name of an app for reading.
 * @param name - The name Hermes knows it by, as `google-drive`.
 * @returns The title, as `Google Drive`.
 */
export function titleOf(name: string): string {
  return name.replaceAll(/[_-]+/gu, ' ').replaceAll(/\b\w/gu, (letter) => letter.toUpperCase())
}

function stringsOf(value: unknown): readonly string[] {
  return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []
}

// The agent names the server that made it, so it may be anything
function linkOf(target: Row): string | undefined {
  const url = URL.parse(stringOf(target, 'connect_url'))
  const isWeb = url?.protocol === 'https:' || url?.protocol === 'http:'
  return isWeb && url.username === '' && url.password === '' ? url.href : undefined
}

function fieldsOf(target: Row): readonly AppConnectionField[] {
  // Hermes installs a plugin without its keys, and says which it lacks
  const isOptional = MADE_BY_CATALOG.has(stringOf(target, 'kind'))
  return rowsOf(target['required_env']).map((field) => ({
    name: stringOf(field, 'name'),
    label: stringOf(field, 'prompt') || stringOf(field, 'name'),
    required: field['required'] === true && !isOptional,
    secret: field['secret'] !== false,
    preset: stringOf(field, 'default'),
  }))
}

function factsOf(target: Row): readonly Fact[] {
  const launch = rowOf(target['launch']) ?? {}
  const scan = rowOf(target['scan']) ?? {}
  const facts = [
    { label: 'About', text: stringOf(target, 'description') },
    { label: 'From', text: stringOf(target, 'repo') },
    { label: 'Reviewed as', text: stringOf(target, 'tier') },
    { label: 'Security scan', text: stringOf(scan, 'summary') || stringOf(scan, 'status') },
    {
      label: stringOf(launch, 'kind') === 'remote' ? 'Connects to' : 'Runs',
      text: stringOf(launch, 'target'),
    },
    { label: 'Before', text: stringOf(launch, 'previous_target') },
    { label: 'In the folder', text: stringOf(launch, 'cwd') },
    { label: 'Is given', text: stringsOf(launch['env']).join(', ') },
    { label: 'Set-up', text: stringOf(target, 'instructions') },
  ]
  return facts.filter(({ text }) => text !== '')
}

function parseTarget(target: Row): AppConnectionTarget {
  const name = stringOf(target, 'name')
  const alias = stringOf(target, 'alias')
  const title = stringOf(target, 'display') || titleOf(name)
  return {
    name,
    title: alias === '' ? title : `${title} (${alias})`,
    kind: stringOf(target, 'kind'),
    action: target['update'] === true ? 'update' : stringOf(target, 'action'),
    state: stringOf(target, 'state'),
    detail: stringOf(target, 'detail') || stringOf(target, 'discovery_error'),
    link: linkOf(target),
    fields: fieldsOf(target),
    facts: factsOf(target),
  }
}

/**
 * Reads a request to connect apps.
 * @param request - The payload of a `connection.request` or a `connection.update`, or the
 *   `pending_connection` of a resumed session.
 * @returns The request, or undefined for one with nothing to answer.
 */
export function parseAppConnection(request: Row): AppConnection | undefined {
  const id = stringOf(request, 'op_id')
  const targets = rowsOf(request['targets'])
    .map((target) => parseTarget(target))
    .filter(({ name }) => name !== '')
  const display = rowOf(request['display'])
  if (id === '' || (targets.length === 0 && display === undefined)) return undefined
  return { id, seq: Number(request['seq']), targets, suggested: stringsOf(display?.['suggested']) }
}

/**
 * Says what the user can do about an app.
 * @param target - The app.
 * @returns The step that is theirs.
 */
export function stepOf(target: AppConnectionTarget): AppConnectionStep {
  const { state, kind, action, link, fields } = target
  if (state === 'failed' || state === 'expired') return 'retry'
  if (state !== 'pending' && state !== 'initiated') return 'none'
  if (link !== undefined) return 'open'
  // Hermes fetches the link of a sign-in by itself
  const isSignIn = kind === 'connector' || (action === 'authorize' && fields.length === 0)
  return state === 'pending' && !isSignIn ? 'approve' : 'work'
}

/**
 * Says whether nothing is left to do about any of the apps.
 * @param targets - The apps.
 * @returns Whether each is connected or given up.
 */
export function isOver(targets: readonly AppConnectionTarget[]): boolean {
  return targets.every((target) => {
    const isGivenUp = target.state === 'failed' && MADE_BY_CATALOG.has(target.kind)
    return isGivenUp || stepOf(target) === 'none'
  })
}

/**
 * Words the answer that skips all that is left for the user. What Hermes is working on goes on; when
 * there is nothing else, the wait ends without it.
 * @param targets - The apps.
 * @returns The answer.
 */
export function restOf(targets: readonly AppConnectionTarget[]): Row {
  const left = targets.filter((target) => !['work', 'none'].includes(stepOf(target)))
  const skipped = left.map(({ name }) => ({ name, status: 'skipped' }))
  return skipped.length === 0 ? { settled_by: 'continue' } : { targets: skipped }
}

/**
 * Words the user's approval of an app, first or after it failed.
 * @param target - The app.
 * @param values - What they filled in, by the name of its field.
 * @returns The reply.
 */
export function approve(
  { name, kind }: AppConnectionTarget,
  values: Readonly<Record<string, string>>,
): AppConnectionReply {
  // Hermes takes no approval of an account it hosts, only a new sign-in
  if (kind === 'connector') return { again: name }
  const env = Object.fromEntries(Object.entries(values).filter(([, value]) => value.trim() !== ''))
  return { result: { targets: [{ name, status: 'approved', env }] } }
}
