import { Marker, type Map as MapLibre } from 'maplibre-gl'
import { useEffect, useRef } from 'react'
import type { Coordinates } from '../traffic/cameras'

export type MapSelection = { layer: 'traffic' | 'cameras'; id: string }

export type PointMarker = {
  selection: MapSelection
  coordinates: Coordinates
  label: string
  kind: 'closure' | 'incident' | 'works' | 'advisory' | 'camera'
  minZoom: number
}

function selectionKey(selection: MapSelection | null) {
  return selection ? `${selection.layer}:${selection.id}` : ''
}

export function usePointMarkers(
  map: MapLibre | null,
  points: readonly PointMarker[],
  selection: MapSelection | null,
  onSelect: (selection: MapSelection) => void,
) {
  const markers = useRef(new Map<string, Marker>())

  useEffect(() => {
    const activeMarkers = markers.current
    return () => {
      for (const marker of activeMarkers.values()) marker.remove()
      activeMarkers.clear()
    }
  }, [map])

  useEffect(() => {
    if (!map) return

    const activeMarkers = markers.current
    const selected = selectionKey(selection)
    function syncMarkers() {
      if (!map) return
      const zoom = map.getZoom()
      const bounds = map.getBounds()
      const visible = new Set<string>()

      for (const point of points) {
        if (zoom < point.minZoom || !bounds.contains(point.coordinates)) continue

        const key = selectionKey(point.selection)
        visible.add(key)
        let marker = activeMarkers.get(key)
        if (!marker) {
          const button = document.createElement('button')
          button.type = 'button'
          button.className = 'location-pin'
          button.addEventListener('click', () => onSelect(point.selection))
          marker = new Marker({ element: button }).setLngLat(point.coordinates).addTo(map)
          activeMarkers.set(key, marker)
        }

        const position = marker.getLngLat()
        if (position.lng !== point.coordinates[0] || position.lat !== point.coordinates[1]) marker.setLngLat(point.coordinates)
        const element = marker.getElement()
        element.setAttribute('aria-label', point.label)
        element.setAttribute('aria-pressed', String(key === selected))
        element.dataset.kind = point.kind
        element.title = point.label
      }

      for (const [key, marker] of activeMarkers) {
        if (visible.has(key)) continue
        marker.remove()
        activeMarkers.delete(key)
      }
    }

    syncMarkers()
    map.on('moveend', syncMarkers)
    return () => { map.off('moveend', syncMarkers) }
  }, [map, points, selection, onSelect])
}
