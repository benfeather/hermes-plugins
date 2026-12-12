import { Streamdown } from '@hermes/plugin-sdk'
import { useMemo } from 'react'
import type { ComponentType, ReactNode } from 'react'

const noRehypePlugins: readonly unknown[] = []
const webLink = /^(?:https?:\/\/|mailto:)/iu
const scheme = /^[a-z][\d+.a-z-]*:/iu
// Browsers drop whitespace and control characters from a URL before reading its scheme
const ignoredInUrl = /[\s\p{Cc}]/gu

/** A link in a Markdown document. */
export interface MarkdownLinkProps {
  readonly href: string
  readonly children?: ReactNode
}

/** A Markdown document and how its relative links render. */
export interface MarkdownProps {
  readonly children: string
  /** Renders a link with no scheme, such as a link to another note; by default, its text alone. */
  readonly localLink?: ComponentType<MarkdownLinkProps>
}

function LinkText({ children }: MarkdownLinkProps): ReactNode {
  return <span>{children}</span>
}

function ImageAlt({ alt }: { readonly alt?: string }): ReactNode {
  return <span>{alt}</span>
}

function linkFor(
  Local: ComponentType<MarkdownLinkProps>,
): ComponentType<Partial<MarkdownLinkProps>> {
  return function Link({ href = '', children }: Partial<MarkdownLinkProps>): ReactNode {
    const bare = href.replaceAll(ignoredInUrl, '')
    if (webLink.test(bare)) {
      return (
        <a href={href} target="_blank" rel="noopener noreferrer" className="ui-markdown-link">
          {children}
        </a>
      )
    }
    if (scheme.test(bare)) return <LinkText href={href}>{children}</LinkText>
    return <Local href={href}>{children}</Local>
  }
}

/**
 * A Markdown document rendered as static text: raw HTML is skipped, images show their alt text, and
 * only `http(s)` and `mailto` links open, in a new tab.
 * @param props - The document, and the renderer for its relative links.
 * @returns The rendered document.
 */
export function Markdown({ children, localLink = LinkText }: MarkdownProps): ReactNode {
  const components = useMemo(() => ({ a: linkFor(localLink), img: ImageAlt }), [localLink])
  return (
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
  )
}
