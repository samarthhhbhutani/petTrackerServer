# petTrackerServer: project overview

A self-hosted replacement for the cloud behind cheap 4G pet trackers that speak the **365GPS
protocol** (tested with a QC01 collar tracker, ZX910 board, firmware 30). The tracker opens a plain
TCP connection to a server and streams binary frames: login, GPS fixes, WiFi/cell scans when GPS
fails, status (battery, signal, steps), time sync, and settings requests. This project is that server,
plus a JSON API, a small web dashboard, a device simulator and unit tests.

Everything is Python 3.11+ standard library. No pip dependencies, one Docker image, one SQLite file.

```mermaid
flowchart LR
  T[QC01 tracker on 4G] -- "TCP 7878, 365GPS frames" --> S[server.py asyncio TCP]
  S --> R[frameReader.py splits the byte stream]
  R --> H[packetHandlers.py decode, store, reply]
  H --> C[protocolCodec.py]
  H --> D[(deviceStore.py SQLite WAL)]
  A[httpApi.py HTTP 8080] --> D
  W[webApp dashboard] -- "fetch JSON" --> A
  A -- "POST commands" --> D
  D -- "pending commands flushed after each inbound frame" --> S
```

## 1. Why it exists

The vendor app routes everything through a server in China, shows coarse indoor positions, and
exposes nothing programmatically. The tracker, however, lets you change its server with one SMS
(`SERVER#<ip>#<port>#`). Pointing it at your own host gives you the raw data: every GPS fix, every
WiFi scan, battery curve, daily steps, and the ability to send commands. The project started from the
vendor's protocol document (365GPS, 2G and 4G, 2017 to 2024 changelog) and the QC01 user manual, then
was corrected against live traffic from a real device.

## 2. Repository layout

```
trackerServer/
  protocolCodec.py    frame builder, every decoder, every reply builder, command encoders
  frameReader.py      turns the TCP byte stream into frames (the hard part, see section 4)
  packetHandlers.py   one frame in -> storage writes + reply bytes out; queued commands out
  deviceStore.py      SQLite schema, migrations, queries
  server.py           asyncio TCP listener, per-connection session, env config, HTTP thread start
  httpApi.py          ThreadingHTTPServer JSON API + static files for the dashboard
  webApp/             index.html, styles.css, app.js  (the "Paws" dashboard)
simulator/replayDevice.py   fake tracker that replays a real session and checks every ack
tests/                      38 unit tests built from the protocol document's examples and live captures
docs/projectOverview.md     this file
Dockerfile, .env.example, .railwayignore, README.md
```

Naming conventions: camelCase file and function names, self-explanatory identifiers, no helper
indirection for logging, errors caught broadly in the handler so a bad frame never drops the device.

## 3. The 365GPS protocol as implemented

### Frame shape

```
78 78 | length (1 byte) | opcode (1 byte) | payload | 0D 0A
```

Facts that shaped the code (all verified live, several contradict the document):

- **The length byte is unreliable.** It is the payload length for some opcodes, payload+1 for others
  (login), the number of WiFi access points for WiFi/LBS frames, and `00` in several replies. Nothing
  in the reader trusts it.
- **`0D 0A` appears inside payloads** (time fields, coordinates), so splitting on the terminator alone
  corrupts frames. The reader accepts a boundary only when `0D 0A` sits at an opcode-plausible length
  and is followed by end-of-buffer or the next `78 78`.
- **The device drops the TCP connection if any mandatory ack is missing.** Must-ack opcodes:
  login `0x01`, GPS `0x10`/`0x11`, status `0x13` (echo the frame), WiFi/LBS `0x17`/`0x18`/`0x19`/`0x69`
  (protocol number plus the frame's own 6 time bytes), time sync `0x30` (reply with GMT0 time, length
  byte `07`), settings `0x57`, daily steps `0x54` (echo).
- **`0xFC` is not in the document.** The QC01 sends an ASCII firmware string right after login
  (`ZX910.EU.30.<date>#...`). Stored on the device row.
- GPS coordinates are `(degrees*60 + minutes) * 30000` as 4-byte integers; hemisphere and fix flags
  live in a 2-byte status/heading word. GPS timestamps are plain binary, WiFi/LBS timestamps are BCD.
