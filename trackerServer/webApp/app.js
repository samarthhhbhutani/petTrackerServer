// Paws tracker page. Talks to the public JSON API on the same origin.
const REFRESH_MS = 60_000;

const elements = Object.fromEntries(
  ["deviceLine", "onlineBadge", "onlineText", "app",
   "todayDate", "stepsToday", "stepsNote", "batteryText", "batteryFill", "signalText", "activeText", "lastSeenText",
   "locateButton", "findButton", "intervalSelect", "actionNote", "map", "mapCaption", "stepsChart", "daysList", "eventsList"]
    .map((id) => [id, document.getElementById(id)])
);

let map = null;
let trail = null;
let marker = null;
let currentImei = null;
let refreshTimer = null;

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  return response.json();
}

async function start() {
  try {
    const devices = await api("/devices");
    if (devices.length === 0) {
      elements.deviceLine.textContent = "no tracker has connected yet";
      return;
    }
    currentImei = devices[0].imei;
    elements.app.hidden = false;
    await refresh();
    clearInterval(refreshTimer);
    refreshTimer = setInterval(refresh, REFRESH_MS);
  } catch (error) {
    elements.deviceLine.textContent = `server error: ${error.message}`;
  }
}

async function refresh() {
  const [device, positions, steps, statusRows, events] = await Promise.all([
    api(`/devices/${currentImei}`),
    api(`/devices/${currentImei}/positions?limit=400`),
    api(`/devices/${currentImei}/steps?limit=14`),
    api(`/devices/${currentImei}/status?limit=200`),
    api(`/devices/${currentImei}/events?limit=40`),
  ]);
  renderDevice(device, statusRows);
  renderMap(positions);
  renderHistory(steps, device);
  renderEvents(events);
}

function renderDevice(device, statusRows) {
  const firmware = (device.firmwareString || "").split("#")[0] || "unknown firmware";
  elements.deviceLine.textContent = `${device.imei} · ${firmware}`;
  elements.onlineBadge.classList.toggle("is-online", Boolean(device.isOnline));
  elements.onlineText.textContent = device.isOnline ? "online" : "offline";

  elements.todayDate.textContent = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const steps = device.stepsToday;
  elements.stepsToday.textContent = steps == null ? "—" : steps.toLocaleString();
  elements.stepsNote.textContent = steps == null
    ? "No step report yet today"
    : `as of ${formatTime(device.stepsUpdatedAt)} · ${describeRecentMovement(statusRows)}`;

  const battery = device.batteryPercent;
  elements.batteryText.textContent = battery == null ? "—" : `${battery}%`;
  elements.batteryFill.style.width = battery == null ? "0" : `${battery}%`;
  elements.batteryFill.classList.toggle("is-low", battery != null && battery <= 20);
  elements.signalText.textContent = device.signalStrength == null ? "—" : describeSignal(device.signalStrength);
  elements.activeText.textContent = device.activityCounter == null ? "—" : `${device.activityCounter} min`;
  elements.lastSeenText.textContent = formatRelative(device.lastSeenAt);
}

function describeRecentMovement(statusRows) {
  const withSteps = statusRows.filter((row) => row.stepsToday != null);
  if (withSteps.length < 2) return "";
  const latest = withSteps[0];
  const earlier = withSteps.find((row) => Date.parse(latest.receivedAt) - Date.parse(row.receivedAt) >= 55 * 60_000) || withSteps[withSteps.length - 1];
  const delta = latest.stepsToday - earlier.stepsToday;
  const minutes = Math.round((Date.parse(latest.receivedAt) - Date.parse(earlier.receivedAt)) / 60_000);
  if (minutes <= 0) return "";
  return delta === 0 ? `resting for the last ${minutes} min` : `${delta.toLocaleString()} in the last ${minutes} min`;
}

function describeSignal(value) {
  if (value >= 80) return `strong (${value})`;
  if (value >= 50) return `good (${value})`;
  if (value >= 25) return `weak (${value})`;
  return `poor (${value})`;
}

