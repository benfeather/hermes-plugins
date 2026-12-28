import { describe, expect, it } from 'vitest'

import { isOver, parseAppConnection, restOf, stepOf } from '../src/app-connection.ts'
import type { AppConnection, AppConnectionTarget } from '../src/app-connection.ts'
import type { Row } from '../src/transcript.ts'

const app = (target: Row): Row => ({
  name: 'my-notes',
  kind: 'mcp',
  action: 'install',
  state: 'pending',
  ...target,
})
const parsed = (...targets: readonly Row[]): AppConnection =>
  parseAppConnection({ op_id: 'op', seq: 0, targets })!
const only = (target: Row): AppConnectionTarget => parsed(app(target)).targets[0]!
const hosted = { kind: 'connector', action: 'connect' }
const link = 'https://sign.in/?state=1'
const key = { name: 'NOTES_KEY', required: true, secret: true, default: '', prompt: 'Enter it' }

describe('a request to connect apps', () => {
  it('has each app, by a name to read, and the account it is for', () => {
    const { id, targets } = parsed(app({}), app({ ...hosted, name: 'gmail', alias: 'work' }))
    expect(id).toBe('op')
    expect(targets.map(({ name, title }) => [name, title])).toStrictEqual([
      ['my-notes', 'My Notes'],
      ['gmail', 'Gmail (work)'],
    ])
  })

  it('says what an app will run, and what it ran before', () => {
    const launch = { kind: 'stdio', target: 'notes --all', previous_target: 'notes', env: ['KEY'] }
    const said = only({ launch }).facts.map(({ text }) => text)
    expect(said).toStrictEqual(expect.arrayContaining(['notes --all', 'notes', 'KEY']))
  })

  it('is none with nothing to answer, or no ID to answer by', () => {
    expect(parseAppConnection({ op_id: 'op', targets: [] })).toBeUndefined()
    expect(parseAppConnection({ targets: [app({})] })).toBeUndefined()
    expect(parseAppConnection({ op_id: 'op', targets: [app({ name: '' })] })).toBeUndefined()
  })

  it('may ask which apps, and suggest some', () => {
    const request = { op_id: 'op', targets: [], display: { suggested: ['gmail', 3] } }
    expect(parseAppConnection(request)?.suggested).toStrictEqual(['gmail'])
  })

  it('requires a key of a server, and only offers one of a plugin, which installs without', () => {
    expect(only({ required_env: [key] }).fields).toMatchObject([{ name: key.name, required: true }])
    const plugin = only({ kind: 'plugin', required_env: [key] })
    expect(plugin.fields).toMatchObject([{ name: key.name, required: false }])
  })

  it.each(['javascript:alert(1)', 'file:///etc/passwd', 'https://me:pass@sign.in/', 'nonsense', 7])(
    'opens no link such as %s',
    (connect_url) => {
      expect(only({ state: 'initiated', connect_url }).link).toBeUndefined()
    },
  )
})

describe('what the user can do about an app', () => {
  it.each([
    ['approve', {}],
    ['work', { action: 'authorize' }],
    ['approve', { action: 'authorize', required_env: [key] }],
    ['work', { state: 'initiated' }],
    ['open', { state: 'initiated', connect_url: link }],
    ['work', hosted],
    ['open', { ...hosted, state: 'initiated', connect_url: link }],
    ['retry', { state: 'failed' }],
    ['retry', { ...hosted, state: 'expired', connect_url: link }],
    ['none', { state: 'connected' }],
    ['none', { state: 'skipped' }],
  ])('is to %s for %j', (step, target) => {
    expect(stepOf(only(target))).toBe(step)
  })
})

describe('an answer for all the apps that are left', () => {
  it('skips those that wait for the user, and leaves what Hermes is working on', () => {
    const { targets } = parsed(
      app({ name: 'waits' }),
      app({ name: 'failed', state: 'failed' }),
      app({ name: 'signing', state: 'initiated', connect_url: link }),
      app({ name: 'works', state: 'initiated' }),
      app({ name: 'done', state: 'connected' }),
    )
    const skipped = restOf(targets)['targets']
    expect(skipped).toStrictEqual(
      ['waits', 'failed', 'signing'].map((name) => ({ name, status: 'skipped' })),
    )
  })

  it('ends the wait when only Hermes has something left to do', () => {
    const { targets } = parsed(app({ state: 'initiated' }))
    expect(restOf(targets)).toStrictEqual({ settled_by: 'continue' })
  })

  it('has nothing left once every app is connected, skipped, or a plugin that failed', () => {
    const over = [app({ state: 'connected' }), app({ kind: 'plugin', state: 'failed' })]
    expect(isOver(parsed(...over).targets)).toBe(true)
    expect(isOver(parsed(...over, app({ state: 'failed' })).targets)).toBe(false)
  })
})
