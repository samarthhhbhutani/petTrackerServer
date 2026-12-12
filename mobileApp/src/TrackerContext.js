import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isConfigured, DEVICE_IMEI, POLL_MS, SLOW_POLL_MS } from './config';
import * as api from './api';
import { buildSummary, buildView, trackFor, withGeofence, localDay } from './adapt';
import { petData, todayStats, stepsHistory, caloriesHistory, sleepHistory, weekDays } from '../theme/mockData';

const demoView = { petData, todayStats, stepsHistory, caloriesHistory, sleepHistory, weekDays };
const tzMinutes = () => -new Date().getTimezoneOffset();
const fenceKey = (imei) => `bloop.fence.${imei}`;

const TrackerContext = createContext(null);

export function TrackerProvider({ children }) {
  // mode: 'demo' (no server configured) | 'loading' | 'live' | 'offline' (server unreachable, showing the last good data)
  const [state, setState] = useState({
    mode: isConfigured ? 'loading' : 'demo', imei: DEVICE_IMEI || null, device: null, positions: [], events: [], stepsRows: [], statusRows: [], fence: null, error: null,
  });
  const alive = useRef(true);
  const imeiRef = useRef(DEVICE_IMEI || null);

  const resolveImei = useCallback(async () => {
    if (imeiRef.current) return imeiRef.current;
    const devices = await api.listDevices();
    if (devices.length === 0) return null;
    imeiRef.current = devices[0].imei; // the server lists the most recently seen tracker first
    return imeiRef.current;
  }, []);

  const loadFence = useCallback(async (imei) => {
    try {
      const raw = await AsyncStorage.getItem(fenceKey(imei));
      if (alive.current) setState((s) => ({ ...s, fence: raw ? JSON.parse(raw) : null }));
    } catch (e) { /* a safe zone that cannot be read is simply not shown */ }
  }, []);

  const refreshFast = useCallback(async () => {
    if (!isConfigured) return;
    try {
      const imei = await resolveImei();
      if (!imei) { if (alive.current) setState((s) => ({ ...s, mode: 'live', device: null, error: null })); return; }
      const [device, positions, events] = await Promise.all([api.getDevice(imei), api.getPositions(imei, 400), api.getEvents(imei, 40)]);
      if (alive.current) setState((s) => ({ ...s, mode: 'live', imei, device, positions, events, error: null }));
    } catch (e) {
      if (alive.current) setState((s) => ({ ...s, mode: 'offline', error: e.message }));
    }
  }, [resolveImei]);

  const refreshSlow = useCallback(async () => {
    if (!isConfigured) return;
    try {
      const imei = await resolveImei();
      if (!imei) return;
      const [stepsRows, statusRows] = await Promise.all([api.getSteps(imei, 14), api.getStatus(imei, 300)]);
      if (alive.current) setState((s) => ({ ...s, stepsRows, statusRows }));
    } catch (e) { /* the fast poll reports connectivity */ }
  }, [resolveImei]);

  useEffect(() => {
    alive.current = true;
    (async () => { await refreshFast(); const imei = imeiRef.current; if (imei) loadFence(imei); await refreshSlow(); })();
    const a = setInterval(refreshFast, POLL_MS);
    const b = setInterval(refreshSlow, SLOW_POLL_MS);
    return () => { alive.current = false; clearInterval(a); clearInterval(b); };
  }, [refreshFast, refreshSlow, loadFence]);

  const setFence = useCallback(async (fence) => {
    const imei = imeiRef.current;
    if (!imei) return;
    try { await AsyncStorage.setItem(fenceKey(imei), JSON.stringify(fence)); } catch (e) { /* keep in memory below */ }
    setState((s) => ({ ...s, fence }));
  }, []);
  const clearFence = useCallback(async () => {
    const imei = imeiRef.current;
    if (!imei) return;
    try { await AsyncStorage.removeItem(fenceKey(imei)); } catch (e) { /* ignore */ }
    setState((s) => ({ ...s, fence: null }));
  }, []);

  const value = useMemo(() => {
    const demo = state.mode === 'demo';
    const device = state.device || { imei: state.imei || '' };
    const base = buildSummary({ device, positions: state.positions, events: state.events });
    const summary = state.device ? withGeofence(base, state.fence) : null;
    const now = new Date();
    const view = demo ? demoView : buildView({ summary: base, device, stepsRows: state.stepsRows, statusRows: state.statusRows, now, tzMinutes: tzMinutes() });
    const track = demo ? [] : trackFor(state.positions, tzMinutes(), localDay(now, tzMinutes()));
    const send = (name, args) => api.queueCommand(state.imei, name, args);
    return {
      mode: state.mode, summary, view, track, error: state.error,
      refresh: () => { refreshFast(); refreshSlow(); },
      commands: { locate: () => send('locateNow', {}), find: (enabled) => send('findDevice', { enabled }), light: (enabled) => send('ledSwitch', { enabled }) },
      setFence, clearFence,
    };
  }, [state, refreshFast, refreshSlow, setFence, clearFence]);

  return <TrackerContext.Provider value={value}>{children}</TrackerContext.Provider>;
}

export const useTracker = () => useContext(TrackerContext);
/** The same shapes the screens used to import from mockData: { petData, todayStats, stepsHistory, ... }. */
export const useTrackerView = () => useContext(TrackerContext).view;
