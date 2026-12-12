import type { Choice } from '@hermes-plugins/ui'

import type { SessionRow } from './api.ts'
import { DATE_TIME } from './dates.ts'

/**
 * A session as a session picker offers it: by its Hermes title, or else by when it started.
 * @param session - The session, as the Sessions list gives it.
 * @returns The picker's choice.
 */
export const sessionChoice = ({ id, title, createdAt }: SessionRow): Choice => ({
  value: id,
  label: title ?? DATE_TIME.format(new Date(createdAt)),
})
