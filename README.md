# petTrackerServer

A TCP server for 365GPS-protocol pet trackers (tested layout: QC01 4G). It accepts the tracker's
connection, sends every acknowledgement the device insists on, stores positions, status, steps and
events in SQLite, and exposes a small JSON API for reading them and queueing commands.

Standard library only, Python 3.11+. Full write-up: [docs/projectOverview.md](docs/projectOverview.md).

## Run locally

```sh
python3 -m trackerServer.server            # TCP 7878, HTTP 8080, data/tracker.sqlite
```

Environment variables (see `.env.example`):

| Variable | Default | Meaning |
|---|---|---|
| `TRACKER_TCP_PORT` | `7878` | Port the tracker connects to |
| `TRACKER_HTTP_PORT` | `8080` | JSON API port; `0` disables it |
| `TRACKER_DB_PATH` | `data/tracker.sqlite` | SQLite file |
| `TRACKER_ALLOWED_IMEIS` | empty (accept all) | Comma-separated IMEIs; others get the reject reply |
| `TRACKER_REPORT_INTERVAL_SECONDS` | `60` | Interval sent in the settings reply the device asks for at login |
| `TRACKER_API_TOKEN` | empty (no auth) | Bearer token required on the HTTP API |
| `TRACKER_LOG_LEVEL` | `INFO` | `DEBUG` logs every frame in both directions as hex |

## Test without hardware

```sh
python3 -m unittest discover -s tests -t .                 # codec and framing tests from the protocol document samples
python3 -m trackerServer.server &                          # start the server
python3 -m simulator.replayDevice --stay-connected 30      # play a QC01 session, check every ack, then heartbeat
curl -X POST localhost:8080/devices/123456789012345/commands -d '{"name":"locateNow"}'
```

The simulator prints `PASS` when every mandatory reply matched; any command queued while it is
heartbeating is printed as `<- server command`.

## Point the real tracker at it

The tracker is on mobile data, so it needs a **public IPv4 address and port**. For a test, a TCP
tunnel to this machine works (pinggy, ngrok tcp); for anything lasting, a small cloud host with a
static IP. Then, by SMS to the tracker's SIM:

```
INFO#                            read the current server (365GPS default is 120.79.107.100:8005)
SERVER#<public ip>#<port>#       switch to your server; the tracker reconnects within about a minute
SERVER#120.79.107.100#8005#      switch back when you are done
```

Expected sequence in the log: login, firmware string (0xFC), status (0x13), time sync (0x30),
settings (0x57), then GPS (0x11) and WiFi/LBS (0x18) frames. Set `TRACKER_ALLOWED_IMEIS` once you
know your IMEI; anything else is rejected with the `0x44` reply.

## Web pages

- `GET /` serves the PawSense mobile app's web build (`trackerServer/mobileWeb/`, generated from
  `mobileApp/` with Expo; see [docs/mobileAppGuide.md](docs/mobileAppGuide.md)). In the browser the app
  talks to the server it was loaded from, so nothing needs configuring. Rebuild after changing the app:

  ```sh
  cd mobileApp && npm ci && EXPO_PUBLIC_BLOOP_API_URL= npx expo export --platform web --output-dir ../trackerServer/mobileWeb
  ```

  For a phone build, copy `mobileApp/.env.example` to `.env` and set the server URL.
- `GET /dashboard/` serves the plain dashboard (`trackerServer/webApp/`): today's steps, battery, signal,
  active minutes, a map with the GPS trail (OpenStreetMap tiles, Leaflet), a two-week step chart, a diary
  of events, and buttons for Locate now, Make it beep and the report interval. If the mobile web build is
  missing, this dashboard is served at `/` instead.

Both pages and the API they call are public (no token); anyone with the URL can see the tracker and send
it commands. JSON responses carry `Access-Control-Allow-Origin: *` so a build hosted elsewhere can call
the API too.

## HTTP API

```
GET  /devices
GET  /devices/<imei>
GET  /devices/<imei>/positions?limit=100     gps rows have lat/lon; wifiLbs rows have accessPoints and cells
GET  /devices/<imei>/status?limit=50
GET  /devices/<imei>/steps                   daily totals from the 0x54 packet; live count is stepsToday on the device
GET  /devices/<imei>/events?limit=100        sos, vibration, lowBattery, login, disconnected, ...
GET  /devices/<imei>/frames?limit=100        raw hex in both directions, for reverse-engineering
GET  /devices/<imei>/commands
POST /devices/<imei>/commands                {"name": "...", "arguments": {...}}
DELETE /devices/<imei>                       remove the device and all its rows
GET  /commands                               list of command names
```

