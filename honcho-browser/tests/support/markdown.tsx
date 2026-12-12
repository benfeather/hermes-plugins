// The stand-in's Markdown: headings, bullet items and paragraphs, with links and images through the
// page's components. Like the Webapp's renderer, it renders a line of raw HTML unless told to skip it.
import type { ReactNode } from 'react'

import type { StreamdownProps } from '@hermes/plugin-sdk'

const inline = /(!?)\[([^\]]*)\]\(([^)]*)\)/gu
const heading = /^(#{1,6})\s+(.*)$/u
const bullet = /^[-*]\s+(.*)$/u
const rawHtml = /^\s*</u

type Components = StreamdownProps['components']

function Inline({ text, components }: { text: string; components: Components }): ReactNode {
  const { a: Link = 'a', img: Image = 'img' } = components
  const nodes: ReactNode[] = []
  let start = 0
  for (const match of text.matchAll(inline)) {
    const [whole, bang, label = '', href = ''] = match
    nodes.push(
      text.slice(start, match.index),
      bang === '!' ? (
        <Image key={match.index} alt={label} />
      ) : (
        <Link key={match.index} href={href}>
          {label}
        </Link>
      ),
    )
    start = match.index + whole.length
  }
  nodes.push(text.slice(start))
  return nodes
}

function Block({ line, props }: { line: string; props: StreamdownProps }): ReactNode {
  const text = (body: string): ReactNode => <Inline text={body} components={props.components} />
  const title = heading.exec(line)
  if (title !== null) return <div role="heading">{text(title[2] ?? '')}</div>
  const item = bullet.exec(line)
  if (item !== null) return <li>{text(item[1] ?? '')}</li>
  if (rawHtml.test(line)) {
    // oxlint-disable-next-line react/no-danger -- standing in for the renderer's raw HTML, which only skipHtml turns off
    return props.skipHtml ? null : <div dangerouslySetInnerHTML={{ __html: line }} />
  }
  return <p>{text(line)}</p>
}

/**
 * Renders Markdown's blocks one line each.
 * @param props - The renderer's props.
 * @returns The rendered Markdown.
 */
export function Markdown(props: StreamdownProps): ReactNode {
  const lines = props.children.split('\n').filter((line) => line.trim() !== '')
  return (
    <div data-testid="markdown">
      {lines.map((line, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- a static document's lines never reorder
        <Block key={index} line={line} props={props} />
      ))}
    </div>
  )
}
