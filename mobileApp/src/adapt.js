// Pure helpers: turn petTrackerServer's JSON (device row, positions, status reports, daily steps, events)
// into the shapes the existing screens use. CommonJS on purpose so plain `node --test` can run the tests.
const DAY_MS = 86400000;
const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const STEP_GOAL = 6000;
const KCAL_GOAL = 500;
const DEFAULT_WEIGHT_KG = 20;
const ACTIVE_STEPS_PER_HOUR = 100; // an hour with at least this many new steps counts as active (a guess)
const TRAIL_MIN_METERS = 20;

// ---------- small helpers ----------
const localDay = (date, tzMinutes) => new Date(date.getTime() + tzMinutes * 60000).toISOString().slice(0, 10);
const localHour = (date, tzMinutes) => new Date(date.getTime() + tzMinutes * 60000).getUTCHours();

function lastDates(endDate, n) {
  const end = Date.parse(`${endDate}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => new Date(end - (n - 1 - i) * DAY_MS).toISOString().slice(0, 10));
}

function levelFor(steps, goal) {
  if (!goal || steps <= 0) return 'Low';
  const r = steps / goal;
  if (r >= 0.9) return 'High';
  if (r >= 0.4) return 'Moderate';
  return 'Low';
}

function ago(iso, now = new Date()) {
  if (!iso) return 'never';
  const s = Math.max(0, Math.round((now - new Date(iso)) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
}

const rad = (d) => (d * Math.PI) / 180;
function metersBetween(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Rough estimates. The tracker reports steps only; calories and distance are worked out here and must be labelled as estimates.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const strideM = (kg) => clamp(0.35 + 0.01 * kg, 0.4, 0.8);
const estimateDistanceKm = (steps, kg) => (steps > 0 ? (steps * strideM(kg)) / 1000 : 0);
const estimateKcal = (steps, kg) => (steps > 0 ? Math.round(estimateDistanceKm(steps, kg) * kg * 1.0) : 0);

// ---------- location and alerts ----------
const ALERT_TYPES = {
  sos: 'sos', vibration: 'vibration', lowBattery: 'low_battery', chargerConnected: 'charging_started',
  chargerDisconnected: 'charging_stopped', chargingComplete: 'charging_done',
};

const hasFix = (p) => p.source === 'gps' && Boolean(p.hasFix) && p.latitude !== null && p.latitude !== undefined && p.longitude !== null && p.longitude !== undefined;

/** The app's "summary" for one tracker, from petTrackerServer's device row, newest-first positions and newest-first events. */
function buildSummary({ device, positions = [], events = [], profile = {} }) {
  const fix = positions.find(hasFix);
  const newest = positions[0];
  const indoors = Boolean(fix && newest && newest.source === 'wifiLbs' && Date.parse(newest.receivedAt) > Date.parse(fix.receivedAt));
  return {
    imei: device.imei,
    name: profile.name || null,
    weightKg: profile.weightKg || DEFAULT_WEIGHT_KG,
    online: Boolean(device.isOnline),
    lastSeen: device.lastSeenAt || null,
    battery: device.batteryPercent ?? null,
    signal: device.signalStrength ?? null,
    charging: device.isCharging === null || device.isCharging === undefined ? null : Boolean(device.isCharging),
    swVersion: device.softwareVersion ?? null,
    firmware: (device.firmwareString || '').split('#')[0] || null,
    location: fix ? {
      lat: fix.latitude, lon: fix.longitude, time: fix.recordedAt || fix.receivedAt, source: 'gps',
      speedKmh: fix.speedKmh ?? null, heading: fix.headingDegrees ?? null, satellites: fix.satellites ?? null, accuracyM: null,
    } : null,
    indoors,
    indoorSince: indoors ? newest.receivedAt : null,
    alerts: events.filter((e) => ALERT_TYPES[e.kind]).map((e) => ({ id: e.id, type: ALERT_TYPES[e.kind], time: e.receivedAt })),
    geofence: null,
  };
}

/** Today's GPS fixes in time order, with jitter under 20 m removed. */
function trackFor(positions, tzMinutes, day) {
  const fixes = positions.filter(hasFix)
    .filter((p) => localDay(new Date(p.recordedAt || p.receivedAt), tzMinutes) === day)
    .map((p) => ({ lat: p.latitude, lon: p.longitude, time: p.recordedAt || p.receivedAt }))
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const kept = [];
  fixes.forEach((p) => { if (kept.length === 0 || metersBetween(kept[kept.length - 1], p) >= TRAIL_MIN_METERS) kept.push(p); });
  if (fixes.length && kept[kept.length - 1] !== fixes[fixes.length - 1]) kept.push(fixes[fixes.length - 1]);
  return kept;
}

/** Safe zones are kept on the phone (the server has no geofence yet), so inside / outside is worked out here. */
function withGeofence(summary, fence) {
  if (!fence) return { ...summary, geofence: null };
  const inside = summary.location ? metersBetween(summary.location, fence) <= fence.radiusM : null;
  return { ...summary, geofence: { ...fence, inside } };
}

// ---------- activity and rest from the status reports ----------
/** 24 labels for a local day: 'none' (no report), 'rest' (quiet night hour), 'calm', 'active' (>= 100 new steps). */
function hourlyFromStatus(statusRows, tzMinutes, day) {
  const rows = statusRows.filter((r) => r.stepsToday !== null && r.stepsToday !== undefined)
    .map((r) => ({ at: new Date(r.receivedAt), steps: r.stepsToday }))
    .sort((a, b) => a.at - b.at);
  const gain = Array(24).fill(0);
  const seen = Array(24).fill(false);
  rows.forEach((r, i) => {
    if (localDay(r.at, tzMinutes) !== day) return;
    const h = localHour(r.at, tzMinutes);
    seen[h] = true;
    if (i > 0) gain[h] += r.steps >= rows[i - 1].steps ? r.steps - rows[i - 1].steps : r.steps; // a drop means the daily counter reset
  });
  return seen.map((has, h) => {
    if (!has) return 'none';
    if (gain[h] >= ACTIVE_STEPS_PER_HOUR) return 'active';
    return h >= 21 || h < 7 ? 'rest' : 'calm';
  });
}

const countOf = (hourly, label) => hourly.filter((x) => x === label).length;

// ---------- the view the screens consume ----------
function buildView({ summary, device, stepsRows = [], statusRows = [], now = new Date(), tzMinutes = 0 }) {
  const today = localDay(now, tzMinutes);
  const kg = summary.weightKg || DEFAULT_WEIGHT_KG;
  const reportedToday = device.stepsUpdatedAt && localDay(new Date(device.stepsUpdatedAt), tzMinutes) === today;
  const stepsNow = reportedToday && device.stepsToday ? device.stepsToday : 0;
  const dates = lastDates(today, 7);
  const bySteps = Object.fromEntries(stepsRows.map((r) => [r.day, r.steps]));
  bySteps[today] = stepsNow;
  const hourlyToday = hourlyFromStatus(statusRows, tzMinutes, today);
  return {
    petData: { name: summary.name || 'Your dog', breed: 'Dog', age: 'age not set', weight: `${kg} kg`, avatar: '🐕', baselineDaysLeft: 0 },
    todayStats: {
      steps: { current: stepsNow, goal: STEP_GOAL, unit: 'steps' },
      calories: { current: estimateKcal(stepsNow, kg), goal: KCAL_GOAL, unit: 'kcal', estimated: true },
      activity: {
        level: levelFor(stepsNow, STEP_GOAL), duration: Number(estimateDistanceKm(stepsNow, kg).toFixed(2)), unit: 'km',
        calm: 0, moderate: 0, active: countOf(hourlyToday, 'active'),
      },
      sleep: { current: countOf(hourlyToday, 'rest'), unit: 'hrs', quality: 'Estimated', score: null, estimated: true },
    },
    stepsHistory: dates.map((d) => bySteps[d] ?? 0),
    caloriesHistory: dates.map((d) => estimateKcal(bySteps[d] ?? 0, kg)),
    sleepHistory: dates.map((d) => countOf(hourlyFromStatus(statusRows, tzMinutes, d), 'rest')),
    weekDays: dates.map((d) => NAMES[new Date(`${d}T00:00:00Z`).getUTCDay()]),
  };
}

module.exports = {
  buildSummary, buildView, trackFor, withGeofence, hourlyFromStatus, lastDates, levelFor, ago, localDay,
  estimateDistanceKm, estimateKcal, metersBetween, STEP_GOAL, KCAL_GOAL,
};
