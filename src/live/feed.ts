export type FeedReading<T> = {
  data: T | null
  sourceAt: number | null
}

export type FeedDefinition<T> = {
  load: (signal: AbortSignal) => Promise<FeedReading<T>>
  intervalMs: number
  staleAfterMs: number
  expireAfterMs: number
  viewAt?: (data: T, now: number) => { data: T | null; nextChangeAt?: number }
}

type FeedFailure = 'error' | 'rate-limited'
type FeedSnapshot<T> = FeedReading<T> & { fetchedAt: number }

export type FeedResult<T> =
  | { snapshot: FeedSnapshot<T> }
  | { failure: FeedFailure }

export type FeedState<T> = {
  snapshot: FeedSnapshot<T> | null
  failure: FeedFailure | null
}

type FeedStatus = 'loading' | 'current' | 'empty' | 'unknown-time' | 'stale' | 'unavailable'

export function getFeedView<T>(state: FeedState<T>, feed: FeedDefinition<T>, now: number) {
  const { snapshot, failure } = state
  const sourceAt = snapshot?.sourceAt ?? null
  const fetchedAt = snapshot?.fetchedAt ?? null
  const ageFrom = sourceAt ?? fetchedAt
  const age = ageFrom === null ? 0 : Math.max(0, now - ageFrom)
  const snapshotData = snapshot?.data ?? null
  const itemView = snapshotData === null ? undefined : feed.viewAt?.(snapshotData, now)
  const data = itemView ? itemView.data : snapshotData
  let status: FeedStatus

  if (!snapshot) status = failure ? 'unavailable' : 'loading'
  else if (age >= feed.expireAfterMs) status = 'unavailable'
  else if (failure || age >= feed.staleAfterMs) status = 'stale'
  else if (data === null) status = 'empty'
  else status = sourceAt === null ? 'unknown-time' : 'current'

  let nextChangeAt: number | undefined
  if (ageFrom !== null && status !== 'unavailable') {
    const candidates = [ageFrom + feed.staleAfterMs, ageFrom + feed.expireAfterMs, itemView?.nextChangeAt]
      .filter((time): time is number => time !== undefined && time > now)
    if (candidates.length) nextChangeAt = Math.min(...candidates)
  }

  return {
    status,
    data: status === 'unavailable' ? null : data,
    sourceAt,
    fetchedAt,
    rateLimited: failure === 'rate-limited',
    nextChangeAt,
  }
}

export type FeedView<T> = ReturnType<typeof getFeedView<T>>

export function readSourceTime(value: unknown): number | null {
  if (typeof value !== 'string' || !/T.+(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) return null
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) ? timestamp : null
}

export function readRetryAfter(value: string | null, now: number): number | null {
  const header = value?.trim() ?? ''
  if (/^\d+$/.test(header)) {
    const delay = Number(header) * 1000
    return Number.isFinite(delay) ? delay : null
  }
  if (!/\bGMT$/i.test(header)) return null
  const date = Date.parse(header)
  return Number.isFinite(date) ? Math.max(0, date - now) : null
}

class FeedHttpError extends Error {
  readonly status: number
  readonly retryAfter: string | null

  constructor(status: number, retryAfter: string | null) {
    super(`Feed returned HTTP ${status}`)
    this.status = status
    this.retryAfter = retryAfter
  }
}

export async function fetchFeed(url: string, signal: AbortSignal): Promise<Response> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new FeedHttpError(response.status, response.headers.get('Retry-After'))
  return response
}

const requestTimeoutMs = 15_000
const maxBackoffMs = 30 * 60_000

export function createFeedPoller<T>(feed: FeedDefinition<T>, publish: (result: FeedResult<T>) => void) {
  let active = false
  let nextRequestAt = 0
  let failures = 0
  let pending: { controller: AbortController; cancelled: boolean } | null = null
  let wakeTimer: ReturnType<typeof setTimeout> | undefined

  function schedule() {
    clearTimeout(wakeTimer)
    if (!active || pending) return

    const delay = nextRequestAt - Date.now()
    if (delay <= 0) void refresh()
    else wakeTimer = setTimeout(schedule, Math.min(delay, 2_147_483_647))
  }

  async function refresh() {
    const request = { controller: new AbortController(), cancelled: false }
    pending = request
    const timeout = setTimeout(() => request.controller.abort(), requestTimeoutMs)

    try {
      const reading = await feed.load(request.controller.signal)
      request.controller.signal.throwIfAborted()
      const fetchedAt = Date.now()
      failures = 0
      nextRequestAt = fetchedAt + feed.intervalMs
      publish({ snapshot: { ...reading, fetchedAt } })
    } catch (error) {
      if (request.cancelled) return

      const now = Date.now()
      const rateLimited = error instanceof FeedHttpError && error.status === 429
      const retryAfter = rateLimited ? readRetryAfter(error.retryAfter, now) : null
      failures += 1
      const backoff = Math.min(maxBackoffMs, Math.max(feed.intervalMs, 60_000) * 2 ** (failures - 1))
      nextRequestAt = now + Math.max(feed.intervalMs, retryAfter ?? backoff)
      publish({ failure: rateLimited ? 'rate-limited' : 'error' })
    } finally {
      clearTimeout(timeout)
      pending = null
      schedule()
    }
  }

  return {
    setActive(next: boolean) {
      active = next
      if (!active && pending) {
        pending.cancelled = true
        pending.controller.abort()
      }
      schedule()
    },
  }
}
