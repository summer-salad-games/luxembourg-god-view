import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { createFeedPoller, fetchFeed, getFeedView, readRetryAfter } from '../src/live/feed.ts'
import { parseFindel } from '../src/weather/findel.ts'

const intervalMs = 120_000
const staleAfterMs = 300_000
const expireAfterMs = 1_200_000
const now = Date.parse('2026-01-15T10:00:00Z')
const policy = { intervalMs, staleAfterMs, expireAfterMs }
const reading = { data: { temperature: 0 }, sourceAt: now }

test('a cached or failed refresh preserves the source age and expires the reading', () => {
  const cached = { ...reading, fetchedAt: now + staleAfterMs }
  const view = (time, failure = null) => getFeedView({ snapshot: cached, failure }, policy, time)
  assert.equal(view(now + staleAfterMs).status, 'stale')
  assert.equal(view(now + staleAfterMs, 'rate-limited').rateLimited, true)
  assert.equal(view(now + expireAfterMs).data, null)
  assert.equal(view(now + expireAfterMs).status, 'unavailable')
  assert.equal(view(now + expireAfterMs).fetchedAt, cached.fetchedAt)
})

test('missing time, successful empty, loading and unavailable are separate states', () => {
  const view = (snapshot, failure = null, time = now) => getFeedView({ snapshot, failure }, policy, time)
  const unknown = { ...reading, fetchedAt: now, sourceAt: null }
  assert.equal(view(null).status, 'loading')
  assert.equal(view(null, 'error').status, 'unavailable')
  assert.equal(view(unknown).status, 'unknown-time')
  assert.equal(view(unknown, 'error').status, 'stale')
  assert.equal(view(unknown, null, now + expireAfterMs).status, 'unavailable')
  assert.equal(view({ ...unknown, data: null }).status, 'empty')
  assert.equal(view({ ...unknown, data: null }, 'error').status, 'stale')
})

test('Retry-After accepts seconds and HTTP dates and rejects malformed values', () => {
  assert.equal(readRetryAfter('300', now), 300_000)
  assert.equal(readRetryAfter(new Date(now + 210_000).toUTCString(), now), 210_000)
  assert.equal(readRetryAfter(new Date(now - 1000).toUTCString(), now), 0)
  for (const header of [null, '', 'not a delay', '1.5', '-2']) {
    assert.equal(readRetryAfter(header, now), null)
  }
})

test('pausing discards late results, prevents overlap, and resumes only when due', async (context) => {
  context.mock.timers.enable({ apis: ['Date', 'setTimeout'], now })
  const pending = []
  const published = []
  const poller = createFeedPoller({
    ...policy,
    load: (signal) => new Promise((resolve) => pending.push({ resolve, signal })),
  }, (result) => published.push(result))

  poller.setActive(true)
  poller.setActive(false)
  assert.equal(pending[0].signal.aborted, true)
  poller.setActive(true)
  poller.setActive(true)
  assert.equal(pending.length, 1)

  pending[0].resolve(reading)
  await Promise.resolve()
  assert.equal(published.length, 0)
  assert.equal(pending.length, 2)

  pending[1].resolve({ data: null, sourceAt: null })
  await Promise.resolve()
  assert.deepEqual(published, [{ snapshot: { data: null, sourceAt: null, fetchedAt: now } }])

  poller.setActive(false)
  context.mock.timers.tick(intervalMs)
  assert.equal(pending.length, 2)
  poller.setActive(true)
  assert.equal(pending.length, 3)
  poller.setActive(false)
  pending[2].resolve(reading)
  await Promise.resolve()
})

for (const [retryAfter, expectedDelay] of [
  ['400', 400_000],
  [new Date(now + 500_000).toUTCString(), 500_000],
  [null, intervalMs],
]) {
  test(`HTTP 429 backoff survives visibility changes (${retryAfter ?? 'header absent'})`, async (context) => {
    context.mock.timers.enable({ apis: ['Date', 'setTimeout'], now })
    let requests = 0
    context.mock.method(globalThis, 'fetch', async () => {
      requests += 1
      return new Response(null, {
        status: 429,
        headers: retryAfter ? { 'Retry-After': retryAfter } : undefined,
      })
    })
    const firstResult = Promise.withResolvers()
    const poller = createFeedPoller({
      ...policy,
      async load(signal) {
        await fetchFeed('https://example.invalid/', signal)
        return reading
      },
    }, firstResult.resolve)

    poller.setActive(true)
    assert.deepEqual(await firstResult.promise, { failure: 'rate-limited' })
    poller.setActive(false)
    context.mock.timers.tick(expectedDelay - 1)
    poller.setActive(true)
    assert.equal(requests, 1)
    context.mock.timers.tick(1)
    assert.equal(requests, 2)
    poller.setActive(false)
    await setImmediate()
  })
}

test('Findel retains valid zeros and a timezone-aware source timestamp', () => {
  const result = parseFindel({ timestamp: '2026-01-15T11:00:00+01:00', data: [
    { id: 'st', value: 0 }, { id: 'su', value: null }, { id: 's2ff_rwymd0', value: 0 },
    { id: 's2dd_rwymd0', value: -999 }, { id: 'spsl', value: 1012.3 },
  ] })
  assert.equal(result.sourceAt, now)
  assert.deepEqual(result.data, {
    temperature: 0, humidity: null, windSpeed: 0, windDirection: null, pressure: 1012.3,
  })
  assert.deepEqual(parseFindel({ data: [], timestamp: '2026-01-15T11:00:00' }), { data: null, sourceAt: null })
  assert.throws(() => parseFindel({ data: null }), /Invalid Findel/)
})
