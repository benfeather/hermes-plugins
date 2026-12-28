// The Webapp supplies its plugin SDK at runtime and npm has no package for it, so this declares the
// part of it the plugins use. The root tsconfig loads it through `types`, as `@hermes-plugins/ui/sdk`.
declare module '@hermes/plugin-sdk' {
  import type {
    ButtonHTMLAttributes,
    ComponentType,
    HTMLAttributes,
    InputHTMLAttributes,
    ReactNode,
  } from 'react'

  /** The area whose entries the Webapp mounts as pages, each at its `data.path`. */
  export const ROUTES_AREA: string
  /** The area whose entries the Webapp lists in its sidebar. */
  export const SIDEBAR_NAV_AREA: string

  /** The Webapp's picker (a Radix select): its trigger, the chosen value and the list of items. */
  export const Select: ComponentType<{
    readonly value: string
    readonly onValueChange: (value: string) => void
    readonly disabled?: boolean
    readonly children?: ReactNode
  }>
  export const SelectTrigger: ComponentType<ButtonHTMLAttributes<HTMLButtonElement>>
  export const SelectValue: ComponentType<{ readonly placeholder?: ReactNode }>
  export const SelectContent: ComponentType<{ readonly children?: ReactNode }>
  export const SelectItem: ComponentType<{ readonly value: string; readonly children?: ReactNode }>

  /** The Webapp's button. */
  export const Button: ComponentType<
    ButtonHTMLAttributes<HTMLButtonElement> & {
      readonly variant?: 'default' | 'outline' | 'secondary' | 'chip' | 'ghost' | 'link' | 'text'
      readonly size?: 'default' | 'xs' | 'sm' | 'lg'
    }
  >
  /** The Webapp's dialog (a Radix dialog). One that is not modal leaves the page behind it in use. */
  export const Dialog: ComponentType<{
    readonly open: boolean
    readonly modal?: boolean
    readonly children?: ReactNode
  }>
  /** The dialog's box, laid out over the whole window. Its autofocus events come before the focus moves. */
  export const DialogContent: ComponentType<{
    readonly className?: string
    readonly showCloseButton?: boolean
    readonly onOpenAutoFocus?: (event: Event) => void
    readonly onCloseAutoFocus?: (event: Event) => void
    readonly children?: ReactNode
  }>
  export const DialogHeader: ComponentType<HTMLAttributes<HTMLDivElement>>
  /** The dialog's accessible name. */
  export const DialogTitle: ComponentType<HTMLAttributes<HTMLHeadingElement>>
  /** The dialog's accessible description. */
  export const DialogDescription: ComponentType<HTMLAttributes<HTMLParagraphElement>>
  export const DialogFooter: ComponentType<HTMLAttributes<HTMLDivElement>>

  /** The Webapp's text field. */
  export const Input: ComponentType<InputHTMLAttributes<HTMLInputElement>>
  /** The Webapp's loading placeholder block. */
  export const Skeleton: ComponentType<HTMLAttributes<HTMLDivElement>>
  /** The Webapp's icon glyph, by codicon name. */
  export const Codicon: ComponentType<HTMLAttributes<HTMLElement> & { readonly name: string }>

  /** The props of the Webapp's Markdown renderer. */
  export interface StreamdownProps {
    readonly mode: 'static' | 'streaming'
    readonly controls: boolean
    readonly parseIncompleteMarkdown: boolean
    readonly skipHtml: boolean
    readonly rehypePlugins: readonly unknown[]
    readonly components: {
      readonly a?: ComponentType<{ readonly href?: string; readonly children?: ReactNode }>
      readonly img?: ComponentType<{ readonly alt?: string }>
    }
    readonly children: string
  }

  /** The Webapp's Markdown renderer. */
  export const Streamdown: ComponentType<StreamdownProps>

  /** The Webapp's empty placeholder. */
  export const EmptyState: ComponentType<{
    readonly title?: ReactNode
    readonly description?: ReactNode
  }>

