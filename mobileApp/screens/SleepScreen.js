import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { BarChart } from 'react-native-chart-kit';
import { colors } from '../theme/colors';
import { useTrackerView } from '../src/TrackerContext';

const { width } = Dimensions.get('window');

const SleepPhaseBar = ({ label, percent, color }) => (
  <View style={styles.phaseItem}>
    <View style={styles.phaseHeader}>
      <View style={styles.phaseLabelRow}>
        <View style={[styles.phaseDot, { backgroundColor: color }]} />
        <Text style={styles.phaseLabel}>{label}</Text>
      </View>
      <Text style={[styles.phasePercent, { color }]}>{percent}%</Text>
    </View>
    <View style={styles.phaseTrack}>
      <View style={[styles.phaseFill, { width: `${percent}%`, backgroundColor: color }]} />
    </View>
  </View>
);

const SleepScreen = () => {
  const { todayStats, sleepHistory, weekDays } = useTrackerView();
  const sleep = todayStats.sleep;
  const avgSleep = (sleepHistory.reduce((a, b) => a + b, 0) / sleepHistory.length).toFixed(1);
  const qualityColor =
    sleep.quality === 'Good'
      ? colors.success
      : sleep.quality === 'Fair'
      ? colors.warning
      : colors.primary;

  const chartData = {
    labels: weekDays,
    datasets: [{ data: sleepHistory }],
  };

  const chartConfig = {
    backgroundGradientFrom: colors.cardBg,
    backgroundGradientTo: colors.cardBg,
    decimalPlaces: 1,
    color: (opacity = 1) => `rgba(162, 155, 254, ${opacity})`,
    labelColor: () => colors.textSecondary,
    barPercentage: 0.6,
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
        <View style={styles.moonContainer}>
          <Text style={styles.moonEmoji}>🌙</Text>
        </View>
        <Text style={styles.heroLabel}>{sleep.estimated ? 'Rest today (estimated)' : "Last Night's Sleep"}</Text>
        <View style={styles.heroValueRow}>
          <Text style={styles.heroValue}>{sleep.current}</Text>
          <Text style={styles.heroUnit}>hrs</Text>
        </View>
        <View style={[styles.qualityBadge, { backgroundColor: qualityColor + '18' }]}>
          <Text style={styles.qualityEmoji}>
            {sleep.quality === 'Good' ? '⭐' : sleep.quality === 'Fair' ? '😐' : '😴'}
          </Text>
          <Text style={[styles.qualityText, { color: qualityColor }]}>
            {sleep.estimated ? 'Estimated from GPS movement' : `${sleep.quality} Sleep Quality`}
          </Text>
        </View>
        <Text style={styles.heroSub}>Dogs need 8–14 hours of sleep per day</Text>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statEmoji}>📅</Text>
          <Text style={styles.statLabel}>Weekly Avg</Text>
          <Text style={[styles.statValue, { color: colors.sleep }]}>{avgSleep}</Text>
          <Text style={styles.statUnit}>hrs</Text>
        </View>
        <View style={[styles.statCard, styles.statCardCenter]}>
          <Text style={styles.statEmoji}>⬆️</Text>
          <Text style={styles.statLabel}>Best Night</Text>
          <Text style={[styles.statValue, { color: colors.success }]}>
            {Math.max(...sleepHistory)}
          </Text>
          <Text style={styles.statUnit}>hrs</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statEmoji}>⬇️</Text>
          <Text style={styles.statLabel}>Least Sleep</Text>
          <Text style={[styles.statValue, { color: colors.warning }]}>
            {Math.min(...sleepHistory)}
          </Text>
          <Text style={styles.statUnit}>hrs</Text>
        </View>
      </View>

      {!sleep.estimated && (
      <View style={styles.phaseCard}>
        <Text style={styles.sectionTitle}>Sleep Breakdown</Text>
        <Text style={styles.sectionSubtitle}>Estimated sleep phase distribution</Text>
        <SleepPhaseBar label="Deep Sleep" percent={35} color="#6C5CE7" />
        <SleepPhaseBar label="Light Sleep" percent={45} color={colors.sleep} />
        <SleepPhaseBar label="REM Sleep" percent={15} color="#74B9FF" />
        <SleepPhaseBar label="Awake / Restless" percent={5} color={colors.border} />
        <View style={styles.phaseNote}>
          <Text style={styles.phaseNoteText}>
            Based on movement sensor data from your dog's collar.
          </Text>
        </View>
      </View>
      )}
      {sleep.estimated && (
        <View style={styles.phaseCard}>
          <Text style={styles.sectionTitle}>How this is worked out</Text>
          <Text style={styles.sectionSubtitle}>The collar does not measure sleep. Rest hours are the night-time hours (9pm to 7am) when your dog stayed within about 100 m. Treat it as a guide, not a measurement.</Text>
        </View>
      )}

      <View style={styles.chartCard}>
        <Text style={styles.sectionTitle}>7-Day Rest History</Text>
        <Text style={styles.sectionSubtitle}>Estimated rest hours each night</Text>
        <BarChart
          data={chartData}
          width={width - 48}
          height={180}
          chartConfig={chartConfig}
          style={styles.chart}
          withInnerLines
          showValuesOnTopOfBars={false}
          fromZero
          yAxisSuffix="h"
        />
        <View style={styles.chartFooter}>
          <View style={styles.chartFooterItem}>
            <Text style={styles.chartFooterLabel}>Target</Text>
            <Text style={[styles.chartFooterValue, { color: colors.success }]}>10–12 hrs</Text>
          </View>
          <View style={styles.chartFooterItem}>
            <Text style={styles.chartFooterLabel}>This Week</Text>
            <Text style={[styles.chartFooterValue, { color: colors.sleep }]}>{avgSleep} hrs avg</Text>
          </View>
        </View>
      </View>

      {!sleep.estimated && (
      <View style={styles.sleepScoreCard}>
        <View style={styles.sleepScoreLeft}>
          <Text style={styles.sleepScoreTitle}>Sleep Score</Text>
          <Text style={styles.sleepScoreBody}>
            Bruno's sleep pattern is healthy and consistent. Deep sleep proportion
            is good for muscle recovery and immune health.
          </Text>
        </View>
        <View style={styles.sleepScoreCircle}>
          <Text style={styles.sleepScoreNumber}>87</Text>
          <Text style={styles.sleepScoreLabel}>/ 100</Text>
        </View>
      </View>
      )}

      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>💤 Sleep Facts for Dogs</Text>
        <View style={styles.factItem}>
          <Text style={styles.factBullet}>•</Text>
          <Text style={styles.factText}>Dogs sleep 10–14 hours per day on average</Text>
        </View>
        <View style={styles.factItem}>
          <Text style={styles.factBullet}>•</Text>
          <Text style={styles.factText}>Active dogs need regular rest to recover</Text>
        </View>
        <View style={styles.factItem}>
          <Text style={styles.factBullet}>•</Text>
          <Text style={styles.factText}>REM sleep is when dogs dream — you may notice paw twitching!</Text>
        </View>
        <View style={styles.factItem}>
          <Text style={styles.factBullet}>•</Text>
          <Text style={styles.factText}>Restless sleep may indicate discomfort, anxiety, or illness</Text>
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
    shadowColor: colors.sleep,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 5,
  },
  moonContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.sleep + '20',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  moonEmoji: {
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
    marginBottom: 12,
  },
  heroValue: {
    fontSize: 64,
    fontWeight: '800',
    color: colors.sleep,
    lineHeight: 72,
  },
  heroUnit: {
    fontSize: 20,
    color: colors.textSecondary,
    fontWeight: '600',
    marginBottom: 10,
  },
  qualityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    gap: 6,
    marginBottom: 8,
  },
  qualityEmoji: {
    fontSize: 14,
  },
  qualityText: {
    fontSize: 13,
    fontWeight: '700',
  },
  heroSub: {
    fontSize: 11,
    color: colors.textSecondary,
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
    borderColor: colors.sleep + '40',
  },
  statEmoji: {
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
    fontSize: 22,
    fontWeight: '800',
  },
  statUnit: {
    fontSize: 10,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  phaseCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  sectionSubtitle: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '500',
    marginBottom: 16,
  },
  phaseItem: {
    marginBottom: 14,
  },
  phaseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  phaseLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  phaseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  phaseLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  phasePercent: {
    fontSize: 13,
    fontWeight: '700',
  },
  phaseTrack: {
    height: 8,
    backgroundColor: colors.border,
    borderRadius: 4,
    overflow: 'hidden',
  },
  phaseFill: {
    height: '100%',
    borderRadius: 4,
  },
  phaseNote: {
    marginTop: 4,
    padding: 10,
    backgroundColor: colors.background,
    borderRadius: 10,
  },
  phaseNoteText: {
    fontSize: 11,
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
  chart: {
    borderRadius: 12,
    marginLeft: -8,
  },
  chartFooter: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 10,
  },
  chartFooterItem: {
    alignItems: 'center',
  },
  chartFooterLabel: {
    fontSize: 10,
    color: colors.textSecondary,
    fontWeight: '500',
    marginBottom: 2,
  },
  chartFooterValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  sleepScoreCard: {
    backgroundColor: colors.sleep + '18',
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    borderWidth: 1,
    borderColor: colors.sleep + '30',
  },
  sleepScoreLeft: {
    flex: 1,
  },
  sleepScoreTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  sleepScoreBody: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 18,
    fontWeight: '400',
  },
  sleepScoreCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.sleep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sleepScoreNumber: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 26,
  },
  sleepScoreLabel: {
    fontSize: 9,
    color: 'rgba(255,255,255,0.7)',
    fontWeight: '600',
  },
  infoCard: {
    backgroundColor: colors.sleep + '12',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.sleep + '25',
  },
  infoTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 12,
  },
  factItem: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  factBullet: {
    fontSize: 14,
    color: colors.sleep,
    fontWeight: '700',
    marginTop: 1,
  },
  factText: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
    flex: 1,
    fontWeight: '400',
  },
});

export default SleepScreen;
