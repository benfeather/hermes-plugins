import { useMemo, useSyncExternalStore } from 'react'

import { createConversation } from './conversation.ts'
import type { Conversation } from './conversation.ts'
import type { CurrentSessions } from './current-sessions.ts'
import type { Gateway } from './session.ts'
import { emptyView } from './turn.ts'
import type { ConversationView } from './turn.ts'

const followNothing = (): (() => void) => () => {}
const viewNothing = (): ConversationView => emptyView

/**
 * Keeps a profile's conversation open while the page shows it.
 * @param profile - The profile's name, or undefined while none is known.
 * @param gateway - The gateway.
 * @param sessions - Where the profiles' current sessions are recorded.
 * @returns The conversation, or undefined with no profile, and what it shows.
 */
export function useConversation(
  profile: string | undefined,
  gateway: Gateway,
  sessions: CurrentSessions,
): { readonly conversation: Conversation | undefined; readonly view: ConversationView } {
  const conversation = useMemo(
    () => (profile === undefined ? undefined : createConversation(profile, gateway, sessions)),
    [profile, gateway, sessions],
  )
  const view = useSyncExternalStore(
    conversation?.follow ?? followNothing,
    conversation?.view ?? viewNothing,
  )
  return { conversation, view }
}
