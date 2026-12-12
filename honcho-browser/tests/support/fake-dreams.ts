export interface FakeDreamConclusion {
  readonly id: string
  readonly content?: string
  readonly level?: string
  readonly status?: 'current' | 'removed' | 'unavailable'
  readonly removedInRun?: string
}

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

function holds(dream: FakeDream, text: string): boolean {
  const contents = [
    ...(dream.created ?? []).map(({ conclusion }) => conclusion.content),
    ...(dream.removed ?? []).map(({ content }) => content),
  ]
  return contents.some((content) => (content ?? '').toLowerCase().includes(text.toLowerCase()))
}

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
