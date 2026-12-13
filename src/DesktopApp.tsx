import { ArrowUpRight, Camera, CloudSun, Compass, Layers, Plane, TrafficCone } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useLiveFeed } from './live/useLiveFeed'
import { Basemap } from './map/Basemap'
import type { MapSelection, PointMarker } from './map/usePointMarkers'
import { cameraViewerUrl, publicCameras } from './traffic/cameras'
import { incidentsFeed, trafficViewerUrl } from './traffic/incidents'
import { RoadDetails, TrafficReports } from './traffic/RoadInformation'
import { findelFeed } from './weather/findel'
import { satelliteFeed } from './weather/satellite'
import { warningsFeed } from './weather/warnings'
import { WeatherReadings } from './weather/WeatherReadings'
import './workspace.css'

const layers = [
  {
    id: 'weather',
    label: 'Weather',
    description: 'Clouds, radar and Findel observations',
    icon: CloudSun,
    sources: [
      { name: 'Findel observations', url: 'https://meteolux.public.lu/fr/observations.html' },
      { name: 'MeteoLux radar', url: 'https://meteolux.public.lu/fr/observations/animations-images-radar.html' },
      { name: 'EUMETView', url: 'https://view.eumetsat.int/' },
    ],
  },
  {
    id: 'traffic',
    label: 'Road traffic',
    description: 'Incidents, closures and roadworks',
    icon: TrafficCone,
    sources: [{ name: 'CITA traffic', url: trafficViewerUrl }],
  },
  {
    id: 'flights',
    label: 'Flights',
    description: 'Aircraft positions unavailable on this map',
    icon: Plane,
    sources: [{ name: 'Live flight map · map.flights', url: 'https://map.flights/?lat=49.75&lon=6.12&zoom=8' }],
  },
  {
    id: 'cameras',
    label: 'Public cameras',
    description: 'Motorway camera views',
    icon: Camera,
    sources: [{ name: 'CITA webcams', url: cameraViewerUrl }],
  },
] as const

type MapLayerId = Exclude<(typeof layers)[number]['id'], 'flights'>

export default function DesktopApp() {
  const [disabledLayers, setDisabledLayers] = useState<ReadonlySet<MapLayerId>>(() => new Set())
  const [selection, setSelection] = useState<MapSelection | null>(null)
  const [cloudOpacity, setCloudOpacity] = useState(50)
  const weatherEnabled = !disabledLayers.has('weather')
  const trafficEnabled = !disabledLayers.has('traffic')
  const camerasEnabled = !disabledLayers.has('cameras')
  const findel = useLiveFeed(findelFeed, weatherEnabled)
  const warnings = useLiveFeed(warningsFeed, weatherEnabled)
  const satellite = useLiveFeed(satelliteFeed, weatherEnabled)
  const traffic = useLiveFeed(incidentsFeed, trafficEnabled)

  const reports = trafficEnabled ? traffic.data ?? [] : []
  const cameras = camerasEnabled ? publicCameras : []
  const selectedReport = selection?.layer === 'traffic' ? reports.find((report) => report.id === selection.id) : undefined
  const selectedCamera = selection?.layer === 'cameras' ? cameras.find((camera) => camera.id === selection.id) : undefined
  const closeDetails = useCallback(() => setSelection(null), [])

  useEffect(() => {
    if (selection && !selectedReport && !selectedCamera) closeDetails()
  }, [selection, selectedReport, selectedCamera, closeDetails])

  const points: PointMarker[] = []
  for (const report of reports) {
    if (!report.coordinates) continue
    points.push({
      selection: { layer: 'traffic', id: report.id },
      coordinates: report.coordinates,
      label: `${report.road} ${report.label}`,
      kind: report.kind,
      minZoom: report.kind === 'closure' || report.kind === 'incident' || report.restriction ? 0 : 9.5,
    })
  }
  for (const camera of cameras) {
    points.push({
      selection: { layer: 'cameras', id: camera.id }, coordinates: camera.coordinates,
      label: `${camera.road} camera ${camera.id}, ${camera.name}`, kind: 'camera', minZoom: 11,
    })
  }

  function toggleLayer(id: MapLayerId) {
    setDisabledLayers((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div className="workspace">
      <header className="workspace-header">
        <div className="brand-mark" aria-hidden="true"><Compass size={23} strokeWidth={1.75} /></div>
        <h1>Luxembourg <span>God View</span></h1>
        <p className="preview-label">Preview</p>
      </header>

      <main className="workspace-content">
        <Basemap
          satelliteImage={weatherEnabled ? satellite.data : null}
          cloudOpacity={cloudOpacity}
          points={points}
          selection={selection}
          onSelect={setSelection}
          selectedLine={selectedReport?.line ?? null}
        >
          {selectedReport && <RoadDetails item={{ report: selectedReport, stale: traffic.status === 'stale' }} onClose={closeDetails} />}
          {selectedCamera && <RoadDetails item={{ camera: selectedCamera }} onClose={closeDetails} />}
        </Basemap>
        <aside className="layer-panel" aria-labelledby="layers-title">
          <div className="layer-panel-heading">
            <h2 id="layers-title"><Layers size={19} aria-hidden="true" /> Layers</h2>
          </div>
          <ul className="layer-list">
            {layers.map(({ id, label, description, icon: Icon, sources }) => {
              const enabled = id === 'flights' || !disabledLayers.has(id)
              return (
                <li className="layer-card" data-layer={id} key={id}>
                  <div className="layer-card-main">
                    <span className="layer-icon" aria-hidden="true"><Icon size={20} strokeWidth={1.75} /></span>
                    <div className="layer-information">
                      <h3 id={`${id}-label`}>{label}</h3>
                      <p>{description}</p>
                    </div>
                    {id !== 'flights' && (
                      <button
                        className="layer-switch"
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-labelledby={`${id}-label`}
                        onClick={() => toggleLayer(id)}
                      ><span aria-hidden="true" /></button>
                    )}
                  </div>
                  {id === 'weather' && enabled && (
                    <>
                      <div className="cloud-opacity">
                        <label htmlFor="cloud-opacity">Cloud opacity</label>
                        <span aria-hidden="true">{cloudOpacity}%</span>
                        <input
                          id="cloud-opacity"
                          type="range"
                          min={0}
                          max={100}
                          value={cloudOpacity}
                          aria-valuetext={`${cloudOpacity}%`}
                          onChange={(event) => setCloudOpacity(event.currentTarget.valueAsNumber)}
                        />
                      </div>
                      <WeatherReadings findel={findel} warnings={warnings} satellite={satellite} />
                    </>
                  )}
                  {id === 'traffic' && enabled && <TrafficReports feed={traffic} onSelect={(report) => setSelection({ layer: 'traffic', id: report.id })} />}
                  {id === 'cameras' && enabled && <p className="camera-hint">Zoom in to see camera pins.</p>}
                  {enabled ? (
                    <ul className="source-list" aria-label={`${label} official viewers`}>
                      {sources.map(({ name, url }) => (
                        <li key={name}>
                          <a href={url} target="_blank" rel="noreferrer">
                            {name} <ArrowUpRight size={13} aria-hidden="true" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="layer-off">Layer off</p>}
                </li>
              )
            })}
          </ul>
        </aside>
      </main>
    </div>
  )
}