Commands go out immediately over the tracker's open TCP connection (`sentNow: true`, HTTP 200); if it is
offline they are queued and written on its next packet (HTTP 202). Names: `locateNow` (`includeGps`), `requestSteps` (`intervalMinutes`, 0 = once,
N = also push every N minutes), `setReportInterval` (`seconds` 10..7200),
`setStatusInterval` (`minutes`), `setHeartbeatInterval` (`seconds` 20..600), `findDevice` (`enabled`),
`restart`, `shutdown`, `ledSwitch` (`enabled`), `vibrationAlarm` (`enabled`, `level`), `disableLbs`
(`disabled`), `overspeedLimit` (`kmh`), `setServerAddress` (`ipv4`, `port`).

## Protocol notes that shaped the code

- Frames are `78 78 | length | opcode | payload | 0D 0A`, but the length byte is not reliable: it is
  the payload length for some opcodes, payload+1 for others, and the WiFi access-point count for
  WiFi/LBS frames. `frameReader.py` therefore tries opcode-specific lengths and accepts a boundary
  only when `0D 0A` sits exactly there. `0D 0A` can legitimately appear inside time fields.
- Replies the device will disconnect without: login, GPS (`0x10/0x11`), status (`0x13`, echoed),
  WiFi/LBS (`0x17/0x18/0x19/0x69`, protocol number plus the frame's own 6 time bytes), time sync
  (`0x30`, GMT0), settings (`0x57`), daily steps (`0x54`, echoed).
- GPS coordinates are `(degrees*60 + minutes) * 30000` as a 4-byte integer; hemisphere and fix are
  bits in the 2-byte status/heading word. GPS timestamps are plain binary, WiFi/LBS timestamps are BCD.
- 4G cell records are LAC(4) CID(4) RSSI(1); 2G records are LAC(2) CID(2) RSSI(1).
- `0xFC` (firmware string) is not in the protocol document; it is stored as ASCII.
- Steps on the QC01 (ZX910 firmware 30, confirmed 2026-12-12): the 22-byte status packet the device
  pushes every ~8-10 minutes is `base 5 | 6 zero bytes | steps since local midnight u16 | activity
  counter u16 | device local clock (yy mm dd HH mm ss)`. The server stores `stepsToday` and
  `activityCounter` on the device and in `statusReports`, and upserts `dailySteps` keyed by the
  device's local date. This firmware ignores the `requestSteps` pull (`0x54` with a 2-byte payload)
  and has not sent a `0x54` daily total; both stay implemented for other firmware. The 13-byte
  "health bracelet" form from the document is also decoded. Unknown tails stay in `extraHex`.

## Deploy on Railway

- Create a service from this folder (`railway init`, `railway up --ci`), attach a volume at `/data`
  (`railway volume add -m /data`; Railway rejects a `VOLUME` line in the Dockerfile).
- Add a TCP proxy for port 7878; resolve its hostname to IPv4 (`dig +short`) for the `SERVER#` SMS.
- The generated HTTPS domain serves the API and dashboard on port 8080.
- Variable changes and `railway up` both redeploy; the tracker reconnects within about 30 s.

## Deploy elsewhere with Docker

```sh
docker build -t pet-tracker-server .
docker run -d --name pet-tracker -p 7878:7878 -p 8080:8080 -v tracker-data:/data \
  -e TRACKER_ALLOWED_IMEIS=<your imei> pet-tracker-server
```

Tracker traffic is plaintext and authenticated only by IMEI, so keep the allow list set. The HTTP API is
public unless you set `TRACKER_API_TOKEN`, in which case callers must send it as a bearer token (the web
page does not, so set the token only for API-only use).

## Layout

```
trackerServer/protocolCodec.py   frame builder, decoders, reply and command encoders
trackerServer/frameReader.py     stream to frames
trackerServer/packetHandlers.py  one frame in, storage writes and reply bytes out
trackerServer/deviceStore.py     SQLite schema and queries
trackerServer/server.py          asyncio TCP listener, command flushing, config
trackerServer/httpApi.py         JSON API, CORS, static files
trackerServer/webApp/            plain dashboard (served at /dashboard/)
trackerServer/mobileWeb/         Expo web build of mobileApp (served at /)
mobileApp/                       PawSense app (Expo / React Native), web and phone
simulator/replayDevice.py        fake tracker for local testing
tests/                           unit tests built from the protocol document's examples
docs/                            project overview, mobile app guide
```
