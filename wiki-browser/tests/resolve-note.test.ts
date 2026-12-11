import { describe, expect, it } from 'vitest'

import { resolveNote } from '../src/resolve-note.ts'
import { rewriteWikilinks } from '../src/wikilinks.ts'

const files = [
  'index.md',
  'Plan.md',
  'projects/Plan.md',
  'projects/deep/Topic.md',
  'a/Same.md',
  'b/Same.md',
]

const wikilinkHref = (target: string): string =>
  /\]\(([^)]+)\)/u.exec(rewriteWikilinks(`[[${target}]]`))?.[1] ?? ''

describe(resolveNote, () => {
  it("prefers the note beside the current one, then the vault's root", () => {
    expect(resolveNote('Plan.md', 'projects/index.md', files)).toBe('projects/Plan.md')
    expect(resolveNote('Plan.md', 'index.md', files)).toBe('Plan.md')
    expect(resolveNote('/Plan.md', 'projects/index.md', files)).toBe('Plan.md')
  })

  it('follows relative paths and ignores queries and anchors, within the vault', () => {
    expect(resolveNote('../Plan.md#goals', 'projects/index.md', files)).toBe('Plan.md')
    expect(resolveNote('deep/Topic?view=raw', 'projects/index.md', files)).toBe(
      'projects/deep/Topic.md',
    )
    expect(resolveNote('../../Plan.md', 'projects/index.md', files)).toBeUndefined()
  })

  it('finds a bare wikilink by its unique file name, in any folder and case', () => {
    expect(resolveNote(wikilinkHref('topic#Background'), 'index.md', files)).toBe(
      'projects/deep/Topic.md',
    )
    expect(resolveNote(wikilinkHref('Same'), 'index.md', files)).toBeUndefined()
    expect(resolveNote('Topic.md', 'index.md', files)).toBeUndefined()
  })

  it.each(['Missing.md', '%E0%A4%A.md', '#heading'])(
    'resolves nothing for a missing note or a malformed link: %j',
    (href) => {
      expect(resolveNote(href, 'index.md', files)).toBeUndefined()
    },
  )
})
