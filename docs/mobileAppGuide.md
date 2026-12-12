# PawSense mobile app (mobileApp/)

> Status 2026-12-12: the app now lives in this repo under `mobileApp/`; the CORS and Windows changes below are merged; the web build is served by the server at `/` (dashboard moved to `/dashboard/`); in the browser the app uses the page's own origin as API URL, so `EXPO_PUBLIC_BLOOP_API_URL` is only needed for phone builds. The rest of this guide is the original hand-over text.

Written for: the engineer who owns petTrackerServer (the Python 365GPS tracker server). It tells you what the new app is, how to run it against your server in about five minutes, what I changed in your repo, and what is still missing on the server side.

---

## 1. What this is

`pawsense-app` is a mobile and web app (Expo SDK 54, React Native 0.81) with the PawSense/Bloop UI: Home, Live map, Activity, Rest and Profile tabs. It has **no backend of its own**. It reads your server's existing JSON API and nothing else, so your server stays the single source of truth and your repo needs only one small change (section 4).

It replaces the single-page dashboard in `trackerServer/webApp/` as the customer-facing UI. Keep the old dashboard as an admin and debug page if you like; the two do not conflict.

| Tab | Shows | Data source |
|---|---|---|
| Home | Battery, signal, steps today, last seen, online status, alerts banner | `/devices/<imei>`, `/status`, `/events` |
| Map | Latest GPS fix, trail for the day, buttons: Locate now, Find (beep), Night light, safe zone | `/positions`, POST `/commands` |
| Activity | Steps today and last 14 days, estimated distance and calories | `/steps`, `/status` |
| Rest | Estimated rest and active time per hour | `/status` (step gains per hour) |
| Profile | Pet card (placeholder: "Your dog", default weight, not editable yet), settings rows | built-in defaults (see section 6, item 5) |

Anything that is **estimated** rather than measured is labelled "estimate" in the UI (calories, distance, rest time). Heart rate, temperature, breathing, scratch, bark and water screens exist from the earlier PET-1 design but are hidden by `SHOW_PET1_SENSORS=false` in `src/config.js`, because the QC01 has none of those sensors.

---

## 2. Run it against your server (5 minutes)

Requirements: Node 20 or newer, and your server running (`python3 -m trackerServer.server`).

```sh
unzip pawsense-app.zip && cd pawsense-app
npm install
cp .env.example .env          # then edit EXPO_PUBLIC_BLOOP_API_URL
```

`.env`:

```
EXPO_PUBLIC_BLOOP_API_URL=http://<your-machine-ip>:8080     # your HTTP API, no trailing slash
# EXPO_PUBLIC_BLOOP_TOKEN=...   only if the server runs with TRACKER_API_TOKEN
# EXPO_PUBLIC_BLOOP_IMEI=...    optional; empty = the most recently seen tracker
```

Expo reads `EXPO_PUBLIC_*` variables at bundle time, so restart Expo after changing them.

```sh
npx expo start --web          # opens http://localhost:8081 in the browser
```

- **No `EXPO_PUBLIC_BLOOP_API_URL`**: the app runs on built-in demo data and says "Demo data" on screen. Nothing breaks.
- **Phone**: the app is SDK 54. Expo Go from the stores now only opens the newest SDK, so a phone needs either a development build (`npx expo run:android`, or EAS Build) or the web build in the phone's browser at `http://<your-machine-ip>:8081`.
- **Without hardware**: run your simulator (`python3 -m simulator.replayDevice --stay-connected 7200`). The app shows its replayed data and the commands queue as normal.

Tests for the data layer: `node --test` (13 tests, no network needed).

---

## 3. How the app talks to your API

All calls are in `src/api.js` (a thin `fetch` wrapper, 8 s timeout, optional bearer token):

```
GET  /devices                         list; the app picks the newest unless EXPO_PUBLIC_BLOOP_IMEI is set
GET  /devices/<imei>                  every 10 s
GET  /devices/<imei>/positions?limit=400   every 10 s
GET  /devices/<imei>/events?limit=40       every 10 s
GET  /devices/<imei>/status?limit=300      every 60 s
GET  /devices/<imei>/steps?limit=14        every 60 s
POST /devices/<imei>/commands         {name, arguments}   on button tap
```

Fields it reads (names exactly as your API returns them): device `imei, isOnline, lastSeenAt, batteryPercent, isCharging, signalStrength, stepsToday, stepsUpdatedAt, firmwareString, softwareVersion`; position `latitude, longitude, recordedAt, receivedAt, source, hasFix`; step row `day, steps` or `stepsToday, at/receivedAt`; event `id, kind, receivedAt`. If you rename any of these, only `src/adapt.js` needs to change.

Commands the buttons send:

| Button | name | arguments |
|---|---|---|
| Locate now | `locateNow` | none |
| Find (beep) | `findDevice` | `{enabled: true/false}` |
| Night light | `ledSwitch` | `{enabled: true/false}` |

The app says plainly that a command is **queued** until the tracker's next check-in, because your server flushes commands on the next inbound frame.

Event kinds mapped to alerts: `sos`, `vibration`, `lowBattery`, `chargerConnected`, `chargerDisconnected`, `chargingComplete` (see `ALERT_TYPES` in `src/adapt.js`).

---

## 4. The two changes I made to your repo (please merge)

Both are small and tested. Patch file: `app-integration.patch` (apply with `git apply app-integration.patch`).

