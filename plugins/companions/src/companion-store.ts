import { callBackend, uploadToBackend } from './backend.ts'
import type { Rest } from './backend.ts'
import { createClipStore } from './clip-store.ts'
import type { ClipStore } from './clip-store.ts'

/** What an avatar's file says of its model. */
export interface AvatarDetails {
  /** The model's name, or an empty string when the file gives none. */
  readonly name: string
  readonly authors: readonly string[]
  /** The keys and values of the file's own licence block. */
  readonly licence: Readonly<Record<string, string | boolean>>
}

/** What the user configured for a profile's companion. An undefined file stands for the default. */
export interface CompanionSettings {
  readonly avatar: { readonly path: string; readonly details: AvatarDetails } | undefined
  readonly backdrop: { readonly path: string } | undefined
}

/** A file that a companion has one of. */
export type FileKind = keyof CompanionSettings

/** Each profile's companion settings and clips, as the plugin's backend keeps them. */
export interface CompanionStore extends ClipStore {
  readonly read: (profile: string) => Promise<CompanionSettings>
  /**
   * Makes a file the companion's own, or returns it to the default when there is none. It rejects
   * with a message for the user when the backend refuses the file.
   */
  readonly setFile: (
    profile: string,
    kind: FileKind,
    file: File | undefined,
  ) => Promise<CompanionSettings>
}

type Json = Readonly<Record<string, unknown>>

function malformed(): TypeError {
  return new TypeError('The backend sent a malformed companion.')
}

function recordOf(value: unknown): Json {
  if (typeof value !== 'object' || value === null) throw malformed()
  return { ...value }
}

function textOf(value: unknown): string {
  if (typeof value !== 'string') throw malformed()
  return value
}

function detailsOf(value: unknown): AvatarDetails {
  const { name, authors, licence } = recordOf(value)
  if (!Array.isArray(authors)) throw malformed()
  const terms = Object.entries(recordOf(licence)).map(
    ([key, term]) => [key, typeof term === 'boolean' ? term : textOf(term)] as const,
  )
  return {
    name: textOf(name),
    authors: authors.map((author) => textOf(author)),
    licence: Object.fromEntries(terms),
  }
}

function settingsOf(data: unknown): CompanionSettings {
  const { avatar, backdrop } = recordOf(data)
  if (avatar === undefined || backdrop === undefined) throw malformed()
  const own = avatar === null ? undefined : recordOf(avatar)
  return {
    avatar: own && { path: textOf(own['path']), details: detailsOf(own['details']) },
    backdrop: backdrop === null ? undefined : { path: textOf(recordOf(backdrop)['path']) },
  }
}

function pathOf(profile: string): string {
  return `/companions/${encodeURIComponent(profile)}`
}

/**
 * Reaches the companion settings the plugin's backend keeps.
 * @param rest - The plugin's `ctx.rest`.
 * @returns The store.
 */
export function createCompanionStore(rest: Rest): CompanionStore {
  return {
    ...createClipStore(rest),
    read: async (profile) => settingsOf(await callBackend(rest, pathOf(profile))),
    setFile: async (profile, kind, file) => {
      const path = `${pathOf(profile)}/${kind}`
      return settingsOf(
        file === undefined
          ? await callBackend(rest, path, { method: 'DELETE' })
          : await uploadToBackend(rest, path, file),
      )
    },
  }
}
