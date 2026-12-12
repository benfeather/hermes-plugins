/** A wiki backend in memory, answering `rest` the way the plugin's dashboard API does. */
export interface FakeWiki {
  /** Each note's path and Markdown; a value other than a string makes a malformed response. */
  readonly notes: Map<string, unknown>
  /** Holds back the answer for a note's path until its promise settles. */
  readonly delays: Map<string, Promise<unknown>>
  readonly rest: (path: string) => Promise<unknown>
}

/**
 * Builds a fake backend over a vault's notes, which a test may change between requests.
 * @param notes - Each note's path and Markdown.
 * @returns The vault and the `rest` that reads it.
 */
export function fakeWiki(notes: Record<string, unknown>): FakeWiki {
  const vault = new Map(Object.entries(notes))
  const delays = new Map<string, Promise<unknown>>()
  const rest = async (path: string): Promise<unknown> => {
    if (path === '/files') return { files: [...vault.keys()].toSorted() }
    const note = new URL(path, 'http://wiki').searchParams.get('path') ?? ''
    await delays.get(note)
    if (!vault.has(note)) throw new Error(`No note at ${note}`)
    return { markdown: vault.get(note) }
  }
  return { notes: vault, delays, rest }
}
