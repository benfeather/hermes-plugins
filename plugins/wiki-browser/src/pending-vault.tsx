import { DetailPlaceholder, RowList } from '@hermes-plugins/ui'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

// Long enough that a prompt answer fills the page without placeholders flashing first
const PLACEHOLDER_DELAY_MS = 200

function useSlow(): boolean {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => {
      setSlow(true)
    }, PLACEHOLDER_DELAY_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [])
  return slow
}

/**
 * The detail column while its note loads: empty, then placeholder lines once the load is slow.
 * @returns The pending note.
 */
export function PendingNote(): ReactNode {
  return useSlow() ? <DetailPlaceholder error={undefined} /> : undefined
}

/**
 * The file column while the vault's listing loads: empty, then placeholder rows once the load is
 * slow.
 * @returns The pending file list.
 */
export function PendingFiles(): ReactNode {
  const list = { items: undefined, loading: true, error: undefined, loadMore: undefined }
  return useSlow() ? (
    <RowList label="Files" list={list} emptyTitle="">
      {undefined}
    </RowList>
  ) : undefined
}
