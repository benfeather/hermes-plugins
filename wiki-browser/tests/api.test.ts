import { describe, expect, it } from 'vitest'

import { parseFiles, parseNote } from '../src/api.ts'

describe(parseFiles, () => {
  it('reads the file list and rejects a malformed one', () => {
    expect(parseFiles({ files: ['index.md'] })).toStrictEqual(['index.md'])
    for (const data of [null, {}, { files: [1] }]) expect(() => parseFiles(data)).toThrow(TypeError)
  })
})

describe(parseNote, () => {
  it("reads a note's Markdown and rejects a malformed note", () => {
    expect(parseNote({ markdown: '# Plan' })).toBe('# Plan')
    for (const data of [null, { markdown: 1 }]) expect(() => parseNote(data)).toThrow(TypeError)
  })
})
