import { useEffect, useRef } from 'react'

/** The focus of a popup that asks the user something. */
export interface PopupFocus {
  /** Puts the focus on the popup's box, off its answers. */
  readonly takeFocus: () => void
  /** What the popup's `DialogContent` is given. */
  readonly autoFocus: {
    readonly onOpenAutoFocus: (event: Event) => void
    readonly onCloseAutoFocus: (event: Event) => void
  }
}

/**
 * Holds the focus on a popup's own box as it opens and as it asks something else, so a key the user was
 * typing answers nothing, and gives it back as the popup closes.
 * @param asked - The ID of what the popup asks.
 * @returns The popup's focus.
 */
export function usePopupFocus(asked: string): PopupFocus {
  const box = useRef<HTMLElement>(null)
  const opener = useRef<Element>(null)
  const shown = useRef(asked)
  useEffect(() => {
    if (shown.current === asked) return
    shown.current = asked
    box.current?.focus()
  }, [asked])
  return {
    takeFocus: () => {
      box.current?.focus()
    },
    autoFocus: {
      onOpenAutoFocus: (event) => {
        event.preventDefault()
        opener.current = document.activeElement
        if (event.currentTarget instanceof HTMLElement) box.current = event.currentTarget
        box.current?.focus()
      },
      onCloseAutoFocus: (event) => {
        event.preventDefault()
        const lost = document.activeElement === document.body
        if (lost && opener.current instanceof HTMLElement) opener.current.focus()
      },
    },
  }
}
