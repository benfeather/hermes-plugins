import { expect, it } from 'vitest'

import { uiStyles } from '@hermes-plugins/ui'
import { foreignVariables, literalThemeValues } from '@hermes-plugins/ui/testing/style-values'

it('reads only the Webapp’s --portal-* and --ui-* variables', () => {
  expect(foreignVariables(uiStyles('.root'))).toEqual([])
})

it('takes every colour and font value from a variable', () => {
  expect(literalThemeValues(uiStyles('.root'))).toEqual([])
})
