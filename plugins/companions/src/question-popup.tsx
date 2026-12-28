import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@hermes/plugin-sdk'
import { useEffect, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'

import { QUESTION_CLASS } from './question-rules.ts'
import { answerOf } from './question.ts'
import type { Question } from './question.ts'
import { usePopupFocus } from './use-popup-focus.ts'

/** The question the user answers, and what takes the answer: undefined when they skip it. */
export interface QuestionPopupProps {
  readonly question: Question
  readonly onAnswer: (answer: string | undefined) => void
}

function TimeLeft({ endsAt }: { readonly endsAt: number }): ReactNode {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const ticking = setInterval(() => {
      setNow(Date.now())
    }, 1000)
    return () => {
      clearInterval(ticking)
    }
  }, [])
  const seconds = Math.max(0, Math.ceil((endsAt - now) / 1000))
  const left = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  return <span role="timer">Hermes waits another {left}</span>
}

interface ChoicesProps {
  readonly question: Question
  readonly chosen: readonly string[]
  readonly onChoose: (choice: string) => void
  /** Runs for the second press of a double click, which may land on the next question. */
  readonly onRepeat: () => void
}

function OneOf({ question, onChoose, onRepeat }: ChoicesProps): ReactNode {
  return question.choices.map((choice) => (
    <Button
      key={choice}
      type="button"
      size="sm"
      variant="secondary"
      onClick={(event) => {
        if (event.detail > 1) onRepeat()
        else onChoose(choice)
      }}
    >
      {choice}
    </Button>
  ))
}

function SomeOf({ question, chosen, onChoose }: ChoicesProps): ReactNode {
  return question.choices.map((choice) => (
    <label key={choice}>
      <input
        type="checkbox"
        checked={chosen.includes(choice)}
        onChange={() => {
          onChoose(choice)
        }}
      />
      {choice}
    </label>
  ))
}

function Choices(props: ChoicesProps): ReactNode {
  if (props.question.choices.length === 0) return null
  return (
    <div role="group" aria-label="Answers" className="companions-question-choices">
      {props.question.takesSeveral ? <SomeOf {...props} /> : <OneOf {...props} />}
    </div>
  )
}

function sendOnEnter(event: KeyboardEvent<HTMLTextAreaElement>): void {
  // An input method's Enter picks a word
  if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
  event.preventDefault()
  event.currentTarget.form?.requestSubmit()
}

function placeholderOf({ choices, takesSeveral }: Question): string {
  if (choices.length === 0) return 'Type your answer…'
  return takesSeveral ? 'Add an answer of your own…' : 'Or type your own answer…'
}

function AnswerForm({
  question,
  onAnswer,
  onRepeat,
}: QuestionPopupProps & { readonly onRepeat: () => void }): ReactNode {
  const [chosen, setChosen] = useState<readonly string[]>([])
  const [typed, setTyped] = useState('')
  const answer = answerOf(question, chosen, typed)
  // In the order they are offered, whichever is ticked first
  const toggle = (choice: string): void => {
    setChosen(question.choices.filter((one) => chosen.includes(one) !== (one === choice)))
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (answer !== undefined) onAnswer(answer)
      }}
    >
      <Choices
        question={question}
        chosen={chosen}
        onChoose={question.takesSeveral ? toggle : onAnswer}
        onRepeat={onRepeat}
      />
      <textarea
        aria-label="Your own answer"
        placeholder={placeholderOf(question)}
        rows={1}
        value={typed}
        onChange={(event) => {
          setTyped(event.target.value)
        }}
        onKeyDown={sendOnEnter}
      />
      <DialogFooter className="companions-question-foot">
        {question.endsAt !== undefined && <TimeLeft endsAt={question.endsAt} />}
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={(event) => {
            if (event.detail > 1) onRepeat()
            else onAnswer(undefined)
          }}
        >
          Skip
        </Button>
        <Button type="submit" size="sm" disabled={answer === undefined}>
          Answer
        </Button>
      </DialogFooter>
    </form>
  )
}

/**
 * The popup over the stage that asks the user what the agent wants to know, one question at a time. The
 * page behind it stays in use, so that they can also send a message instead.
 * @param props - The question, and what takes its answer.
 * @returns The popup.
 */
export function QuestionPopup({ question, onAnswer }: QuestionPopupProps): ReactNode {
  const { takeFocus, autoFocus } = usePopupFocus(question.id)
  const { text, position, total } = question
  return (
    <Dialog open modal={false}>
      <DialogContent className={QUESTION_CLASS} showCloseButton={false} {...autoFocus}>
        <DialogHeader>
          <DialogTitle>{text}</DialogTitle>
          <DialogDescription>
            {total > 1 ? `The agent asks: question ${position} of ${total}` : 'The agent asks'}
          </DialogDescription>
        </DialogHeader>
        <AnswerForm
          key={question.id}
          question={question}
          onAnswer={onAnswer}
          onRepeat={takeFocus}
        />
      </DialogContent>
    </Dialog>
  )
}
