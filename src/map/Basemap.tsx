import 'maplibre-gl/dist/maplibre-gl.css'
import { LocateFixed, Map as MapIcon, Minus, Plus } from 'lucide-react'
import { Map as MapLibre, ScaleControl, setWorkerUrl, type GeoJSONSource, type ImageSource, type LngLatBoundsLike, type StyleSpecification } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Coordinates } from '../traffic/cameras'
import { satelliteCorners, satelliteProductUrl } from '../weather/satellite'
import { geoportailStyleUrl, mutedTerrain } from './style'
import { usePointMarkers, type MapSelection, type PointMarker } from './usePointMarkers'

const countryExtent: LngLatBoundsLike = [[5.44, 49.36], [6.82, 50.25]]
const satelliteLayer = 'meteosat'
const roadSegmentLayer = 'selected-road-segment'

setWorkerUrl(workerUrl)

function fitCountry(map: MapLibre, duration: number) {
  map.fitBounds(countryExtent, { padding: 38, maxZoom: 9, duration })
}

type BasemapProps = {
  satelliteImage: Blob | null
  cloudOpacity: number
  points: PointMarker[]
  selection: MapSelection | null
  onSelect: (selection: MapSelection) => void
  selectedLine: Coordinates[] | null
  children?: ReactNode
}

export function Basemap({ satelliteImage, cloudOpacity, points, selection, onSelect, selectedLine, children }: BasemapProps) {
  const mapElement = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibre | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading')

  useEffect(() => {
    const container = mapElement.current
    if (!container) return

    const request = new AbortController()
    let map: MapLibre | undefined

    async function initialize(element: HTMLDivElement) {
      try {
        const response = await fetch(geoportailStyleUrl, { signal: request.signal })
        if (!response.ok) throw new Error(`Basemap style returned HTTP ${response.status}`)
        const style = await response.json() as StyleSpecification
        if (request.signal.aborted) return

        map = new MapLibre({
          container: element,
          style: mutedTerrain(style),
          bounds: countryExtent,
          fitBoundsOptions: { padding: 38, maxZoom: 9 },
          maxZoom: 18,
          renderWorldCopies: false,
          dragRotate: false,
          pitchWithRotate: false,
          attributionControl: false,
        })
        mapRef.current = map
        map.addControl(new ScaleControl({ unit: 'metric', maxWidth: 105 }), 'bottom-left')
        map.on('error', () => {
          if (!request.signal.aborted) setStatus((current) => current === 'loading' ? 'unavailable' : current)
        })
        map.once('load', () => {
          if (!request.signal.aborted) setStatus('ready')
        })
      } catch {
        if (!request.signal.aborted) setStatus('unavailable')
      }
    }

    void initialize(container)
    return () => {
      request.abort()
      map?.remove()
      mapRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map || status !== 'ready') return

    if (!satelliteImage) {
      if (map.getLayer(satelliteLayer)) map.removeLayer(satelliteLayer)
      if (map.getSource(satelliteLayer)) map.removeSource(satelliteLayer)
      return
    }

    const source = map.getSource<ImageSource>(satelliteLayer)
    const url = URL.createObjectURL(satelliteImage)
    if (source) {
      source.updateImage({ url })
    } else {
      map.addSource(satelliteLayer, { type: 'image', url, coordinates: satelliteCorners })
      const before = map.getLayer('lu_admin_country') ? 'lu_admin_country' : undefined
      map.addLayer({
        id: satelliteLayer, type: 'raster', source: satelliteLayer,
        paint: { 'raster-fade-duration': 0 },
      }, before)
    }

    return () => URL.revokeObjectURL(url)
  }, [satelliteImage, status])

  useEffect(() => {
    const map = mapRef.current
    if (status === 'ready' && satelliteImage && map?.getLayer(satelliteLayer)) {
      map.setPaintProperty(satelliteLayer, 'raster-opacity', cloudOpacity / 100)
    }
  }, [cloudOpacity, satelliteImage, status])

  usePointMarkers(status === 'ready' ? mapRef.current : null, points, selection, onSelect)

  useEffect(() => {
    const map = mapRef.current
    if (!map || status !== 'ready') return

    const source = map.getSource<GeoJSONSource>(roadSegmentLayer)
    if (!selectedLine) {
      if (map.getLayer(roadSegmentLayer)) map.removeLayer(roadSegmentLayer)
      if (source) map.removeSource(roadSegmentLayer)
      return
    }

    const geometry = { type: 'LineString' as const, coordinates: selectedLine }
    if (source) void source.setData(geometry)
    else {
      map.addSource(roadSegmentLayer, { type: 'geojson', data: geometry })
      map.addLayer({
        id: roadSegmentLayer, type: 'line', source: roadSegmentLayer,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#a34219', 'line-width': 4, 'line-opacity': 0.9 },
      })
    }
  }, [selectedLine, status])

  return (
    <section className="map-panel" aria-label="Map of Luxembourg">
      <div className="map-canvas" ref={mapElement} />
      <div className="map-region">
        <MapIcon size={16} aria-hidden="true" /> Luxembourg &amp; border region
      </div>
      {status === 'ready' ? (
        <>
          <div className="map-controls" role="group" aria-label="Map controls">
            <div className="zoom-controls">
              <button type="button" title="Zoom in" aria-label="Zoom in" onClick={() => mapRef.current?.zoomIn()}><Plus size={19} /></button>
              <button type="button" title="Zoom out" aria-label="Zoom out" onClick={() => mapRef.current?.zoomOut()}><Minus size={19} /></button>
            </div>
            <button type="button" title="Reset to country view" aria-label="Reset to country view" onClick={() => {
              if (mapRef.current) fitCountry(mapRef.current, 450)
            }}><LocateFixed size={18} /></button>
          </div>
          <div className="map-credits" aria-label="Basemap attribution">
            {satelliteImage && <a href={satelliteProductUrl} target="_blank" rel="noreferrer">Satellite imagery: EUMETSAT and NASA</a>}
            <a href="https://map.geoportail.lu/" target="_blank" rel="noreferrer">© Geoportail Luxembourg</a>
            <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">© OpenMapTiles</a>
            <a href="https://www.maptiler.com/copyright/" target="_blank" rel="noreferrer">© MapTiler</a>
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
          </div>
        </>
      ) : (
        <div className="map-message" role="status">
          {status === 'loading' ? 'Loading the basemap…' : (
            <>
              <p>Basemap unavailable.</p>
              <a href="https://map.geoportail.lu/" target="_blank" rel="noreferrer">Open the official Geoportail map</a>
            </>
          )}
        </div>
      )}
      {children}
    </section>
  )
}
