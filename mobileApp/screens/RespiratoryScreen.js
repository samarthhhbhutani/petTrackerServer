import React from 'react';
import { View, Text, ScrollView, StyleSheet, Dimensions } from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import { colors } from '../theme/colors';
import { respiratoryHistory, weekDays, todayStats } from '../theme/mockData';

const { width } = Dimensions.get('window');

const StatBox = ({ label, value, unit, color }) => (
  <View style={styles.statBox}>
    <Text style={[styles.statValue, { color }]}>{value}</Text>
    <Text style={styles.statUnit}>{unit}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>
);

const InfoCard = ({ title, body }) => (
  <View style={styles.infoCard}>
    <Text style={styles.infoTitle}>{title}</Text>
    <Text style={styles.infoBody}>{body}</Text>
  </View>
);

export default function RespiratoryScreen() {
  const { current, min, max } = todayStats.respiratory;
  const avg = Math.round(respiratoryHistory.reduce((a, b) => a + b, 0) / respiratoryHistory.length);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        <Text style={styles.heroValue}>{current}</Text>
        <Text style={styles.heroUnit}>breaths / min</Text>
        <View style={styles.statusBadge}>
          <Text style={styles.statusText}>✓ Normal Range</Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <StatBox label="Min" value={min} unit="brpm" color={colors.success} />
        <StatBox label="Current" value={current} unit="brpm" color={colors.respiratory} />
        <StatBox label="Max" value={max} unit="brpm" color={colors.primary} />
        <StatBox label="Avg (7d)" value={avg} unit="brpm" color={colors.textSecondary} />
      </View>

      <Text style={styles.chartTitle}>7-Day Respiratory Rate</Text>
      <LineChart
        data={{ labels: weekDays, datasets: [{ data: respiratoryHistory.slice(0, 7) }] }}
        width={width - 32}
        height={200}
        chartConfig={{
          backgroundColor: colors.cardBg,
          backgroundGradientFrom: colors.cardBg,
          backgroundGradientTo: colors.cardBg,
          decimalPlaces: 0,
          color: () => colors.respiratory,
          labelColor: () => colors.textSecondary,
          propsForDots: { r: '5', strokeWidth: '2', stroke: colors.respiratory },
        }}
        bezier
        style={styles.chart}
      />

      <InfoCard
        title="🫁 What is Respiratory Rate?"
        body="Sleeping Respiratory Rate (SRR) is measured every 20 minutes while Bruno is completely still. Elevated breathing during rest can be an early sign of heart disease or respiratory illness."
      />
      <InfoCard
        title="📊 Normal Range for Labradors"
        body="Healthy dogs breathe 15–30 times per minute at rest. Consistently above 30 brpm warrants a vet visit. Bruno's current rate of 18 brpm is well within normal range."
      />
      <InfoCard
        title="⚠️ When to Worry"
        body="If resting respiratory rate rises above 30 brpm on 3 or more consecutive readings, PawSense will send you an alert. This pattern can indicate early congestive heart failure."
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 32 },
  hero: { alignItems: 'center', backgroundColor: colors.cardBg, borderRadius: 24, padding: 28, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 3 },
  heroValue: { fontSize: 72, fontWeight: '800', color: colors.respiratory },
  heroUnit: { fontSize: 16, color: colors.textSecondary, marginTop: 4 },
  statusBadge: { backgroundColor: '#E8F8F5', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 6, marginTop: 12 },
  statusText: { color: colors.success, fontWeight: '700', fontSize: 13 },
  statsRow: { flexDirection: 'row', backgroundColor: colors.cardBg, borderRadius: 20, padding: 16, marginBottom: 12, justifyContent: 'space-around', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  statBox: { alignItems: 'center' },
  statValue: { fontSize: 22, fontWeight: '800' },
  statUnit: { fontSize: 10, color: colors.textSecondary },
  statLabel: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  chartTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginBottom: 8, marginLeft: 4 },
  chart: { borderRadius: 16, marginBottom: 16 },
  infoCard: { backgroundColor: colors.cardBg, borderRadius: 16, padding: 16, marginBottom: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1 },
  infoTitle: { fontSize: 14, fontWeight: '700', color: colors.textPrimary, marginBottom: 6 },
  infoBody: { fontSize: 13, color: colors.textSecondary, lineHeight: 20 },
});
