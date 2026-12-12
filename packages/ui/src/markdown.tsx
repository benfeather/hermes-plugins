import { Streamdown } from '@hermes/plugin-sdk'
import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'

const noRehypePlugins: readonly unknown[] = []
const webLink = /^(?:https?:\/\/|mailto:)/iu
const scheme = /^[a-z][\d+.a-z-]*:/iu
// Browsers drop whitespace and control characters from a URL before reading its scheme
const ignoredInUrl = /[\s\p{Cc}]/gu

/** A Markdown document, and how its links with no scheme open. */
export interface MarkdownProps {
  readonly children: string
  /** What clicking a link with no scheme, such as a link to another note, does; undefined, or no
   * resolver, shows the link's text alone. */
  readonly resolveLink?: ((href: string) => (() => void) | undefined) | undefined
}

type LinkResolver = NonNullable<MarkdownProps['resolveLink']>

const noResolver: LinkResolver = () => undefined
// Held in context rather than in the link component, so Streamdown keeps one component across renders
const ResolverContext = createContext<LinkResolver>(noResolver)

interface LinkProps {
  readonly href?: string
  readonly children?: ReactNode
}

function Link({ href = '', children }: LinkProps): ReactNode {
  const resolve = useContext(ResolverContext)
  const bare = href.replaceAll(ignoredInUrl, '')
  if (webLink.test(bare)) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className="ui-markdown-link">
        {children}
      </a>
    )
  }
  const open = scheme.test(bare) ? undefined : resolve(href)
  if (open === undefined) return <span>{children}</span>
  return (
    <button type="button" className="ui-markdown-link" onClick={open}>
      {children}
    </button>
  )
}

function ImageAlt({ alt }: { readonly alt?: string }): ReactNode {
  return <span>{alt}</span>
}

const components = { a: Link, img: ImageAlt }

/**
 * A Markdown document rendered as static text: raw HTML is skipped, images show their alt text, and
 * only `http(s)` and `mailto` links open, in a new tab.
 * @param props - The document, and what its links with no scheme open.
 * @returns The rendered document.
 */
export function Markdown({ children, resolveLink = noResolver }: MarkdownProps): ReactNode {
  return (
    <ResolverContext.Provider value={resolveLink}>
      <div className="ui-markdown">
        <Streamdown
          mode="static"
          controls={false}
          parseIncompleteMarkdown={false}
          skipHtml
          rehypePlugins={noRehypePlugins}
          components={components}
        >
          {children}
        </Streamdown>
      </div>
    </ResolverContext.Provider>
  )
}
