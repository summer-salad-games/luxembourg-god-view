import type { FeedView } from '../live/feed'
import { FeedStatus, FeedTimes, LuxembourgTime } from '../live/FeedDetails'
import type { FindelObservation } from './findel'
import { satelliteProductUrl } from './satellite'
import { warningsViewerUrl, type WeatherWarning } from './warnings'

const warningTypes: Readonly<Record<number, string>> = {
  2: 'Wind warning',
  3: 'Rain warning',
  4: 'Snow warning',
  5: 'Black ice warning',
  6: 'Thunderstorm warning',
  9: 'Heat warning',
  10: 'Cold warning',
  11: 'Flood warning',
  13: 'Ozone warning',
  14: 'Particle pollution warning',
}

const warningLevels = { 2: 'Yellow · Potential danger', 3: 'Orange · Danger', 4: 'Red · Significant danger' }
const warningRegions = { all: 'Nationwide', north: 'Northern Luxembourg', south: 'Southern Luxembourg' }

function WarningValidity({ warning }: { warning: WeatherWarning }) {
  const { startsAt, endsAt } = warning
  if (startsAt !== null && endsAt !== null) {
    return <>From <LuxembourgTime value={startsAt} /> to <LuxembourgTime value={endsAt} /></>
  }
  if (startsAt !== null) return <>From <LuxembourgTime value={startsAt} /> · End unknown</>
  if (endsAt !== null) return <>Until <LuxembourgTime value={endsAt} /> · Start unknown</>
  return <>Validity unknown</>
}

function WeatherWarnings({ feed }: { feed: FeedView<WeatherWarning[]> }) {
  return (
    <section aria-labelledby="warnings-title">
      <div className="weather-source-heading">
        <h4 id="warnings-title">Weather warnings</h4>
        <FeedStatus feed={feed} emptyLabel="No active warnings reported" />
      </div>
      {feed.data && (
        <ul className="weather-warnings">
          {feed.data.map((warning) => (
            <li className="weather-warning" data-level={warning.level} key={warning.id}>
              <h5>{warningTypes[warning.type] ?? 'Official warning'}</h5>
              <p>{warningLevels[warning.level]} · {warningRegions[warning.region]}</p>
              <p><WarningValidity warning={warning} /></p>
              {warning.description && <p className="warning-description">{warning.description}</p>}
            </li>
          ))}
        </ul>
      )}
      <FeedTimes feed={feed} timeLabel="Published" />
      <a className="weather-official-link" href={warningsViewerUrl} target="_blank" rel="noreferrer">Official MeteoLux warnings</a>
    </section>
  )
}

const metricFormat = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 })

function FindelMetrics({ observation }: { observation: FindelObservation }) {
  const { temperature, humidity, windSpeed, windDirection, pressure } = observation
  const values = [
    { label: 'Temperature', value: temperature === null ? null : `${metricFormat.format(temperature)} °C` },
    { label: 'Humidity', value: humidity === null ? null : `${metricFormat.format(humidity)}%` },
    { label: 'Wind', value: windSpeed === null ? null : `${Math.round(windSpeed * 3.6)} km/h${windSpeed > 0 && windDirection !== null ? ` · ${Math.round(windDirection)}°` : ''}` },
    { label: 'Pressure', value: pressure === null ? null : `${metricFormat.format(pressure)} hPa` },
  ]

  return (
    <dl className="findel-metrics" aria-label="Findel readings">
      {values.filter(({ value }) => value !== null).map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

type WeatherReadingsProps = {
  findel: FeedView<FindelObservation>
  warnings: FeedView<WeatherWarning[]>
  satellite: FeedView<Blob>
}

export function WeatherReadings({ findel, warnings, satellite }: WeatherReadingsProps) {
  const publicationTime = satellite.sourceAt ?? satellite.fetchedAt

  return (
    <div className="weather-readings">
      <WeatherWarnings feed={warnings} />
      <section aria-labelledby="findel-title">
        <div className="weather-source-heading">
          <h4 id="findel-title">Findel <span>· MeteoLux</span></h4>
          <FeedStatus feed={findel} />
        </div>
        {findel.data && <FindelMetrics observation={findel.data} />}
        <FeedTimes feed={findel} timeLabel="Observed" />
      </section>
      <section aria-labelledby="meteosat-title">
        <div className="weather-source-heading">
          <h4 id="meteosat-title">Meteosat satellite image</h4>
          <FeedStatus feed={satellite} />
        </div>
        <FeedTimes feed={satellite} timeLabel="Satellite scan" />
        {satellite.data && (
          <p className="satellite-credit">
            Regional crop of GeoColour imagery by{' '}
            <a href={satelliteProductUrl} target="_blank" rel="noreferrer">EUMETSAT and NASA</a>
            {publicationTime === null ? '' : ` (${new Date(publicationTime).getUTCFullYear()})`}
            {' · '}<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
          </p>
        )}
      </section>
    </div>
  )
}
