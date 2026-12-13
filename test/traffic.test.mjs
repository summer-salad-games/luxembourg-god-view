import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DOMParser } from '@xmldom/xmldom'
import { cameraViewLink, nearestCamera, publicCameras } from '../src/traffic/cameras.ts'
import { incidentsAt, parseIncidents } from '../src/traffic/incidents.ts'

const now = Date.parse('2026-01-15T10:00:00Z')
const namespace = 'http://datex2.eu/schema/3'

function parse(xml) {
  const parser = new DOMParser({ onError: (_level, message) => { throw new Error(message) } })
  return parseIncidents(parser.parseFromString(xml, 'application/xml'))
}

function publication(records = '', timestamp = '2026-01-15T11:00:00+01:00') {
  return `<d:payload xmlns:d="${namespace}/d2Payload" xmlns:s="${namespace}/situation"
    xmlns:c="${namespace}/common" xmlns:l="${namespace}/locationReferencing"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="s:SituationPublication">
    <c:publicationTime>${timestamp}</c:publicationTime>
    ${records ? `<s:situation id="example">${records}</s:situation>` : ''}
  </d:payload>`
}

function incident({ id = 'road-case', version = 1, kind = 'Accident', validity = 'definedByValidityTimeSpec',
  start = '2026-01-15T10:30:00+01:00', end = '2026-01-15T11:03:00+01:00', restriction = '' } = {}) {
  return `<s:situationRecord id="${id}" version="${version}" xsi:type="s:${kind}">
    <s:situationRecordCreationTime>2026-01-15T10:30:00+01:00</s:situationRecordCreationTime>
    <s:validity><c:validityStatus>${validity}</c:validityStatus><c:validityTimeSpecification>
      <c:overallStartTime>${start}</c:overallStartTime><c:overallEndTime>${end}</c:overallEndTime>
    </c:validityTimeSpecification></s:validity>
    <s:impact><s:trafficConstrictionType>${restriction}</s:trafficConstrictionType></s:impact>
    <s:locationReference xsi:type="l:LocationGroupByList">
      <l:locationContainedInGroup xsi:type="l:LinearLocation">
        <l:gmlLineString srsName="urn:ogc:def:crs:EPSG::4326" srsDimension="2">
          <l:posList>49.635 5.925 49.637 5.921</l:posList>
        </l:gmlLineString>
        <l:roadInformation><l:roadName>A6</l:roadName><l:roadDestination>Autoroute, vers Belgique</l:roadDestination></l:roadInformation>
      </l:locationContainedInGroup>
      <l:locationContainedInGroup xsi:type="l:PointLocation">
        <l:pointByCoordinates><l:bearing>315</l:bearing><l:pointCoordinates>
          <l:latitude>49.636</l:latitude><l:longitude>5.923</l:longitude>
        </l:pointCoordinates></l:pointByCoordinates>
      </l:locationContainedInGroup>
    </s:locationReference>
    <s:generalPublicComment><c:comment><c:values><c:value lang="lb">Beispill</c:value><c:value lang="en">Synthetic road report</c:value></c:values></c:comment></s:generalPublicComment>
  </s:situationRecord>`
}

test('parses the DATEX II snapshot and uses published point, line, direction and timestamps', () => {
  const { data, sourceAt } = parse(publication(incident({ restriction: 'lanesBlocked' })))
  assert.equal(sourceAt, now)
  assert.equal(data[0].label, 'Accident')
  assert.equal(data[0].restriction, 'Lanes blocked')
  assert.equal(data[0].reportedAt, now - 30 * 60_000)
  assert.equal(data[0].road, 'A6')
  assert.equal(data[0].direction, 'Autoroute, vers Belgique')
  assert.equal(data[0].description, 'Synthetic road report')
  assert.deepEqual(data[0].coordinates, [5.923, 49.636])
  assert.deepEqual(data[0].line, [[5.925, 49.635], [5.921, 49.637]])
})

test('an authoritative empty publication differs from blank, non-DATEX and malformed responses', () => {
  assert.deepEqual(parse(publication()), { data: null, sourceAt: now })
  assert.throws(() => parse(''))
  assert.throws(() => parse('<html><body /></html>'), /Invalid CITA situation publication/)
  assert.throws(() => parse(publication(incident({ validity: 'unknown' }))), /Invalid CITA situation record/)
})

test('a later suspension overrides an active record; future and expired reports stay off the map', () => {
  const suspended = incident({ id: 'suspended' }) + incident({ id: 'suspended', version: 2, validity: 'suspended' })
  const upcoming = incident({ id: 'upcoming', start: '2026-01-15T11:02:00+01:00', kind: 'ConstructionWorks' })
  const expired = incident({ id: 'expired', end: '2026-01-15T11:00:00+01:00' })
  const closure = incident({ id: 'closure', restriction: 'roadBlocked' })
  const { data } = parse(publication(suspended + upcoming + expired + closure))
  const view = incidentsAt(data, now)
  assert.deepEqual(view.data.map((report) => [report.id, report.kind]), [['closure', 'closure']])
  assert.equal(view.nextChangeAt, now + 120_000)
  assert.deepEqual(incidentsAt(data, now + 120_000).data.map((report) => report.id), ['closure', 'upcoming'])
  assert.equal(incidentsAt(data, now + 180_000).data, null)
})

test('camera matching stays on the reported road and prefers the named destination', () => {
  const steinfort = publicCameras.find((camera) => camera.id === '3')
  assert.ok(steinfort)
  assert.equal(nearestCamera('A6', steinfort.coordinates, null)?.id, '3')
  assert.equal(nearestCamera('A6', steinfort.coordinates, 'Autoroute, vers Mamer')?.direction, 'Mamer')
  assert.equal(nearestCamera('B40', steinfort.coordinates, null), null)
  assert.equal(nearestCamera('A6', null, null), null)
  assert.equal(cameraViewLink(steinfort), 'https://www.cita.lu/webcam/map/3')
})
