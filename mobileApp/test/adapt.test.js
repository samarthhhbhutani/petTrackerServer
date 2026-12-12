const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildSummary, buildView, lastDates, levelFor, ago, localDay, hourlyFromStatus, trackFor, withGeofence,
  estimateDistanceKm, estimateKcal,
} = require('../src/adapt');

const NOW = new Date('2026-12-10T10:00:00Z');
const TZ = 330; // India

const device = {
  imei: '359339078229718', isOnline: 1, lastSeenAt: '2026-12-10T09:59:30+00:00', batteryPercent: 58, signalStrength: 67,
  isCharging: 0, softwareVersion: 30, firmwareString: 'ZX910.EU.30.20261021#FF#', stepsToday: 4230, stepsUpdatedAt: '2026-12-10T09:55:00+00:00', activityCounter: 160,
};
const gps = (id, lat, lon, at, extra = {}) => ({ id, source: 'gps', hasFix: 1, latitude: lat, longitude: lon, recordedAt: at, receivedAt: at, satellites: 9, speedKmh: 2, headingDegrees: 90, ...extra });
const wifi = (id, at) => ({ id, source: 'wifiLbs', hasFix: null, latitude: null, longitude: null, recordedAt: at, receivedAt: at });

test('localDay and lastDates', () => {
  assert.equal(localDay(new Date('2026-12-10T20:00:00Z'), 330), '2026-12-11');
  assert.deepEqual(lastDates('2026-12-10', 3), ['2026-12-08', '2026-12-09', '2026-12-10']);
});

test('summary: device row fields, latest GPS fix, alerts mapped to the app vocabulary', () => {
  const positions = [wifi(5, '2026-12-10T09:58:00Z'), gps(4, 28.585, 77.056, '2026-12-10T09:50:00Z'), gps(3, 28.58, 77.05, '2026-12-10T09:40:00Z')];
  const events = [
    { id: 9, kind: 'lowBattery', receivedAt: '2026-12-10T09:00:00+00:00', details: {} },
    { id: 8, kind: 'login', receivedAt: '2026-12-10T08:00:00+00:00', details: {} },
    { id: 7, kind: 'chargerConnected', receivedAt: '2026-12-10T07:00:00+00:00', details: {} },
    { id: 6, kind: 'sos', receivedAt: '2026-12-10T06:00:00+00:00', details: {} },
  ];
  const s = buildSummary({ device, positions, events, now: NOW });
  assert.equal(s.online, true);
  assert.equal(s.battery, 58);
  assert.equal(s.signal, 67);
  assert.equal(s.charging, false);
  assert.equal(s.location.lat, 28.585);
  assert.equal(s.location.source, 'gps');
  assert.equal(s.indoors, true, 'a newer Wi-Fi report after the last fix means indoors');
  assert.deepEqual(s.alerts.map((a) => a.type), ['low_battery', 'charging_started', 'sos'], 'login is not an alert');
});

test('summary: no GPS fix yet gives no location and not indoors', () => {
  const s = buildSummary({ device: { ...device, isOnline: 0 }, positions: [], events: [], now: NOW });
  assert.equal(s.location, null);
  assert.equal(s.online, false);
  assert.equal(s.indoors, false);
});

test('summary: rows without coordinates or without a fix are never used as the location', () => {
  const positions = [gps(2, 0, 0, '2026-12-10T09:50:00Z', { hasFix: 0 }), gps(1, null, null, '2026-12-10T09:40:00Z')];
  assert.equal(buildSummary({ device, positions, events: [], now: NOW }).location, null);
});

test('trackFor keeps today GPS fixes in time order and drops jitter under 20 m', () => {
  const positions = [
    gps(4, 28.5855, 77.0560, '2026-12-10T09:50:00Z'), gps(3, 28.58551, 77.05601, '2026-12-10T09:45:00Z'),
    gps(2, 28.5800, 77.0500, '2026-12-10T09:30:00Z'), gps(1, 28.5700, 77.0400, '2026-12-08T09:30:00Z'),
  ];
  const t = trackFor(positions, TZ, '2026-12-10');
  assert.equal(t.length, 3);
  assert.equal(t[0].lat, 28.58);
  assert.equal(t[t.length - 1].lat, 28.5855);
});

test('steps: today comes from the device if it reported today, else 0', () => {
  const view = buildView({ summary: buildSummary({ device, positions: [], events: [], now: NOW }), device, stepsRows: [], statusRows: [], now: NOW, tzMinutes: TZ });
  assert.equal(view.todayStats.steps.current, 4230);
  const stale = { ...device, stepsUpdatedAt: '2026-12-08T09:55:00+00:00' };
  const v2 = buildView({ summary: buildSummary({ device: stale, positions: [], events: [], now: NOW }), device: stale, stepsRows: [], statusRows: [], now: NOW, tzMinutes: TZ });
  assert.equal(v2.todayStats.steps.current, 0);
});

