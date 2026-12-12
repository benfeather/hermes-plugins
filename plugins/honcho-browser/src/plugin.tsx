import { ROUTES_AREA, SIDEBAR_NAV_AREA } from '@hermes/plugin-sdk'
import type { DesktopPlugin } from '@hermes/plugin-sdk'

import { MEMORY_PATH } from './location.ts'
import { MemoryPage } from './memory-page.tsx'
import { memoryStyles } from './styles.ts'

/** The read-only Memory page and its sidebar entry, reading the package's backend through `ctx.rest`. */
const plugin: DesktopPlugin = {
  id: 'honcho-browser',
  name: 'Memory',
  defaultEnabled: true,
  register(ctx) {
    const style = document.createElement('style')
    style.textContent = memoryStyles
    document.head.append(style)
    ctx.onDispose(() => {
      style.remove()
    })
    ctx.registerMany([
      {
        id: 'page',
        area: ROUTES_AREA,
        data: { path: MEMORY_PATH },
        render: () => <MemoryPage rest={ctx.rest} />,
      },
      {
        id: 'nav',
        area: SIDEBAR_NAV_AREA,
        data: { path: MEMORY_PATH, label: 'Memory', codicon: 'database' },
      },
    ])
  },
}

// Hermes loads a desktop plugin from its module's default export
export default plugin