- 4G cell records are LAC(4) CID(4) RSSI(1); 2G records are LAC(2) CID(2) RSSI(1). This firmware
  repeats the serving cell three times instead of listing neighbours.
- WiFi scans carry 3 to 8 access points (MAC + signal, device scale where higher is stronger), the
  strongest 8 if more are heard.

### Opcodes handled

| Direction | Opcode | Meaning | Reply |
|---|---|---|---|
| in | `0x01` | login, IMEI as BCD | `7878 01 01 0D0A`, or `0x44` reject when IMEI not allowed |
| in | `0xFC` | firmware string (undocumented) | none |
| in | `0x10` / `0x11` | GPS fix online / offline (backlog), 17 or 21 bytes with altitude + alarm bits | `7878 00 1x <6 time bytes> 0D0A` |
| in | `0x17` `0x18` `0x19` `0x69` | WiFi + cell scan (2G/4G, online/offline variants) | time ack |
| in | `0x13` | status: battery %, software version, timezone, status interval, signal, charging; extended forms with steps | echo |
| in | `0x30` | time sync request | GMT0 `yyyy MM dd HH mm ss` |
| in | `0x57` | settings request | settings frame with report interval, GPS and step switches |
| in | `0x54` | daily step total (date BCD + 3 bytes) | echo |
| in | `0x08` `0x14` `0x15` and others | heartbeat, sleep, factory reset, alarms | stored as events |
| out | `0x80 01` | locate now (GPS, else WiFi/LBS) | |
| out | `0x97 <u16 s>` | report interval, 10 to 7200 s | |
| out | `0x49` | find device (beep) | |
| out | `0x48 01/02` | reboot / shutdown | |
| out | `0x66` | change server (IPv4 only) | |
| out | `0x34` | power-saving schedule (GPS off window), implemented, not yet live-tested | |
| out | others | status interval, heartbeat interval, LED, vibration alarm, LBS disable, overspeed | |

### Steps on the QC01 (confirmed live)

The device ignores the documented `0x54` pull. Instead it pushes a 22-byte status frame every 8 to 10
minutes:

```
base 5 bytes | 6 zero bytes | stepsToday u16 BE (since device-local midnight) | activityCounter u16 | device clock yy mm dd HH MM ss
```

`activityCounter` grows with movement (likely active minutes; unproven). The server stores both on
the device row and in `statusReports`, and upserts `dailySteps` keyed by the **device's** local date,
not the server's.

## 4. Frame reader design

`frameReader.py` keeps a per-connection buffer and, for each candidate frame:

1. Requires the `78 78` header; otherwise skips forward to the next header (keeping a trailing `78`
   in case the header is split across reads).
2. Reads the opcode and builds a list of **candidate payload lengths**: `KNOWN_PAYLOAD_LENGTHS` for
   fixed opcodes (status accepts 4, 5, 8, 9, 10, 13 and 21 payload bytes), computed lengths for
   WiFi/LBS frames from the access-point count and 2G/4G cell size, and the length byte itself as a
   last resort.
3. Accepts a candidate only if `0D 0A` is at that offset **and** the buffer either ends there or
   continues with `78 78`.
4. For unknown opcodes, scans for the first `0D 0A` that is followed by end-of-buffer or `78 78`.
5. Waits for more bytes when nothing fits yet, and never throws the connection away on a bad frame.

An independent review found five framing bugs in the first version (status length ambiguity,
terminator inside time fields, split header, WiFi count vs length, unknown-opcode greed); each has a
regression test in `tests/test_frameReader.py`.

## 5. Data model (SQLite, WAL mode)

