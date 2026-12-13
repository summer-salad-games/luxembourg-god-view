import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getFeedView } from '../src/live/feed.ts'
import { parseWarnings, warningsAt, warningsFeed } from '../src/weather/warnings.ts'

const now = Date.parse('2026-01-15T10:00:00Z')
const yellow = {
  type: 6, level: 2, region: 'all',
  datetimeStart: '2026-01-15T10:00:00+01:00', datetimeEnd: '2026-01-15T11:01:00+01:00',
  description: 'Synthetic thunderstorm warning',
}
const orange = {
  ...yellow, type: 3, level: 3, region: 'north',
  datetimeStart: '2026-01-15T10:00:30Z', datetimeEnd: '2026-01-15T10:02:00Z',
  description: 'Synthetic rain warning',
}

test('nationwide list preserves area and timezone-aware validity, without duplicating alerts', () => {
  const parsed = parseWarnings({ vigilances: [yellow, orange, yellow] })
  assert.equal(parsed.sourceAt, null)
  assert.equal(parsed.data.length, 2)
  assert.equal(parsed.data[0].region, 'all')
  assert.equal(parsed.data[0].endsAt, now + 60_000)
  assert.equal(parsed.data[1].region, 'north')
})

test('warnings appear and expire at their validity boundaries without another fetch', () => {
  const { data } = parseWarnings({ vigilances: [yellow, orange] })
  const first = warningsAt(data, now)
  assert.deepEqual(first.data.map((warning) => warning.level), [2])
  assert.equal(first.nextChangeAt, now + 30_000)
  const second = warningsAt(data, now + 30_000)
  assert.deepEqual(second.data.map((warning) => warning.level), [3, 2])
  assert.equal(second.nextChangeAt, now + 60_000)
  assert.deepEqual(warningsAt(data, now + 60_000).data.map((warning) => warning.level), [3])
  assert.deepEqual(warningsAt(data, now + 120_000), { data: null, nextChangeAt: undefined })
})

test('the feed schedules warning boundaries and distinguishes empty, stale and unavailable', () => {
  const state = { snapshot: { ...parseWarnings({ vigilances: [orange] }), fetchedAt: now }, failure: null }
  const before = getFeedView(state, warningsFeed, now)
  assert.equal(before.status, 'empty')
  assert.equal(before.nextChangeAt, now + 30_000)
  assert.equal(getFeedView(state, warningsFeed, now + 30_000).status, 'unknown-time')
  assert.equal(getFeedView({ ...state, failure: 'error' }, warningsFeed, now).status, 'stale')
  assert.equal(getFeedView({ snapshot: null, failure: 'error' }, warningsFeed, now).status, 'unavailable')
  assert.equal(getFeedView(state, warningsFeed, now + warningsFeed.expireAfterMs).status, 'unavailable')
})

test('missing times are explicit and a malformed response never becomes an empty result', () => {
  const uncertain = parseWarnings({ vigilances: [{ ...yellow, datetimeStart: null, datetimeEnd: null }] })
  assert.equal(uncertain.data[0].startsAt, null)
  assert.equal(uncertain.data[0].endsAt, null)
  assert.deepEqual(parseWarnings({ vigilances: [] }), { data: null, sourceAt: null })
  assert.throws(() => parseWarnings({}), /Invalid MeteoLux warning response/)
  assert.throws(() => parseWarnings({ vigilances: [{ ...yellow, region: 'other' }] }), /Invalid MeteoLux warning details/)
  assert.throws(() => parseWarnings({ vigilances: [{ ...yellow, datetimeEnd: '2026-01-15T08:55:00Z' }] }), /Invalid warning validity period/)
})
