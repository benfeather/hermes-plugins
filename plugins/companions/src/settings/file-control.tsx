import { Button } from '@hermes/plugin-sdk'
import { ErrorMessage, StatusMessage } from '@hermes-plugins/ui'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'

/** Which file the control uploads, and whether there is one to reset. */
export interface FileControlProps {
  /** What the file is, as `avatar`. */
  readonly what: string
  /** The kinds of file the browser offers, as an input's `accept`. */
  readonly accept: string
  /** Whether the companion has a file of its own in place of the default. */
  readonly isOwn: boolean
  /** Uploads a file, or resets to the default with undefined. Rejects with a message for the user. */
  readonly onChange: (file: File | undefined) => Promise<void>
}

/**
 * The buttons that upload one of a companion's files and reset it, with how the last press went.
 * @param props - The file and what changing it does.
 * @returns The control.
 */
export function FileControl({ what, accept, isOwn, onChange }: FileControlProps): ReactNode {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<string>()
  const [error, setError] = useState<string>()
  const change = async (file: File | undefined): Promise<void> => {
    setBusy(file === undefined ? 'Resetting…' : `Uploading ${file.name}…`)
    setError(undefined)
    try {
      await onChange(file)
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : String(error_))
    }
    setBusy(undefined)
  }
  const isBusy = busy !== undefined
  return (
    <>
      <div className="companions-file-control">
        <input
          ref={input}
          type="file"
          aria-label={`Upload ${what}`}
          accept={accept}
          hidden
          onChange={({ currentTarget }) => {
            const [file] = currentTarget.files ?? []
            // The browser reports only a change, so a second try of one file needs it cleared
            currentTarget.value = ''
            if (file !== undefined) void change(file)
          }}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={isBusy}
          onClick={() => {
            input.current?.click()
          }}
        >
          {`Upload ${what}`}
        </Button>
        {isOwn && (
          <Button
            variant="ghost"
            size="sm"
            disabled={isBusy}
            onClick={() => {
              void change(undefined)
            }}
          >
            {`Reset ${what}`}
          </Button>
        )}
      </div>
      {isBusy && <StatusMessage>{busy}</StatusMessage>}
      {error !== undefined && <ErrorMessage>{error}</ErrorMessage>}
    </>
  )
}
