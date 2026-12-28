import { useMemo, useSyncExternalStore } from 'react'

import { createConversation } from './conversation.ts'
import type { Conversation } from './conversation.ts'
import type { CurrentSessions } from './current-sessions.ts'
import type { WatchedGateway } from './connection.ts'
import type { SpeechOutput } from './speech/spoken-view.ts'
import { emptyView } from './turn.ts'
import type { ConversationView } from './turn.ts'

export type { SpeechOutput } from './speech/spoken-view.ts'

const followNothing = (): (() => void) => () => {}
const viewNothing = (): ConversationView => emptyView

/**
 * Keeps a profile's conversation open while the page shows it.
 * @param profile - The profile's name, or undefined while none is known.
 * @param gateway - The gateway.
 * @param sessions - Where the profiles' current sessions are recorded.
 * @param output - The voice and the speaker that say the replies.
 * @returns The conversation, or undefined with no profile, and what it shows.
 */
export function useConversation(
  profile: string | undefined,
  gateway: WatchedGateway,
  sessions: CurrentSessions,
  output: SpeechOutput,
): { readonly conversation: Conversation | undefined; readonly view: ConversationView } {
  const conversation = useMemo(
    () =>
      profile === undefined ? undefined : createConversation(profile, gateway, sessions, output),
    [profile, gateway, sessions, output],
  )
  const view = useSyncExternalStore(
    conversation?.follow ?? followNothing,
    conversation?.view ?? viewNothing,
  )
  return { conversation, view }
}
