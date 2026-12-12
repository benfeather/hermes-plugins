import type { ReactNode } from 'react'

/**
 * A column that caps its content at reading width and centres it in the space it is given.
 * @param props - The content.
 * @returns The column.
 */
export function ContentColumn({ children }: { readonly children: ReactNode }): ReactNode {
  return <div className="ui-content-column">{children}</div>
}
