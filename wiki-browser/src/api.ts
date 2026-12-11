// The backend's responses, checked at the edge so the page reads them by type.

/**
 * Reads the paths of the vault's committed notes from `/files`'s response.
 * @param data - The response's parsed JSON.
 * @returns The note paths, relative to the vault's root.
 * @throws {TypeError} When the response holds no list of paths.
 */
export function parseFiles(data: unknown): readonly string[] {
  const files =
    typeof data === 'object' && data !== null && 'files' in data ? data.files : undefined
  if (!Array.isArray(files) || !files.every((file) => typeof file === 'string')) {
    throw new TypeError('The wiki sent a malformed file list.')
  }
  return files
}

/**
 * Reads a note's Markdown from `/file`'s response.
 * @param data - The response's parsed JSON.
 * @returns The note's Markdown.
 * @throws {TypeError} When the response holds no Markdown.
 */
export function parseNote(data: unknown): string {
  const markdown =
    typeof data === 'object' && data !== null && 'markdown' in data ? data.markdown : undefined
  if (typeof markdown !== 'string') throw new TypeError('The wiki sent a malformed note.')
  return markdown
}
