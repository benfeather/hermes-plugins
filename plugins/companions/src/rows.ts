import type { Row } from './transcript.ts'

/**
 * Reads an object of the gateway's.
 * @param value - What it sent.
 * @returns The object, or undefined when it is something else.
 */
export function rowOf(value: unknown): Row | undefined {
  return typeof value === 'object' && value !== null ? { ...value } : undefined
}

/**
 * Reads a list of the gateway's objects.
 * @param value - What it sent.
 * @returns The objects in it, none when it is no list.
 */
export function rowsOf(value: unknown): readonly Row[] {
  if (!Array.isArray(value)) return []
  return value.map((item) => rowOf(item)).filter((row) => row !== undefined)
}
