import { describe, expect, it } from 'vitest'

import { fileRows, parentFolder } from '../src/file-rows.ts'

const files = [
  'index.md',
  'projects/Plan.md',
  'projects/Alpha.md',
  'projects/deep/Topic.md',
  'projects/archive/Old.md',
  'zebra.md',
]

describe(fileRows, () => {
  it("lists a folder's own notes and subfolders, folders first", () => {
    const rows = fileRows(files, 'projects/', '')
    expect(rows).toStrictEqual([
      { path: 'projects/archive/', folder: true },
      { path: 'projects/deep/', folder: true },
      { path: 'projects/Alpha.md', folder: false },
      { path: 'projects/Plan.md', folder: false },
    ])
  })

  it('searches every note by path, whatever the folder and case', () => {
    const rows = fileRows(files, 'projects/deep/', ' PLAN ')
    expect(rows).toStrictEqual([{ path: 'projects/Plan.md', folder: false }])
  })
})

describe(parentFolder, () => {
  it('climbs one folder, ending at the root', () => {
    expect(fileRows(files, parentFolder('projects/deep/'), '')).toContainEqual({
      path: 'projects/Plan.md',
      folder: false,
    })
    expect(parentFolder('projects/')).toBe('')
  })
})