test('weekly arrays align to the last 7 local days; missing days are 0; today uses the live value', () => {
  const stepsRows = [{ day: '2026-12-09', steps: 5000 }, { day: '2026-12-07', steps: 3000 }, { day: '2026-12-10', steps: 100 }];
  const view = buildView({ summary: buildSummary({ device, positions: [], events: [], now: NOW }), device, stepsRows, statusRows: [], now: NOW, tzMinutes: TZ });
  assert.equal(view.stepsHistory.length, 7);
  assert.equal(view.stepsHistory[6], 4230);
  assert.equal(view.stepsHistory[5], 5000);
  assert.equal(view.stepsHistory[4], 0);
  assert.equal(view.stepsHistory[3], 3000);
  assert.equal(view.weekDays[6], 'Thu');
});

test('estimates: scale with steps and weight, never negative', () => {
  assert.equal(estimateDistanceKm(0, 20), 0);
  assert.ok(estimateKcal(4000, 28) > estimateKcal(4000, 10));
  assert.equal(estimateKcal(-1, 20), 0);
});

test('hourlyFromStatus: movement in an hour is active, a quiet night hour is rest, no data is none', () => {
  const rows = [
    { receivedAt: '2026-12-10T04:10:00+00:00', stepsToday: 10 }, { receivedAt: '2026-12-10T04:40:00+00:00', stepsToday: 12 }, // 09:40 and 10:10 IST
    { receivedAt: '2026-12-09T20:00:00+00:00', stepsToday: 50 }, { receivedAt: '2026-12-09T20:30:00+00:00', stepsToday: 52 }, // 01:30 / 02:00 IST on the 10th
    { receivedAt: '2026-12-10T05:00:00+00:00', stepsToday: 100 }, { receivedAt: '2026-12-10T05:40:00+00:00', stepsToday: 400 }, // 10:30 / 11:10 IST
  ];
  const h = hourlyFromStatus(rows, TZ, '2026-12-10');
  assert.equal(h.length, 24);
  assert.equal(h[1], 'rest', 'quiet at 01:30 IST');
  assert.equal(h[11], 'active', '300 steps gained by the 11:10 IST report');
  assert.equal(h[10], 'calm', '88 steps gained in a daytime hour is not active');
  assert.equal(h[15], 'none');
});

test('weekly rest history comes from status rows per local day', () => {
  const rows = [];
  for (const [d, h] of [['2026-12-09', 23], ['2026-12-09', 23.5], ['2026-12-10', 0], ['2026-12-10', 0.5]]) {
    // local IST hour h on day d -> UTC
    const utc = new Date(Date.parse(`${d}T00:00:00Z`) + h * 3600000 - TZ * 60000);
    rows.push({ receivedAt: utc.toISOString(), stepsToday: 100 });
  }
  const view = buildView({ summary: buildSummary({ device, positions: [], events: [], now: NOW }), device, stepsRows: [], statusRows: rows, now: NOW, tzMinutes: TZ });
  assert.ok(view.sleepHistory[5] >= 1, 'the 23:00 hour of the 9th is a quiet night hour');
  assert.ok(view.todayStats.sleep.current >= 1);
  assert.equal(view.todayStats.sleep.estimated, true);
});

test('activity level follows steps against the goal; missing data gives zeros', () => {
  assert.equal(levelFor(5800, 6000), 'High');
  assert.equal(levelFor(3000, 6000), 'Moderate');
  assert.equal(levelFor(500, 6000), 'Low');
  const v = buildView({ summary: buildSummary({ device: { imei: '1' }, positions: [], events: [], now: NOW }), device: { imei: '1' }, stepsRows: [], statusRows: [], now: NOW, tzMinutes: TZ });
  assert.equal(v.todayStats.steps.current, 0);
  assert.ok(v.sleepHistory.every((n) => n === 0));
});

test('geofence: inside / outside is computed from the last GPS fix', () => {
  const base = buildSummary({ device, positions: [gps(1, 28.585, 77.056, '2026-12-10T09:50:00Z')], events: [], now: NOW });
  const inside = withGeofence(base, { name: 'Home', lat: 28.585, lon: 77.056, radiusM: 100 });
  assert.equal(inside.geofence.inside, true);
  const outside = withGeofence(base, { name: 'Home', lat: 28.6, lon: 77.1, radiusM: 100 });
  assert.equal(outside.geofence.inside, false);
  assert.equal(withGeofence(base, null).geofence, null);
});

test('ago() words', () => {
  assert.equal(ago('2026-12-10T09:59:40Z', NOW), 'just now');
  assert.equal(ago('2026-12-10T09:55:00Z', NOW), '5 min ago');
  assert.equal(ago('2026-12-10T07:00:00Z', NOW), '3 h ago');
  assert.equal(ago('2026-12-08T10:00:00Z', NOW), '2 days ago');
  assert.equal(ago(null, NOW), 'never');
});
