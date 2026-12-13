import { fetchFeed, readSourceTime, type FeedDefinition, type FeedReading } from '../live/feed.ts'

export const findelUrl = 'https://metapi.ana.lu/api/v1/hvd/observations'

const sensors = {
  temperature: { id: 'st', min: -90, max: 65 },
  humidity: { id: 'su', min: 0, max: 100 },
  windSpeed: { id: 's2ff_rwymd0', min: 0, max: 150 },
  windDirection: { id: 's2dd_rwymd0', min: 0, max: 360 },
  pressure: { id: 'spsl', min: 800, max: 1100 },
} as const

export type FindelObservation = Record<keyof typeof sensors, number | null>

export function parseFindel(payload: unknown): FeedReading<FindelObservation> {
  if (!payload || typeof payload !== 'object' || !('data' in payload) || !Array.isArray(payload.data)) {
    throw new Error('Invalid Findel observation response')
  }

  const rows = new Map<string, number>()
  for (const row of payload.data) {
    if (!row || typeof row.id !== 'string' || !('value' in row)) {
      throw new Error('Invalid Findel observation row')
    }
    if (typeof row.value === 'number' && Number.isFinite(row.value)) rows.set(row.id, row.value)
  }

  function reading(metric: keyof typeof sensors) {
    const { id, min, max } = sensors[metric]
    const value = rows.get(id)
    return value !== undefined && value >= min && value <= max ? value : null
  }

  const data = {
    temperature: reading('temperature'),
    humidity: reading('humidity'),
    windSpeed: reading('windSpeed'),
    windDirection: reading('windDirection'),
    pressure: reading('pressure'),
  }
  const hasReadings = [data.temperature, data.humidity, data.windSpeed, data.pressure]
    .some((value) => value !== null)

  return {
    data: hasReadings ? data : null,
    sourceAt: readSourceTime('timestamp' in payload ? payload.timestamp : null),
  }
}

export const findelFeed: FeedDefinition<FindelObservation> = {
  intervalMs: 120_000,
  staleAfterMs: 5 * 60_000,
  expireAfterMs: 20 * 60_000,
  async load(signal) {
    const response = await fetchFeed(findelUrl, signal)
    return parseFindel(await response.json())
  },
}
