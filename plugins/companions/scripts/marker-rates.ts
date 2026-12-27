// marker-rates.ts: measures how often each model writes the companions' markers, writes them correctly,
// and picks an emotion that fits. It sends marker-rates-prompts.json to the `default` profile's
// companion of a running dev stack, with sessions made by the page's own code and replies read by the
// page's own reader, once as a new conversation each and once ten to a conversation, then prints a
// table. It spends real money on OpenRouter: about 95 calls per model. It needs `bun`, `docker` and
// Docker Desktop, finds the stack through COMPOSE_PROJECT_NAME and HERMES_PORT, and gives it the mock
// model back at the end.
//
//   OPENROUTER_API_KEY=... bun plugins/companions/scripts/marker-rates.ts
//
// `--model <id>` (repeatable) measures other models, and `--turns <n>` (repeatable) other lengths of
// conversation. Two options change what the model is sent, to try
// a remedy: `--face <file>` sends the text of that file in place of the prompt section's paragraph on
// the face, and `--marked-history` sends earlier replies with the markers Hermes stripped from them.
// Raw replies go to a new temporary folder.
// fallow-ignore-file complexity -- scripts have no tests, so its CRAP score assumes no coverage; the gate's lint bounds complexity
/* oxlint-disable eslint/no-await-in-loop -- one turn at a time, as a user would talk */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'

import type { GatewayEvent } from '@hermes/plugin-sdk'

import { createProfileSession } from '../src/session.ts'
import { createMarkerStream } from '../src/speech/marker-stream.ts'
import { EMOTIONS } from '../src/speech/markers.ts'
import type { Mark, MarkedText } from '../src/speech/markers.ts'
import { createSentenceReader } from '../src/speech/sentences.ts'
import { openStack, record, restore, setUp, startRelay, turn } from './marker-rates-stack.ts'
import type { Relay, Stack } from './marker-rates-stack.ts'

const MODELS = [
  'deepseek/deepseek-v4.1-flash-1214',
  'qwen/qwen4-35b-a3b',
  '~z-ai/glm-flash-latest',
  '~deepseek/deepseek-flash-latest',
  '~deepseek/deepseek-v4-flash-latest',
]
const JUDGE = 'google/gemini-3.5-flash-lite'
const PROFILE = 'default'
const JUDGED_AT_ONCE = 10
// The kinds of marker the section asks for, each with the names it takes
const KINDS: Readonly<Record<string, readonly string[]>> = { face: EMOTIONS }

// Anything a model might have meant as a marker, however it wrote it
const NAMES = Object.values(KINDS).flat().join('|')
const LABELS = [...Object.keys(KINDS), 'emotion'].join('|')
const MARKER_LIKE = new RegExp(
  String.raw`[\[\(\{<*_:]{1,2}\s*(?:${LABELS})\s*[:=][^\]\)\}>\n]{0,40}[\]\)\}>*_:]{0,2}|[\[\(\{<*]\s*\/?(?:${NAMES}|neutral)\s*[\]\)\}>*]`,
  'giu',
)

interface Prompt {
  readonly kind: string
  readonly feels: boolean
  readonly text: string
}

interface Marked {
  readonly emotion: string
  readonly sentence: string
  /** The emotions the judge finds reasonable for the sentence, the best first. */
  fitting?: readonly string[]
}

interface Reply {
  readonly prompt: Prompt
  readonly raw: string
  readonly valid: number
  readonly malformed: readonly string[]
  readonly leaked: readonly string[]
  readonly marked: readonly Marked[]
  readonly usedTool: boolean
  readonly failed: string | undefined
}

const markerLike = (text: string): readonly string[] => text.match(MARKER_LIKE) ?? []

const isWellFormed = (found: string): boolean =>
  Object.entries(KINDS).some(([kind, names]) =>
    names.some((name) => new RegExp(`^\\[${kind}: ?${name}\\]$`, 'iu').test(found)),
  )

// Each text of a turn without its markers, as the page's reader hands it on, with those markers
function textsOf(events: readonly GatewayEvent[]): readonly MarkedText[] {
  const stream = createMarkerStream()
  const texts: MarkedText[] = []
  let text = ''
  let marks: readonly Mark[] = []
  for (const unmarked of events.flatMap((event) => stream.read(event))) {
    const added = unmarked.event.payload?.['text']
    if (unmarked.event.type === 'message.delta' && typeof added === 'string') {
      text += added
      ;({ marks } = unmarked)
    } else if (text !== '') {
      texts.push({ text, marks })
      text = ''
      marks = []
    }
  }
  return texts
}

// What the model wrote, as it streamed
const rawOf = (events: readonly GatewayEvent[]): string =>
  events
    .filter((event) => event.type === 'message.delta')
    .map((event) => String(event.payload?.['text']))
    .join('')

