import React from 'react';
import { View, Text, ScrollView, StyleSheet, Dimensions } from 'react-native';
import { BarChart } from 'react-native-chart-kit';
import { colors } from '../theme/colors';
import { barkHistory, weekDays, todayStats } from '../theme/mockData';

const { width } = Dimensions.get('window');

export default function BarkScreen() {
  const { count, duration } = todayStats.bark;

  const timeSlots = [
    { time: '6–9 AM', count: 1, note: 'Morning greeting' },
    { time: '12–2 PM', count: 3, note: 'Delivery at door' },
    { time: '5–8 PM', count: 2, note: 'Owner returned' },
    { time: 'Night', count: 1, note: 'Unknown trigger' },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        <Text style={styles.heroValue}>{count}</Text>
        <Text style={styles.heroUnit}>bark sessions today</Text>
        <View style={styles.statusBadge}>
          <Text style={styles.statusText}>✓ Normal</Text>
        </View>
      </View>

      <View style={styles.statRow}>
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: colors.bark }]}>{count}</Text>
          <Text style={styles.statLabel}>Sessions</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: colors.bark }]}>{duration} min</Text>
          <Text style={styles.statLabel}>Total Duration</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: colors.success }]}>Low</Text>
          <Text style={styles.statLabel}>Anxiety Signal</Text>
        </View>
      </View>

      <Text style={styles.chartTitle}>7-Day Bark Sessions</Text>
      <BarChart
        data={{ labels: weekDays, datasets: [{ data: barkHistory }] }}
        width={width - 32}
        height={200}
        chartConfig={{
          backgroundColor: colors.cardBg,
          backgroundGradientFrom: colors.cardBg,
          backgroundGradientTo: colors.cardBg,
          decimalPlaces: 0,
          color: () => colors.bark,
          labelColor: () => colors.textSecondary,
        }}
        style={styles.chart}
        showValuesOnTopOfBars
      />

      <Text style={styles.sectionTitle}>Today's Bark Timeline</Text>
      {timeSlots.map((slot) => (
        <View key={slot.time} style={styles.timelineRow}>
          <View style={styles.timelineDot} />
          <View style={styles.timelineContent}>
            <Text style={styles.timelineTime}>{slot.time}</Text>
            <Text style={styles.timelineNote}>{slot.note} — {slot.count} session{slot.count > 1 ? 's' : ''}</Text>
          </View>
        </View>
      ))}

      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>🔊 Separation Anxiety Detection</Text>
        <Text style={styles.infoBody}>
          Prolonged barking sessions when you're away can indicate separation anxiety or distress. PawSense compares Bruno's barking pattern against his personal baseline to flag unusual spikes — not just high absolute counts.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 32 },
  hero: { alignItems: 'center', backgroundColor: colors.cardBg, borderRadius: 24, padding: 28, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 3 },
  heroValue: { fontSize: 72, fontWeight: '800', color: colors.bark },
  heroUnit: { fontSize: 16, color: colors.textSecondary, marginTop: 4 },
  statusBadge: { backgroundColor: '#FFF3EE', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 6, marginTop: 12 },
  statusText: { color: colors.bark, fontWeight: '700', fontSize: 13 },
  statRow: { flexDirection: 'row', backgroundColor: colors.cardBg, borderRadius: 20, padding: 20, marginBottom: 16, justifyContent: 'space-around', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  statBox: { alignItems: 'center' },
  statNum: { fontSize: 20, fontWeight: '800' },
  statLabel: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  divider: { width: 1, height: 40, backgroundColor: colors.border },
  chartTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginBottom: 8, marginLeft: 4 },
  chart: { borderRadius: 16, marginBottom: 16 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginBottom: 12, marginLeft: 4 },
  timelineRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 14 },
  timelineDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.bark, marginTop: 4, marginRight: 12 },
  timelineContent: {},
  timelineTime: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
  timelineNote: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  infoCard: { backgroundColor: colors.cardBg, borderRadius: 16, padding: 16, marginTop: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1 },
  infoTitle: { fontSize: 14, fontWeight: '700', color: colors.textPrimary, marginBottom: 6 },
  infoBody: { fontSize: 13, color: colors.textSecondary, lineHeight: 20 },
});
