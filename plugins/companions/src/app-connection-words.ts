import type { AppConnectionTarget } from './app-connection.ts'
import { stepOf } from './app-connection.ts'

const VERBS: Readonly<Record<string, string>> = {
  authorize: 'Sign in to',
  install: 'Install',
  update: 'Update',
  enable: 'Turn on',
  disable: 'Turn off',
  remove: 'Remove',
  reconnect: 'Reconnect',
}

const DONE: Readonly<Record<string, string>> = {
  disable: 'Turned off',
  remove: 'Removed',
}

const STATES: Readonly<Record<string, string>> = {
  skipped: 'Skipped',
  failed: 'It did not work',
  expired: 'The sign-in ran out of time',
  not_connected: 'Not connected',
}

/**
 * Words what is asked about an app.
 * @param target - The app.
 * @returns The words its title follows.
 */
export function verbOf({ action }: AppConnectionTarget): string {
  return VERBS[action] ?? 'Connect'
}

/**
 * Words where an app has got to, and what the user does next when that is elsewhere.
 * @param target - The app.
 * @returns The words, with what Hermes says of it.
 */
export function progressOf(target: AppConnectionTarget): string {
  const step = stepOf(target)
  if (step === 'open') return 'Sign in on the page that opens in a new tab, then come back here'
  if (step === 'work') return target.state === 'pending' ? 'Getting its sign-in page…' : 'Working…'
  const state =
    target.state === 'connected' ? (DONE[target.action] ?? 'Connected') : STATES[target.state]
  return [state, target.detail].filter(Boolean).join(': ')
}
