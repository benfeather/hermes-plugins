import { useState } from 'react'
import type { ReactNode } from 'react'

import { ClipRow } from './clip-row.tsx'
import { ClipUseField, newGesture, readUse } from './clip-use-field.tsx'
import { useClipTools } from './clips-context.tsx'
import { FileControl } from './file-control.tsx'
import type { Section } from './section.ts'

function NewClip(): ReactNode {
  const { changeClips } = useClipTools()
  const [draft, setDraft] = useState(newGesture)
  return (
    <div role="group" aria-label="New clip" className="companions-new-clip">
      <div className="companions-clip">
        <ClipUseField
          draft={draft}
          onKind={(kind) => {
            setDraft({ ...draft, kind })
          }}
          onName={(name) => {
            setDraft({ ...draft, name })
          }}
        />
      </div>
      <FileControl
        what="clip"
        accept=".vrma,.fbx"
        isOwn={false}
        onChange={async (file) => {
          if (file === undefined) return
          await changeClips((store, profile) => store.addClip(profile, readUse(draft), file))
          setDraft({ ...draft, name: '' })
        }}
      />
    </div>
  )
}

function ClipsBody(): ReactNode {
  const { clips } = useClipTools()
  return (
    <>
      <p>
        Upload a VRM animation (.vrma) or a Mixamo animation (.fbx) to replace the default clip of a
        state, or to add a gesture, which plays once.
      </p>
      {clips.length > 0 && (
        <ul className="companions-clips">
          {clips.map((clip) => (
            <ClipRow key={clip.id} clip={clip} />
          ))}
        </ul>
      )}
      <NewClip />
    </>
  )
}

/** Uploads clips, assigns them to states or names them as gestures, and plays and deletes them. */
export const clipsSection: Section = { title: 'Clips', Body: ClipsBody }
