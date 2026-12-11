import { useEffect, useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'
import { Input, ROUTES_AREA, SIDEBAR_NAV_AREA, Streamdown } from '@hermes/plugin-sdk'

const wikiPrefix = '#wiki:'
const wikilink = /\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]/g
const noRehypePlugins = []

/** The page's own stylesheet: the Webapp's compiled CSS holds only the utility classes its own source uses. Rows and links follow the Webapp's list rows and chat links, preferring the redesigned shell's tokens. */
export const wikiStyles = `
.wiki-browser{container-type:inline-size;display:flex;flex-direction:column;height:100%;min-height:0;font-size:.875rem;line-height:1.25rem}
.wiki-browser-header{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.5rem 1rem;border-bottom:1px solid var(--ui-stroke-secondary)}
.wiki-browser-title{margin:0;font-size:1rem;line-height:1.5rem;font-weight:600}
.wiki-browser-status{margin:0;padding:1rem}
.wiki-browser-body{display:grid;flex:1;min-height:0;grid-template-rows:auto minmax(0,1fr)}
.wiki-browser-files{display:flex;flex-direction:column;gap:.5rem;max-height:16rem;overflow:auto;padding:.75rem;border-bottom:1px solid var(--ui-stroke-secondary)}
.wiki-browser-list{margin:0;padding:0;list-style:none}
.wiki-browser-row{display:block;width:100%;padding:.375rem .5rem;border:0;border-radius:.25rem;background:none;color:var(--ui-text-secondary);font:inherit;text-align:left;overflow-wrap:anywhere;cursor:pointer}
.wiki-browser-row:hover{background:var(--portal-surface-row-hover,var(--ui-row-hover-background));color:var(--ui-text-primary)}
.wiki-browser-row[aria-current=true]{background:var(--portal-surface-selected,var(--ui-row-active-background));color:var(--ui-text-primary);font-weight:500}
.wiki-browser-control{flex-shrink:0;padding:.25rem .5rem;border:1px solid var(--ui-stroke-secondary);border-radius:.25rem;background:none;color:inherit;font:inherit;cursor:pointer}
.wiki-browser-control:hover{background:var(--ui-control-hover-background)}
.wiki-browser-muted{margin:0;color:var(--ui-text-tertiary)}
.wiki-browser-note{min-width:0;overflow:auto;padding:.75rem 1rem}
.wiki-browser-note-body{max-width:48rem;margin-inline:auto}
.wiki-browser-note-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.5rem;margin-bottom:1rem;padding-bottom:.75rem;border-bottom:1px solid var(--ui-stroke-secondary)}
.wiki-browser-path{color:var(--ui-text-tertiary);word-break:break-all}
.wiki-browser-link{appearance:none;display:inline;padding:0;border:0;background:none;color:var(--portal-text-brand,var(--dt-primary));font:inherit;text-align:left;text-decoration:underline 1px color-mix(in srgb,currentColor 45%,transparent);text-underline-offset:.2em;overflow-wrap:anywhere;box-decoration-break:clone;cursor:pointer}
.wiki-browser-link:hover{color:color-mix(in srgb,var(--portal-text-brand,var(--dt-primary)) 65%,var(--ui-base));text-decoration-color:currentColor;text-decoration-thickness:2px}
@container (min-width:48rem){
.wiki-browser-body{grid-template-columns:minmax(12rem,24%) minmax(0,1fr);grid-template-rows:minmax(0,1fr)}
.wiki-browser-files{max-height:none;border-bottom:0;border-right:1px solid var(--ui-stroke-secondary)}
.wiki-browser-note{padding-inline:2rem}
}
`

function linkify(text) {
  return text.replace(wikilink, (_, target, alias) => (
    `[${alias ?? target}](${wikiPrefix}${encodeURIComponent(target.trim())})`
  ))
}

function linkifyParagraph(text) {
  const opener = /`+/g
  let output = ''
  let start = 0
  for (let open = opener.exec(text); open; open = opener.exec(text)) {
    const closer = new RegExp(`(?<!\`)\`{${open[0].length}}(?!\`)`, 'g')
    closer.lastIndex = opener.lastIndex
    if (!closer.exec(text)) continue
    output += linkify(text.slice(start, open.index)) + text.slice(open.index, closer.lastIndex)
    start = opener.lastIndex = closer.lastIndex
  }
  return output + linkify(text.slice(start))
}

