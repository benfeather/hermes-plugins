// A stand-in for the Webapp's plugin SDK, which only the Webapp supplies. Its Streamdown renders
// Markdown's links and images through the components the page passes, and the rest as text.
import type { InputHTMLAttributes, ReactNode } from 'react'

import type { StreamdownProps } from '@hermes/plugin-sdk'

export const ROUTES_AREA = 'routes'
export const SIDEBAR_NAV_AREA = 'sidebar-nav'

const inline = /(!?)\[([^\]]*)\]\(([^)]*)\)/gu

export function Streamdown({ components, children }: StreamdownProps): ReactNode {
  const { a: Link = 'a', img: Image = 'img' } = components
  const nodes: ReactNode[] = []
  let start = 0
  for (const match of children.matchAll(inline)) {
    const [whole, bang, text, href] = match
    nodes.push(
      children.slice(start, match.index),
      bang === '!' ? (
        <Image key={match.index} alt={text ?? ''} />
      ) : (
        <Link key={match.index} href={href ?? ''}>
          {text ?? ''}
        </Link>
      ),
    )
    start = match.index + whole.length
  }
  nodes.push(children.slice(start))
  return <div data-testid="markdown">{nodes}</div>
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>): ReactNode {
  return <input {...props} />
}
