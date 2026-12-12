import { readFileSync } from 'node:fs'

import { expect, it } from 'vitest'

import { SUMMARY_BATCH } from '../src/session-rows.tsx'

const honcho = readFileSync(
  new URL('../dashboard/honcho_browser/honcho.py', import.meta.url),
  'utf8',
)

it("asks for no more summaries at once than the backend's /summaries accepts", () => {
  const pageSize = /^PAGE_SIZE = (?<size>\d+)$/mu.exec(honcho)?.groups?.['size']
  expect(pageSize, 'honcho.py sets PAGE_SIZE to a number literal').toBeDefined()
  expect(SUMMARY_BATCH).toBeLessThanOrEqual(Number(pageSize))
})
