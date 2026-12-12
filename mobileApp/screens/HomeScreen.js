import React from 'react';
import { View, ScrollView, StyleSheet, StatusBar, Text, TouchableOpacity } from 'react-native';
import PetHeader from '../components/PetHeader';
import MetricCard from '../components/MetricCard';
import { colors } from '../theme/colors';
import { todayStats as demoStats } from '../theme/mockData';
import { useTracker } from '../src/TrackerContext';
import { SHOW_PET1_SENSORS } from '../src/config';
import { ago } from '../src/adapt';

const WellnessBanner = ({ navigation }) => (
  <TouchableOpacity style={styles.wellnessBanner} onPress={() => navigation.navigate('Wellness')} activeOpacity={0.85}>
    <View>
      <Text style={styles.wellnessLabel}>Wellness Score</Text>
      <Text style={styles.wellnessSub}>Based on all sensors today</Text>
    </View>
    <View style={styles.wellnessRight}>
      <Text style={styles.wellnessScore}>{todayStats.wellness.score}</Text>
      <Text style={styles.wellnessTag}>{todayStats.wellness.label} ↑</Text>
    </View>
  </TouchableOpacity>
);

const SectionLabel = ({ title }) => (
  <Text style={styles.sectionLabel}>{title}</Text>
);

const SensorSections = ({ navigation, nav }) => (
  <>
      <WellnessBanner navigation={navigation} />

      <SectionLabel title="Vitals" />
      <View style={styles.row}>
        <MetricCard icon="❤️" label="Heart Rate" value={demoStats.heartRate.current} unit="bpm"
          color={colors.heartRate} statusText="Normal" statusColor={colors.success} onPress={nav('HeartRate')} />
        <MetricCard icon="🫁" label="Respiratory" value={demoStats.respiratory.current} unit="brpm"
          color={colors.respiratory} statusText="Normal" statusColor={colors.success} onPress={nav('Respiratory')} />
      </View>
      <View style={styles.row}>
        <MetricCard icon="🌡️" label="Temperature" value={demoStats.temperature.current} unit="°C"
          color={colors.temperature} statusText="Normal" statusColor={colors.success} onPress={nav('Temperature')} />
        <MetricCard icon="💧" label="Water Intake" value={demoStats.water.current} unit="ml"
          color={colors.water} statusText={`${Math.round((demoStats.water.current / demoStats.water.goal) * 100)}% of goal`}
          statusColor={colors.success} onPress={nav('WaterIntake')} />
      </View>

      <SectionLabel title="Activity" />
      <View style={styles.row}>
        <MetricCard icon="👟" label="Steps" value={demoStats.steps.current.toLocaleString()} unit="steps"
          color={colors.steps} statusText={`${Math.round((demoStats.steps.current / demoStats.steps.goal) * 100)}% of goal`}
          statusColor={colors.secondary} onPress={nav('Activity')} />
        <MetricCard icon="🔥" label="Calories" value={demoStats.calories.current} unit="kcal"
          color={colors.calories} statusText={`${Math.round((demoStats.calories.current / demoStats.calories.goal) * 100)}% of goal`}
          statusColor={colors.warning} onPress={nav('Activity')} />
      </View>

      <SectionLabel title="Behaviour" />
      <View style={styles.row}>
        <MetricCard icon="🐾" label="Scratching" value={demoStats.scratch.count} unit="events"
          color={colors.scratch} statusText={demoStats.scratch.status} statusColor={colors.success} onPress={nav('Scratch')} />
        <MetricCard icon="🔊" label="Barking" value={demoStats.bark.count} unit="sessions"
          color={colors.bark} statusText={demoStats.bark.status} statusColor={colors.success} onPress={nav('Bark')} />
      </View>

      <SectionLabel title="Rest & Recovery" />
      <View style={styles.row}>
        <MetricCard icon="🌙" label="Sleep" value={demoStats.sleep.current} unit="hrs"
          color={colors.sleep} statusText={demoStats.sleep.quality} statusColor={colors.success} onPress={nav('Sleep')} />
        <MetricCard icon="⚡" label="Activity Level" value={demoStats.activity.duration} unit="min active"
          color={colors.primary} statusText={demoStats.activity.level} statusColor={colors.warning} onPress={nav('Activity')} />
      </View>
  </>
);

const ALERT_LABEL = {
  sos: '🆘 SOS button pressed', vibration: '📳 Movement alert', geofence_exit: '🚪 Left the safe zone', geofence_enter: '🏠 Back in the safe zone',
  low_battery: '🪫 Low battery', charging_started: '🔌 Charging', charging_done: '🔋 Fully charged', charging_stopped: '🔌 Unplugged',
  removed: '⚠️ Collar taken off', worn: '✅ Collar put on', overspeed: '💨 Moving fast',
};

const Banner = ({ text, tone }) => (
  <View style={[styles.banner, tone === 'warn' ? styles.bannerWarn : styles.bannerInfo]}>
    <Text style={styles.bannerText}>{text}</Text>
  </View>
);

