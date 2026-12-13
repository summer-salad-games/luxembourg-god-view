import { fetchFeed, readSourceTime, type FeedDefinition, type FeedReading } from '../live/feed.ts'

export const warningsUrl = 'https://metapi.ana.lu/api/v1/metapp/weather?langcode=en&city=456'
export const warningsViewerUrl = 'https://meteolux.public.lu/fr/vigilances/aujourdhui-demain.html'

export type WeatherWarning = {
  id: string
  type: number
  level: 2 | 3 | 4
  region: 'all' | 'north' | 'south'
  startsAt: number | null
  endsAt: number | null
  description: string
}

export function parseWarnings(payload: unknown): FeedReading<WeatherWarning[]> {
  if (!payload || typeof payload !== 'object' || !('vigilances' in payload) || !Array.isArray(payload.vigilances)) {
    throw new Error('Invalid MeteoLux warning response')
  }

  const warnings = new Map<string, WeatherWarning>()
  for (const warning of payload.vigilances) {
    if (!warning || typeof warning !== 'object') throw new Error('Invalid MeteoLux warning')
    const { type, level, region, datetimeStart, datetimeEnd, description } = warning
    if (typeof type !== 'number' || !Number.isInteger(type) || (level !== 2 && level !== 3 && level !== 4) ||
        (region !== 'all' && region !== 'north' && region !== 'south')) {
      throw new Error('Invalid MeteoLux warning details')
    }

    const startsAt = readSourceTime(datetimeStart)
    const endsAt = readSourceTime(datetimeEnd)
    if (startsAt !== null && endsAt !== null && endsAt <= startsAt) throw new Error('Invalid warning validity period')
    const text = typeof description === 'string' ? description.trim() : ''
    const id = JSON.stringify([type, level, region, startsAt, endsAt, text])
    warnings.set(id, { id, type, level, region, startsAt, endsAt, description: text })
  }

  return { data: warnings.size ? [...warnings.values()] : null, sourceAt: null }
}

export function warningsAt(warnings: WeatherWarning[], now: number) {
  const current: WeatherWarning[] = []
  let nextChangeAt = Infinity

  for (const warning of warnings) {
    if (warning.endsAt !== null && warning.endsAt <= now) continue
    if (warning.startsAt !== null && warning.startsAt > now) {
      nextChangeAt = Math.min(nextChangeAt, warning.startsAt)
      continue
    }
    if (warning.endsAt !== null) nextChangeAt = Math.min(nextChangeAt, warning.endsAt)
    current.push(warning)
  }

  current.sort((first, second) => second.level - first.level ||
    (first.endsAt ?? Number.MAX_SAFE_INTEGER) - (second.endsAt ?? Number.MAX_SAFE_INTEGER))
  return {
    data: current.length ? current : null,
    nextChangeAt: Number.isFinite(nextChangeAt) ? nextChangeAt : undefined,
  }
}

export const warningsFeed: FeedDefinition<WeatherWarning[]> = {
  intervalMs: 3 * 60_000,
  staleAfterMs: 10 * 60_000,
  expireAfterMs: 30 * 60_000,
  viewAt: warningsAt,
  async load(signal) {
    // The national warning page uses the full vigilances list from this location response.
    const response = await fetchFeed(warningsUrl, signal)
    return parseWarnings(await response.json())
  },
}
