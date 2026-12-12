import React from 'react';
import { View, Text, ScrollView, StyleSheet, Dimensions } from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import { colors } from '../theme/colors';
import { wellnessHistory, weekDays, todayStats } from '../theme/mockData';

const { width } = Dimensions.get('window');

const MetricRow = ({ icon, label, value, color, note }) => (
  <View style={styles.metricRow}>
    <Text style={styles.metricIcon}>{icon}</Text>
    <View style={styles.metricContent}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricNote}>{note}</Text>
    </View>
    <Text style={[styles.metricValue, { color }]}>{value}</Text>
  </View>
);

export default function WellnessScreen() {
  const { score } = todayStats.wellness;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        <Text style={styles.heroLabel}>Bruno's Wellness Score</Text>
        <Text style={styles.heroValue}>{score}</Text>
        <Text style={styles.heroMax}>/100</Text>
        <View style={styles.badge}><Text style={styles.badgeText}>Great ↑ vs yesterday</Text></View>
        <Text style={styles.heroSub}>Based on personalized 7-day baseline</Text>
      </View>

      <Text style={styles.chartTitle}>7-Day Wellness Trend</Text>
      <LineChart
        data={{ labels: weekDays, datasets: [{ data: wellnessHistory }] }}
        width={width - 32}
        height={180}
        chartConfig={{
          backgroundColor: colors.cardBg,
          backgroundGradientFrom: colors.cardBg,
          backgroundGradientTo: colors.cardBg,
          decimalPlaces: 0,
          color: () => colors.wellness,
          labelColor: () => colors.textSecondary,
          propsForDots: { r: '5', strokeWidth: '2', stroke: colors.wellness },
        }}
        bezier
        style={styles.chart}
      />

      <Text style={styles.sectionTitle}>Contributing Factors</Text>
      <View style={styles.factorsCard}>
        <MetricRow icon="❤️" label="Heart Rate" value="Good" color={colors.success} note="82 bpm — within baseline" />
        <MetricRow icon="🫁" label="Respiratory" value="Good" color={colors.success} note="18 brpm — resting normal" />
        <MetricRow icon="🌡️" label="Temperature" value="Good" color={colors.success} note="38.6°C — normal range" />
        <MetricRow icon="🌙" label="Sleep Quality" value="Good" color={colors.success} note="10.5 hrs, score 84" />
        <MetricRow icon="👟" label="Activity" value="Fair" color={colors.warning} note="4,230 steps — below goal" />
        <MetricRow icon="💧" label="Hydration" value="Good" color={colors.success} note="680 ml — 75% of goal" />
        <MetricRow icon="🐾" label="Scratching" value="Good" color={colors.success} note="12 events — low" />
        <MetricRow icon="🔊" label="Barking" value="Good" color={colors.success} note="7 sessions — normal" />
      </View>

      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>📊 Personalized Baseline</Text>
        <Text style={styles.infoBody}>
          PawSense analyzed Bruno's metrics for 7 days to build a personal health baseline. The wellness score compares today's readings against Bruno's own history — not generic breed averages. This makes it sensitive to subtle changes unique to him.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 32 },
  hero: { alignItems: 'center', backgroundColor: colors.wellness, borderRadius: 24, padding: 28, marginBottom: 16, shadowColor: colors.wellness, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 6 },
  heroLabel: { fontSize: 14, color: 'rgba(255,255,255,0.8)', fontWeight: '600' },
  heroValue: { fontSize: 80, fontWeight: '800', color: '#fff', lineHeight: 90 },
  heroMax: { fontSize: 18, color: 'rgba(255,255,255,0.7)', marginTop: -8 },
  badge: { backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 6, marginTop: 12 },
  badgeText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  heroSub: { fontSize: 12, color: 'rgba(255,255,255,0.65)', marginTop: 8 },
  chartTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginBottom: 8, marginLeft: 4 },
  chart: { borderRadius: 16, marginBottom: 16 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginBottom: 10, marginLeft: 4 },
  factorsCard: { backgroundColor: colors.cardBg, borderRadius: 20, padding: 8, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  metricRow: { flexDirection: 'row', alignItems: 'center', padding: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  metricIcon: { fontSize: 20, width: 32 },
  metricContent: { flex: 1 },
  metricLabel: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  metricNote: { fontSize: 12, color: colors.textSecondary, marginTop: 1 },
  metricValue: { fontSize: 14, fontWeight: '700' },
  infoCard: { backgroundColor: colors.cardBg, borderRadius: 16, padding: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1 },
  infoTitle: { fontSize: 14, fontWeight: '700', color: colors.textPrimary, marginBottom: 6 },
  infoBody: { fontSize: 13, color: colors.textSecondary, lineHeight: 20 },
});