1. **CORS** (`trackerServer/httpApi.py`). The web build runs on another origin (`localhost:8081`, later your app's domain), so the browser blocks every API call without these headers. Added `do_OPTIONS` (preflight, 204) and `Access-Control-Allow-Origin: *` on JSON responses. The preflight is answered **without** auth, as browsers require, but real requests are still checked against `TRACKER_API_TOKEN`. Two new tests in `tests/test_httpApi.py`.
   - Before production: replace `*` with your app's real origin.
2. **Windows start-up crash** (`trackerServer/server.py`). `loop.add_signal_handler` raises `NotImplementedError` on Windows event loops, so the server could not start there. Wrapped it in a try/except. No effect on Linux or Railway.

Nothing else in your repo was touched. The existing 365GPS codec, frame reader, SQLite schema and simulator are used as they are. Your steps decoding (steps u16 then activity counter u16 in the 22-byte status packet) is exactly what feeds the Activity tab, so thank you for working that out.

---

## 5. Putting the UI in front of customers

Pick one:

**A. Separate repo (recommended).** Keep `pawsense-app` as its own repo. Your server stays a pure backend. Build for the stores with EAS (`eas build`) and host the web build anywhere static.

**B. Serve the web build from your server.** Build once:

```sh
EXPO_PUBLIC_BLOOP_API_URL=https://<your-api-domain> npx expo export --platform web --output-dir dist
```

I ran this and it produces `index.html` plus `_expo/static/js/web/AppEntry-<hash>.js` (about 1.5 MB). Two things to know before serving it from `httpApi.py`:
- The HTML references `/_expo/...` with absolute paths, so it must be served at the domain root. Your current `/` serves the old dashboard, so you would either move the dashboard to `/admin` or put the app on a second domain.
- `STATIC_FILES` in `httpApi.py` is a fixed list of four files. You would need to serve a directory instead (with path-traversal protection), or use Cloudflare Pages / Netlify for the web build and leave your server alone. I have not built this part.

---

## 6. What is still missing (suggested next PRs, in order)

1. **Per-user login.** Today anyone with the API URL, or the bearer token baked into the app bundle, can read every tracker and queue commands. A token inside an app bundle can be extracted. Before real customers: accounts, a `userId -> imei` mapping, and per-user tokens. This is the biggest gap.
2. **Server-side safe zone and alerts.** The API has no geofence. The app's safe zone is stored **on the phone only** (`AsyncStorage`, key `bloop.fence.<imei>`) and is checked against the latest position in the app, so there is no alert when the app is closed. A `fences` table plus an `events` row of kind `geofenceExit` (and later push notifications) would fix that, and the app would show it once the new kind is added to `ALERT_TYPES` in `src/adapt.js` and to the alert labels in `screens/HomeScreen.js`.
3. **Indoor positions.** The `wifiLbs` rows carry Wi-Fi BSSIDs and cell IDs but no coordinates. Without a geolocation lookup (a Wi-Fi/cell positioning service), the map has no fix while the dog is indoors, so the app shows "last known location" with a note. Adding a `locator` that fills `latitude`/`longitude` for these rows needs no app change.
4. **Distance, calories and rest are estimates.** The app derives them from steps (stride from the pet's weight, 1 kcal per kg per km). The tracker does not send them. If the vendor documents the 365GPS formulas, change `estimateDistanceKm` and `estimateKcal` in `src/adapt.js`.
5. **Pet profile.** Name, breed, age and weight are placeholders in `src/adapt.js` (`petData`), so calories use a default weight. Add a `pets` table and API (or a profile edit screen that stores locally) and pass it into `buildSummary({profile})`, which already accepts `name` and `weightKg`.
6. **Time zone.** The tracker reports a +5 offset instead of +5:30. The app converts times with the phone's own zone, so it is unaffected, but `dailySteps` is keyed by the device's local date, which can be wrong by half an hour around midnight in India.

---

## 7. Where things are in the app

```
App.js                      tabs and navigation, wraps everything in TrackerProvider
src/config.js               env variables, poll intervals, SHOW_PET1_SENSORS
src/api.js                  all HTTP calls to your server
src/adapt.js                API rows -> what the screens show (pure functions, tested in test/adapt.test.js)
src/TrackerContext.js       polling, demo/loading/live/offline modes, phone-local safe zone, command helpers
components/TrackMap*.js     map: Leaflet + OpenStreetMap in a WebView (phones) or iframe (web)
screens/                    Home, Map, Activity, Sleep (shown as Rest), Settings (shown as Profile) + hidden PET-1 sensor screens
theme/                      colours
```

Modes shown to the user: **demo** (no URL configured), **loading**, **live**, and **offline** (server unreachable or tracker not seen recently, shows the last data with its age).

Map tiles come from OpenStreetMap's public tile server, which is fine for development but not for an app with real traffic; switch to a paid tile provider before launch (`components/mapHtml.js`).

---

## 8. Quick checklist

- [ ] Apply `app-integration.patch` to your repo, run `python3 -m unittest discover -s tests -t .`
- [ ] `npm install`, set `EXPO_PUBLIC_BLOOP_API_URL`, `npx expo start --web`
- [ ] Start the simulator and confirm the Home and Map tabs show its data
- [ ] Tap Locate now and see `locateNow` appear in `GET /devices/<imei>/commands`
- [ ] Decide A or B in section 5
- [ ] Plan per-user login (section 6, item 1) before giving the URL to anyone outside the team
