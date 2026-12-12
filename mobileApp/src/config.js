// Point the app at a petTrackerServer instance (github.com/samarthhhbhutani/petTrackerServer):
//   EXPO_PUBLIC_BLOOP_API_URL=http://192.168.1.20:8080   (or the https address of the deployed server)
//   EXPO_PUBLIC_BLOOP_TOKEN=...   only if the server runs with TRACKER_API_TOKEN
//   EXPO_PUBLIC_BLOOP_IMEI=...    optional: which tracker to show. Empty = the most recently seen one
// In the browser with no API URL set, the app talks to the server it was loaded from (petTrackerServer serves this build at /).
// With no API URL anywhere else the app runs on demo data and says so on screen.
// NOTE: a token inside an app bundle can be extracted. Before real customers use this, replace it with per-user login.
import { Platform } from 'react-native';

const sameOriginUrl = Platform.OS === 'web' && typeof window !== 'undefined' && window.location ? window.location.origin : '';
export const API_URL = (process.env.EXPO_PUBLIC_BLOOP_API_URL || sameOriginUrl).replace(/\/$/, '');
export const API_TOKEN = process.env.EXPO_PUBLIC_BLOOP_TOKEN || '';
export const DEVICE_IMEI = process.env.EXPO_PUBLIC_BLOOP_IMEI || '';
export const POLL_MS = 10000;
export const SLOW_POLL_MS = 60000;
// The QC01 has no heart-rate, temperature, breathing, scratch, bark or water sensors. Keep those screens off until PET-1 hardware feeds them.
export const SHOW_PET1_SENSORS = false;
export const isConfigured = Boolean(API_URL);