function renderMap(positions) {
  const fixes = positions.filter((p) => p.source === "gps" && p.hasFix && p.latitude != null).reverse();
  const latest = positions[0];
  if (!map) {
    map = L.map(elements.map, { zoomControl: false, attributionControl: true });
    L.control.zoom({ position: "bottomright" }).addTo(map);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors", maxZoom: 19,
    }).addTo(map);
  }
  if (fixes.length === 0) {
    map.setView([20, 78], 4);
    elements.mapCaption.textContent = "No GPS fix stored yet.";
    return;
  }
  const latLngs = simplifyTrail(fixes.map((p) => [p.latitude, p.longitude]), 20);
  if (trail) trail.remove();
  trail = L.polyline(latLngs, { color: "#b5593a", weight: 3, opacity: 0.55 }).addTo(map);
  const last = latLngs[latLngs.length - 1];
  if (marker) marker.remove();
  marker = L.marker(last, { icon: L.divIcon({ className: "", html: '<div class="pet-marker"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }) }).addTo(map);
  if (latLngs.length > 1) map.fitBounds(trail.getBounds().pad(0.3), { maxZoom: 17 });
  else map.setView(last, 16);

  const lastFix = fixes[fixes.length - 1];
  let caption = `GPS fix ${formatRelative(lastFix.recordedAt || lastFix.receivedAt)} · ${lastFix.satellites} satellites`;
  if (latest && latest.source === "wifiLbs" && Date.parse(latest.receivedAt) > Date.parse(lastFix.receivedAt)) {
    caption += ` · indoors since then (Wi-Fi seen ${formatRelative(latest.receivedAt)})`;
  }
  elements.mapCaption.textContent = caption;
}

function renderHistory(steps, device) {
  const byDay = new Map(steps.map((row) => [row.day, row.steps]));
  const today = localDateKey(new Date());
  if (device.stepsToday != null) byDay.set(today, device.stepsToday);
  const days = [];
  for (let offset = 13; offset >= 0; offset--) {
    const date = new Date(); date.setDate(date.getDate() - offset);
    const key = localDateKey(date);
    days.push({ key, date, steps: byDay.has(key) ? byDay.get(key) : null });
  }
  const maxSteps = Math.max(1000, ...days.map((d) => d.steps || 0));
  const width = 560, height = 160, barGap = 8, baseline = 130;
  const barWidth = (width - barGap * (days.length - 1)) / days.length;
  const svg = days.map((day, index) => {
    const x = index * (barWidth + barGap);
    const barHeight = day.steps == null ? 2 : Math.max(2, (day.steps / maxSteps) * 110);
    const label = day.date.toLocaleDateString(undefined, { weekday: "narrow" });
    return `<rect x="${x}" y="${baseline - barHeight}" width="${barWidth}" height="${barHeight}" rx="3" class="${day.key === today ? "is-today" : ""}"></rect>` +
           `<text x="${x + barWidth / 2}" y="${baseline + 16}" text-anchor="middle">${label}</text>`;
  }).join("");
  elements.stepsChart.innerHTML = svg;
  const recorded = days.filter((d) => d.steps != null).reverse();
  elements.daysList.innerHTML = recorded.length === 0
    ? '<li class="empty">No completed days yet</li>'
    : recorded.map((d) => `<li>${d.date.toLocaleDateString(undefined, { day: "numeric", month: "short" })} <b>${d.steps.toLocaleString()}</b></li>`).join("");
}

const EVENT_LABELS = {
  login: "connected", disconnected: "connection closed", sos: "SOS pressed", vibration: "shaken", lowBattery: "battery low",
  chargerConnected: "put on charge", chargerDisconnected: "taken off charge", chargingComplete: "fully charged",
  enteringSleep: "went to sleep", locationNotUploaded: "skipped a location report", reportIntervalChangedBySms: "interval changed by SMS",
};
const ALARM_EVENTS = new Set(["sos", "lowBattery", "vibration"]);

function renderEvents(events) {
  const interesting = events.filter((e) => e.kind !== "disconnected" && e.kind !== "login").slice(0, 25);
  if (interesting.length === 0) {
    elements.eventsList.innerHTML = '<li class="empty">Nothing noteworthy yet.</li>';
    return;
  }
  elements.eventsList.innerHTML = interesting.map((e) => {
    const label = EVENT_LABELS[e.kind] || e.kind;
    const detail = e.kind === "locationNotUploaded" ? ` (${humanize(e.details.reason)})` : "";
    return `<li><time>${formatTime(e.receivedAt)}</time><span class="${ALARM_EVENTS.has(e.kind) ? "alarm" : ""}">${label}${detail}</span></li>`;
  }).join("");
}

async function sendCommand(name, argumentsObject, note) {
  for (const button of [elements.locateButton, elements.findButton]) button.disabled = true;
  elements.actionNote.textContent = "sending…";
  try {
    await api(`/devices/${currentImei}/commands`, { method: "POST", body: JSON.stringify({ name, arguments: argumentsObject }) });
    elements.actionNote.textContent = note;
  } catch (error) {
    elements.actionNote.textContent = `could not queue: ${error.message}`;
  } finally {
    for (const button of [elements.locateButton, elements.findButton]) button.disabled = false;
  }
}

elements.locateButton.addEventListener("click", () => sendCommand("locateNow", {}, "Asked for a fresh position. It arrives with the tracker's next check-in, usually within a couple of minutes."));
elements.findButton.addEventListener("click", () => sendCommand("findDevice", { enabled: true }, "The tracker will beep and flash after its next check-in."));
elements.intervalSelect.addEventListener("change", (event) => {
  const seconds = Number(event.target.value);
  sendCommand("setReportInterval", { seconds }, `Reports every ${elements.intervalSelect.selectedOptions[0].textContent} from the next check-in. Longer intervals save battery.`);
});

// Drop consecutive fixes closer than minMeters: a resting tracker drifts 5 to 10 m between fixes.
function simplifyTrail(latLngs, minMeters) {
  const kept = [];
  for (const point of latLngs) {
    if (kept.length === 0 || metersBetween(kept[kept.length - 1], point) >= minMeters) kept.push(point);
  }
  if (kept.length === 0 || kept[kept.length - 1] !== latLngs[latLngs.length - 1]) kept.push(latLngs[latLngs.length - 1]);
  return kept;
}
function metersBetween([lat1, lon1], [lat2, lon2]) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
function humanize(camelCase) {
  return String(camelCase || "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
}
function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function formatTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}
function formatRelative(iso) {
  if (!iso) return "—";
  const seconds = Math.round((Date.now() - Date.parse(iso)) / 1000);
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

start();
