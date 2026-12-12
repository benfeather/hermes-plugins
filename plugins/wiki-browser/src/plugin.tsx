import { ROUTES_AREA, SIDEBAR_NAV_AREA } from '@hermes/plugin-sdk'
import type { DesktopPlugin } from '@hermes/plugin-sdk'

import { wikiStyles } from './styles.ts'
import { WikiPage } from './wiki-page.tsx'

const path = '/wiki'

/** The read-only wiki page and its sidebar entry, reading the package's backend through `ctx.rest`. */
const plugin: DesktopPlugin = {
  id: 'wiki-browser',
  name: 'Wiki',
  defaultEnabled: true,
  register(ctx) {
    const style = document.createElement('style')
    style.textContent = wikiStyles
    document.head.append(style)
    ctx.onDispose(() => {
      style.remove()
    })
    ctx.registerMany([
      { id: 'page', area: ROUTES_AREA, data: { path }, render: () => <WikiPage rest={ctx.rest} /> },
      { id: 'nav', area: SIDEBAR_NAV_AREA, data: { path, label: 'Wiki', codicon: 'book' } },
    ])
  },
}

// Hermes loads a desktop plugin from its module's default export
export default plugin
