// A message sent from the page carries a submission ID that says so. Hermes keeps it with the turn the
// message starts, so the page still knows its own turns once it is reopened.
import { rowsOf } from './rows.ts'
import { stringOf } from './transcript.ts'
import type { Row } from './transcript.ts'

const PREFIX = 'companions-'

/**
 * Makes the ID of one message sent from the page.
 * @returns The ID, which no other message has.
 */
export function createSubmissionId(): string {
  // `crypto.randomUUID` is missing from a page that is not served over HTTPS
  return `${PREFIX}${crypto.getRandomValues(new Uint32Array(4)).join('-')}`
}

/**
 * Tells a message sent from the page from one sent elsewhere, such as in the normal chat.
 * @param submissionId - The message's submission ID.
 * @returns Whether the page sent it.
 */
export function isOwnSubmission(submissionId: string): boolean {
  return submissionId.startsWith(PREFIX)
}

/**
 * Tells whether the turn that a resumed session runs answers a message sent from the page.
 * @param resumed - The gateway's answer to `session.resume`.
 * @returns Whether it does.
 */
export function runsOwnTurn(resumed: Row): boolean {
  const started = rowsOf(resumed['pending']).find((row) => row['status'] === 'started')
  return started !== undefined && isOwnSubmission(stringOf(started, 'input_id'))
}
