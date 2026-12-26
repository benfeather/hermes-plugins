import { Input } from '@hermes/plugin-sdk'
import { Picker } from '@hermes-plugins/ui'
import type { ReactNode } from 'react'

import type { ClipUse } from '../clip-store.ts'
import { STATES } from '../companion.ts'
import type { State } from '../companion.ts'

const GESTURE = 'gesture'

/** A use as its fields hold it. The name counts for a gesture alone. */
export interface UseDraft {
  readonly kind: State | typeof GESTURE
  readonly name: string
}

/** The draft of a gesture that has no name yet. */
export const newGesture: UseDraft = { kind: GESTURE, name: '' }

/**
 * Drafts the use a clip has.
 * @param use - The use.
 * @returns The draft.
 */
export function draftOf(use: ClipUse): UseDraft {
  return 'state' in use ? { kind: use.state, name: '' } : { kind: GESTURE, name: use.gesture }
}

/**
 * Reads the use that a draft stands for.
 * @param draft - The draft.
 * @returns The use.
 */
export function readUse({ kind, name }: UseDraft): ClipUse {
  return kind === GESTURE ? { gesture: name.trim() } : { state: kind }
}

const choices = [
  { value: GESTURE, label: 'Gesture' },
  ...STATES.map((state) => ({
    value: state,
    label: `${state.slice(0, 1).toUpperCase()}${state.slice(1)}`,
  })),
]

/** The draft in the fields, and what each change to it does. */
export interface ClipUseFieldProps {
  readonly draft: UseDraft
  readonly onKind: (kind: UseDraft['kind']) => void
  readonly onName: (name: string) => void
  /** Called when the user has finished with the name. */
  readonly onNamed?: () => void
}

/**
 * The fields that say what a clip is for: a state, or a gesture and its name.
 * @param props - The draft, and what a change does.
 * @returns The fields.
 */
export function ClipUseField({ draft, onKind, onName, onNamed }: ClipUseFieldProps): ReactNode {
  return (
    <>
      <Picker
        label="Use for"
        value={draft.kind}
        choices={choices}
        onChange={(picked) => {
          onKind(STATES.find((state) => state === picked) ?? GESTURE)
        }}
      />
      {draft.kind === GESTURE && (
        <Input
          aria-label="Gesture name"
          placeholder="Name, such as nod"
          value={draft.name}
          onChange={({ currentTarget }) => {
            onName(currentTarget.value)
          }}
          onBlur={onNamed}
          onKeyDown={({ key }) => {
            if (key === 'Enter') onNamed?.()
          }}
        />
      )}
    </>
  )
}
