import { useEffect, useMemo, useState } from 'react'
import { createFeedPoller, getFeedView, type FeedDefinition, type FeedState } from './feed'

export function useLiveFeed<T>(feed: FeedDefinition<T>, enabled: boolean) {
  const [state, setState] = useState<FeedState<T>>({ snapshot: null, failure: null })
  const [clock, setClock] = useState(() => ({ now: Date.now(), visible: !document.hidden }))

  const poller = useMemo(() => createFeedPoller(feed, (result) => {
    setClock({ now: Date.now(), visible: !document.hidden })
    if ('snapshot' in result) setState({ snapshot: result.snapshot, failure: null })
    else setState((previous) => ({ ...previous, failure: result.failure }))
  }), [feed])

  useEffect(() => {
    function sync() {
      const visible = !document.hidden
      setClock({ now: Date.now(), visible })
      poller.setActive(enabled && visible)
    }

    function pause() {
      poller.setActive(false)
      setClock({ now: Date.now(), visible: false })
    }

    document.addEventListener('visibilitychange', sync)
    window.addEventListener('pageshow', sync)
    window.addEventListener('pagehide', pause)
    sync()

    return () => {
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('pageshow', sync)
      window.removeEventListener('pagehide', pause)
      poller.setActive(false)
    }
  }, [enabled, poller])

  const view = getFeedView(state, feed, Math.max(clock.now, Date.now()))
  const nextChangeAt = view.nextChangeAt

  useEffect(() => {
    if (!enabled || !clock.visible || nextChangeAt === undefined) return

    const timer = window.setTimeout(() => setClock({ now: Date.now(), visible: !document.hidden }),
      Math.min(2_147_483_647, Math.max(0, nextChangeAt - Date.now())))
    return () => window.clearTimeout(timer)
  }, [clock, enabled, nextChangeAt])

  return view
}
