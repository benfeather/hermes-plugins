function profileName(entry: unknown): string {
  if (typeof entry === 'object' && entry !== null && 'name' in entry) {
    const { name } = entry
    if (typeof name === 'string') return name
  }
  throw new TypeError('Hermes sent a malformed profile.')
}

/**
 * Reads the names of the user's profiles from Hermes' profile list.
 * @param data - The response's parsed JSON.
 * @returns The profiles' names, in Hermes' order.
 * @throws {TypeError} When the response is no list of named profiles.
 */
export function parseProfiles(data: unknown): readonly string[] {
  const list =
    typeof data === 'object' && data !== null && 'profiles' in data ? data.profiles : undefined
  if (!Array.isArray(list)) throw new TypeError('Hermes sent no list of profiles.')
  return list.map((entry) => profileName(entry))
}
