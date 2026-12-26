import { ErrorMessage, IconButton } from '@hermes-plugins/ui'
import { useState } from 'react'
import type { ReactNode } from 'react'

import type { Clip } from '../clip-store.ts'
import { ClipUseField, draftOf, readUse } from './clip-use-field.tsx'
import type { UseDraft } from './clip-use-field.tsx'
import { useClipTools } from './clips-context.tsx'
import { useAttempt } from './use-attempt.ts'

/**
 * One of the profile's clips: what it is for, which can be changed, and the buttons that play a
 * gesture and delete the clip.
 * @param props - The clip.
 * @returns The row.
 */
export function ClipRow({ clip }: { readonly clip: Clip }): ReactNode {
  const { changeClips, play } = useClipTools()
  const { isRunning, error, run } = useAttempt()
  const [draft, setDraft] = useState(() => draftOf(clip.use))
  const kept = draftOf(clip.use)
  const label = 'state' in clip.use ? `the ${clip.use.state} clip` : clip.use.gesture

  const assign = async (next: UseDraft): Promise<void> => {
    await changeClips((store, profile) => store.changeClip(profile, clip.id, readUse(next)))
  }
  const pickKind = (kind: UseDraft['kind']): void => {
    const next = { ...draft, kind }
    setDraft(next)
    // A gesture is kept once it has its name
    if (kind === 'gesture' || kind === kept.kind) return
    void run(async () => {
      try {
        await assign(next)
      } catch (error_) {
        setDraft(kept)
        throw error_
      }
    })
  }
  const keepName = (): void => {
    const isUnnamed = draft.name.trim() === '' && kept.kind !== 'gesture'
    if (isRunning || isUnnamed || draft.name.trim() === kept.name) return
    void run(() => assign(draft))
  }
  return (
    <li aria-label={label}>
      <div className="companions-clip">
        <ClipUseField
          draft={draft}
          onKind={pickKind}
          onName={(name) => {
            setDraft({ ...draft, name })
          }}
          onNamed={keepName}
        />
        {'gesture' in clip.use && (
          <IconButton
            icon="play"
            label={`Play ${label}`}
            onClick={() => {
              void run(() => play(clip.path))
            }}
          />
        )}
        <IconButton
          icon="trash"
          label={`Delete ${label}`}
          onClick={() => {
            void run(() => changeClips((store, profile) => store.deleteClip(profile, clip.id)))
          }}
        />
      </div>
      {error !== undefined && <ErrorMessage>{error}</ErrorMessage>}
    </li>
  )
}
