import type { SessionRow } from './api.ts'
import type { Choice } from './scope-bar.tsx'

const SESSION_START = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})

/**
 * A session as a session picker offers it: by its Hermes title, or else by when it started.
 * @param session - The session, as the Sessions list gives it.
 * @returns The picker's choice.
 */
export const sessionChoice = ({ id, title, createdAt }: SessionRow): Choice => ({
  value: id,
  label: title ?? SESSION_START.format(new Date(createdAt)),
})