| Table | Purpose | Notable columns |
|---|---|---|
| `devices` | one row per IMEI | firmwareString, iccid, batteryPercent, signalStrength, isCharging, timezoneHours, stepsToday, stepsUpdatedAt, activityCounter, firstSeenAt, lastSeenAt, isOnline |
| `positions` | every GPS fix and WiFi/cell scan | source (`gps` / `wifiLbs`), latitude, longitude, speedKmh, headingDegrees, altitudeMeters, satellites, hasFix, accessPointsJson, cellsJson, mcc, mnc, alarmsJson, recordedAt (device time), receivedAt |
| `statusReports` | every `0x13` | batteryPercent, signalStrength, isCharging, stepsToday, activityCounter, heartRate, temperatureRaw, extraHex (undecoded tail) |
| `dailySteps` | one row per device per local day | steps, updatedAt |
| `events` | login, disconnected, lowBattery, vibration, sos, locationNotUploaded (with reason), rejectedImei, ... | kind, detailsJson |
| `rawFrames` | hex of every frame both directions | direction, opcode, hex |
| `pendingCommands` | queue for downlinks | name, argumentsJson, createdAt, sentAt, failedAt, error |

`addMissingColumns()` adds columns to existing databases at startup (no migration tool). All devices
are marked offline at startup; a device is online while its TCP connection lives.

WiFi/LBS positions have null coordinates: the server does not call a geolocation service. See
section 10 for the options.

## 6. Runtime and configuration

`python -m trackerServer.server` starts the asyncio TCP listener and the HTTP API in a daemon
thread. Per connection, a `DeviceSession` tracks the IMEI after login and is registered in `liveSessions`; every
inbound frame is handled, replies are written, then any pending commands for that IMEI are flushed (bad
commands are marked failed, never sent). The HTTP API calls the same flush right after queueing.

| Variable | Default | Meaning |
|---|---|---|
| `TRACKER_TCP_PORT` | 7878 | tracker port |
| `TRACKER_HTTP_PORT` | 8080 | API + dashboard, `0` disables |
| `TRACKER_DB_PATH` | `data/tracker.sqlite` | SQLite file |
| `TRACKER_ALLOWED_IMEIS` | empty = accept all | comma-separated allow list; others get the reject reply |
| `TRACKER_REPORT_INTERVAL_SECONDS` | 60 | interval put in the settings reply at login |
| `TRACKER_API_TOKEN` | empty = public | optional bearer token for the API (the dashboard does not send one) |
| `TRACKER_LOG_LEVEL` | INFO | DEBUG logs every frame as hex |

## 7. HTTP API

```
GET    /devices
GET    /devices/<imei>
GET    /devices/<imei>/positions?limit=N
GET    /devices/<imei>/status?limit=N
GET    /devices/<imei>/steps
GET    /devices/<imei>/events?limit=N
GET    /devices/<imei>/frames?limit=N
GET    /devices/<imei>/commands
POST   /devices/<imei>/commands        {"name": "setReportInterval", "arguments": {"seconds": 120}}
DELETE /devices/<imei>
GET    /commands                        command names
GET    /, /index.html, /app.js, /styles.css   dashboard (always public)
```

Commands are written to the device's open TCP connection immediately (the HTTP thread hands them to
the asyncio loop with `run_coroutine_threadsafe`); if the device is offline they stay queued and go out on
its next inbound frame.

## 8. Web front ends

Two are served by the same process. `/` is the **PawSense mobile app's web build** (`mobileApp/`, Expo
SDK 54 / React Native 0.81, exported to `trackerServer/mobileWeb/`): Home, Live map, Activity, Rest and
Profile tabs, polling the API every 10 s (device, positions, events) and 60 s (status, steps). In the
browser it uses the page's own origin as the API URL, so the public repo carries no deployment URL. The
same code builds for Android and iOS with `EXPO_PUBLIC_BLOOP_API_URL` set in `mobileApp/.env`. Details
and gaps (no login, phone-only safe zone, placeholder icons) in `docs/mobileAppGuide.md`.

### Dashboard ("Paws") at /dashboard/

Single page, no build step, served by the same process. Fonts Fraunces and Instrument Sans, warm paper
palette in oklch. Shows today's steps as the headline, battery with fill bar, signal, active minutes,
last heard, online badge; a Leaflet map on OpenStreetMap tiles with the GPS trail (points closer than
20 m are merged to hide jitter); a 14-day SVG step chart; a diary of events with camelCase reasons
humanized. Buttons: Locate now, Make it beep, report-interval select. Refreshes every 60 s.

Indoor (WiFi/cell) reports are not plotted because they have no coordinates.

## 9. Deployment

