// The Webapp supplies its plugin SDK at runtime and npm has no package for it, so this declares the
// part of it the plugin uses.
declare module '@hermes/plugin-sdk' {
  import type { ComponentType, InputHTMLAttributes, ReactNode } from 'react'

  /** The area whose entries the Webapp mounts as pages, each at its `data.path`. */
  export const ROUTES_AREA: string
  /** The area whose entries the Webapp lists in its sidebar. */
  export const SIDEBAR_NAV_AREA: string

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
  /** The Webapp's text input. */
  export const Input: ComponentType<InputHTMLAttributes<HTMLInputElement>>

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
    readonly rest: (path: string) => Promise<unknown>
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
