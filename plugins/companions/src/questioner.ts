import type { GatewayEvent } from '@hermes/plugin-sdk'

import type { Question } from './question.ts'
import type { ProfileSession } from './session.ts'
import type { SpokenView } from './speech/spoken-view.ts'
import { failWithinTurn, withoutQuestions, withQuestions } from './turn.ts'
import type { ConversationView } from './turn.ts'

/** Finds the questions a conversation waits on, says each aloud as its turn comes, and answers it. */
export interface Questioner {
  /**
   * Hears an event of the gateway's. One of the conversation's session moves it on. While the agent
   * asks questions that the page has not found, any event has it read the session's open questions:
   * Hermes opens a set just after its call starts, and sends plugins no event of it.
   */
  readonly hear: (event: GatewayEvent) => void
  /** Answers a question, or skips it with an undefined answer. */
  readonly answer: (question: Question, answer: string | undefined) => Promise<void>
}

/**
 * Creates what follows a conversation's questions.
 * @param session - The conversation's session.
 * @param view - What the conversation shows and says.
 * @returns The questioner.
 */
export function createQuestioner(session: ProfileSession, view: SpokenView): Questioner {
  let looking = false

  const sayingNext = (change: () => void): void => {
    const [before] = view.written().questions
    change()
    const [asked] = view.written().questions
    if (asked !== undefined && asked.id !== before?.id) view.say(asked.text)
  }
  const show = (next: ConversationView): void => {
    sayingNext(() => {
      view.show(next)
    })
  }
  const find = async (): Promise<void> => {
    looking = true
    try {
      const found = await session.questions()
      if (view.written().isMissingQuestions) show(withQuestions(view.written(), found))
    } catch {
      // The next event looks again
    } finally {
      looking = false
    }
  }

  return {
    hear: (event) => {
      if (session.owns(event)) {
        sayingNext(() => {
          view.hear(event)
        })
      }
      if (!looking && view.written().isMissingQuestions) void find()
    },
    answer: async (question, answer) => {
      try {
        const waited = await session.answerQuestion(question, answer)
        view.hush()
        const over = waited ? question.id : question.requestId
        show({ ...withoutQuestions(view.written(), over), error: undefined })
      } catch (error) {
        view.show(failWithinTurn(view.written(), error))
      }
    },
  }
}
