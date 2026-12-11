import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import { resolveNote, rewriteWikilinks, stripFrontmatter, wikiStyles } from '../desktop/plugin.js'

const linkTargets = markdown => [...markdown.matchAll(/\]\(([^)]+)\)/g)].map(match => match[1])

describe('rewriteWikilinks', () => {
  test('turns a wikilink and an aliased wikilink into links that open their notes', () => {
    const files = ['index.md', 'notes/Plan.md']
    const markdown = rewriteWikilinks('See [[Plan]] and [[notes/Plan|the plan]].')
    assert.ok(markdown.includes('[the plan]('), markdown)
    assert.deepEqual(linkTargets(markdown).map(href => resolveNote(href, 'index.md', files)), ['notes/Plan.md', 'notes/Plan.md'])
  })

  test('leaves wikilinks in code spans and fenced code as written', () => {
    for (const markdown of [
      'Write `[[Plan]]` for a link.',
      'Write ``a ` and [[Plan]]`` for a link.',
      '```\n[[Plan]]\n```',
      '~~~md\n[[Plan]]\n~~~',
      '```\n[[Plan]]\n~~~\n[[Plan]]\n```',
    ]) {
      assert.equal(rewriteWikilinks(markdown), markdown)
    }
  })

  test('links wikilinks after a fence closes and beside a backtick that opens no code span', () => {
    for (const markdown of ['```\ncode\n```\n[[Plan]]', 'A stray ` then [[Plan]]', 'Open `here\n\n[[Plan]]` there']) {
      assert.equal(linkTargets(rewriteWikilinks(markdown)).length, 1, markdown)
    }
  })
})

describe('resolveNote', () => {
  const files = ['index.md', 'Plan.md', 'projects/Plan.md', 'projects/deep/Topic.md', 'a/Same.md', 'b/Same.md']

  test("prefers the note beside the current one, then the vault's root", () => {
    assert.equal(resolveNote('Plan.md', 'projects/index.md', files), 'projects/Plan.md')
    assert.equal(resolveNote('Plan.md', 'index.md', files), 'Plan.md')
    assert.equal(resolveNote('/Plan.md', 'projects/index.md', files), 'Plan.md')
  })

  test('follows relative paths and ignores queries and anchors, within the vault', () => {
    assert.equal(resolveNote('../Plan.md#goals', 'projects/index.md', files), 'Plan.md')
    assert.equal(resolveNote('deep/Topic?view=raw', 'projects/index.md', files), 'projects/deep/Topic.md')
    assert.equal(resolveNote('../../Plan.md', 'projects/index.md', files), null)
  })

  test('finds a bare wikilink by its unique file name, in any folder and case', () => {
    const wikilink = target => linkTargets(rewriteWikilinks(`[[${target}]]`))[0]
    assert.equal(resolveNote(wikilink('topic#Background'), 'index.md', files), 'projects/deep/Topic.md')
    assert.equal(resolveNote(wikilink('Same'), 'index.md', files), null)
    assert.equal(resolveNote('Topic.md', 'index.md', files), null)
  })

  test('resolves nothing for a missing note or a malformed link', () => {
    assert.equal(resolveNote('Missing.md', 'index.md', files), null)
    assert.equal(resolveNote('%E0%A4%A.md', 'index.md', files), null)
    assert.equal(resolveNote('#heading', 'index.md', files), null)
  })
})

describe('stripFrontmatter', () => {
  test('removes leading YAML frontmatter, with or without a byte-order mark or CRLF lines', () => {
    for (const markdown of ['---\ntitle: Plan\n---\n# Plan', '\uFEFF---\ntitle: Plan\n---\n# Plan', '---\r\ntitle: Plan\r\n---\r\n# Plan']) {
      assert.equal(stripFrontmatter(markdown), '# Plan')
    }
  })

  test('keeps a horizontal rule that opens no frontmatter', () => {
    for (const markdown of ['# Plan\n---\nmore\n---\n', 'intro\n\n---\n\nmore']) {
      assert.equal(stripFrontmatter(markdown), markdown)
    }
  })
})

describe('wikiStyles', () => {
  // The Webapp compiles only the utility classes its own source uses, so a class the page names must be styled here
  test('styles every class the page names', () => {
    const source = readFileSync(new URL('../desktop/plugin.js', import.meta.url), 'utf8')
    const values = [...source.matchAll(/className: ([^,\n]+)/g)].map(match => match[1])
    assert.ok(values.length > 0)
    for (const value of values) {
      assert.match(value, /^'[^']+'$/, 'a class name is a literal, so this test can see it')
      for (const name of value.slice(1, -1).split(' ')) {
        assert.match(wikiStyles, new RegExp(`\\.${name}(?![\\w-])`), `no rule styles ${name}`)
      }
    }
  })
})
