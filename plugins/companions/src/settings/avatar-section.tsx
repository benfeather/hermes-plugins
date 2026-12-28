import type { ReactNode } from 'react'

import type { AvatarDetails } from '../companion-store.ts'
import { FileControl } from './file-control.tsx'
import { licenceTerms } from './licence-terms.ts'
import type { Section, SectionProps } from './section.ts'

function Details({ details }: { readonly details: AvatarDetails }): ReactNode {
  const terms = [
    { label: 'Name', value: details.name || 'Not stated' },
    { label: 'Author', value: details.authors.join(', ') || 'Not stated' },
    ...licenceTerms(details.licence),
  ]
  return (
    <dl>
      {terms.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function AvatarBody({ settings, setFile }: SectionProps): ReactNode {
  const { avatar } = settings
  return (
    <>
      {avatar === undefined ? (
        <p>The default avatar. Upload a VRM 0.x or 1.0 file to use your own.</p>
      ) : (
        <Details details={avatar.details} />
      )}
      <FileControl
        what="avatar"
        accept=".vrm"
        isOwn={avatar !== undefined}
        onChange={(file) => setFile('avatar', file)}
      />
    </>
  )
}

/** Uploads and resets the avatar, and shows what its file says of its author and licence. */
export const avatarSection: Section = { title: 'Avatar', Body: AvatarBody }
