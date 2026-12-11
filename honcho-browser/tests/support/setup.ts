import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
  // The page keeps its last view in storage, which would carry from one test to the next
  if (typeof window !== 'undefined') window.localStorage.clear()
})
