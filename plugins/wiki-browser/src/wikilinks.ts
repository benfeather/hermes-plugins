/** The scheme a rewritten wikilink's href starts with, ahead of its encoded target. */
export const wikiPrefix = '#wiki:'

const wikilink = /\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]/gu

function linkify(text: string): string {
  return text.replaceAll(
    wikilink,
    (_, target: string, alias: string | undefined) =>
      `[${alias ?? target}](${wikiPrefix}${encodeURIComponent(target.trim())})`,
  )
}

function linkifyParagraph(text: string): string {
  const opener = /`+/gu
  let output = ''
  let start = 0
  for (let open = opener.exec(text); open; open = opener.exec(text)) {
    const closer = new RegExp(`(?<!\`)\`{${open[0].length}}(?!\`)`, 'gu')
    closer.lastIndex = opener.lastIndex
    if (!closer.test(text)) continue
    output += linkify(text.slice(start, open.index)) + text.slice(open.index, closer.lastIndex)
    start = closer.lastIndex
    opener.lastIndex = closer.lastIndex
  }
  return output + linkify(text.slice(start))
}

function closesFence(line: string, marker: string | undefined, fence: string): boolean {
  return (
    marker !== undefined &&
    marker[0] === fence[0] &&
    marker.length >= fence.length &&
    line.trim() === marker
  )
}

/**
 * Rewrites `[[wikilinks]]` to Markdown links, leaving fenced code and code spans as written.
 * @param markdown - A note's Markdown.
 * @returns The Markdown, each wikilink a link whose href starts with `wikiPrefix`.
 */
export function rewriteWikilinks(markdown: string): string {
  const output: string[] = []
  let prose: string[] = []
  let fence: string | undefined
  const flush = (): void => {
    if (prose.length === 0) return
    output.push(
      prose
        .join('\n')
        .split(/(\n[ \t]*\n)/u)
        .map((paragraph) => linkifyParagraph(paragraph))
        .join(''),
    )
    prose = []
  }
  for (const line of markdown.split('\n')) {
    const marker = /^ {0,3}(`{3,}|~{3,})/u.exec(line)?.[1]
    if (fence !== undefined) {
      output.push(line)
      if (closesFence(line, marker, fence)) fence = undefined
    } else if (marker === undefined) {
      prose.push(line)
    } else {
      flush()
      output.push(line)
      fence = marker
    }
  }
  flush()
  return output.join('\n')
}

/**
 * Removes a note's leading YAML frontmatter, which the page does not show.
 * @param markdown - A note's Markdown.
 * @returns The Markdown after its frontmatter.
 */
export function stripFrontmatter(markdown: string): string {
  return markdown.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/u, '')
}
