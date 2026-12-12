import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import TrackMap from '../components/TrackMap';
import { colors } from '../theme/colors';
import { useTracker } from '../src/TrackerContext';
import { notify } from '../src/notify';
import { ago } from '../src/adapt';

const RADII = [100, 200, 500];
const QUEUED = 'Queued. The tracker picks it up at its next check-in, usually within a couple of minutes.';

const Chip = ({ label, active, onPress }) => (
  <TouchableOpacity onPress={onPress} style={[styles.chip, active && styles.chipOn]}>
    <Text style={[styles.chipText, active && styles.chipTextOn]}>{label}</Text>
  </TouchableOpacity>
);

export default function MapScreen() {
  const { mode, summary, track, commands, setFence, clearFence, refresh, view } = useTracker();
  const [radius, setRadius] = useState(200);
  const [busy, setBusy] = useState('');
  const [finding, setFinding] = useState(false);
  const [lightOn, setLightOn] = useState(false);
  const [recenter, setRecenter] = useState(0);
  const loc = summary?.location || null;
  const name = view.petData.name === 'Your dog' ? 'your dog' : view.petData.name;

  const run = async (key, fn, okMsg) => {
    setBusy(key);
    try { await fn(); if (okMsg) notify('Done', okMsg); refresh(); }
    catch (e) { notify('Could not do that', e.message); }
    finally { setBusy(''); }
  };

  if (mode === 'demo') {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>Map is off in demo mode</Text>
        <Text style={styles.emptyText}>Connect the app to the tracker server to see your dog live on the map.</Text>
      </View>
    );
  }

  const status = loc
    ? `GPS · ${ago(loc.time)}${summary.indoors ? ' · indoors since then (position may be old)' : ''}`
    : `No GPS position yet. ${summary?.online ? 'Waiting for a fix; try near a window or outdoors.' : 'The tracker is offline.'}`;

  return (
    <View style={styles.container}>
      <TrackMap style={styles.map} location={loc} track={track} fence={summary?.geofence} recenterKey={recenter} />
      <View style={styles.status}><Text style={styles.statusText}>{status}</Text></View>
      <ScrollView style={styles.sheet} contentContainerStyle={{ padding: 16 }}>
        <View style={styles.row}>
          <TouchableOpacity style={styles.btn} disabled={!!busy || !summary} onPress={() => run('locate', () => commands.locate(), `Asked for a fresh position. ${QUEUED}`)}>
            <Text style={styles.btnText}>{busy === 'locate' ? '…' : '📍 Locate now'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.btn, finding && styles.btnOn]} disabled={!!busy || !summary}
            onPress={() => run('find', async () => { await commands.find(!finding); setFinding(!finding); }, QUEUED)}>
            <Text style={[styles.btnText, finding && styles.btnTextOn]}>{finding ? '🔔 Stop beeping' : '🔔 Find (beep)'}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.row}>
          <TouchableOpacity style={[styles.btn, lightOn && styles.btnOn]} disabled={!!busy || !summary}
            onPress={() => run('light', async () => { await commands.light(!lightOn); setLightOn(!lightOn); }, QUEUED)}>
            <Text style={[styles.btnText, lightOn && styles.btnTextOn]}>{lightOn ? '💡 Light off' : '💡 Night light'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.btn} onPress={() => setRecenter(recenter + 1)}>
            <Text style={styles.btnText}>🎯 Centre on map</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.label}>Safe zone</Text>
        {summary?.geofence ? (
          <Text style={styles.small}>
            {summary.geofence.name}: {summary.geofence.radiusM} m radius · {name} is {summary.geofence.inside === null ? 'not checked yet' : summary.geofence.inside ? 'inside' : 'outside'}
          </Text>
        ) : <Text style={styles.small}>{`No safe zone yet. Set one and the app shows whether ${name} is inside.`}</Text>}
        <View style={styles.row}>{RADII.map((r) => <Chip key={r} label={`${r} m`} active={radius === r} onPress={() => setRadius(r)} />)}</View>
        <View style={styles.row}>
          <TouchableOpacity style={styles.btn} disabled={!loc || !!busy}
            onPress={() => run('fence', () => setFence({ name: 'Home', lat: loc.lat, lon: loc.lon, radiusM: radius }), `Safe zone set here, ${radius} m wide.`)}>
            <Text style={styles.btnText}>Set safe zone here</Text>
          </TouchableOpacity>
          {summary?.geofence ? (
            <TouchableOpacity style={styles.btn} disabled={!!busy} onPress={() => run('unfence', () => clearFence())}>
              <Text style={styles.btnText}>Remove</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        <Text style={styles.small}>
          The safe zone is stored on this phone and only checked while the app is open. Alerts when the app is closed need a server feature that does not exist yet.
          Today's path is drawn in red. Indoors the tracker has no GPS, so the dot shows the last outdoor position.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  map: { flex: 1.1 },
  status: { position: 'absolute', top: 10, left: 12, right: 12, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 14, padding: 10 },
  statusText: { fontSize: 13, color: colors.textPrimary, fontWeight: '600' },
  sheet: { flex: 1, backgroundColor: colors.cardBg, borderTopLeftRadius: 22, borderTopRightRadius: 22, marginTop: -18 },
  row: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  btn: { flex: 1, backgroundColor: colors.background, borderRadius: 14, paddingVertical: 13, alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  btnOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  btnText: { fontWeight: '700', color: colors.textPrimary, fontSize: 14 },
  btnTextOn: { color: '#fff' },
  label: { fontSize: 13, fontWeight: '700', color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 1, marginTop: 6, marginBottom: 4 },
  small: { fontSize: 12, color: colors.textSecondary, marginBottom: 10 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: colors.border },
  chipOn: { backgroundColor: colors.secondary, borderColor: colors.secondary },
  chipText: { fontWeight: '600', color: colors.textPrimary },
  chipTextOn: { color: '#fff' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: colors.background },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.textPrimary, marginBottom: 6 },
  emptyText: { fontSize: 14, color: colors.textSecondary, textAlign: 'center' },
});
