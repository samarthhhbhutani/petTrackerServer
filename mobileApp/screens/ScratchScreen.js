import React from 'react';
import { View, Text, ScrollView, StyleSheet, Dimensions } from 'react-native';
import { BarChart } from 'react-native-chart-kit';
import { colors } from '../theme/colors';
import { scratchHistory, weekDays, todayStats } from '../theme/mockData';

const { width } = Dimensions.get('window');

const RhythmBar = ({ label, value, max, color }) => (
  <View style={styles.rhythmRow}>
    <Text style={styles.rhythmLabel}>{label}</Text>
    <View style={styles.rhythmTrack}>
      <View style={[styles.rhythmFill, { width: `${(value / max) * 100}%`, backgroundColor: color }]} />
    </View>
    <Text style={[styles.rhythmValue, { color }]}>{value}</Text>
  </View>
);

export default function ScratchScreen() {
  const { count, sessions } = todayStats.scratch;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        <Text style={styles.heroValue}>{count}</Text>
        <Text style={styles.heroUnit}>scratch events today</Text>
        <View style={styles.statusBadge}>
          <Text style={styles.statusText}>✓ Low — No concern</Text>
        </View>
      </View>

      <View style={styles.sessionCard}>
        <View style={styles.sessionItem}>
          <Text style={styles.sessionNum}>{sessions}</Text>
          <Text style={styles.sessionLabel}>Sessions</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.sessionItem}>
          <Text style={styles.sessionNum}>3</Text>
          <Text style={styles.sessionLabel}>Head Shakes</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.sessionItem}>
          <Text style={styles.sessionNum}>Low</Text>
          <Text style={styles.sessionLabel}>Intensity</Text>
        </View>
      </View>

      <Text style={styles.chartTitle}>7-Day Scratch Events</Text>
      <BarChart
        data={{ labels: weekDays, datasets: [{ data: scratchHistory }] }}
        width={width - 32}
        height={200}
        chartConfig={{
          backgroundColor: colors.cardBg,
          backgroundGradientFrom: colors.cardBg,
          backgroundGradientTo: colors.cardBg,
          decimalPlaces: 0,
          color: () => colors.scratch,
          labelColor: () => colors.textSecondary,
        }}
        style={styles.chart}
        showValuesOnTopOfBars
      />

      <Text style={styles.sectionTitle}>Typical Triggers</Text>
      {[
        { icon: '🌿', label: 'Environmental Allergies', value: 32, color: colors.scratch },
        { icon: '🦟', label: 'Flea / Mite Activity', value: 18, color: colors.warning },
        { icon: '🍗', label: 'Food Sensitivity', value: 10, color: colors.temperature },
      ].map((item) => (
        <RhythmBar key={item.label} label={`${item.icon} ${item.label}`} value={item.value} max={50} color={item.color} />
      ))}

      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>💊 Tracking Allergy Treatment</Text>
        <Text style={styles.infoBody}>
          PawSense automatically detects continuous scratching and head-shaking patterns. If Bruno is on allergy medication, track whether scratch events decrease week-over-week to evaluate treatment effectiveness.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 32 },
  hero: { alignItems: 'center', backgroundColor: colors.cardBg, borderRadius: 24, padding: 28, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 3 },
  heroValue: { fontSize: 72, fontWeight: '800', color: colors.scratch },
  heroUnit: { fontSize: 16, color: colors.textSecondary, marginTop: 4 },
  statusBadge: { backgroundColor: '#FFF0F6', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 6, marginTop: 12 },
  statusText: { color: colors.scratch, fontWeight: '700', fontSize: 13 },
  sessionCard: { flexDirection: 'row', backgroundColor: colors.cardBg, borderRadius: 20, padding: 20, marginBottom: 16, justifyContent: 'space-around', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  sessionItem: { alignItems: 'center' },
  sessionNum: { fontSize: 24, fontWeight: '800', color: colors.textPrimary },
  sessionLabel: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  divider: { width: 1, height: 40, backgroundColor: colors.border },
  chartTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginBottom: 8, marginLeft: 4 },
  chart: { borderRadius: 16, marginBottom: 16 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginBottom: 12, marginLeft: 4 },
  rhythmRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  rhythmLabel: { width: 170, fontSize: 13, color: colors.textPrimary },
  rhythmTrack: { flex: 1, height: 8, backgroundColor: colors.border, borderRadius: 4, marginRight: 8 },
  rhythmFill: { height: 8, borderRadius: 4 },
  rhythmValue: { fontSize: 13, fontWeight: '700', width: 28, textAlign: 'right' },
  infoCard: { backgroundColor: colors.cardBg, borderRadius: 16, padding: 16, marginTop: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1 },
  infoTitle: { fontSize: 14, fontWeight: '700', color: colors.textPrimary, marginBottom: 6 },
  infoBody: { fontSize: 13, color: colors.textSecondary, lineHeight: 20 },
});
