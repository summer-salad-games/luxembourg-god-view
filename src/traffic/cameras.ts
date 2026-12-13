import catalogue from './cameras.json' with { type: 'json' }

export type Coordinates = [longitude: number, latitude: number]

export type PublicCamera = {
  id: string
  road: string
  name: string
  direction?: string
  coordinates: Coordinates
}

// Positions are from the CC0 CITA KML catalogue; names and directions are from CITA's viewer pages.
export const publicCameras: readonly PublicCamera[] = catalogue.map((camera) => ({
  ...camera,
  coordinates: [camera.coordinates[0], camera.coordinates[1]],
}))

export const cameraViewerUrl = 'https://www.cita.lu/fr/webcam/a1.html'

export function cameraViewLink(camera: PublicCamera) {
  return `https://www.cita.lu/webcam/map/${camera.id}`
}

function normalizedDirection(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
}

export function nearestCamera(road: string, coordinates: Coordinates | null, direction: string | null) {
  if (!coordinates) return null

  const sameRoad = publicCameras.filter((camera) => camera.road === road)
  const destination = normalizedDirection(direction?.split(/\b(?:vers|direction de)\s+/i).at(-1) ?? '')
  const matchingDirection = destination
    ? sameRoad.filter((camera) => camera.direction && normalizedDirection(camera.direction) === destination)
    : []

  // At Luxembourg distances, longitude adjusted for latitude is sufficient to rank nearby cameras.
  const longitudeWeight = Math.cos(coordinates[1] * Math.PI / 180)
  let closest: PublicCamera | null = null
  let minDistance = Infinity
  for (const camera of matchingDirection.length ? matchingDirection : sameRoad) {
    const [lon, lat] = camera.coordinates
    const distance = Math.hypot((lon - coordinates[0]) * longitudeWeight, lat - coordinates[1])
    if (distance < minDistance) {
      closest = camera
      minDistance = distance
    }
  }
  return closest
}
