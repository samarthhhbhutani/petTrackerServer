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
import { todayStats, tempHistory, weekDays } from '../theme/mockData';

const { width } = Dimensions.get('window');

const TEMP_MIN_NORMAL = 37.2;
const TEMP_MAX_NORMAL = 39.2;

const TemperatureScreen = () => {
  const temp = todayStats.temperature;
  const isNormal = temp.current >= TEMP_MIN_NORMAL && temp.current <= TEMP_MAX_NORMAL;
  const statusColor = isNormal ? colors.success : colors.primary;
  const statusLabel = isNormal ? 'Normal' : 'Check with Vet';

  const avg = (tempHistory.reduce((a, b) => a + b, 0) / tempHistory.length).toFixed(1);

  const chartData = {
    labels: weekDays,
    datasets: [
      {
        data: tempHistory,
        color: () => colors.temperature,
        strokeWidth: 2.5,
      },
    ],
  };

  const chartConfig = {
    backgroundGradientFrom: colors.cardBg,
    backgroundGradientTo: colors.cardBg,
    decimalPlaces: 1,
    color: (opacity = 1) => `rgba(255, 159, 67, ${opacity})`,
    labelColor: () => colors.textSecondary,
    propsForDots: {
      r: '5',
      strokeWidth: '2',
      stroke: colors.temperature,
      fill: '#FFFFFF',
    },
    propsForBackgroundLines: {
      stroke: colors.border,
      strokeDasharray: '4',
    },
  };

  const thermometerPercent = Math.min(
    100,
    Math.max(0, ((temp.current - 36) / (41 - 36)) * 100)
  );

  return (
    <ScrollView
      style={styles.container}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.scrollContent}
    >
      <View style={styles.heroCard}>
        <View style={styles.heroRow}>
          <View style={styles.thermometerContainer}>
            <Text style={styles.thermometerEmoji}>🌡️</Text>
            <View style={styles.thermometerBar}>
              <View
                style={[
                  styles.thermometerFill,
                  {
                    height: `${thermometerPercent}%`,
                    backgroundColor: isNormal ? colors.temperature : colors.primary,
                  },
                ]}
              />
            </View>
          </View>

          <View style={styles.heroInfo}>
            <Text style={styles.heroLabel}>Body Temperature</Text>
            <View style={styles.heroValueRow}>
              <Text style={[styles.heroValue, { color: colors.temperature }]}>
                {temp.current}
              </Text>
              <Text style={styles.heroUnit}>{temp.unit}</Text>
            </View>
            <View style={[styles.statusBadge, { backgroundColor: statusColor + '18' }]}>
              <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
              <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
            </View>
            <Text style={styles.normalRange}>
              Normal: {TEMP_MIN_NORMAL}°C – {TEMP_MAX_NORMAL}°C
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statEmoji}>⬇️</Text>
          <Text style={styles.statLabel}>Week Low</Text>
          <Text style={[styles.statValue, { color: colors.secondary }]}>
            {Math.min(...tempHistory).toFixed(1)}
          </Text>
          <Text style={styles.statUnit}>°C</Text>
        </View>
        <View style={[styles.statCard, styles.statCardCenter]}>
          <Text style={styles.statEmoji}>📊</Text>
          <Text style={styles.statLabel}>Average</Text>
          <Text style={[styles.statValue, { color: colors.temperature }]}>{avg}</Text>
          <Text style={styles.statUnit}>°C</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statEmoji}>⬆️</Text>
          <Text style={styles.statLabel}>Week High</Text>
          <Text style={[styles.statValue, { color: colors.warning }]}>
            {Math.max(...tempHistory).toFixed(1)}
          </Text>
          <Text style={styles.statUnit}>°C</Text>
        </View>
      </View>

      <View style={styles.chartCard}>
        <Text style={styles.chartTitle}>7-Day Temperature</Text>
        <Text style={styles.chartSubtitle}>Bruno's body temperature this week</Text>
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
          yAxisSuffix="°"
        />
      </View>

      <View style={styles.rangeCard}>
        <Text style={styles.rangeTitle}>Temperature Zones</Text>
        <View style={styles.rangeItem}>
          <View style={[styles.rangeIndicator, { backgroundColor: colors.secondary }]} />
          <View style={styles.rangeInfo}>
            <Text style={styles.rangeLabel}>Hypothermia Risk</Text>
            <Text style={styles.rangeValue}>Below 37.2°C</Text>
          </View>
        </View>
        <View style={styles.rangeItem}>
          <View style={[styles.rangeIndicator, { backgroundColor: colors.success }]} />
          <View style={styles.rangeInfo}>
            <Text style={styles.rangeLabel}>Normal Range ✓</Text>
            <Text style={styles.rangeValue}>37.2°C – 39.2°C</Text>
          </View>
        </View>
        <View style={styles.rangeItem}>
          <View style={[styles.rangeIndicator, { backgroundColor: colors.warning }]} />
          <View style={styles.rangeInfo}>
            <Text style={styles.rangeLabel}>Mild Fever</Text>
            <Text style={styles.rangeValue}>39.2°C – 40.0°C</Text>
          </View>
        </View>
        <View style={styles.rangeItem}>
          <View style={[styles.rangeIndicator, { backgroundColor: colors.primary }]} />
          <View style={styles.rangeInfo}>
            <Text style={styles.rangeLabel}>Hyperthermia (Urgent)</Text>
            <Text style={styles.rangeValue}>Above 40.0°C</Text>
          </View>
        </View>
      </View>

      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>🌡️ About Dog Body Temperature</Text>
        <Text style={styles.infoBody}>
          Dogs have a naturally higher body temperature than humans. A reading of{' '}
          <Text style={styles.infoHighlight}>{temp.current}°C</Text> is perfectly
          normal for Bruno. Temperature can vary slightly with activity, sleep,
          and ambient conditions.
        </Text>
        <View style={styles.infoTip}>
          <Text style={styles.infoTipText}>
            💡 If temperature exceeds 40°C, contact your vet immediately.
          </Text>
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
    padding: 22,
    marginBottom: 14,
    shadowColor: colors.temperature,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  thermometerContainer: {
    alignItems: 'center',
    gap: 8,
  },
  thermometerEmoji: {
    fontSize: 32,
  },
  thermometerBar: {
    width: 16,
    height: 100,
    backgroundColor: '#F0E6DF',
    borderRadius: 8,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  thermometerFill: {
    width: '100%',
    borderRadius: 8,
  },
  heroInfo: {
    flex: 1,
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
    gap: 4,
    marginBottom: 10,
  },
  heroValue: {
    fontSize: 56,
    fontWeight: '800',
    lineHeight: 62,
  },
  heroUnit: {
    fontSize: 20,
    color: colors.textSecondary,
    fontWeight: '600',
    marginBottom: 8,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
    gap: 6,
    alignSelf: 'flex-start',
    marginBottom: 8,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  normalRange: {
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
    borderColor: colors.temperature + '30',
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
  rangeCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  rangeTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 14,
  },
  rangeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 12,
  },
  rangeIndicator: {
    width: 4,
    height: 36,
    borderRadius: 2,
  },
  rangeInfo: {},
  rangeLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  rangeValue: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '500',
    marginTop: 1,
  },
  infoCard: {
    backgroundColor: colors.temperature + '12',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.temperature + '25',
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
  },
  infoHighlight: {
    color: colors.temperature,
    fontWeight: '700',
  },
  infoTip: {
    marginTop: 12,
    padding: 10,
    backgroundColor: 'rgba(255,255,255,0.7)',
    borderRadius: 10,
  },
  infoTipText: {
    fontSize: 11,
    color: colors.textSecondary,
    lineHeight: 16,
    fontWeight: '500',
  },
});

export default TemperatureScreen;
