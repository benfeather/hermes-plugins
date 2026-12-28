import { describe, expect, it } from 'vitest'

import { resolveNote } from '../src/resolve-note.ts'
import { rewriteWikilinks, stripFrontmatter } from '../src/wikilinks.ts'

const linkTargets = (markdown: string): string[] =>
  [...markdown.matchAll(/\]\(([^)]+)\)/gu)].map((match) => match[1] ?? '')

describe(rewriteWikilinks, () => {
  it('turns a wikilink and an aliased wikilink into links that open their notes', () => {
    const files = ['index.md', 'notes/Plan.md']
    const markdown = rewriteWikilinks('See [[Plan]] and [[notes/Plan|the plan]].')
    expect(markdown).toContain('[the plan](')
    expect(linkTargets(markdown).map((href) => resolveNote(href, 'index.md', files))).toStrictEqual(
      ['notes/Plan.md', 'notes/Plan.md'],
    )
  })

  it.each([
    'Write `[[Plan]]` for a link.',
    'Write ``a ` and [[Plan]]`` for a link.',
    '```\n[[Plan]]\n```',
    '~~~md\n[[Plan]]\n~~~',
    '```\n[[Plan]]\n~~~\n[[Plan]]\n```',
  ])('leaves wikilinks in code as written: %j', (markdown) => {
    expect(rewriteWikilinks(markdown)).toBe(markdown)
  })

  it.each(['```\ncode\n```\n[[Plan]]', 'A stray ` then [[Plan]]', 'Open `here\n\n[[Plan]]` there'])(
    'links a wikilink after a fence closes or beside a lone backtick: %j',
    (markdown) => {
      expect(linkTargets(rewriteWikilinks(markdown))).toHaveLength(1)
    },
  )
})

describe(stripFrontmatter, () => {
  it.each([
    '---\ntitle: Plan\n---\n# Plan',
    '\uFEFF---\ntitle: Plan\n---\n# Plan',
    '---\r\ntitle: Plan\r\n---\r\n# Plan',
  ])('removes leading YAML frontmatter: %j', (markdown) => {
    expect(stripFrontmatter(markdown)).toBe('# Plan')
  })

  it.each(['# Plan\n---\nmore\n---\n', 'intro\n\n---\n\nmore'])(
    'keeps a horizontal rule that opens no frontmatter: %j',
    (markdown) => {
      expect(stripFrontmatter(markdown)).toBe(markdown)
    },
  )
})
