import { API_URL, API_TOKEN } from './config';

const TIMEOUT_MS = 8000;

async function call(path, { method = 'GET', body } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      signal: ctl.signal,
      headers: { 'content-type': 'application/json', ...(API_TOKEN ? { authorization: `Bearer ${API_TOKEN}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(json.error || `HTTP ${res.status}`), { status: res.status });
    return json;
  } finally {
    clearTimeout(timer);
  }
}

// petTrackerServer endpoints (all lists come newest first)
export const listDevices = () => call('/devices');
export const getDevice = (imei) => call(`/devices/${imei}`);
export const getPositions = (imei, limit = 400) => call(`/devices/${imei}/positions?limit=${limit}`);
export const getStatus = (imei, limit = 300) => call(`/devices/${imei}/status?limit=${limit}`);
export const getSteps = (imei, limit = 14) => call(`/devices/${imei}/steps?limit=${limit}`);
export const getEvents = (imei, limit = 40) => call(`/devices/${imei}/events?limit=${limit}`);
/** Sends a command. The server writes it to the tracker's live connection at once, or queues it for the next check-in if offline. */
export const queueCommand = (imei, name, args = {}) => call(`/devices/${imei}/commands`, { method: 'POST', body: { name, arguments: args } });
