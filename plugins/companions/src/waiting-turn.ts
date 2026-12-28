// What a session that is opened during a turn tells of the calls the turn waits for.
import { parseApproval } from './approval.ts'
import type { Approval } from './approval.ts'
import { parseAppConnection } from './app-connection.ts'
import type { AppConnection } from './app-connection.ts'
import { parseQuestion, parseSet, QUESTION_TOOL } from './question.ts'
import type { Question } from './question.ts'
import { rowOf, rowsOf } from './rows.ts'
import { stringOf } from './transcript.ts'
import type { Row, ToolCall } from './transcript.ts'

/**
 * Reads the approvals a resumed session waits for.
 * @param resumed - The gateway's answer to `session.resume`.
 * @returns The approvals, oldest first.
 */
export function openApprovals(resumed: Row): readonly Approval[] {
  return rowsOf(resumed['prompts'])
    .filter((prompt) => prompt['kind'] === 'approval')
    .map((prompt) => parseApproval(prompt))
    .filter((approval) => approval !== undefined)
}

/**
 * Reads the questions a resumed session waits for: one asked alone, or what is left of a set.
 * @param resumed - The gateway's answer to `session.resume`.
 * @returns The questions, oldest first.
 */
export function openQuestions(resumed: Row): readonly Question[] {
  const now = Date.now()
  const alone = rowsOf(resumed['prompts'])
    .filter((prompt) => prompt['kind'] === QUESTION_TOOL)
    .map((prompt) => parseQuestion(prompt, now))
    .filter((question) => question !== undefined)
  // The Webapp's client lists the prompts among the open requests too
  const known = new Set(alone.map(({ requestId }) => requestId))
  const sets = rowsOf(resumed['open_requests'])
    .filter((request) => request['method'] === QUESTION_TOOL && !known.has(stringOf(request, 'id')))
    .flatMap((request) => parseSet(request))
  return [...alone, ...sets]
}

/**
 * Reads the apps a resumed session waits for the user to connect.
 * @param resumed - The gateway's answer to `session.resume`.
 * @returns The request, or undefined when there is none.
 */
export function openAppConnection(resumed: Row): AppConnection | undefined {
  return parseAppConnection(rowOf(resumed['pending_connection']) ?? {})
}

/**
 * Reads the tool calls of a resumed session that have no result yet, which its display leaves out.
 * @param resumed - The gateway's answer to `session.resume`.
 * @returns The calls, running.
 */
export function openCalls(resumed: Row): readonly ToolCall[] {
  const messages = rowsOf(resumed['messages'])
  const last = messages.findLastIndex((message) => rowsOf(message['tool_calls']).length > 0)
  if (last === -1) return []
  const ended = new Set(messages.slice(last).map((message) => stringOf(message, 'tool_call_id')))
  return rowsOf(messages[last]?.['tool_calls'])
    .map((call) => ({ id: stringOf(call, 'id'), called: rowOf(call['function']) ?? {} }))
    .filter(({ id }) => !ended.has(id))
    .map(({ id, called }) => ({
      role: 'tool',
      id,
      name: stringOf(called, 'name') || 'tool',
      running: true,
    }))
}
