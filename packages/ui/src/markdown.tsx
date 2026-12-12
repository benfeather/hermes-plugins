import { Streamdown } from '@hermes/plugin-sdk'
import type { ReactNode } from 'react'

const noRehypePlugins: readonly unknown[] = []
const components = {}

/** A Markdown document rendered as static text. */
export interface MarkdownProps {
  readonly children: string
}

/**
 * A Markdown document, rendered as static text.
 * @param props - The document.
 * @returns The rendered document.
 */
export function Markdown({ children }: MarkdownProps): ReactNode {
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
