import { ArrowUpRight, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { FeedStatus, FeedTimes, LuxembourgTime } from '../live/FeedDetails'
import type { FeedView } from '../live/feed'
import { cameraViewLink, nearestCamera, type PublicCamera } from './cameras'
import type { TrafficReport } from './incidents'

type RoadSelection = { report: TrafficReport; stale: boolean } | { camera: PublicCamera }

export function TrafficReports({ feed, onSelect }: { feed: FeedView<TrafficReport[]>; onSelect: (report: TrafficReport) => void }) {
  return (
    <section className="traffic-reports" aria-label="CITA road reports">
      <FeedStatus feed={feed} emptyLabel={feed.sourceAt === null ? 'No reports returned' : 'No active incidents reported'} />
      <FeedTimes feed={feed} timeLabel="Published" />
      {feed.data && (
        <details>
          <summary>{feed.data.length} road {feed.data.length === 1 ? 'report' : 'reports'}</summary>
          <ul>
            {feed.data.map((report) => (
              <li key={report.id}>
                <button type="button" onClick={() => onSelect(report)}>
                  <strong>{report.road}</strong> {report.label}
                  {report.direction && <span>{report.direction}</span>}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

function CameraLink({ camera, children }: { camera: PublicCamera; children: string }) {
  return <a href={cameraViewLink(camera)} target="_blank" rel="noreferrer">{children} <ArrowUpRight size={14} aria-hidden="true" /></a>
}

export function RoadDetails({ item, onClose }: { item: RoadSelection; onClose: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null)
  const selectionKey = 'report' in item ? `traffic:${item.report.id}` : `cameras:${item.camera.id}`

  useEffect(() => {
    const trigger = document.activeElement
    closeButton.current?.focus({ preventScroll: true })

    function dismiss(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', dismiss)
    return () => {
      window.removeEventListener('keydown', dismiss)
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [onClose, selectionKey])

  return (
    <section className="road-details" aria-labelledby="road-details-title">
      <div className="road-details-heading">
        <h2 id="road-details-title">{'report' in item ? item.report.label : item.camera.name}</h2>
        <button ref={closeButton} type="button" aria-label="Close road details" onClick={onClose}><X size={18} /></button>
      </div>
      {'report' in item ? <IncidentDetails report={item.report} stale={item.stale} /> : (
        <>
          <p>{item.camera.road} · CITA camera {item.camera.id}</p>
          {item.camera.direction && <p>Towards {item.camera.direction}</p>}
          <CameraLink camera={item.camera}>Open official camera view</CameraLink>
        </>
      )}
    </section>
  )
}

function IncidentDetails({ report, stale }: { report: TrafficReport; stale: boolean }) {
  const camera = nearestCamera(report.road, report.coordinates, report.direction)
  return (
    <>
      {stale && <p className="road-details-stale">Stale CITA report</p>}
      <dl>
        <dt>Road</dt><dd>{report.road}</dd>
        <dt>Direction</dt><dd>{report.direction ?? 'Unknown'}</dd>
        <dt>Reported</dt><dd>{report.reportedAt === null ? 'Unknown' : <LuxembourgTime value={report.reportedAt} />}</dd>
        {report.restriction && <><dt>Restriction</dt><dd>{report.restriction}</dd></>}
      </dl>
      {report.description && <p>{report.description}</p>}
      {camera && <CameraLink camera={camera}>{`Nearest ${camera.road} camera · ${camera.name}`}</CameraLink>}
    </>
  )
}
