/**
 * A backend path's query string, leaving out each parameter that is undefined or empty.
 * @param params - The parameters by name.
 * @returns The query string, without its `?`.
 */
export function query(params: Readonly<Record<string, string | undefined>>): string {
  const set = Object.entries(params).flatMap(([name, value]) =>
    value === undefined || value === '' ? [] : [[name, value]],
  )
  return new URLSearchParams(set).toString()
}

// The instant a local `YYYY-MM-DD` day starts, `offset` days on, so a date range covers the days
// the rows show, in the user's time zone
function dayStart(day: string | undefined, offset = 0): string | undefined {
  if (day === undefined) return undefined
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number)
  return new Date(year, month - 1, date + offset).toISOString()
}

/**
 * A range of the user's days as the backend takes it: the instant the first starts, and the
 * instant after the last ends.
 * @param from - The first day, as `YYYY-MM-DD`, or undefined for no start.
 * @param to - The last day, or undefined for no end.
 * @returns The range's `from` and `before` parameters.
 */
export function dayRange(
  from: string | undefined,
  to: string | undefined,
): { readonly from: string | undefined; readonly before: string | undefined } {
  return { from: dayStart(from), before: dayStart(to, 1) }
}

/**
 * A search's parameters: the text, and the refresh epoch the backend keeps its index for, so it
 * gathers what it searches afresh after each refresh, and only then.
 * @param q - The search text, which is no search when blank.
 * @param epoch - The store's refresh epoch.
 * @returns The `q` and `epoch` parameters, or none for no search.
 */
export function searchParams(
  q: string | undefined,
  epoch: string,
): { readonly q?: string; readonly epoch?: string } {
  return q === undefined || q.trim() === '' ? {} : { q, epoch }
}