/** Rewrite `[[wikilinks]]` to Markdown links, leaving fenced code and code spans as written. */
export function rewriteWikilinks(markdown) {
  const output = []
  let prose = []
  let fence = null
  const flush = () => {
    output.push(prose.join('\n').split(/(\n[ \t]*\n)/).map(linkifyParagraph).join(''))
    prose = []
  }
  for (const line of markdown.split('\n')) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1]
    if (fence) {
      output.push(line)
      if (marker?.[0] === fence[0] && marker.length >= fence.length && line.trim() === marker) fence = null
    } else if (marker) {
      if (prose.length) flush()
      output.push(line)
      fence = marker
    } else {
      prose.push(line)
    }
  }
  if (prose.length) flush()
  return output.join('\n')
}

function normalizePath(path) {
  const parts = []
  for (const part of path.split('/')) {
    if (part === '..') {
      if (parts.length === 0) return null
      parts.pop()
    } else if (part && part !== '.') {
      parts.push(part)
    }
  }
  return parts.join('/')
}

/** Resolve a wiki or Markdown link to an existing vault file. */
export function resolveNote(href, current, files) {
  const wikiLink = href.startsWith(wikiPrefix)
  const source = wikiLink ? href.slice(wikiPrefix.length) : href.split(/[?#]/, 1)[0]
  let target
  try {
    target = decodeURIComponent(source)
  } catch {
    return null
  }
  if (wikiLink) target = target.split('#', 1)[0]
  if (!target) return null

  const name = target + (/\.md$/i.test(target) ? '' : '.md')
  const directory = current.slice(0, current.lastIndexOf('/') + 1)
  const candidates = target.startsWith('/') ? [normalizePath(name)] : [normalizePath(directory + name), normalizePath(name)]
  const found = candidates.find(candidate => files.includes(candidate))
  if (found) return found
  if (!wikiLink || target.includes('/')) return null
  const matches = files.filter(file => file.split('/').at(-1).toLowerCase() === name.toLowerCase())
  return matches.length === 1 ? matches[0] : null
}

export function stripFrontmatter(markdown) {
  return markdown.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '')
}

function WikiMarkdown({ markdown, current, files, openNote }) {
  return jsx(Streamdown, {
    mode: 'static',
    controls: false,
    parseIncompleteMarkdown: false,
    skipHtml: true,
    rehypePlugins: noRehypePlugins,
    components: {
      a: ({ href = '', children }) => {
        if (/^(https?:\/\/|mailto:)/i.test(href)) {
          return jsx('a', { href, target: '_blank', rel: 'noopener noreferrer', className: 'wiki-browser-link', children })
        }
        const note = resolveNote(href, current, files)
        if (!note) return jsx('span', { children })
        return jsx('button', {
          type: 'button',
          className: 'wiki-browser-link',
          onClick: () => openNote(note),
          children,
        })
      },
      img: ({ alt }) => jsx('span', { children: alt }),
    },
    children: rewriteWikilinks(stripFrontmatter(markdown)),
  })
}

function useWikiRequest(rest, path, refresh) {
  const [state, setState] = useState(null)
  useEffect(() => {
    if (!path) return
    let current = true
    rest(path).then(
      data => current && setState({ path, refresh, data }),
      error => current && setState({ path, refresh, error: error.message || 'The wiki could not be loaded.' }),
    )
    return () => {
      current = false
    }
  }, [rest, path, refresh])
  return state?.path === path && state.refresh === refresh ? state : null
}

function downloadMarkdown(path, markdown) {
  const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = path.split('/').at(-1)
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function FileBrowser({ files, selected, select, folder, setFolder }) {
  const [query, setQuery] = useState('')
  const search = query.trim().toLowerCase()
  const entries = new Map()
  for (const path of files) {
    if (search) {
      if (path.toLowerCase().includes(search)) entries.set(path, false)
    } else if (path.startsWith(folder)) {
      const child = path.slice(folder.length).split('/', 1)[0]
      const directory = path !== folder + child
      entries.set(folder + child + (directory ? '/' : ''), directory)
    }
  }
  const rows = [...entries].sort(([a, aFolder], [b, bFolder]) => (
    Number(bFolder) - Number(aFolder) || a.localeCompare(b)
  ))
  const parent = folder.slice(0, -1).split('/').slice(0, -1).join('/')
  return jsxs('nav', {
    'aria-label': 'Wiki files',
    className: 'wiki-browser-files',
    children: [
      jsx(Input, {
        type: 'search',
        'aria-label': 'Find a wiki file',
        placeholder: 'Find a file…',
        value: query,
        onChange: event => setQuery(event.target.value),
      }),
      !search && folder && jsx('button', {
        type: 'button',
        className: 'wiki-browser-row',
        onClick: () => setFolder(parent ? parent + '/' : ''),
        children: '↑ Parent folder',
      }),
      rows.length === 0 && jsx('p', { className: 'wiki-browser-muted', children: 'No files found.' }),
      jsx('ul', {
        className: 'wiki-browser-list',
        children: rows.map(([path, directory]) => jsx('li', {
          children: jsx('button', {
            type: 'button',
            'aria-current': path === selected ? 'true' : undefined,
            className: 'wiki-browser-row',
            onClick: () => directory ? setFolder(path) : select(path),
            children: search ? path : path.slice(folder.length),
          }),
        }, path)),
      }),
    ],
  })
}

function NoteView({ note, selected, files, openNote }) {
  return jsxs('article', {
    'aria-label': 'Wiki note',
    className: 'wiki-browser-note',
    children: [
      selected && !note?.data && jsx('p', { role: note?.error ? 'alert' : 'status', children: note?.error ?? 'Loading note…' }),
      !selected && jsx('p', { children: 'There are no committed Markdown files in this vault yet.' }),
      note?.data && jsxs('div', {
        className: 'wiki-browser-note-body',
        children: [
          jsxs('div', {
            className: 'wiki-browser-note-bar',
            children: [
              jsx('span', { className: 'wiki-browser-path', children: selected }),
              jsx('button', {
                type: 'button',
                className: 'wiki-browser-control',
                onClick: () => downloadMarkdown(selected, note.data.markdown),
                children: 'Download Markdown',
              }),
            ],
          }),
          jsx(WikiMarkdown, { markdown: note.data.markdown, current: selected, files, openNote }),
        ],
      }),
    ],
  })
}

function WikiPage({ rest }) {
  const [selection, setSelection] = useState(null)
  const [folder, setFolder] = useState('')
  const [refresh, setRefresh] = useState(0)
  const listing = useWikiRequest(rest, '/files', refresh)
  const files = listing?.data?.files ?? []
  const selected = files.includes(selection) ? selection : files.find(path => path === 'index.md') ?? files[0]
  const note = useWikiRequest(rest, selected ? '/file?' + new URLSearchParams({ path: selected }) : '', refresh)
  function openNote(path) {
    setSelection(path)
    setFolder(path.slice(0, path.lastIndexOf('/') + 1))
  }
  return jsxs('section', {
    className: 'wiki-browser',
    children: [
      jsxs('header', {
        className: 'wiki-browser-header',
        children: [
          jsx('h1', { className: 'wiki-browser-title', children: 'Wiki' }),
          jsx('button', {
            type: 'button',
            className: 'wiki-browser-control',
            onClick: () => setRefresh(value => value + 1),
            children: 'Refresh',
          }),
        ],
      }),
      !listing?.data && jsx('p', {
        role: listing?.error ? 'alert' : 'status',
        className: 'wiki-browser-status',
        children: listing?.error ?? 'Loading wiki…',
      }),
      listing?.data && jsxs('div', {
        className: 'wiki-browser-body',
        children: [
          jsx(FileBrowser, { files, selected, select: openNote, folder, setFolder }),
          jsx(NoteView, { note, selected, files, openNote }, selected),
        ],
      }),
    ],
  })
}

/** The read-only wiki page and its sidebar entry, reading the package's backend through `ctx.rest`. */
export default {
  id: 'wiki-browser',
  name: 'Wiki',
  defaultEnabled: true,
  register(ctx) {
    const style = document.createElement('style')
    style.textContent = wikiStyles
    document.head.append(style)
    ctx.onDispose(() => style.remove())
    const path = '/wiki'
    ctx.registerMany([
      { id: 'page', area: ROUTES_AREA, data: { path }, render: () => jsx(WikiPage, { rest: ctx.rest }) },
      { id: 'nav', area: SIDEBAR_NAV_AREA, data: { path, label: 'Wiki', codicon: 'book' } },
    ])
  },
}
