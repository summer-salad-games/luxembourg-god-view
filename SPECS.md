# Luxembourg God View specification

[Project rules](AGENTS.md) · [Implementation plan and handoff](PLAN.md)

## V1 scope

Luxembourg God View shows live conditions across Luxembourg and the nearby border area on desktop. Visitors can see the national picture, zoom into local activity, select available features, check how current their information is, and open official viewers. V1 covers weather, road traffic, flights, and public cameras.

History, replay, aircraft trails, and persistent collection are outside V1. [Watch Luxembourg is planned after V1](PLAN.md#after-v1).

## Map and interaction

- **Desktop** — Open directly to the interactive map. Keep layer controls, source status, and attribution accessible while visitors pan, zoom, and inspect features.
- **Mobile** — On phones and tablets, show a short notice asking the visitor to open the site on a desktop computer. Skip map initialisation and all requests for map tiles and live provider data. Keep desktop access available in narrow windows and on touch-capable computers.
- **Initial extent** — Fit all of Luxembourg and enough surrounding territory to see incoming weather and flights approaching Findel. Verify the fit at supported viewport sizes.
- **Basemap** — Use Luxembourg Geoportail vector mapping. Keep terrain muted and rivers, relief, and the national border legible. Reserve stronger colours for live overlays.
- **Zoom** — At country scale prioritise major place names, weather, aircraft, and significant road incidents. Reveal road numbers, smaller places, and individual cameras as visitors zoom in.
- **Controls** — Each integrated map layer has an independent toggle and starts enabled, with zoom-dependent visibility where applicable. Show viewer-only sources as links. Preserve map centre and zoom on refresh and toggle changes. Support desktop pointer input and keyboard navigation. Provide accessible names for controls, and convey layer state in text as well as colour.
- **Selection** — Selecting a feature presents the available details and source link. Keep the selection across refreshes while the same feature remains available. When it expires, resolves, or its layer is disabled, clear the feature and preserve the map view.

## Live layers

### Weather

| Source | Display |
| --- | --- |
| EUMETSAT Meteosat | Show the latest GeoColour satellite image as the cloud overlay. Display its scan or publication time and provider credits. |
| MeteoLux Findel observations | Current conditions with the station named **Findel**, the available readings and units, and the observation time when supplied. |
| MeteoLux official warnings | Active warnings with the published hazard, severity, areas, and validity when available. Use official warning geometry on the map when it is supplied and eligible for display. |
| Official rain radar | Latest eligible frame with its time. Provide a link to the official radar viewer when external display or reuse is unconfirmed or the frame is unavailable. |

Show freshness and fallback availability independently for each weather source. An unavailable warning feed does not support a claim that there are no active warnings.

The Weather card includes a cloud opacity slider from 0% to 100%, with 50% as the default on page load. Adjusting it updates the existing overlay without moving the map or requesting another frame. Preserve the chosen opacity when the image refreshes or Weather is toggled during the session.

### Road traffic

- Show active CITA DATEX II reports for motorways and expressways, including incidents, closures, and roadworks. On selection show event type, affected road, direction, report time, and nearest public camera when available.
- Use explicit event coordinates or a verified location reference for map placement. Match a camera using the available road, direction, and distance information. If the event cannot be located or no compatible camera can be identified, omit the match.
- Use the provider's status and validity information to remove resolved or expired reports. Remove a previously reported event that is absent from a successful authoritative replacement snapshot.
- Use the official CITA viewer if the event feed cannot be integrated. Show “No active incidents reported” only after a successful, current response confirms it.
- Measured traffic flow is optional. Add it only after confirming coverage, browser access, display and attribution rights, and zero-cost eligibility. Label it separately from incident reports.

### Flights

- Use adsb.lol for current reported aircraft positions over Luxembourg and the nearby border area, subject to provider verification. Query a region that covers border traffic and Findel approaches. Panning or zooming should not trigger extra requests.
- On selection show the reported callsign, altitude, ground speed, direction, and position time when supplied. Label units and mark missing times as unknown. Use position age from the provider when supplied and reliably interpretable. Keep unavailable values distinguishable from zero.
- Drop expired positions from the map and clear those selections. If source time is unknown, limit display to the current snapshot and impose a finite expiry based on fetch time without labelling it as position time. Apply the per-IP quota when selecting polling and backoff settings.
- If an eligible feed cannot support fresh aircraft positions from the browser, show that positions are unavailable on the project map and offer a verified live flight viewer centered on Luxembourg. Open it in a separate tab and make no flight provider requests until the visitor opens the link.

### Public cameras

- Show published CITA motorway camera locations after verifying the right to reuse them. Camera coordinates and official destination links may be bundled as static reference data.
- On selection show the available camera name or road and a link to the official view. Keep individual camera markers at closer zooms and verify that selecting a marker provides access to the link.
- The V1 default is link-only. Embed any imagery only after separately confirming external display permission and testing it on the production HTTPS origin. Static camera locations have no image freshness timestamp or polling requirement.

## Data lifecycle and freshness

- Keep one snapshot per live feed in React state. Replace it on a successful refresh, including a successful empty response. Discard it on reload or when the tab closes. On reload, request data again for enabled feeds. Keep live readings out of app-managed browser storage, service-worker caches, build assets, and files. The browser's normal HTTP cache may follow provider headers for static assets, basemap tiles, and live responses.
- Record the observation or publication time when supplied and the last successful fetch time separately. Use the original source time for freshness even if the response came from the HTTP cache. When source time is missing, display **Unknown**. Format displayed times in `Europe/Luxembourg`. Retain timezone-aware timestamps internally.
- Establish polling intervals, freshness thresholds, and item expiry rules per feed before integration. Use the source cadence, quota, and meaning of each timestamp to establish the settings. Recompute age even when a refresh fails. Keep fetch age separate from observation age.
- Poll only enabled layers while the page is visible. On return or re-enable, refresh feeds whose next fetch is due and expire old items before rendering them. Allow one request in flight per feed. Abort unnecessary work where possible and invalidate responses that belong to a superseded request or disabled layer.
- On rate limiting, respect an accessible `Retry-After` delay or HTTP date. Use conservative backoff when the header is absent, invalid, or unavailable to browser code. Visibility changes and toggles respect the next allowed request time.
- Distinguish loading, current data, a current successful empty result, unknown source time, stale data, and an unavailable feed. When a request fails, retain prior data only as stale and subject to item expiry. When there is no usable snapshot, show unavailable and a verified official fallback if one exists. Errors and partial weather outages leave other sources and layers usable.

## Architecture and deployment

- Build a fully client-side React app. Deploy the production build as static files served by Caddy on the existing Raspberry Pi. The browser requests basemap tiles and provider data directly. Backends, proxies, serverless functions, databases, and ingestion jobs are outside the architecture.
- Use free provider plans with no path to chargeable usage. A plan with automatic paid overages requires a hard spending cap that enforces zero cost.
- Treat all bundled configuration and values as public. Use a browser API key only for a provider that supports public clients, and restrict it to the production domain and required APIs where supported.
- Use synthetic fixtures for controlled test cases. Keep live responses out of the repository, verification notes, and test fixtures.

## Provider verification

Evaluate Geoportail and each live feed separately. Evaluate camera-location data and camera imagery as separate uses. Complete the following checks before calling an integration verified.

1. Confirm the current licence, attribution, display and reuse terms, free quota, and spending limits for the intended use.
2. Make a real browser request and render its result on the deployed HTTPS origin. Confirm that script-readable requests satisfy CORS and that media display works by the intended mechanism.
3. Check successful empty responses where applicable, missing timestamps, stale data, provider failures, and rate-limit handling for quota-limited feeds. Use synthetic responses when inducing these conditions against the live service would be impractical.
4. Display required credits visibly and provide an official source link. If an integration requires private credentials, paid usage, a proxy, or fails display or browser-access checks, ship an explicitly labelled official viewer link where useful or mark the source unavailable. Record the evidence and release state in [PLAN.md](PLAN.md#decisions-and-verification-log).

The provider names in this spec are integration targets. Record confirmed endpoints, terms, polling intervals, freshness thresholds, and final release states as milestone decisions after verification.

## V1 acceptance checklist

| Area | Pass condition |
| --- | --- |
| Static deployment | The production build loads from the intended Caddy HTTPS origin. Static assets resolve on a fresh visit and reload. The application uses direct browser requests to verified providers. |
| Desktop | The Geoportail map opens at the country extent. Its border, terrain, names and credits are legible. Pan, zoom, selection, and the integrated map layer toggles work without unwanted viewport resets. |
| Mobile disabled | On iPhone Safari, other common phone browsers, and tablets, the site displays only the desktop-only notice. A network inspection confirms that the map and live feeds remain inactive on initial load and reload. Test tablet browsers that identify as desktop. Desktop still works in a narrow window and on a touch-capable computer. |
| Live lifecycle | A hidden page pauses polling. Returning after a source goes stale shows the correct status, expires old items, and refreshes due feeds. Disabled sources and late responses cannot overwrite current data. |
| Data states | Missing source times, stale data, unavailable feeds, a current successful empty result, and rate limiting remain distinguishable. Errors leave other layers usable. Displayed times agree with Luxembourg local time. |
| Providers | Each feed has documented evidence for its release state, visible credits where required, and a working official link where a fallback is provided. Any enabled live feature is verified from the deployed site. |
| Storage and cost | Reloading requests data again without restoring app-managed snapshots. Live readings are absent from app-managed storage and service-worker caches. Captured readings and private credentials are absent from build assets, and every enabled provider meets the zero-cost rule. |
