# Garmin Wrapped — a MINI WATT product ⚡️

A Garmin annual recap prepared for independent visitors at **https://garmin-wrapped.miniwatt.app**. The existing sports-poster design, motion controls, 1080×1920 exports, fictional demo and 184-concept design library are preserved. Real stories are calculated from imported records and admitted only when their required measurements are complete.

## How your Garmin key is handled

Garmin's Personal API does not allow websites to call it directly from the browser (it sends no CORS headers), so one small server step is unavoidable. This repository is the complete code of that step:

1. **The key is used once and thrown away.** Your browser sends it over HTTPS to `/api/connect` ([`server/api.mjs`](server/api.mjs)). The server exchanges it with Garmin for a short-lived access token ([`exchangeKey` in `server/garmin.mjs`](server/garmin.mjs)). The key is never stored or logged.
2. **The access token stays with you, encrypted.** It is sealed with AES-GCM into a `Secure`, `HttpOnly`, `SameSite=Strict` cookie that lives in your browser for at most 20 minutes (`seal` in [`server/api.mjs`](server/api.mjs)). There is no database: the server keeps no copy.
3. **Records pass through, nothing is saved.** For each request the server unseals the cookie, asks Garmin for that piece of data and returns it. The recap itself is calculated in your browser ([`public/metrics.mjs`](public/metrics.mjs)) and kept in memory only.
4. **The session is closed as soon as the import ends.** Whether it succeeds or fails, the browser calls `/api/disconnect`, which clears the cookie ([`public/importer.mjs`](public/importer.mjs)).
5. **Logs contain no personal data.** Errors log only a request ID, route, error code, status, duration and, when Garmin refused, Garmin's numeric status code.
6. **Remembering the key is your choice.** Only if you tick "Remember my key on this device" is the key saved, in this browser's local storage and nowhere else ([`public/key-store.js`](public/key-store.js)). `npm run check` fails if any other file touches browser storage.

You can revoke or regenerate your key in Garmin at any time.

## Deployment

The repository includes an example Cloudflare configuration. Configure your own domain, Worker, rate-limit namespaces and runtime secrets before deploying. The example configuration is deliberately blocked from deployment. Never commit credentials or runtime secrets.

## Develop and verify

Use Node 24.21+ and npm. No personal credentials are needed for the tests or demo.

```sh
npm ci
npm run dev
npm run check
npm run typecheck
npm test
npm run build
npx playwright install chromium webkit
npm run test:e2e
npm audit --omit=dev --audit-level=high
```

The local preview runs at http://127.0.0.1:5173. The Sites starter supplies a local mock identity; deployed requests use Sites authentication. Unit/API/importer tests inject fake Garmin responses and exercise default wellness inclusion, source-failure omission and explicit importer exclusions; browser tests mock only the application's API and exercise the real UI, normalization-to-story flow, consent and canvas export. Neither is a live Garmin account test.

Responsive browser coverage includes Chromium and WebKit on desktop and mobile. All recap slides are checked at seven viewport sizes from 320×568 to 1920×1080, including tablet and phone landscape; all 184 library templates are checked at desktop, tablet and compact-phone sizes. The checks measure drawn text against the live navigation bounds and exercise the onboarding, dialogs and portrait export controls after resizing.

For a local development key default, set `DEV_GARMIN_API_KEY` in the ignored `.dev.vars` file. The dev server prefills the password field on entry and when returning to connect; production builds omit this behavior. Keep actual keys out of tracked files.

## Connection and privacy

Each visitor connects with their own Garmin Personal API key. Recaps are calculated in the browser, and health-card exports require separate confirmation. The full privacy policy is in `public/privacy.html`.

Garmin’s Personal API is intended for individual use; check Garmin’s terms before offering an integration to other users.

## Pipeline

`Garmin -> bounded pages -> allowlisted normalized records -> coverage ledger -> verified candidates -> ordered Chapters[].Stories[] -> presentation admission -> sanitized export`.

