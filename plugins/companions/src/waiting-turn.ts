// What a session that is opened during a turn tells of the calls the turn waits for.
import { parseApproval } from './approval.ts'
import type { Approval } from './approval.ts'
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
