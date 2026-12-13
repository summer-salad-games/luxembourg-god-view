import { fetchFeed, readSourceTime, type FeedDefinition } from '../live/feed'

export const satelliteProductUrl = 'https://user.eumetsat.int/catalogue/EO:EUM:DAT:0913'

const wms = 'https://view.eumetsat.int/geoserver/mtg_fd/wms'
const layer = 'rgb_geocolour'

const west = 3.8
const east = 8.35
const south = 48.2
const north = 51.25

type Corner = [number, number]

export const satelliteCorners: [Corner, Corner, Corner, Corner] = [[west, north], [east, north], [east, south], [west, south]]

const earthRadius = 6_378_137
const radians = Math.PI / 180

function wmsUrl(params: Record<string, string>) {
  const query = new URLSearchParams({ service: 'WMS', version: '1.3.0', ...params })
  return `${wms}?${query}`
}

function mapRequest(time: string | null) {
  const mercatorX = (lon: number) => earthRadius * lon * radians
  const mercatorY = (lat: number) => earthRadius * Math.asinh(Math.tan(lat * radians))
  const bounds = [mercatorX(west), mercatorY(south), mercatorX(east), mercatorY(north)]

  return wmsUrl({
    request: 'GetMap', layers: layer, styles: '', crs: 'EPSG:3857',
    bbox: bounds.map((value) => value.toFixed(2)).join(','),
    width: '600', height: '620', format: 'image/png', transparent: 'true', ...(time ? { time } : {}),
  })
}

export const satelliteFeed: FeedDefinition<Blob> = {
  intervalMs: 10 * 60_000,
  staleAfterMs: 60 * 60_000,
  expireAfterMs: 120 * 60_000,
  async load(signal) {
    const response = await fetchFeed(wmsUrl({ request: 'GetCapabilities' }), signal)
    const document = new DOMParser().parseFromString(await response.text(), 'application/xml')
    const layerNames = [layer, `mtg_fd:${layer}`]
    const layerMetadata = Array.from(document.querySelectorAll('Layer'))
      .find((entry) => layerNames.includes(entry.querySelector(':scope > Name')?.textContent ?? ''))
    if (!layerMetadata) throw new Error('Missing Meteosat layer')

    const timeDimension = layerMetadata.querySelector(':scope > Dimension[name="time"]')
    const sourceAt = readSourceTime(timeDimension?.getAttribute('default'))
    // WMS serves its latest published frame when the request omits the time.
    const time = sourceAt === null ? null : new Date(sourceAt).toISOString()
    const frame = await fetchFeed(mapRequest(time), signal)
    if (!frame.headers.get('Content-Type')?.startsWith('image/png')) throw new Error('Invalid satellite image response')
    const image = await frame.blob()
    if (!image.size) throw new Error('Empty satellite image')
    const bitmap = await createImageBitmap(image)
    bitmap.close()
    return { data: image, sourceAt }
  },
}
