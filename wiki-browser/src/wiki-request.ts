import { useEffect, useState } from 'react'

/** A finished request: its parsed data, or the message of the error that stopped it. */
export type WikiResponse<T> = { readonly data: T } | { readonly error: string }

interface Settled<T> {
  readonly path: string
  readonly refresh: number
  readonly response: WikiResponse<T>
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : 'The wiki could not be loaded.'
}

/**
 * Fetches a path from the plugin's backend and parses it, again whenever `refresh` changes.
 * @param rest - The Webapp's fetch for the plugin's backend.
 * @param path - The path to fetch, or empty to fetch nothing.
 * @param refresh - A count the page bumps to fetch again.
 * @param parse - Checks the response's JSON and reads it, throwing when it is malformed.
 * @returns The parsed response or its error, or undefined while the request runs or with no path.
 */
export function useWikiRequest<T>(
  rest: (path: string) => Promise<unknown>,
  path: string,
  refresh: number,
  parse: (data: unknown) => T,
): WikiResponse<T> | undefined {
  const [settled, setSettled] = useState<Settled<T>>()
  useEffect(() => {
    if (!path) return undefined
    let current = true
    const settle = (response: WikiResponse<T>): void => {
      if (current) setSettled({ path, refresh, response })
    }
    void (async (): Promise<void> => {
      try {
        settle({ data: parse(await rest(path)) })
      } catch (error) {
        settle({ error: errorMessage(error) })
      }
    })()
    return () => {
      current = false
    }
  }, [rest, path, refresh, parse])
  return settled?.path === path && settled.refresh === refresh ? settled.response : undefined
}
