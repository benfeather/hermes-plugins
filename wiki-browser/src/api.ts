// The backend's responses, checked at the edge so the page reads them by type.

/** One step of the wiki's setup: what to do, and the shell command that does it, if any. */
export interface SetupStep {
  readonly text: string
  readonly command?: string
}

/** Why the wiki can't be listed yet, at which path, and the steps that set it up. */
export interface WikiSetup {
  readonly title: string
  readonly path: string
  readonly steps: readonly SetupStep[]
}

/** `/files`'s answer: the vault's committed notes, or how to set the wiki up when it has none to read. */
export type WikiListing = { readonly files: readonly string[] } | { readonly setup: WikiSetup }

function isRecord(data: unknown): data is Readonly<Record<string, unknown>> {
  return typeof data === 'object' && data !== null
}

function isStep(step: unknown): step is SetupStep {
  return (
    isRecord(step) &&
    typeof step['text'] === 'string' &&
    (step['command'] === undefined || typeof step['command'] === 'string')
  )
}

function isSetup(setup: unknown): setup is WikiSetup {
  return (
    isRecord(setup) &&
    typeof setup['title'] === 'string' &&
    typeof setup['path'] === 'string' &&
    Array.isArray(setup['steps']) &&
    setup['steps'].every(isStep)
  )
}

/**
 * Reads `/files`'s response: the paths of the vault's committed notes, or the wiki's setup steps.
 * @param data - The response's parsed JSON.
 * @returns The note paths, relative to the vault's root, or the setup steps.
 * @throws {TypeError} When the response holds neither.
 */
export function parseListing(data: unknown): WikiListing {
  if (isRecord(data) && isSetup(data['setup'])) {
    const { title, path, steps } = data['setup']
    return { setup: { title, path, steps } }
  }
  const files = isRecord(data) ? data['files'] : undefined
  if (!Array.isArray(files) || !files.every((file) => typeof file === 'string')) {
    throw new TypeError('The wiki sent a malformed file list.')
  }
  return { files }
}

/**
 * Reads a note's Markdown from `/file`'s response.
 * @param data - The response's parsed JSON.
 * @returns The note's Markdown.
 * @throws {TypeError} When the response holds no Markdown.
 */
export function parseNote(data: unknown): string {
  const markdown = isRecord(data) ? data['markdown'] : undefined
  if (typeof markdown !== 'string') throw new TypeError('The wiki sent a malformed note.')
  return markdown
}
