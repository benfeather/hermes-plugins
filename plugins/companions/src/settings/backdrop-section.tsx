import type { ReactNode } from 'react'

import { FileControl } from './file-control.tsx'
import type { Section, SectionProps } from './section.ts'

function BackdropBody({ settings, setFile }: SectionProps): ReactNode {
  const isOwn = settings.backdrop !== undefined
  return (
    <>
      <p>{isOwn ? 'Your own image.' : 'None. Upload a PNG, JPEG or WebP image.'}</p>
      <FileControl
        what="backdrop"
        accept="image/png,image/jpeg,image/webp"
        isOwn={isOwn}
        onChange={(file) => setFile('backdrop', file)}
      />
    </>
  )
}

/** Uploads and resets the backdrop. */
export const backdropSection: Section = { title: 'Backdrop', Body: BackdropBody }