  /** The Webapp's push-to-talk recorder, as a plugin's own text field drives it. */
  export interface SurfaceDictation {
    readonly status: 'idle' | 'recording' | 'transcribing'
    /** Opens the microphone, or stops a recording and hands its words to `onTranscript`. */
    readonly dictate: () => void
    /** Stops the recording and hands its words to `onTranscriptAndSend`. */
    readonly stopAndSend: () => void
  }
  /**
   * The Webapp's own recorder and Hermes' STT. A failure shows as the Webapp's toast, and here only as
   * a return to `idle` with no transcript. Unmounting drops the recording.
   * @returns The recorder, idle until `dictate`.
   */
  export function useSurfaceDictation(options: {
    readonly focusInput: () => void
    /** Hears a recording that ended by itself, at the configured limit or with its device. */
    readonly onTranscript: (text: string) => void
    /** Hears a recording that `stopAndSend` ended, with an empty text when it held no words. */
    readonly onTranscriptAndSend: (text: string) => void
    /** Whose STT settings transcribe it. A null connection is the one the Webapp is on. */
    readonly owner: { readonly connectionId: string | null; readonly profile: string | null }
  }): SurfaceDictation

  /** The app-wide helpers a plugin may call. */
  export const host: {
    readonly state: {
      /** The state of the Webapp's socket to the gateway: `idle`, `connecting`, `open`, `closed` or `error`. */
      readonly gateway: {
        readonly get: () => string
        /** Hears each later change, until the disposer it returns runs. */
        readonly listen: (listener: (state: string) => void) => () => void
      }
    }
    /** Opens a path of the Webapp's hash router, as `/memory?tab=sessions`. */
    readonly navigate: (path: string) => void
    /** Calls a gateway JSON-RPC method. It rejects with the gateway's `code` on the error. */
    readonly request: (method: string, params?: Record<string, unknown>) => Promise<unknown>
    /** Hears the gateway's events of a type, or all of them for `*`, until the disposer it returns runs. */
    readonly onEvent: (type: string, listener: (event: GatewayEvent) => void) => () => void
    readonly profiles: {
      /** Lists the user's Hermes profiles: resolves to `GET /api/profiles`'s parsed JSON. */
      readonly list: () => Promise<unknown>
    }
  }

  /** One event of the gateway's stream, such as a piece of a reply. */
  export interface GatewayEvent {
    readonly type: string
    /** The live ID of the session it belongs to, which may differ from its stored ID. */
    readonly session_id?: string
    readonly payload?: Readonly<Record<string, unknown>>
  }

  /** An entry a plugin adds to one of the Webapp's areas. */
  export interface PluginEntry {
    readonly id: string
    readonly area: string
    readonly data: Readonly<Record<string, string>>
    readonly render?: () => ReactNode
  }

  /** What the Webapp hands a plugin as it registers. */
  export interface PluginContext {
    /** Adds a custom page to Settings → Plugins. */
    readonly registerSettingsPage?: (page: {
      readonly id: string
      readonly title: string
      readonly icon?: string
      readonly render: () => ReactNode
    }) => () => void
    /** Fetches a path under the plugin's own backend, resolving to its parsed JSON. */
    readonly rest: (
      path: string,
      options?: {
        readonly method?: string
        readonly body?: unknown
        /** One file, sent as the field `file` of a multipart form in place of `body`. */
        readonly upload?: { readonly filename: string; readonly bytes: ArrayBuffer }
        /** How long to wait for the answer: 30 seconds unless set. */
        readonly timeoutMs?: number
      },
    ) => Promise<unknown>
    readonly onDispose: (dispose: () => void) => void
    readonly registerMany: (entries: readonly PluginEntry[]) => void
  }

  /** A desktop plugin, as its module's default export. */
  export interface DesktopPlugin {
    readonly id: string
    readonly name: string
    readonly defaultEnabled: boolean
    readonly register: (ctx: PluginContext) => void
  }
}
