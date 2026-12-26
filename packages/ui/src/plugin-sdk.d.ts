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

  /** The app-wide helpers a plugin may call. */
  export const host: {
    /** Opens a path of the Webapp's hash router, as `/memory?tab=sessions`. */
    readonly navigate: (path: string) => void
    /** Calls a gateway JSON-RPC method. */
    readonly request: (
      method: string,
      params?: Record<string, unknown>,
      timeoutMs?: number,
    ) => Promise<unknown>
    /** Hears gateway events of a type, or every one for `*`. */
    readonly onEvent: (type: string, listener: (event: GatewayEvent) => void) => () => void
    readonly state: { readonly profile: { readonly get: () => string } }
  }

  /** One event of the gateway's stream. */
  export interface GatewayEvent {
    readonly type: string
    readonly session_id?: string
    readonly payload?: Readonly<Record<string, unknown>>
  }

  /** The composer's push-to-talk recorder and transcription, for a plugin's own text field. */
  export function useSurfaceDictation(options: {
    readonly focusInput: () => void
    readonly onTranscript: (text: string) => void
    readonly onTranscriptAndSend?: (text: string) => void
    readonly owner: { readonly connectionId: string | null; readonly profile: string | null }
  }): {
    readonly dictate: () => void
    readonly cancel: () => void
    readonly stopAndSend: () => void
    readonly status: string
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
    /** Fetches a path under the plugin's own backend, resolving to its parsed JSON. */
    readonly rest: (
      path: string,
      options?: {
        readonly method?: string
        readonly body?: unknown
        readonly timeoutMs?: number
        readonly upload?: {
          readonly filename: string
          readonly contentType?: string
          readonly bytes: ArrayBuffer
        }
      },
    ) => Promise<unknown>
    /** Opens a WebSocket to the plugin's own backend: JSON frames in, nothing out. */
    readonly socket: (path: string, onMessage: (data: unknown) => void) => () => void
    readonly storage: {
      readonly get: (key: string, fallback: unknown) => unknown
      readonly set: (key: string, value: unknown) => void
    }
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
