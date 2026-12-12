import { describe, expect, it } from 'vitest'

import { parseListing, parseNote } from '../src/api.ts'

const setup = {
  title: 'No wiki found',
  path: '/root/wiki',
  steps: [
    { text: 'Clone your wiki there:', command: 'git clone <url> /root/wiki' },
    { text: 'Or not.' },
  ],
}

describe(parseListing, () => {
  it('reads the file list, or how to set the wiki up', () => {
    expect(parseListing({ files: ['index.md'] })).toStrictEqual({ files: ['index.md'] })
    expect(parseListing({ setup })).toStrictEqual({ setup })
  })

  it('rejects a malformed listing', () => {
    for (const data of [
      null,
      {},
      { files: [1] },
      { setup: { ...setup, path: 1 } },
      { setup: { ...setup, steps: [{ command: 'git init' }] } },
      { setup: { ...setup, steps: [{ text: 'Run:', command: 1 }] } },
    ]) {
      expect(() => parseListing(data)).toThrow(TypeError)
    }
  })
})

describe(parseNote, () => {
  it("reads a note's Markdown and rejects a malformed note", () => {
    expect(parseNote({ markdown: '# Plan' })).toBe('# Plan')
    for (const data of [null, { markdown: 1 }]) expect(() => parseNote(data)).toThrow(TypeError)
  })
})
