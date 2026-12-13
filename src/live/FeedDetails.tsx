import type { FeedView } from './feed'

const localTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Luxembourg',
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
})

const statusLabels = {
  loading: 'Loading',
  current: 'Current',
  empty: 'No readings',
  'unknown-time': 'Unknown time',
  stale: 'Stale',
  unavailable: 'Unavailable',
} as const

export function LuxembourgTime({ value }: { value: number }) {
  return <time dateTime={new Date(value).toISOString()}>{localTime.format(value)}</time>
}

export function FeedStatus({ feed, emptyLabel = statusLabels.empty }: { feed: FeedView<unknown>; emptyLabel?: string }) {
  return (
    <span className="feed-status" data-status={feed.status} role="status">
      {feed.status === 'empty' ? emptyLabel : statusLabels[feed.status]}{feed.rateLimited ? ' · Rate limited' : ''}
    </span>
  )
}

export function FeedTimes({ feed, timeLabel }: { feed: FeedView<unknown>; timeLabel: string }) {
  if (feed.fetchedAt === null) return null

  return (
    <dl className="feed-times">
      <div>
        <dt>{timeLabel}</dt>
        <dd>{feed.sourceAt === null ? 'Unknown' : <LuxembourgTime value={feed.sourceAt} />}</dd>
      </div>
      <div>
        <dt>Last fetched</dt>
        <dd><LuxembourgTime value={feed.fetchedAt} /></dd>
      </div>
    </dl>
  )
}
