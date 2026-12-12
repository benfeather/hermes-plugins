/** A conclusion a fake run names, with Honcho's status for it. */
export interface FakeDreamConclusion {
  readonly id: string
  /** Its content, or undefined when it is unavailable. */
  readonly content?: string
  readonly level?: string
  readonly status?: 'current' | 'removed' | 'unavailable'
  readonly removedInRun?: string
}

/** One dream run of the fake backend, with what it created and removed. */
export interface FakeDream {
  readonly id: string
  readonly type: string
  readonly observer: string
  readonly observed: string
  readonly startedAt: string
  readonly status?: string
  readonly created?: readonly {
    readonly conclusion: FakeDreamConclusion
    readonly premises: readonly FakeDreamConclusion[]
  }[]
  readonly removed?: readonly {
    readonly id: string
    readonly content: string
    readonly replacedBy?: string
  }[]
}

const unset = (value: string | undefined): boolean => value === undefined || value === ''
const time = (instant: string | undefined): number => Date.parse(instant ?? '')

function row(dream: FakeDream): Record<string, unknown> {
  return {
    id: dream.id,
    type: dream.type,
    observer: dream.observer,
    observed: dream.observed,
    status: dream.status ?? 'completed',
    startedAt: dream.startedAt,
    created: dream.created?.length ?? 0,
    removed: dream.removed?.length ?? 0,
  }
}

// Whether a conclusion the run created or removed holds `text`, ignoring case, as the backend searches
function holds(dream: FakeDream, text: string): boolean {
  const contents = [
    ...(dream.created ?? []).map(({ conclusion }) => conclusion.content),
    ...(dream.removed ?? []).map(({ content }) => content),
  ]
  return contents.some((content) => (content ?? '').toLowerCase().includes(text.toLowerCase()))
}

/**
 * The runs `/dreams` lists for a query, before paging: the peer's in its direction, filtered.
 * @param dreams - The workspace's runs, newest first.
 * @param query - The request's query.
 * @returns The runs it lists, as rows.
 */
export function dreamsOf(dreams: readonly FakeDream[], query: URLSearchParams): unknown[] {
  const { peer, direction, type, from, before, q } = Object.fromEntries(query)
  return dreams
    .filter(
      (dream) =>
        (direction === 'made' ? dream.observer : dream.observed) === peer &&
        (unset(type) || dream.type === type) &&
        (unset(from) || time(dream.startedAt) >= time(from)) &&
        (unset(before) || time(dream.startedAt) < time(before)) &&
        (unset(q) || holds(dream, q ?? '')),
    )
    .map((dream) => row(dream))
}

function ref(conclusion: FakeDreamConclusion): Record<string, unknown> {
  return {
    id: conclusion.id,
    content: conclusion.content ?? null,
    level: conclusion.level ?? null,
    status: conclusion.status ?? (conclusion.content === undefined ? 'unavailable' : 'current'),
    removedInRun: conclusion.removedInRun ?? null,
  }
}

/**
 * `/dream`'s answer for a run.
 * @param dreams - The workspace's runs.
 * @param id - The run's ID.
 * @returns The run, what it created and what it removed.
 * @throws {Error} When the workspace has no such run, as the backend's 404.
 */
export function dreamOf(dreams: readonly FakeDream[], id: string): unknown {
  const dream = dreams.find((found) => found.id === id)
  if (dream === undefined) throw new Error('404: {"detail": "Honcho has no such dream run."}')
  return {
    dream: { ...row(dream), trigger: 'manual', finishedAt: null },
    created: (dream.created ?? []).map(({ conclusion, premises }) => ({
      conclusion: ref(conclusion),
      premises: premises.map((premise) => ref(premise)),
    })),
    removed: (dream.removed ?? []).map(({ id: removed, content, replacedBy }) => ({
      id: removed,
      content,
      level: 'explicit',
      replacedBy: replacedBy ?? null,
    })),
  }
}