- `server/garmin.mjs`: documented Personal API auth, activity search, daily wellness and monthly sleep adapters; request timeouts, capped transient retries, no auth retries.
- `server/api.mjs`: platform identity, same-origin POST enforcement, request limits, encrypted/user-bound sessions, no-store responses, redacted errors and security headers.
- `public/importer.mjs`: cancellable import, terminal-page completeness, repeated-page detection, optional-source failure omission, connection cleanup.
- `public/metrics.mjs`: versioned normalization, per-metric coverage/provenance, timezone-based year boundaries, duplicate conflict rejection, multisport-child exclusion and chapter planning.
- `public/activity-audit.mjs`: private, in-memory activity breakdown with exact Garmin types, dates and links, plus counts of excluded duplicates, multisport children and records outside the period. It is never part of card exports.
- `public/story-model.mjs`: admission, unique claims, health consent, display-only export allowlist and chapter-plan adaptation.
- `public/app.mjs`, `public/onboarding.mjs`, `ui/index.html`: real flow and demo, accessible DOM descriptions, dialogs, reduced motion, navigation, recovery and data clearing.
- `public/dot-engine.mjs`, `public/dot-spec.mjs`, `public/dot-card.mjs`, `public/dot-scene.mjs`, `public/dot-render.mjs`: the “one dot per activity” design. The spec maps admitted stories’ display fields to cards; the same renderer serves live stories, thumbnails and 1080 × 1920 exports. The dot layer uses a vendored Three.js subset (`public/vendor/three-dots.mjs`, rebuilt by `node scripts/vendor-three.mjs`) with a 2D fallback. `public/visual-system.mjs` still supplies the template allowlist used by story admission. See [DOT-DESIGN.md](DOT-DESIGN.md) for the 89-card inventory.
- `scripts/check.mjs`, `.github/workflows/check.yml`: source/security boundary and image-budget checks, tests, dependency audit and production build.

### Verified story families

The year overview includes recorded activities, total minutes/hours when duration coverage is complete, distinct active days, a donut and counts for every sport family, and a twelve-month heat map. Peak and quietest comparisons preserve ties, exclude unfinished/future months and are disabled for partial imports. Missing duration switches the heat map to explicitly labeled session counts. Sport copy and layouts vary by measurement: equipment introduction, recorded time, distance, weekday distribution and ranked longest distances. Demo and production use the same planner and renderer. Aggregate chart fields are validated and copied through an explicit export allowlist.

Session count and complete recorded hours across 18 sport families; distance and longest recorded distance for applicable sports; weekday patterns with enough sessions and a unique winner; sport mix; recorded steps and peak step day; total floors climbed on recorded days (omitted when none were recorded); median recorded sleep (30+ nights); recorded activity peak HR, average activity heart rate and its monthly trend, average resting heart rate (30+ days), and overnight HRV (30+ nights) when available; overview and finale. Unknown types remain in “Other activities”. Distance/duration require usable numeric measurements in every eligible record. Missing records never become zero.

Share cards can be saved as a 1080 × 1920 PNG or, where the browser can encode H.264 with WebCodecs, as a 7-second looping MP4 (`public/share-video.mjs`): the card's dots fly in and its numbers count up, it holds while hearts beat at the recorded BPM, then the dots fly back out so the last frame meets the first. Frames use the share-card renderer and are encoded on the device; `public/vendor/mp4-muxer.mjs` (rebuilt by `node scripts/vendor-mp4-muxer.mjs`) only packs them into an MP4 and is loaded the first time a video is made. Browsers without an H.264 encoder see image sharing only.

Every card states what one dot means (one activity, one hour, 10 minutes, a distance unit, one night…). Hours cards fill a sport-specific outline (a track, a chainring, an interval timer, a kettlebell…) with one dot per stated unit; grey dots show the unfilled part of the outline and never stand for a measurement. When a value is too large for one dot per unit, the unit grows and the legend says so. The same renderer serves live cards, chapter thumbnails and exports, including alternate export colors. Browser regressions verify that each sport has its own motif and dial, that verified measurements appear unchanged, and that small and large values fit phone, tablet, landscape, desktop and portrait export layouts.

