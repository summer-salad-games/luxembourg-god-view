# Luxembourg God View implementation plan

[Project rules](AGENTS.md) · [Product and technical specs](SPECS.md)

## Current status

- **Development paused** — The user paused development on 2026-12-13. The existing public preview remains available. Resume only when requested.
- **Next milestone** — M7, release verification. M1 and M3 through M6 are complete. M2 still needs the Geoportail service-terms check and a physical iPhone check.
- **Last verified** — The deployed Flights card links directly to the map.flights viewer centered on Luxembourg. Chrome and WebKit verified the link-only card, all three map layer toggles, the 50% cloud opacity default, and zero provider requests in the emulated mobile path. All 16 automated tests passed and all 14 deployed files matched the build.
- **On resumption** — Confirm the terms for direct use of the Geoportail vector tile service and run the [V1 release checks](SPECS.md#v1-acceptance-checklist), including the mobile-disabled flow on a physical iPhone. Live aircraft positions and live camera imagery are currently available through external viewers.

## Development commands

Run these commands from the repository root with Node.js 22.12+ on the Node 22 line, or Node.js 24 and later.

```sh
npm ci
npm run dev
npm run check
npm test
npm run build
npm run preview
```

`npm run build` type-checks the app and writes its static output to `dist/`. Caddy serves the contents of `dist/` at the site root with `file_server`. The build includes the MapLibre worker as a static asset and has no runtime server dependency. The local Caddy smoke test used `https://localhost:8443` with `dist/` as the document root and Caddy's internal TLS issuer.

## Raspberry Pi deployment

- The public HTTPS origin is [luxembourg.axeyx.com](https://luxembourg.axeyx.com/). Connect with `ssh axeyx@axeyx.local`. Caddy serves `/var/www/luxembourg.axeyx.com` from `/etc/caddy/sites/luxembourg.caddy`, with the shared security headers and public access confirmed by the user.
- Build locally and transfer the contents of `dist/` to a private staging directory on the Pi. Back up the current `index.html` outside the document root. Install the hashed assets and icon first, then atomically replace `index.html` with the new version. File-only releases use the existing Caddy configuration.
- Verify the public response and checksums for the entry page and assets. Open the public origin in desktop and mobile browsers and check the map, toggles, and mobile-disabled notice.
- The deployed build's entry page has SHA-256 `aef05ee5ec9aad2f22ab4d21f29899711562821d4b7b3bdff2ab9a66602a3a7e`. The previous cloud opacity build is backed up as `/var/backups/luxembourg-god-view/release.4ttudmVd/index.html`. To roll back, install that file to a temporary path in the document root and atomically rename it to `index.html`. The previous hashed assets are still in the document root.

## Milestones

| ID | Milestone | Status | Exit criteria |
| --- | --- | --- | --- |
| M1 | Project foundation and HTTPS test origin | Complete | A clean checkout builds static files reproducibly, the shell loads over Caddy HTTPS from the intended domain, and another AI can run the app using the repository instructions. |
| M2 | Geoportail map and desktop-only access | In progress | The Geoportail map opens on desktop at the country extent with visible credits. Mobile browsers show the desktop-only notice without requesting map or live data. |
| M3 | Shared live data lifecycle | Complete | Synthetic cases verify independent layers, visibility-aware refreshing, expiry, races, empty and unavailable feeds, and rate-limit handling. |
| M4 | Weather | Complete | Meteosat, Findel observations, official warnings, and radar each have a verified integration or a documented release fallback. Weather status is independent per source. |
| M5 | Road traffic and public cameras | Complete | CITA incidents, closures and roadworks and the camera catalogue are verified or have documented release fallbacks. Selection, camera matching, expiry, and official links work where data is available. |
| M6 | Flights | Complete with viewer fallback | The live viewer centered on Luxembourg is verified from the deployed site. An in-map feed requires verified direct browser access and sufficient quota. |
| M7 | Release and deployment verification | Pending | The production build passes all desktop flows and the mobile-disabled checks. Production results and any provider limitations are recorded in the handoff. |

### M1 — Project foundation and HTTPS test origin

- Set up the React project, dependency lockfile, and commands for development, build, and verification. Record the runtime requirements and commands once they exist.
- Build the desktop application shell, shared layer controls, and the desktop-only notice using synthetic data where useful.
- Establish a minimal Caddy-served build on the intended HTTPS origin so browser-access checks can start before live UI work is complete. Confirm the deployment path and access first.
- Identify candidate feeds and official fallback viewers. Collect public-use, attribution, quota, and browser-access evidence using the provider checks in [SPECS.md](SPECS.md#provider-verification).

### M2 — Geoportail map and desktop-only access

- Verify available Geoportail vector sources, style controls, attribution, and surrounding coverage. Resolve the map renderer choice against those findings.
- Implement the initial extent, muted terrain styling, zoom-dependent detail, and desktop pointer and keyboard navigation. Verify the Geoportail map renders on the deployed HTTPS origin.
- Keep map position and zoom independent of feed refreshes and layer controls. Preserve selection while the feature remains available.
- Verify mobile browser detection, the desktop-only notice, and the absence of map and live-data requests on mobile. Check that the normal desktop flow still works on a narrow window and a touch-capable desktop.
- Raise a release blocker if the required basemap cannot satisfy the architecture and coverage requirements. Record the evidence before proposing a change to the basemap requirement.

### M3 — Shared live data lifecycle

- Use one shared React polling hook and keep one in-memory snapshot per live feed. Track source and fetch times separately, format times for Luxembourg, cancel or invalidate superseded requests, and apply per-source freshness and expiry rules.
- Verify successful empty results, missing timestamps, failures with and without prior data, hidden tabs, returning after expiry, disabled layers, overlapping refresh triggers, and responses that arrive after a layer is disabled. Verify that reload requests the feed again without restoring app-managed data, and that HTTP-cached responses retain their original source time.
- Verify `Retry-After` in both supported header formats, including unavailable or invalid header values. Use synthetic responses for deliberate errors and rate limits.

### M4 — Weather

- Verify EUMETSAT Meteosat and the official MeteoLux observations, warnings, and radar independently. Confirm what can be displayed on the map, shown as a panel, or reached through an official link.
- Add the verified integrations, per-source statuses, georeferenced overlays where supported, and fallback links. Check timestamps, warnings, and layer ordering against the live response.

### M5 — Road traffic and public cameras

- Verify the browser-accessible CITA DATEX II event feed and its location, direction, time, and validity fields. Render active reports and a selected event's details.
- Verify CITA camera location reuse independently from imagery. Add markers and official views for the eligible catalogue. Validate the nearest-camera match where road and direction information support it.
- Decide whether measured traffic flow qualifies. Record the result and keep it optional for the V1 release.

### M6 — Flights

- Verify the adsb.lol endpoint, coverage, response fields, public-use terms, credits, and quota. Set and record a polling interval and expiry policy before enabling the live feed.
- Render current reported aircraft and their available details. Verify that aircraft with expired positions disappear and that a rate limit backs off without interrupting other sources.
- If a qualifying in-map feed is unavailable, state that in the Flights card and verify that the viewer link opens over Luxembourg and shows aircraft when the provider reports them.

### M7 — Release and deployment verification

- Run a clean production build. Deploy the static output to Caddy and check the production HTTPS origin with the actual domain and provider configuration.
- Complete the verification matrix in [SPECS.md](SPECS.md#v1-acceptance-checklist) on desktop. Check the mobile-disabled path on a physical iPhone running Safari and check tablet and Android phone detection. Record browsers, devices, and outcomes.
- Record the verified release state of each feed and confirm all source links and attributions. Confirm published build files contain only public configuration and no captured live payloads.
- Record the deployed revision and the repeatable build, deploy, and rollback steps. Close V1 only when its required checks pass and any permitted fallback is working.

## AI handoff

AI agents generate and maintain the application, tests, and project documentation. Use these three shared files for every AI handoff. Keep instructions in [AGENTS.md](AGENTS.md), requirements in [SPECS.md](SPECS.md), and execution state here.

- At the start of a session, read all three files and inspect the current working tree before changing it.
- When a requirement changes, update the file that owns it and review the other files for affected milestones, acceptance checks, or references in the same change. A requirement change that conflicts with `AGENTS.md` needs a confirmed decision before editing the project rules.
- Before handing off, update **Current status**, the affected milestone rows, and the decision or evidence log below. Include what changed, how to verify it, the next concrete action, and any blocker. Mark work complete only after its exit criteria are verified.
- Keep decisions, test outcomes, and references in the repository so the next AI can continue from a checkout. When access, permissions, a device, or a product choice is required, record what is needed and what is verified so far.

## Decisions and verification log

| Date | Milestone | Decision or evidence | Follow-up |
| --- | --- | --- | --- |
| 2026-12-09 | Planning | `AGENTS.md` is the project baseline. No live integrations or deployed builds have been verified. | Start M1. Add provider evidence as tests run. |
| 2026-12-09 | Planning | The user confirmed that V1 is desktop-only and that the AI handoff uses only `AGENTS.md`, `PLAN.md`, and `SPECS.md`. | Verify the mobile-disabled path in M2 and at release. |
| 2026-12-09 | M3 | V1 keeps one in-memory snapshot per live feed. Normal browser HTTP caching follows provider headers. | Verify reload, stale-on-failure behaviour, and timestamp handling in M3. |
| 2026-12-09 | M1 | Bootstrapped React, TypeScript, and Vite with a lockfile. `npm ci` and `npm run build` passed on Node 26.13.0. Caddy 2.11.9 served `dist/` over local HTTPS. | Repeat the check on the intended domain. |
| 2026-12-09 | M2 | Chrome 158 and Playwright WebKit 27.2 rendered the Geoportail preview at the country extent with visible credits. Checked zoom, reset, keyboard toggles, independent layer state, a narrow window, touch-capable desktop, and the basemap error fallback. Chrome phone and tablet profiles and a WebKit iPhone profile showed the desktop-only notice and made zero provider requests on load and reload. | Verify the production origin and a physical iPhone. Confirm the direct vector style's public use terms. |
| 2026-12-09 | M1, M2 | Deployed the preview to the Raspberry Pi. The public HTTPS page and all assets matched the local build. Repeated the desktop and emulated mobile checks on the deployed origin in Chrome 158 and Playwright WebKit 27.2. | Verify on a physical iPhone and confirm Geoportail's service terms for release. |
| 2026-12-09 | M3 | Added the shared in-memory React polling hook and verified visibility changes, independent source failures, late-response rejection, stale and expired readings, successful empty responses, missing source times, and rate-limit delays. `npm test` and the browser lifecycle smoke check passed. | Reuse the hook for verified feeds. Add item-level expiry when event and aircraft sources are connected. |
| 2026-12-09 | M4 | Deployed and verified live Findel observations and the Meteosat GeoColour layer in Chrome 158 and WebKit 27.2 on the public HTTPS origin. Both source times and last fetch times are visible. Weather display and polling are disabled on mobile. | Verify nationwide warning coverage and radar reuse. |
| 2026-12-09 | M4 | The low-contrast GeoColour frame blended into the basemap at 32% opacity. Deployed a cloud-top-height default with a colour scale and a higher-opacity GeoColour option. Verified both raster views, provider credits, retained zoom, and mobile access behaviour on the public origin. | Keep one satellite product active per tab and verify warnings and radar separately. |
| 2026-12-09 | M4 | Deployed the MeteoLux national warnings panel and verified its live response in Chrome 158 and WebKit 27.2 from the public origin. Synthetic tests covered severity, regional scope, start and expiry without polling, and stale and unavailable states. The radar link returned HTTP 200. | Keep the radar viewer as the release fallback. Proceed to M5. |
| 2026-12-09 | M4 | The user chose GeoColour satellite imagery as the sole cloud overlay. Removed the cloud-top-height view and verified that production requests only the GeoColour frames. | Proceed to M5. |
| 2026-12-09 | M5 | Deployed CITA DATEX II 3.6 reports and 94 map camera pins. Chrome and WebKit on the public origin verified live reports, selection, zoom-dependent camera visibility, official camera destinations, independent toggles and mobile access. Synthetic cases covered blank or malformed XML, expiry and nearby camera matching. | Proceed to M6. Measured traffic flow remains optional and was not needed for this milestone. |
| 2026-12-10 | M6 | Deployed the Flights fallback. Chrome 158 and Playwright WebKit 27.2 opened the separate viewer over Luxembourg with live aircraft visible. The Flights toggle independently controls the status and link. The app made zero flight provider requests before opening the viewer, and emulated Android and iPhone made zero external requests on initial load and reload. All 16 tests passed and all 14 HTTPS build files matched. | Proceed to M7. Revisit in-map positions if a direct browser feed meets the public display, quota and freshness requirements. |
| 2026-12-10 | M4 | Added a cloud opacity slider with a 50% default. All 16 tests passed. Chrome 158 and Playwright WebKit 27.2 verified MapLibre opacity changes, keyboard input, no extra satellite requests, stable map position and zoom, retention across Weather toggles, and the mobile-disabled path on the local build. | Confirmed the 50% default on the deployed build during the Flights link update. |
| 2026-12-10 | M6 | Removed the Flights toggle at the user's request. On the deployed build, Chrome 158 and WebKit 27.2 verified that the Flights card always offers the viewer link and the three map layer toggles still control their own layers. All 16 tests passed and all 14 HTTPS build files matched. | Keep viewer-only sources available as links. |
| 2026-12-13 | Handoff | Paused development at the user's request. The current code, tests, and handoff files are ready for a future checkout. | M2 and M7 remain open. |

For each provider decision, record the source and feed type, verification date, official terms and attribution links, cost and quota evidence, test origin and browser, request and display outcomes, and release state. Record relevant build revisions or test references. Keep credentials and live payloads out of handoff notes.

### Provider candidates

Initial browser checks ran on 2026-12-09 in Chrome 158 from local Caddy HTTPS and the public deployment. The rows below record later provider decisions where applicable.

| Source | Evidence | Follow-up |
| --- | --- | --- |
| Geoportail vector basemap | MapLibre rendered the [Topo Gray GL style](https://vectortiles.geoportail.lu/styles/topomap_gray/style.json) and its vector tiles from the local and deployed origins. The preview shows Geoportail Luxembourg, OpenMapTiles, MapTiler, and OpenStreetMap credits. The [Geoportail API listing](https://data.public.lu/en/datasets/api-geoportail/) requires ACT approval for domains using that API. | Check how the [Geoportail terms](https://geoportail.lu/fr/propos/mentions-legales/) and limits apply to direct use of the tile service. Confirm any domain registration and required attribution before V1 release. |
| MeteoLux Findel | The [MeteoLux open data page](https://meteolux.public.lu/fr/services-publications/acces-open-data.html) documents free public access to minute readings under CC0. `/api/v1/hvd/observations` returns a timezone-aware source timestamp and works directly from the deployed origin. The preview credits MeteoLux and shows temperature, humidity, wind and pressure when supplied. | Enabled. Poll every two minutes while visible. Mark stale after five minutes and expire after twenty. The official open data page specifies free public access and gives no numeric quota. |
| MeteoLux weather warnings | The [official national warning page](https://meteolux.public.lu/fr/vigilances/aujourdhui-demain.html) uses the `vigilances` array in `/api/v1/metapp/weather?langcode=en&city=456` for northern, southern, and nationwide warnings. The [MeteoLux API catalogue](https://data.public.lu/en/datasets/meteolux-api/) lists CC0. Chrome and WebKit successfully fetched and displayed the national response from production. | Enabled. Poll every three minutes while visible, mark stale after ten minutes, and expire the snapshot after thirty minutes. Each warning follows its own validity interval. This feed gives no publication timestamp or warning geometry. The API requires no credentials and gives no published numeric quota. |
| MeteoLux rain radar | The [official viewer](https://meteolux.public.lu/fr/observations/animations-images-radar.html) combines DWD and IRM radar data. Its Greater Region GeoTIFF index was reachable with CORS, and the viewer is accessible. The [EUMETNET policy](https://www.eumetnet.eu/data-access/data-policy/) describes reuse of OPERA data. The Greater Region composite index did not specify reuse terms for that derived product. | Official viewer is the release fallback. Treat the regional composite's external display permission as unconfirmed. |
| EUMETSAT Meteosat GeoColour | The [GeoColour RGB product](https://user.eumetsat.int/catalogue/EO:EUM:DAT:0913) is free and unrestricted under CC BY 4.0 with EUMETSAT and NASA credit. The deployed preview reads WMS capabilities and renders a regional crop from the latest published `mtg_fd:rgb_geocolour` frame with both credits. | Enabled as the cloud overlay. Refresh every ten minutes while Weather is enabled and the page is visible. Mark stale after sixty minutes and expire after two hours. The public WMS accepts direct requests without credentials and gives no numeric quota in its [service documentation](https://user.eumetsat.int/data-access/eumetview/resources). |
| CITA DATEX II | Chrome and WebKit read [DATEX II 3.6 events XML](https://www.cita.lu/info_trafic/datex/situationrecord36) directly on the deployed origin. The [official catalogue](https://data.public.lu/en/datasets/cita-evenements-trafic-en-datex-ii-v3-6/) lists CC0 and a one-minute publication cadence. Blank HTTP 200 responses have occurred on the bare hostname, and a synthetic blank response showed unavailable. | Enabled on the `www` hostname. Poll every two minutes while visible, mark stale after five minutes, and expire the snapshot after twenty minutes. Apply each report's validity and replace the snapshot on each validated publication. Display CITA attribution and the official traffic link. The published feed requires no credentials and gives no numeric quota. |
| CITA cameras | The [official locations catalogue](https://data.public.lu/en/datasets/cita-cameras-autoroute/) lists CC0. Bundled 94 coordinate records with camera names and directions from CITA's viewer pages. Matched 93 road-page anchors and checked the remaining camera's direct view separately. Production checks opened official camera destinations. | Enabled at zoom 11 and above. Each camera links to its individual CITA page. Camera imagery is link-only. |
| adsb.lol flights | The [API documentation](https://www.adsb.lol/docs/open-data/api) lists ODbL 1.0, 500 anonymous requests per IP per day, and `Retry-After` on HTTP 429. On 2026-12-10 the 65 NM radius endpoint returned HTTP 200 without `Access-Control-Allow-Origin` and Chrome on the deployed origin could not read it. The adsb.lol globe returned HTTP 403 for this network. | Direct feed disabled. Recheck CORS and browser-readable rate-limit headers before reconsidering it. |
| Alternative flight feeds | On 2026-12-10 the [adsb.fi Open Data endpoint](https://github.com/adsbfi/opendata) also lacked CORS. The [Airplanes.live radius endpoint](https://airplanes.live/api-docs/) returned HTTP 403. [AvioADSB's API](https://avioadsb.org/docs/api) allowed browser access and exposed `Retry-After` on a 429, but its anonymous tier supplies 100 requests per network per day. A continuously open tab would need about 15 minutes between requests even before allowing for other users on the same network. | No alternative feed enabled. |
| map.flights live viewer | The provider [documents its coordinate and zoom links](https://map.flights/dev). On 2026-12-10 the [Luxembourg viewer](https://map.flights/?lat=49.75&lon=6.12&zoom=8) opened from the deployed Flights card and rendered current aircraft in Chrome 158 and Playwright WebKit 27.2. The public viewer requires no key or payment. | Verified link-only fallback. The app makes no requests to the viewer or its API before the user follows the link. |

## After V1

**Watch Luxembourg** is the first planned enhancement. It is an optional browser-only tour of currently visible activity, and it stops when the visitor interacts with the map.