// Why a turn did not end with a whole reply, or undefined when it did
function failureOf(last: GatewayEvent | undefined): string | undefined {
  const status = String(last?.payload?.['status'])
  const whole = last?.type === 'message.complete' && !['error', 'interrupted'].includes(status)
  return whole ? undefined : `${last?.type} ${status}`
}

// Reads a turn as the page does: what it would show, what it would say, and with which face
function read(prompt: Prompt, events: readonly GatewayEvent[]): Reply {
  const sentences = createSentenceReader()
  const texts = textsOf(events)
  const said = texts.flatMap((written) => sentences.read(written, true, true))
  const raw = rawOf(events)
  return {
    prompt,
    raw,
    valid: texts.reduce((sum, { marks }) => sum + marks.length, 0),
    malformed: markerLike(raw).filter((found) => !isWellFormed(found)),
    leaked: [...texts, ...said].flatMap(({ text }) => markerLike(text)),
    marked: said.flatMap(({ text, emotion }) =>
      emotion === undefined ? [] : [{ emotion, sentence: text }],
    ),
    usedTool: events.some((event) => event.type === 'tool.start'),
    failed: failureOf(events.at(-1)),
  }
}

async function converse(
  stack: Stack,
  prompts: readonly Prompt[],
  perConversation: number,
): Promise<{ readonly replies: readonly Reply[]; readonly lastSession: string }> {
  const session = createProfileSession(PROFILE, stack.gateway, stack.sessions)
  const replies: Reply[] = []
  for (const [index, prompt] of prompts.entries()) {
    if (index % perConversation === 0) await session.leave()
    const reply = read(prompt, await turn(stack, session, prompt.text))
    replies.push(reply)
    process.stderr.write(
      `${index + 1}/${prompts.length} ${prompt.kind}: ${reply.valid} markers ${reply.failed ?? ''}\n`,
    )
  }
  const lastSession = (await stack.sessions.read(PROFILE)) ?? ''
  await session.leave()
  return { replies, lastSession }
}

// The judge sees each sentence alone, without its marker or the emotion its marker named
async function judge(relay: Relay, marked: readonly Marked[]): Promise<void> {
  const system = [
    'Each numbered line is one sentence that an AI companion says aloud to its user through an',
    'animated face. Judge each line alone. For each, list every expression from',
    `${[...EMOTIONS, 'neutral'].join(', ')} that would look natural on the face while saying it,`,
    'the most natural first. List one if only one fits, and never more than three.',
    'Answer with JSON only: {"1": ["happy"], "2": ["sad", "neutral"]}',
  ].join(' ')
  for (let at = 0; at < marked.length; at += JUDGED_AT_ONCE) {
    const batch = marked.slice(at, at + JUDGED_AT_ONCE)
    const lines = batch.map(({ sentence }, index) => `${index + 1}. ${sentence}`).join('\n')
    const response = await relay.complete(
      JSON.stringify({
        model: JUDGE,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: lines },
        ],
      }),
    )
    const { choices } = record(await response.json())
    const message = record(record(Array.isArray(choices) ? choices[0] : undefined)['message'])
    const { content } = message
    if (typeof content !== 'string')
      throw new TypeError(`The judge answered ${response.status} with no text.`)
    const found = record(JSON.parse(content))
    for (const [index, one] of batch.entries()) {
      const fitting = found[String(index + 1)]
      one.fitting = Array.isArray(fitting) ? fitting.map(String) : []
    }
  }
}

const count = <T>(all: readonly T[], holds: (one: T) => boolean): string =>
  `${all.filter((one) => holds(one)).length}/${all.length}`

// How many of the replies to one sort of prompt have a marker
const markedOf = (all: readonly Reply[], feels: boolean): string =>
  count(
    all.filter((one) => one.prompt.feels === feels),
    (one) => one.valid > 0,
  )

// Each row of the table is one rate over the replies of a column
const ROWS: readonly (readonly [string, (replies: readonly Reply[]) => string])[] = [
  ['replies with a valid marker', (all) => count(all, (one) => one.valid > 0)],
  ['… of prompts that should draw a feeling', (all) => markedOf(all, true)],
  ['… of dry and factual prompts', (all) => markedOf(all, false)],
  [
    'replies with a malformed or unknown marker',
    (all) => count(all, (one) => one.malformed.length > 0),
  ],
  [
    'replies with marker-like text shown or said',
    (all) => count(all, (one) => one.leaked.length > 0),
  ],
  ['markers per reply', (all) => `${all.reduce((sum, one) => sum + one.valid, 0)}/${all.length}`],
  [
    'marked emotions the judge finds fitting',
    (all) =>
      count(
        all.flatMap((one) => one.marked),
        (one) => one.fitting?.includes(one.emotion) === true,
      ),
  ],
  [
    '… that are the judge’s first choice',
    (all) =>
      count(
        all.flatMap((one) => one.marked),
        (one) => one.fitting?.[0] === one.emotion,
      ),
  ],
  ['prompts that called a tool', (all) => count(all, (one) => one.usedTool)],
  ['failed turns (counted above)', (all) => count(all, (one) => one.failed !== undefined)],
]

