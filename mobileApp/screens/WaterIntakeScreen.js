import React from 'react';
import { View, Text, ScrollView, StyleSheet, Dimensions } from 'react-native';
import { BarChart } from 'react-native-chart-kit';
import { colors } from '../theme/colors';
import { waterHistory, weekDays, todayStats } from '../theme/mockData';

const { width } = Dimensions.get('window');

export default function WaterIntakeScreen() {
  const { current, goal } = todayStats.water;
  const pct = Math.round((current / goal) * 100);

  const drinkingTimes = [
    { time: '7:20 AM', amount: 120, note: 'After morning walk' },
    { time: '11:45 AM', amount: 180, note: 'Mid-day' },
    { time: '3:10 PM', amount: 200, note: 'After play session' },
    { time: '6:30 PM', amount: 180, note: 'Before dinner' },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        <Text style={styles.heroValue}>{current}</Text>
        <Text style={styles.heroUnit}>ml consumed today</Text>
        <View style={styles.progressOuter}>
          <View style={[styles.progressInner, { width: `${Math.min(pct, 100)}%` }]} />
        </View>
        <Text style={styles.progressLabel}>{pct}% of daily goal ({goal} ml)</Text>
      </View>

      <View style={styles.statRow}>
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: colors.water }]}>{current} ml</Text>
          <Text style={styles.statLabel}>Today</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: colors.textSecondary }]}>{goal} ml</Text>
          <Text style={styles.statLabel}>Goal</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: colors.success }]}>{goal - current} ml</Text>
          <Text style={styles.statLabel}>Remaining</Text>
        </View>
      </View>

      <Text style={styles.chartTitle}>7-Day Water Intake</Text>
      <BarChart
        data={{ labels: weekDays, datasets: [{ data: waterHistory }] }}
        width={width - 32}
        height={200}
        chartConfig={{
          backgroundColor: colors.cardBg,
          backgroundGradientFrom: colors.cardBg,
          backgroundGradientTo: colors.cardBg,
          decimalPlaces: 0,
          color: () => colors.water,
          labelColor: () => colors.textSecondary,
        }}
        style={styles.chart}
        showValuesOnTopOfBars
      />

      <Text style={styles.sectionTitle}>Today's Drinking Events</Text>
      {drinkingTimes.map((d) => (
        <View key={d.time} style={styles.drinkRow}>
          <Text style={styles.drinkIcon}>💧</Text>
          <View style={styles.drinkContent}>
            <Text style={styles.drinkTime}>{d.time} — {d.amount} ml</Text>
            <Text style={styles.drinkNote}>{d.note}</Text>
          </View>
        </View>
      ))}

      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>⚠️ Why Water Intake Matters</Text>
        <Text style={styles.infoBody}>
          Sudden spikes in drinking (polydipsia) can indicate diabetes, kidney disease, or Cushing's syndrome. Drops in hydration can signal nausea or pain. PawSense tracks gradual trends — not just single-day readings — to alert you to meaningful changes.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 32 },
  hero: { alignItems: 'center', backgroundColor: colors.cardBg, borderRadius: 24, padding: 28, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 3 },
  heroValue: { fontSize: 72, fontWeight: '800', color: colors.water },
  heroUnit: { fontSize: 16, color: colors.textSecondary, marginTop: 4 },
  progressOuter: { width: '100%', height: 10, backgroundColor: colors.border, borderRadius: 5, marginTop: 16 },
  progressInner: { height: 10, borderRadius: 5, backgroundColor: colors.water },
  progressLabel: { fontSize: 12, color: colors.textSecondary, marginTop: 6 },
  statRow: { flexDirection: 'row', backgroundColor: colors.cardBg, borderRadius: 20, padding: 20, marginBottom: 16, justifyContent: 'space-around', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  statBox: { alignItems: 'center' },
  statNum: { fontSize: 18, fontWeight: '800' },
  statLabel: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  divider: { width: 1, height: 40, backgroundColor: colors.border },
  chartTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginBottom: 8, marginLeft: 4 },
  chart: { borderRadius: 16, marginBottom: 16 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginBottom: 12, marginLeft: 4 },
  drinkRow: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: colors.cardBg, borderRadius: 14, padding: 14, marginBottom: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1 },
  drinkIcon: { fontSize: 20, marginRight: 12, marginTop: 2 },
  drinkContent: {},
  drinkTime: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  drinkNote: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  infoCard: { backgroundColor: colors.cardBg, borderRadius: 16, padding: 16, marginTop: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1 },
  infoTitle: { fontSize: 14, fontWeight: '700', color: colors.textPrimary, marginBottom: 6 },
  infoBody: { fontSize: 13, color: colors.textSecondary, lineHeight: 20 },
});