`indexComplete` means all pages returned for the requested window were consumed. It does not prove Garmin recorded every activity performed. Imports always use the current year in the device’s automatically detected timezone. Activity dates are converted from explicit UTC into that timezone; daily wellness uses Garmin's calendar dates. Current-year copy says “so far”. Partial imports never generate a longest-of-year claim. Unsupported detailed concepts (FIT splits, routes, power/HR-zone analysis, nutrition, hydration, technical sport metrics, etc.) stay in the design library and do not generate claims. The full 176-candidate reference specification lives in `../garmin_wrapped_story_engine_v3`; this implementation provides the supported first-release metric families rather than claiming all concepts have calculators.

Reloading a story URL returns to connection with an explanation that the private recap was cleared. Fictional records load only after explicitly choosing the demo. To investigate a sport count after import, open the chapter menu and choose “Activity breakdown, coverage & privacy”; unknown Garmin types remain under Other activities with an explanation in coverage details.

The heart-rate chapter shows the mean of Garmin's recorded per-activity heart-rate averages. Each activity has equal weight, regardless of duration; missing activity HR is omitted and the number of contributing activities is shown. The 12-month activity chart averages the recorded activities within each month. The resting-HR chart averages daily resting values when at least two months have 10+ recorded days and the source has 30+ days overall. Both charts highlight the highest and lowest displayed monthly averages, preserve ties at displayed precision, and include the current month so far when available. Future and missing months remain blank; partial activity imports do not rank months. The HRV chart uses monthly medians, with 10+ recorded nights per month and 30+ nights overall. HRV uses Garmin's `lastNightAvg`, never the rolling weekly average. Activity peak HR is the highest usable maximum in the imported activities, without estimating physiological HRmax. Garmin's daily `restingValue` may fall back to the daily minimum; coverage details explain this. HRV import failures discard the partial HRV source while preserving the rest of the recap. All heart-rate and HRV cards require separate export consent.

### API contracts

Verified against Garmin's Personal API Swagger and official Python client:

- POST `/personalapitoken-service/personal-api/personal-api-key/token`, `Authorization: ApiKey ...`, text JWT response.
- GET `/activitylist-service/activities/search/activities`, direct array, `start`, `limit=99`, inclusive local-date bounds, `excludeChildren=true`.
- GET `/usersummary-service/v2/dailysummaries`, `{data:[]}`, one-year range. Steps use `movement.steps.value`; floors climbed use `movement.floorsAscended.value` (whole floors, per the Swagger `MovementV2DTO`), only when `includesWellnessData` is true.
- GET `/sleep-service/sleep/dailySleepSummariesByDate`, direct array, max 31 days.
- GET `/hrv-service/hrv/daily/{fromDate}/{toDate}`, `{hrvSummaries:[]}`, requested month by month. Only calendar date and usable overnight average enter the recap.
- GET `/userprofile-service/userprofile/settings` (the official client's `get_user_profile_settings`). Only `measurementSystem` (`metric`, `statute_us`, `statute_uk`; top level or under `userData`) leaves the server. Both statute systems show distances in miles, as Garmin Connect does. The call is optional: any Garmin error returns no setting, and the device time zone decides instead (US and UK zones → miles). Calculations stay in metres; only displayed values, labels, copy and dot units change. The fictional demo uses kilometres; add `?units=imperial` to preview miles.

Sources: https://developer.garmin.com/gc-developer-program/personal/swagger-docs/ and https://github.com/garmin/connect-personal-api-python .

Data-quality notes and optional-source failures are available under the story menu’s “Activity breakdown, coverage & privacy”. They never add a repeated warning banner to story cards. Unavailable measurements still cannot generate stories. Hosted HTTP 526 responses are reported in coverage details as secure-connection failures and never cause certificate checks to be bypassed.

## Hosting

`wrangler.cloudflare.jsonc` contains an example configuration for a standalone Worker. `public/` contains static assets and `ui/index.html` is served by the root route. `dist/` is generated and ignored. `.openai/hosting.json` and the Sites Vite integration retain the original Site identity.

Cycling recaps end with a MINI WATT invitation after the year receipt. It is shown only when an admitted cycling chapter exists, is excluded from personal card exports, and links to miniwatt.app without passing recap data.

Outbound MINI WATT links use `utm_source=garmin_wrapped` and `utm_medium=referral`. Product credits use `utm_campaign=product_credit` with `utm_content=header` or `footer`; the cycling invitation uses `utm_campaign=cycling_promotion` and `utm_content=recap_cta`.