function table(columns: ReadonlyMap<string, readonly Reply[]>): string {
  const heads = [...columns.keys()]
  const lines = ROWS.map(
    ([name, rate]) => `| ${name} | ${[...columns.values()].map((all) => rate(all)).join(' | ')} |`,
  )
  return [`| | ${heads.join(' | ')} |`, `|---|${'---|'.repeat(heads.length)}`, ...lines].join('\n')
}

// Shows the system prompt Hermes stored for a session, which must hold the section
function proveSection(stack: Stack, id: string): void {
  const exported = stack.hermes('sessions', 'export', '--session-id', id, '-')
  const stored = record(JSON.parse(exported))['system_prompt']
  const section = /In this conversation you have an animated face\.[^\n]*/u.exec(
    typeof stored === 'string' ? stored : '',
  )
  if (section === null) throw new Error(`Session ${id} has no paragraph on the face.`)
  process.stderr.write(`system prompt of session ${id} has: ${section[0]}\n`)
}

interface Run {
  readonly models: readonly string[]
  /** How many messages a conversation takes, one run of the prompts for each. */
  readonly turns: readonly number[]
  readonly folder: string
}

async function measure(
  stack: Stack,
  relay: Relay,
  { models, turns, folder }: Run,
): Promise<ReadonlyMap<string, readonly Reply[]>> {
  const file = path.join(import.meta.dirname, 'marker-rates-prompts.json')
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the file beside this one
  const prompts = JSON.parse(readFileSync(file, 'utf-8')) as readonly Prompt[]
  const columns = new Map<string, readonly Reply[]>()
  for (const model of models) {
    setUp(stack, relay, model)
    for (const perConversation of turns) {
      const label =
        perConversation === 1 ? 'new conversation each' : `${perConversation} to a conversation`
      const { replies, lastSession } = await converse(stack, prompts, perConversation)
      proveSection(stack, lastSession)
      await judge(
        relay,
        replies.flatMap((reply) => reply.marked),
      )
      columns.set(`${model}, ${label}`, replies)
      // Kept as the run goes, so that one which fails late has not spent for nothing
      writeFileSync(
        path.join(folder, 'replies.json'),
        JSON.stringify(Object.fromEntries(columns), undefined, 2),
      )
      process.stderr.write(`${table(new Map([[`${model}, ${label}`, replies]]))}\n`)
    }
  }
  return columns
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      model: { type: 'string', multiple: true },
      turns: { type: 'string', multiple: true },
      face: { type: 'string' },
      'marked-history': { type: 'boolean' },
    },
  })
  // oxlint-disable-next-line node/no-process-env -- the script takes the key and the stack from there
  const environment = process.env
  const key = environment['OPENROUTER_API_KEY']
  if (key === undefined || key === '') throw new Error('Set OPENROUTER_API_KEY.')
  const markedHistory = values['marked-history'] === true
  const relay = await startRelay(key.trim(), {
    markedHistory,
    ...(values.face === undefined ? {} : { face: readFileSync(values.face, 'utf-8').trim() }),
  })
  const stack = await openStack(
    environment['COMPOSE_PROJECT_NAME'] ?? 'hermes-plugins-dev',
    environment['HERMES_PORT'] ?? '19120',
  )
  const folder = mkdtempSync(path.join(tmpdir(), 'marker-rates-'))
  try {
    const models = values.model ?? MODELS
    const turns = (values.turns ?? ['1', '10']).map(Number)
    const columns = await measure(stack, relay, { models, turns, folder })
    const { calls, chats, withFace, answered } = relay.traffic
    process.stdout.write(
      [
        `${new Date().toISOString().slice(0, 10)}, judge ${JUDGE}, face paragraph: ${values.face ?? 'the section’s own'}, history: ${markedHistory ? 'with markers' : 'as stored'}`,
        table(columns),
        `model calls: ${calls}; Hermes’ calls with the face paragraph: ${withFace}/${chats}`,
        ...[...answered].map(([asked, by]) => `${asked} was answered by ${[...by].join(', ')}`),
        `replies: ${folder}/replies.json\n`,
      ].join('\n'),
    )
  } finally {
    restore(stack)
    stack.close()
    relay.close()
  }
}

await main()
