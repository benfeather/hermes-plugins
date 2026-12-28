import type { AvatarDetails } from '../companion-store.ts'

/** One licence term in the reader's words. */
export interface LicenceTerm {
  readonly label: string
  readonly value: string
}

// The keys of a VRM file's `meta` block, those of 1.0 and then those of 0.x, spelt as VRM spells them
const LABELS: ReadonlyMap<string, string> = new Map([
  ['avatarPermission', 'Who may use it'],
  ['allowRedistribution', 'Redistribution'],
  ['commercialUsage', 'Commercial use'],
  ['modification', 'Changes to it'],
  ['creditNotation', 'Credit'],
  ['allowExcessivelyViolentUsage', 'Violent use'],
  ['allowExcessivelySexualUsage', 'Sexual use'],
  ['allowPoliticalOrReligiousUsage', 'Political or religious use'],
  ['allowAntisocialOrHateUsage', 'Antisocial or hateful use'],
  ['copyrightInformation', 'Copyright'],
  ['licenseUrl', 'Licence'],
  ['allowedUserName', 'Who may use it'],
  ['licenseName', 'Licence'],
  ['commercialUssageName', 'Commercial use'],
  ['violentUssageName', 'Violent use'],
  ['sexualUssageName', 'Sexual use'],
  ['otherPermissionUrl', 'Other permissions'],
  ['otherLicenseUrl', 'Other licence'],
])

const VALUES: ReadonlyMap<string | boolean, string> = new Map<string | boolean, string>([
  [true, 'Allowed'],
  [false, 'Not allowed'],
  ['Allow', 'Allowed'],
  ['Disallow', 'Not allowed'],
  ['onlyAuthor', 'Only its author'],
  ['OnlyAuthor', 'Only its author'],
  ['onlySeparatelyLicensedPerson', 'Only people with a separate licence'],
  ['ExplicitlyLicensedPerson', 'Only people with a separate licence'],
  ['everyone', 'Everyone'],
  ['personalNonProfit', 'Personal, without profit'],
  ['personalProfit', 'Personal, for profit too'],
  ['corporation', 'Companies too'],
  ['prohibited', 'Not allowed'],
  ['allowModification', 'Allowed'],
  ['allowModificationRedistribution', 'Allowed, and may be redistributed'],
  ['required', 'Required'],
  ['unnecessary', 'Not required'],
  ['Redistribution_Prohibited', 'Redistribution not allowed'],
])

/**
 * Puts a VRM file's licence flags in the reader's words.
 * @param licence - The keys and values of the file's licence block.
 * @returns A term for each flag the file states, in one order whatever the file's. A value VRM does not
 * define is shown as it is.
 */
export function licenceTerms(licence: AvatarDetails['licence']): readonly LicenceTerm[] {
  return [...LABELS].flatMap(([key, label]) => {
    const value = licence[key]
    return value === undefined ? [] : [{ label, value: VALUES.get(value) ?? String(value) }]
  })
}
