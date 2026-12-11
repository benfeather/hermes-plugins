/** A row of the file list: a note, or a folder to open. */
export interface FileRow {
  readonly path: string
  readonly folder: boolean
}

function byFolderThenPath(a: FileRow, b: FileRow): number {
  return Number(b.folder) - Number(a.folder) || a.path.localeCompare(b.path)
}

/**
 * Lists the rows the file list shows, folders first.
 * @param files - The paths of the vault's notes.
 * @param folder - The open folder: a path ending in `/`, or empty for the vault's root.
 * @param search - What the reader typed to find a note, or empty.
 * @returns Every note whose path holds `search`, or with no search, the notes and folders directly
 *   inside `folder`.
 */
export function fileRows(files: readonly string[], folder: string, search: string): FileRow[] {
  const query = search.trim().toLowerCase()
  const rows = new Map<string, boolean>()
  for (const path of files) {
    if (query) {
      if (path.toLowerCase().includes(query)) rows.set(path, false)
    } else if (path.startsWith(folder)) {
      const inside = path.slice(folder.length)
      const slash = inside.indexOf('/')
      rows.set(folder + (slash === -1 ? inside : inside.slice(0, slash + 1)), slash !== -1)
    }
  }
  return [...rows]
    .map(([path, isFolder]) => ({ path, folder: isFolder }))
    .toSorted(byFolderThenPath)
}

/**
 * Finds the folder that holds another.
 * @param folder - A folder, as `fileRows` takes it.
 * @returns Its parent, as `fileRows` takes it.
 */
export function parentFolder(folder: string): string {
  const parent = folder.slice(0, -1).split('/').slice(0, -1).join('/')
  return parent ? `${parent}/` : ''
}
