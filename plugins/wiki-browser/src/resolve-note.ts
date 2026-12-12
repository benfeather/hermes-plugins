import { wikiPrefix } from './wikilinks.ts'

function normalizePath(path: string): string | undefined {
  const parts: string[] = []
  for (const part of path.split('/')) {
    if (part === '..') {
      if (parts.length === 0) return undefined
      parts.pop()
    } else if (part && part !== '.') {
      parts.push(part)
    }
  }
  return parts.join('/')
}

function decodeTarget(href: string): string | undefined {
  const wikiLink = href.startsWith(wikiPrefix)
  const source = wikiLink ? href.slice(wikiPrefix.length) : href.replace(/[?#].*$/su, '')
  try {
    const decoded = decodeURIComponent(source)
    const target = wikiLink ? decoded.replace(/#.*$/su, '') : decoded
    return target === '' ? undefined : target
  } catch {
    return undefined
  }
}

function findByName(name: string, files: readonly string[]): string | undefined {
  const lowerName = name.toLowerCase()
  const matches = files.filter((file) => file.split('/').at(-1)?.toLowerCase() === lowerName)
  return matches.length === 1 ? matches[0] : undefined
}

/**
 * Resolves a wiki or Markdown link to one of the vault's notes.
 * @param href - The link's target, as written or as `rewriteWikilinks` made it.
 * @param current - The path of the note the link is in.
 * @param files - The paths of the vault's notes.
 * @returns The path of the note the link opens, or undefined when it opens none.
 */
export function resolveNote(
  href: string,
  current: string,
  files: readonly string[],
): string | undefined {
  const target = decodeTarget(href)
  if (target === undefined) return undefined
  const name = /\.md$/iu.test(target) ? target : `${target}.md`
  const directory = current.slice(0, current.lastIndexOf('/') + 1)
  const candidates = target.startsWith('/')
    ? [normalizePath(name)]
    : [normalizePath(directory + name), normalizePath(name)]
  const found = candidates.find((candidate) => candidate !== undefined && files.includes(candidate))
  if (found !== undefined) return found
  const bareWikilink = href.startsWith(wikiPrefix) && !target.includes('/')
  return bareWikilink ? findByName(name, files) : undefined
}
