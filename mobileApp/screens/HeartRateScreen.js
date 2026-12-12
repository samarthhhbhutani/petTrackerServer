import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import { colors } from '../theme/colors';
import { todayStats, heartRateHistory } from '../theme/mockData';

const { width } = Dimensions.get('window');

const HeartRateScreen = () => {
  const hr = todayStats.heartRate;
  const avg = Math.round(heartRateHistory.reduce((a, b) => a + b, 0) / heartRateHistory.length);

  const chartData = {
    labels: ['', '2', '', '4', '', '6', '', '8', '', '10', '', '12'],
    datasets: [
      {
        data: heartRateHistory,
        color: () => colors.heartRate,
        strokeWidth: 2.5,
      },
      {
        data: [60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60],
        color: () => 'rgba(0,184,148,0.3)',
        strokeWidth: 1,
        withDots: false,
      },
      {
        data: [140, 140, 140, 140, 140, 140, 140, 140, 140, 140, 140, 140],
        color: () => 'rgba(253,203,110,0.3)',
        strokeWidth: 1,
        withDots: false,
      },
    ],
  };

  const chartConfig = {
    backgroundGradientFrom: colors.cardBg,
    backgroundGradientTo: colors.cardBg,
    decimalPlaces: 0,
    color: (opacity = 1) => `rgba(255, 107, 107, ${opacity})`,
    labelColor: () => colors.textSecondary,
    propsForDots: {
      r: '4',
      strokeWidth: '2',
      stroke: colors.heartRate,
      fill: '#FFFFFF',
    },
    propsForBackgroundLines: {
      stroke: colors.border,
      strokeDasharray: '4',
    },
  };

  return (
    <ScrollView
      style={styles.container}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.scrollContent}
    >
      <View style={styles.heroCard}>
        <View style={styles.heroIconContainer}>
          <Text style={styles.heroIcon}>❤️</Text>
        </View>
        <Text style={styles.heroLabel}>Current Heart Rate</Text>
        <View style={styles.heroValueRow}>
          <Text style={styles.heroValue}>{hr.current}</Text>
          <Text style={styles.heroUnit}>bpm</Text>
        </View>
        <View style={styles.statusBadge}>
          <View style={styles.statusDot} />
          <Text style={styles.statusText}>Normal Range</Text>
        </View>
        <Text style={styles.normalRange}>Normal range for dogs: 60 – 140 bpm</Text>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statIcon}>⬇️</Text>
          <Text style={styles.statLabel}>Min</Text>
          <Text style={[styles.statValue, { color: colors.secondary }]}>{hr.min}</Text>
          <Text style={styles.statUnit}>bpm</Text>
        </View>
        <View style={[styles.statCard, styles.statCardCenter]}>
          <Text style={styles.statIcon}>📊</Text>
          <Text style={styles.statLabel}>Average</Text>
          <Text style={[styles.statValue, { color: colors.heartRate }]}>{avg}</Text>
          <Text style={styles.statUnit}>bpm</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statIcon}>⬆️</Text>
          <Text style={styles.statLabel}>Max</Text>
          <Text style={[styles.statValue, { color: colors.warning }]}>{hr.max}</Text>
          <Text style={styles.statUnit}>bpm</Text>
        </View>
      </View>

      <View style={styles.chartCard}>
        <Text style={styles.chartTitle}>Last 12 Readings</Text>
        <Text style={styles.chartSubtitle}>Today's heart rate trend</Text>
        <LineChart
          data={chartData}
          width={width - 48}
          height={180}
          chartConfig={chartConfig}
          bezier
          style={styles.chart}
          withInnerLines
          withOuterLines={false}
          withShadow={false}
          fromZero={false}
        />
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.heartRate }]} />
            <Text style={styles.legendText}>Heart Rate</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.success }]} />
            <Text style={styles.legendText}>Min Safe (60)</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.warning }]} />
            <Text style={styles.legendText}>Max Safe (140)</Text>
          </View>
        </View>
      </View>

      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>🐕 About Labrador Heart Rate</Text>
        <Text style={styles.infoBody}>
          The normal resting heart rate for Labradors is 60–100 bpm. Puppies
          typically have higher rates (120–160 bpm). Bruno's current rate of{' '}
          <Text style={styles.infoHighlight}>{hr.current} bpm</Text> is within
          the healthy adult range.
        </Text>
        <View style={styles.infoTipRow}>
          <Text style={styles.infoTip}>💡 Tip: Heart rate may rise after exercise or excitement. Always check with your vet if consistently above 140 bpm at rest.</Text>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 30,
  },
  heroCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    marginBottom: 14,
    shadowColor: '#FF6B6B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
  },
  heroIconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FF6B6B15',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  heroIcon: {
    fontSize: 32,
  },
  heroLabel: {
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '600',
    marginBottom: 4,
  },
  heroValueRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
  },
  heroValue: {
    fontSize: 64,
    fontWeight: '800',
    color: colors.heartRate,
    lineHeight: 72,
  },
  heroUnit: {
    fontSize: 20,
    color: colors.textSecondary,
    fontWeight: '600',
    marginBottom: 10,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.success + '18',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
    gap: 6,
    marginTop: 8,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.success,
  },
  statusText: {
    color: colors.success,
    fontSize: 12,
    fontWeight: '700',
  },
  normalRange: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 8,
    fontWeight: '500',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  statCardCenter: {
    borderWidth: 1.5,
    borderColor: colors.heartRate + '30',
  },
  statIcon: {
    fontSize: 18,
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 10,
    color: colors.textSecondary,
    fontWeight: '600',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '800',
  },
  statUnit: {
    fontSize: 10,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  chartCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  chartTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  chartSubtitle: {
    fontSize: 11,
    color: colors.textSecondary,
    marginBottom: 12,
    fontWeight: '500',
  },
  chart: {
    borderRadius: 12,
    marginLeft: -8,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginTop: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 10,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  infoCard: {
    backgroundColor: '#FF6B6B10',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#FF6B6B25',
  },
  infoTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  infoBody: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 20,
    fontWeight: '400',
  },
  infoHighlight: {
    color: colors.heartRate,
    fontWeight: '700',
  },
  infoTipRow: {
    marginTop: 12,
    padding: 10,
    backgroundColor: 'rgba(255,255,255,0.6)',
    borderRadius: 10,
  },
  infoTip: {
    fontSize: 11,
    color: colors.textSecondary,
    lineHeight: 16,
    fontWeight: '500',
  },
});

export default HeartRateScreen;