**Docker**: `Dockerfile` is `python:3.13-slim`, copies `trackerServer/`, exposes 7878 and 8080, sets
`TRACKER_DB_PATH=/data/tracker.sqlite`. Mount a volume at `/data`. No `VOLUME` instruction because
Railway rejects it.

**Railway** (what the author runs): a service built from the Dockerfile, a volume at `/data`, a TCP
proxy for port 7878 (gives a public host:port; resolve to IPv4 for the `SERVER#` SMS because the
tracker takes a dotted address only), and the generated HTTPS domain for 8080. `railway up --ci`
redeploys; variable changes also redeploy. Every deploy restarts the container, which drops the
tracker's TCP connection; it reconnects within about 30 s on its own.

**Pointing the tracker**: by SMS to the SIM, `INFO#` shows the current server, `SERVER#<ipv4>#<port>#`
switches, `SERVER#120.79.107.100#8005#` restores the vendor server.

**Security posture**: tracker traffic is plaintext and authenticated only by IMEI, so always set the
allow list. The dashboard and API are public unless `TRACKER_API_TOKEN` is set; a public URL means
anyone who has it can see positions and send Locate/Beep. Do not publish the deployed URL alongside
this code.

## 10. Findings from the live device

- Connection sequence: `0x01` login, `0xFC` firmware, `0x13` status, `0x30` time, `0x57` settings,
  then `0x11` GPS (used for live fixes too, often in batches) and `0x18` WiFi/cell when indoors.
- GPS outdoors: 10 to 15 satellites, fixes within seconds, altitude included.
- Indoors it sends a WiFi/cell report roughly every 70 s regardless of the 120 s report interval (the
  fallback appears to run on its own timer), with 8 access points nearly every time.
- **Battery** (49% to 5% in 12 h at a 2-minute interval):
  - still, motion-sleep (status ping every 8 min): about 2%/h, the LTE keep-alive floor;
  - awake indoors (GPS searching and failing every cycle, then WiFi scan, then LTE upload): about
    6%/h, the dominant cost;
  - outdoors with quick fixes at 2 min: about 2.5%/h.
  The failed indoor GPS search is the expensive part, not the reporting itself.
- The 365GPS default server, the vendor app's indoor dots, and the 10-second interval option all
  trade battery for responsiveness; 10 s cost about 6% in 20 minutes.

## 11. Testing

```
python3 -m unittest discover -s tests -t .      # 38 tests: codec, frame reader, store
python3 -m trackerServer.server &               # local server
python3 -m simulator.replayDevice --stay-connected 30
```

`replayDevice.py` plays a captured QC01 session (login, firmware, status, time, settings, GPS, WiFi),
asserts every mandatory reply byte-for-byte, prints `PASS`, then heartbeats and prints any server
command it receives. It has been run both locally and through the public Railway proxy.

## 12. Roadmap

Ordered by value:

1. **Home/away policy** (biggest battery win): the server already sees the home routers' MAC
   addresses in every indoor scan. When two or more are present, send the power-saving command
   (`0x34`, GPS off) and a 5-minute interval; when two scans in a row lack them, or a GPS fix arrives,
   restore GPS and the 2-minute interval. `0x34` still needs a live test on this firmware.
2. **Night schedule** via `0x34` or `0x46` so a restless dog at 3 am does not trigger GPS bursts.
3. **Indoor positions on the map**: self-learned fingerprint table (pair each WiFi scan with the GPS
   fix seen minutes earlier, average per MAC) for free, plus an optional Google Geolocation API key
   for places the table has not learned. Baidu's equivalent needs a Chinese developer account and has
   thin coverage outside China; Mozilla's service is shut down.
4. Activity and distance endpoints derived from positions and `activityCounter`.
5. Confirm what `activityCounter` measures; test `setStatusInterval`.

## 13. Known limitations

- One device is assumed on the dashboard (it shows the first IMEI returned).
- No geolocation for WiFi/cell reports.
- No authentication on the dashboard; the optional API token is all-or-nothing.
- The length-byte heuristics are tuned for this firmware; a different 365GPS device may need new
  entries in `KNOWN_PAYLOAD_LENGTHS`.
- SQLite on a single volume: fine for one or a few trackers, not a fleet.
