import { ErrorMessage } from '@hermes-plugins/ui'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

import { loadFile } from './backend.ts'

type Loaded = { readonly path: string } & ({ readonly url: string } | { readonly error: string })

// An image element cannot send the session token, so the page fetches the image itself
function useImage(path: string | undefined): Loaded | undefined {
  const [loaded, setLoaded] = useState<Loaded>()
  useEffect(() => {
    let current = true
    let url: string | undefined
    const load = async (from: string): Promise<void> => {
      try {
        const bytes = await loadFile(from)
        if (!current) return
        url = URL.createObjectURL(new Blob([bytes]))
        setLoaded({ path: from, url })
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (current) setLoaded({ path: from, error: message })
      }
    }
    if (path !== undefined) void load(path)
    return () => {
      current = false
      if (url !== undefined) URL.revokeObjectURL(url)
    }
  }, [path])
  return loaded?.path === path ? loaded : undefined
}

/**
 * The image behind the stage, which draws over it.
 * @param props - The image's path under the plugin's backend, or undefined for none.
 * @returns The image once it is loaded, or why it did not load.
 */
export function Backdrop({ path }: { readonly path: string | undefined }): ReactNode {
  const image = useImage(path)
  if (image === undefined) return undefined
  if ('error' in image) {
    return (
      <div className="companions-status">
        <ErrorMessage>{image.error}</ErrorMessage>
      </div>
    )
  }
  return <img className="companions-backdrop" src={image.url} alt="" />
}
