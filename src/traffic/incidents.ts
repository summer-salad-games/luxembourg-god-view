import { fetchFeed, readSourceTime, type FeedDefinition, type FeedReading } from '../live/feed.ts'
import type { Coordinates } from './cameras'

export const citaEventsUrl = 'https://www.cita.lu/info_trafic/datex/situationrecord36'
export const trafficViewerUrl = 'https://www.cita.lu/'

const payloadNamespace = 'http://datex2.eu/schema/3/d2Payload'
const situationNamespace = 'http://datex2.eu/schema/3/situation'
const xsi = 'http://www.w3.org/2001/XMLSchema-instance'

export type IncidentKind = 'closure' | 'incident' | 'works' | 'advisory'

export type TrafficReport = {
  id: string
  kind: IncidentKind
  label: string
  road: string
  direction: string | null
  reportedAt: number | null
  startsAt: number | null
  endsAt: number | null
  suspended: boolean
  restriction: string | null
  description: string | null
  coordinates: Coordinates | null
  line: Coordinates[] | null
}

function element(parent: Element, name: string): Element | undefined {
  return parent.getElementsByTagNameNS('*', name)[0]
}

function value(parent: Element, name: string) {
  return element(parent, name)?.textContent?.trim() || null
}

function publicComment(record: Element) {
  const general = element(record, 'generalPublicComment')
  const comment = general && element(general, 'comment')
  if (!comment) return null

  const translations = Array.from(comment.getElementsByTagNameNS('*', 'value'))
  const preferred = ['en', 'fr', 'lb', 'de'].map((lang) => translations.find((entry) => entry.getAttribute('lang') === lang))
  return (preferred.find(Boolean) ?? translations[0])?.textContent?.trim() || null
}

function coordinatePair(longitude: string | number | null, latitude: string | number | null): Coordinates | null {
  if (longitude === null || latitude === null) return null
  const lon = Number(longitude)
  const lat = Number(latitude)
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 90) return null
  return [lon, lat]
}

function readLine(location: Element) {
  const line = element(location, 'gmlLineString')
  if (!line || !/EPSG[:/]+(?:[\d.]+[:/]+)?4326$/i.test(line.getAttribute('srsName') ?? '') ||
      ![null, '2'].includes(line.getAttribute('srsDimension'))) return null

  const positions = value(line, 'posList')?.split(/\s+/).map(Number)
  if (!positions || positions.length < 4 || positions.length % 2 !== 0) return null

  // EPSG:4326 uses latitude, longitude in the CITA GML. MapLibre uses longitude, latitude.
  const coordinates: Coordinates[] = []
  for (let index = 0; index < positions.length; index += 2) {
    const pair = coordinatePair(positions[index + 1], positions[index])
    if (!pair) return null
    coordinates.push(pair)
  }
  return coordinates
}

function readLocation(record: Element) {
  const location = element(record, 'locationReference')
  if (!location) return { coordinates: null, line: null, road: 'Unknown', direction: null }

  const pointModel = element(location, 'pointByCoordinates')
  const point = pointModel && element(pointModel, 'pointCoordinates')
  const line = readLine(location)
  const bearing = pointModel ? value(pointModel, 'bearing') : null
  const direction = value(location, 'roadDestination') ?? (bearing === null ? null : `Bearing ${bearing}°`)

  return {
    coordinates: (point && coordinatePair(value(point, 'longitude'), value(point, 'latitude'))) ?? line?.[0] ?? null,
    line,
    road: value(location, 'roadNumber') ?? value(location, 'roadName') ?? 'Unknown',
    direction,
  }
}

