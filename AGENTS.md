# AGENTS.md

## AI workflow

This project is generated and maintained by AI. Read this file, [SPECS.md](SPECS.md), and [PLAN.md](PLAN.md) before making changes.

- `AGENTS.md` owns project rules and constraints. `SPECS.md` owns expected behaviour and acceptance criteria. `PLAN.md` owns milestones, decisions, verification evidence, and the next action.
- Update the relevant files in the same change when requirements or milestones change. Follow the [AI handoff checklist](PLAN.md#ai-handoff) before ending a work session.
- Use these three files for AI handoff. The repository must carry enough context for another AI to resume without the previous conversation.

## Project

Build a live, desktop-only, map-first view of Luxembourg. A desktop visitor opens the site, sees the whole country, and can zoom into a storm, a traffic incident, an aircraft, or a public motorway camera. On mobile devices, show a desktop-only notice and keep the map and live layers disabled.

V1 has four layers: weather, road traffic, flights, and public cameras.

## Architecture and cost

- Use React for a fully client-side web app. The production build must deploy as static files served by Caddy on the existing Raspberry Pi.
- The browser requests map tiles and live data directly from providers. A backend, proxy, serverless function, database, or scheduled ingestion job falls outside the architecture.
- Use only free plans. A provider with automatic paid overages is eligible only if a hard spending cap can enforce zero cost.
- A browser API key is acceptable when the provider supports public clients. Restrict it to the production domain and required APIs where supported. Treat every value shipped in the frontend bundle as public.
- Keep one in-memory snapshot per live feed. Replace it on a successful refresh. Keep the last usable snapshot marked stale if a refresh fails, and let its items expire. Reloading starts a new session and requests data again. Do not write live data to local storage, IndexedDB, a service-worker cache, or files. Normal browser HTTP caching may follow provider headers for static assets, basemap tiles, and live responses.

## Basemap and navigation

- Use Luxembourg Geoportail vector mapping with a muted terrain style. Keep rivers, relief, and the national border legible. Reserve strong colours for live overlays.
- Open with the whole country in view and enough surrounding territory to see incoming weather and flights approaching Findel.
- At country scale, prioritise major place names, weather, aircraft, and significant road incidents. Reveal road numbers, smaller places, and individual cameras as the visitor zooms in.
- Give each integrated map layer an independent toggle. Show viewer-only features as links. Preserve the current map position and zoom when a layer refreshes or a toggle changes.

## Live layers

| Layer | V1 behaviour | Integration decision |
| --- | --- | --- |
| Weather | Show the latest Meteosat cloud image, current Findel station observations, and active official weather warnings. Include the latest rain-radar frame when available for external display. | Use EUMETSAT and MeteoLux. Label Findel readings with their station name. If radar embedding or reuse remains unconfirmed, link to the official radar viewer. |
| Road traffic | Show active CITA motorway and expressway incidents, closures, and roadworks. On selection, show the affected road, direction, report time, and nearest public camera when available. | Use CITA DATEX II events. Add colour-coded traffic flow only if a provider such as TomTom meets the browser-access, licensing, coverage, and zero-cost requirements. Treat incident reports and measured traffic flow as separate data. |
| Flights | Show current reported aircraft positions over Luxembourg and the nearby border area. On selection, show callsign, altitude, ground speed, direction, and position time when supplied. | Start with the adsb.lol public API. Respect its current per-IP quota and attribution terms. Choose a polling interval that fits the quota and honour `Retry-After` when rate-limited. |
| Public cameras | Show published CITA motorway camera locations. A visitor can select a marker and open the available official view. | Camera coordinates may be bundled as static reference data. Link to CITA by default. Embed imagery only after confirming permission for external display and testing it from the deployed site. |

## Freshness and failure handling

- Track the observation or publication time separately from the time the browser last fetched the feed. Label each accurately. If the provider omits the observation time, show it as unknown.
- Set freshness thresholds per source. A ten-minute-old satellite scan and a ten-minute-old aircraft position have different meanings.
- Poll only enabled layers while the page is visible. On return, refresh data that is due. Prevent overlapping requests and discard late responses that would overwrite newer data.
- Remove expired aircraft positions and resolved or expired incidents. When a feed fails, mark that layer stale or unavailable and keep the other layers usable.
- Distinguish a successful empty response from an unavailable feed. “No active incidents reported” is appropriate only after a successful, current response.
- Display times in `Europe/Luxembourg`. Keep timestamps with their timezone information internally.

## Provider verification

Before treating a feed as integrated:

1. Verify its current licence, attribution, free quota, and public-display terms for the intended use. Camera locations and camera imagery require separate checks.
2. Test a real request and render its result from the deployed HTTPS origin. Opening an endpoint in a browser tab does not establish that the app can read it through CORS.
3. Check the behaviour for an empty response, missing timestamp, stale reading, and unavailable provider. For quota-limited feeds, also check rate-limit handling.
4. Keep required credits visible and provide a link to the official source. If an integration requires private credentials, paid usage, or a proxy, use a clearly labelled official viewer link where useful or leave the feature unavailable.

## V1 completion

The static build runs under Caddy and opens directly to the Luxembourg map on desktop. Visitors can toggle the integrated map layers, select available features, see how fresh the information is, and reach official viewers for supported fallbacks. Verify desktop zoom, selection, hiding the page, and returning after data has gone stale. Verify on iPhone Safari that the desktop-only notice appears and the app makes no map or live-data requests.

Historical views, replay, aircraft trails, and persistent collection are outside v1. The first planned enhancement is **Watch Luxembourg**, an optional browser-only tour of currently visible activity that stops when the visitor interacts with the map.
