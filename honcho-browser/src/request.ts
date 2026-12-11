import { useEffect, useState } from 'react'

/** A finished request: its parsed data, or the message of the error that stopped it. */
export type BackendResponse<T> = { readonly data: T } | { readonly error: string }

interface Settled<T> {
  readonly path: string
  readonly response: BackendResponse<T>
}

/** The Webapp's fetch for the plugin's backend. */
export type Rest = (path: string) => Promise<unknown>

// The Webapp's transport fails a request with `<status>: <body>`, and the backend's body is
// FastAPI's `{"detail": "<message>"}`
const FAILED_RESPONSE = /^\d{3}: (?<body>[\s\S]*)$/u

function detailOf(body: string): string {
  try {
    const parsed: unknown = JSON.parse(body)
    const detail =
      typeof parsed === 'object' && parsed !== null && 'detail' in parsed
        ? parsed.detail
        : undefined
    return typeof detail === 'string' ? detail : body
  } catch {
    return body
  }
}

function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : ''
  const body = FAILED_RESPONSE.exec(message)?.groups?.['body']
  return (body === undefined ? message : detailOf(body)) || 'Honcho could not be read.'
}

async function load<T>(
  rest: Rest,
  path: string,
  parse: (data: unknown) => T,
): Promise<BackendResponse<T>> {
  try {
    return { data: parse(await rest(path)) }
  } catch (error) {
    return { error: errorMessage(error) }
  }
}

/**
 * The data a response holds, if it holds any.
 * @param response - A finished request, or undefined while it runs.
 * @returns Its data, or undefined while it runs or when it failed.
 */
export function dataOf<T>(response: BackendResponse<T> | undefined): T | undefined {
  return response !== undefined && 'data' in response ? response.data : undefined
}

/**
 * The first failure among some responses.
 * @param responses - Finished requests, or undefined for those still running.
 * @returns The first failed request's message, or undefined when none failed.
 */
export function errorOf(
  ...responses: (BackendResponse<unknown> | undefined)[]
): string | undefined {
  for (const response of responses) {
    if (response !== undefined && 'error' in response) return response.error
  }
  return undefined
}

/**
 * Fetches a path from the plugin's backend and parses it, keeping only the answer for the latest path.
 * @param rest - The Webapp's fetch for the plugin's backend.
 * @param path - The path to fetch, or empty to fetch nothing.
 * @param parse - Checks the response's JSON and reads it, throwing when it is malformed.
 * @returns The parsed response or its error, or undefined while the request runs or with no path.
 */
export function useBackend<T>(
  rest: Rest,
  path: string,
  parse: (data: unknown) => T,
): BackendResponse<T> | undefined {
  const [settled, setSettled] = useState<Settled<T>>()
  useEffect(() => {
    if (!path) return undefined
    const superseded = new AbortController()
    void (async (): Promise<void> => {
      const response = await load(rest, path, parse)
      if (!superseded.signal.aborted) setSettled({ path, response })
    })()
    return () => {
      superseded.abort()
    }
  }, [rest, path, parse])
  return settled?.path === path ? settled.response : undefined
}