const HomeScreen = ({ navigation }) => {
  const nav = (screen) => () => navigation.navigate(screen);
  const { mode, summary, view } = useTracker();
  const demo = mode === 'demo';
  const today = view.todayStats;
  const s = summary || {};
  const loc = s.location;
  const battery = demo ? 92 : s.battery;
  const batteryColor = battery != null && battery < 20 ? colors.primary : colors.success;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primary} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <PetHeader />

        <View style={styles.gridContainer}>
          {demo ? <Banner text="Demo data. Connect the app to your Bloop server to see your own dog." tone="info" /> : null}
          {mode === 'offline' ? <Banner text="Cannot reach the Bloop server. Showing the last update." tone="warn" /> : null}
          {mode === 'live' && !summary ? <Banner text="No tracker has connected to the server yet." tone="info" /> : null}
          {mode === 'loading' ? <Banner text="Connecting to the Bloop server…" tone="info" /> : null}
          {!demo && summary && !s.online ? <Banner text={`The collar is offline. Last heard ${ago(s.lastSeen)}.`} tone="warn" /> : null}

          <SectionLabel title="Where" />
          <TouchableOpacity style={styles.locCard} onPress={nav('Map')} activeOpacity={0.85}>
            <Text style={styles.locTitle}>📍 {demo ? 'Live map' : loc ? 'Last location' : 'No location yet'}</Text>
            <Text style={styles.locSub}>
              {demo ? 'Connect the server to see it' : loc
                ? `GPS · ${ago(loc.time)}${s.indoors ? ' · indoors since then' : ''}`
                : 'Waiting for the first GPS fix'}
            </Text>
            <Text style={styles.locLink}>Open map ›</Text>
          </TouchableOpacity>

          <SectionLabel title="Collar" />
          <View style={styles.row}>
            <MetricCard icon="🔋" label="Battery" value={battery ?? '–'} unit="%" color={colors.success}
              statusText={s.charging ? 'Charging' : battery != null && battery < 20 ? 'Low' : 'OK'} statusColor={batteryColor} />
            <MetricCard icon="📶" label="Signal" value={demo ? 80 : s.signal ?? '–'} unit="%" color={colors.respiratory}
              statusText={demo || s.online ? 'Online' : 'Offline'} statusColor={demo || s.online ? colors.success : colors.warning} />
          </View>

          <SectionLabel title="Activity today" />
          <View style={styles.row}>
            <MetricCard icon="👟" label="Steps" value={today.steps.current.toLocaleString()} unit="steps"
              color={colors.steps} statusText={`${Math.round((today.steps.current / today.steps.goal) * 100)}% of goal`}
              statusColor={colors.secondary} onPress={nav('Activity')} />
            <MetricCard icon="🔥" label={today.calories.estimated ? 'Calories (est.)' : 'Calories'} value={today.calories.current} unit="kcal"
              color={colors.calories} statusText={`${Math.round((today.calories.current / today.calories.goal) * 100)}% of goal`}
              statusColor={colors.warning} onPress={nav('Activity')} />
          </View>
          <View style={styles.row}>
            <MetricCard icon="🌙" label={today.sleep.estimated ? 'Rest (est.)' : 'Sleep'} value={today.sleep.current} unit="hrs"
              color={colors.sleep} statusText={today.sleep.estimated ? 'From movement' : today.sleep.quality} statusColor={colors.secondary} onPress={nav('Sleep')} />
            <MetricCard icon="⚡" label="Activity level" value={today.activity.duration} unit={today.activity.unit || 'min active'}
              color={colors.primary} statusText={today.activity.level} statusColor={colors.warning} onPress={nav('Activity')} />
          </View>
          {!demo ? <Text style={styles.footnote}>Steps come from the collar. Calories and rest are estimates worked out from steps and GPS movement.</Text> : null}

          {!demo && s.alerts && s.alerts.length > 0 ? (
            <>
              <SectionLabel title="Recent alerts" />
              <View style={styles.alertCard}>
                {s.alerts.slice(0, 6).map((a) => (
                  <View key={a.id} style={styles.alertRow}>
                    <Text style={styles.alertText}>{ALERT_LABEL[a.type] || a.type}</Text>
                    <Text style={styles.alertTime}>{ago(a.time)}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}

          {SHOW_PET1_SENSORS ? <SensorSections navigation={navigation} nav={nav} /> : null}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: { borderRadius: 14, padding: 12, marginBottom: 6 },
  bannerInfo: { backgroundColor: '#E8F6F5' },
  bannerWarn: { backgroundColor: '#FFF1D6' },
  bannerText: { fontSize: 13, color: colors.textPrimary, fontWeight: '600' },
  locCard: { backgroundColor: colors.cardBg, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: colors.border },
  locTitle: { fontSize: 16, fontWeight: '800', color: colors.textPrimary },
  locSub: { fontSize: 13, color: colors.textSecondary, marginTop: 3 },
  locLink: { fontSize: 13, color: colors.primary, fontWeight: '700', marginTop: 8 },
  footnote: { fontSize: 11, color: colors.textSecondary, marginTop: 6, marginHorizontal: 4 },
  alertCard: { backgroundColor: colors.cardBg, borderRadius: 20, padding: 14, borderWidth: 1, borderColor: colors.border },
  alertRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7 },
  alertText: { fontSize: 14, color: colors.textPrimary, fontWeight: '600' },
  alertTime: { fontSize: 12, color: colors.textSecondary },
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: { paddingBottom: 32 },
  gridContainer: { padding: 12, paddingTop: 12 },
  row: { flexDirection: 'row', marginBottom: 4 },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: 14,
    marginBottom: 6,
    marginLeft: 4,
  },
  wellnessBanner: {
    backgroundColor: colors.wellness,
    borderRadius: 20,
    padding: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
    shadowColor: colors.wellness,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  wellnessLabel: { fontSize: 16, fontWeight: '700', color: '#fff' },
  wellnessSub: { fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 2 },
  wellnessRight: { alignItems: 'flex-end' },
  wellnessScore: { fontSize: 40, fontWeight: '800', color: '#fff', lineHeight: 44 },
  wellnessTag: { fontSize: 13, color: 'rgba(255,255,255,0.85)', fontWeight: '600' },
});

export default HomeScreen;
