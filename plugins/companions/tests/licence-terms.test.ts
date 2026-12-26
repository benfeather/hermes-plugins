import { expect, it } from 'vitest'

import { licenceTerms } from '../src/settings/licence-terms.ts'

const valueOf = (licence: Readonly<Record<string, string | boolean>>, label: string): unknown =>
  licenceTerms(licence).find((term) => term.label === label)?.value

it('puts the flags of both VRM versions in the same words', () => {
  const vrm1 = { avatarPermission: 'onlyAuthor', commercialUsage: 'corporation' }
  const vrm0 = { allowedUserName: 'OnlyAuthor', commercialUssageName: 'Disallow' }
  expect(valueOf(vrm1, 'Who may use it')).toBe(valueOf(vrm0, 'Who may use it'))
  expect(valueOf(vrm1, 'Commercial use')).not.toBe(valueOf(vrm0, 'Commercial use'))
})

it('tells a forbidden use from an allowed one, and leaves out what the file does not state', () => {
  expect(valueOf({ allowRedistribution: false }, 'Redistribution')).toBe('Not allowed')
  expect(valueOf({ allowRedistribution: true }, 'Redistribution')).toBe('Allowed')
  expect(licenceTerms({ version: '1' })).toStrictEqual([])
})

it('shows a value it does not know as the file states it', () => {
  expect(valueOf({ licenseName: 'CC_BY' }, 'Licence')).toBe('CC_BY')
})