function classifyReport(record: Element): Pick<TrafficReport, 'kind' | 'label' | 'restriction'> {
  const type = record.getAttributeNS(xsi, 'type')?.split(':').at(-1)
  const constriction = value(record, 'trafficConstrictionType')
  const management = value(record, 'roadOrCarriagewayOrLaneManagementType')
  if (constriction === 'roadBlocked' || management === 'roadClosed') {
    return { kind: 'closure', label: 'Road closure', restriction: null }
  }
  if (constriction === 'carriagewayBlocked' || management === 'carriagewayClosed') {
    return { kind: 'closure', label: 'Carriageway closure', restriction: null }
  }

  const restriction = constriction === 'lanesBlocked' ? 'Lanes blocked' :
    management === 'laneClosures' ? 'Lane closures' : null
  if (type === 'MaintenanceWorks' || type === 'ConstructionWorks') return { kind: 'works', label: 'Roadworks', restriction }
  if (type === 'EquipmentOrSystemFault') return { kind: 'advisory', label: 'Equipment fault', restriction }
  if (type === 'Accident') return { kind: 'incident', label: 'Accident', restriction }
  if (type === 'GeneralObstruction' || type === 'VehicleObstruction') return { kind: 'incident', label: 'Obstruction', restriction }
  return { kind: 'incident', label: 'Traffic incident', restriction }
}

export function parseIncidents(document: Document): FeedReading<TrafficReport[]> {
  const payload = document.documentElement
  if (payload?.namespaceURI !== payloadNamespace || payload.localName !== 'payload' ||
      payload.getAttributeNS(xsi, 'type')?.split(':').at(-1) !== 'SituationPublication') {
    throw new Error('Invalid CITA situation publication')
  }

  const records = payload.getElementsByTagNameNS(situationNamespace, 'situationRecord')
  const reports = new Map<string, { report: TrafficReport; version: number }>()
  for (const record of Array.from(records)) {
    const id = record.getAttribute('id')
    const validity = value(record, 'validityStatus')
    if (!id || !['active', 'definedByValidityTimeSpec', 'suspended'].includes(validity ?? '')) {
      throw new Error('Invalid CITA situation record')
    }

    const version = Number(record.getAttribute('version') ?? 0)
    if ((reports.get(id)?.version ?? -1) > version) continue
    const report = {
      id,
      ...readLocation(record),
      ...classifyReport(record),
      reportedAt: readSourceTime(value(record, 'situationRecordCreationTime')),
      startsAt: validity === 'active' ? null : readSourceTime(value(record, 'overallStartTime')),
      endsAt: readSourceTime(value(record, 'overallEndTime')),
      suspended: validity === 'suspended',
      description: publicComment(record),
    }
    reports.set(id, { report, version })
  }

  return {
    data: reports.size ? [...reports.values()].map(({ report }) => report) : null,
    sourceAt: readSourceTime(value(payload, 'publicationTime')),
  }
}

export function incidentsAt(reports: TrafficReport[], now: number) {
  const visible: TrafficReport[] = []
  let nextChangeAt = Infinity
  for (const report of reports) {
    if (report.suspended || (report.endsAt !== null && report.endsAt <= now)) continue
    if (report.startsAt !== null && report.startsAt > now) {
      nextChangeAt = Math.min(nextChangeAt, report.startsAt)
      continue
    }
    if (report.endsAt !== null) nextChangeAt = Math.min(nextChangeAt, report.endsAt)
    visible.push(report)
  }

  const priority: Record<IncidentKind, number> = { closure: 0, incident: 1, works: 2, advisory: 3 }
  visible.sort((a, b) => priority[a.kind] - priority[b.kind] || (b.reportedAt ?? 0) - (a.reportedAt ?? 0))
  return { data: visible.length ? visible : null, nextChangeAt: Number.isFinite(nextChangeAt) ? nextChangeAt : undefined }
}

export const incidentsFeed: FeedDefinition<TrafficReport[]> = {
  intervalMs: 120_000,
  staleAfterMs: 5 * 60_000,
  expireAfterMs: 20 * 60_000,
  viewAt: incidentsAt,
  async load(signal) {
    const response = await fetchFeed(citaEventsUrl, signal)
    const xml = new DOMParser().parseFromString(await response.text(), 'application/xml')
    return parseIncidents(xml)
  },
}
