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

const ProgressBar = ({ value, goal, color, label, unit }) => {
  const percent = Math.min(100, Math.round((value / goal) * 100));
  return (
    <View style={styles.progressContainer}>
      <View style={styles.progressHeader}>
        <Text style={styles.progressLabel}>{label}</Text>
        <Text style={styles.progressValues}>
          <Text style={[styles.progressCurrent, { color }]}>{value.toLocaleString()}</Text>
          <Text style={styles.progressGoal}> / {goal.toLocaleString()} {unit}</Text>
        </Text>
      </View>
      <View style={styles.progressTrack}>
        <View
          style={[
            styles.progressFill,
            { width: `${percent}%`, backgroundColor: color },
          ]}
        />
      </View>
      <Text style={[styles.progressPercent, { color }]}>{percent}% of daily goal</Text>
    </View>
  );
};

const ActivityScreen = () => {
  const { todayStats, stepsHistory, caloriesHistory, weekDays } = useTrackerView();
  const steps = todayStats.steps;
  const calories = todayStats.calories;
  const activity = todayStats.activity;

  const stepsChartData = {
    labels: weekDays,
    datasets: [{ data: stepsHistory }],
  };

  const caloriesChartData = {
    labels: weekDays,
    datasets: [{ data: caloriesHistory }],
  };

  const stepsChartConfig = {
    backgroundGradientFrom: colors.cardBg,
    backgroundGradientTo: colors.cardBg,
    decimalPlaces: 0,
    color: (opacity = 1) => `rgba(78, 205, 196, ${opacity})`,
    labelColor: () => colors.textSecondary,
    barPercentage: 0.6,
    propsForBackgroundLines: {
      stroke: colors.border,
      strokeDasharray: '4',
    },
  };

  const caloriesChartConfig = {
    backgroundGradientFrom: colors.cardBg,
    backgroundGradientTo: colors.cardBg,
    decimalPlaces: 0,
    color: (opacity = 1) => `rgba(255, 230, 109, ${opacity})`,
    labelColor: () => colors.textSecondary,
    barPercentage: 0.6,
    propsForBackgroundLines: {
      stroke: colors.border,
      strokeDasharray: '4',
    },
  };

  const activityLevelColor =
    activity.level === 'High'
      ? colors.success
      : activity.level === 'Moderate'
      ? colors.warning
      : colors.textSecondary;

  return (
    <ScrollView
      style={styles.container}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.scrollContent}
    >
      <View style={styles.summaryCard}>
        <Text style={styles.sectionTitle}>Today's Summary</Text>
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryEmoji}>👟</Text>
            <Text style={[styles.summaryValue, { color: colors.steps }]}>
              {steps.current.toLocaleString()}
            </Text>
            <Text style={styles.summaryUnit}>steps</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryEmoji}>🔥</Text>
            <Text style={[styles.summaryValue, { color: colors.warning }]}>
              {calories.current}
            </Text>
            <Text style={styles.summaryUnit}>kcal</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryEmoji}>⏱️</Text>
            <Text style={[styles.summaryValue, { color: colors.primary }]}>
              {activity.duration}
            </Text>
            <Text style={styles.summaryUnit}>{activity.unit || 'min'}</Text>
          </View>
        </View>

        <View style={[styles.activityBadge, { backgroundColor: activityLevelColor + '18', borderColor: activityLevelColor + '30' }]}>
          <Text style={styles.activityBadgeEmoji}>
            {activity.level === 'High' ? '🚀' : activity.level === 'Moderate' ? '🐕' : '😴'}
          </Text>
          <Text style={[styles.activityBadgeText, { color: activityLevelColor }]}>
            {activity.level} Activity Level
          </Text>
        </View>
      </View>

      <View style={styles.progressCard}>
        <Text style={styles.sectionTitle}>Goal Progress</Text>
        <ProgressBar
          value={steps.current}
          goal={steps.goal}
          color={colors.steps}
          label="Steps"
          unit="steps"
        />
        <View style={styles.progressSeparator} />
        <ProgressBar
          value={calories.current}
          goal={calories.goal}
          color={colors.warning}
          label={calories.estimated ? 'Calories (estimate)' : 'Calories Burned'}
          unit="kcal"
        />
      </View>

      <View style={styles.chartCard}>
        <Text style={styles.sectionTitle}>Steps This Week</Text>
        <Text style={styles.chartSubtitle}>Daily step count over the past 7 days</Text>
        <BarChart
          data={stepsChartData}
          width={width - 48}
          height={180}
          chartConfig={stepsChartConfig}
          style={styles.chart}
          withInnerLines
          showValuesOnTopOfBars={false}
          fromZero
        />
        <View style={styles.chartFooter}>
          <Text style={styles.chartFooterText}>
            Best day: {Math.max(...stepsHistory).toLocaleString()} steps
          </Text>
          <Text style={styles.chartFooterText}>
            Avg: {Math.round(stepsHistory.reduce((a, b) => a + b, 0) / stepsHistory.length).toLocaleString()} steps
          </Text>
        </View>
      </View>

      <View style={styles.chartCard}>
        <Text style={styles.sectionTitle}>Calories This Week</Text>
        <Text style={styles.chartSubtitle}>Calories burned each day</Text>
        <BarChart
          data={caloriesChartData}
          width={width - 48}
          height={180}
          chartConfig={caloriesChartConfig}
          style={styles.chart}
          withInnerLines
          showValuesOnTopOfBars={false}
          fromZero
        />
        <View style={styles.chartFooter}>
          <Text style={styles.chartFooterText}>
            Best day: {Math.max(...caloriesHistory)} kcal
          </Text>
          <Text style={styles.chartFooterText}>
            Avg: {Math.round(caloriesHistory.reduce((a, b) => a + b, 0) / caloriesHistory.length)} kcal
          </Text>
        </View>
      </View>

      <View style={styles.tipsCard}>
        <Text style={styles.tipsTitle}>🐾 Activity Tips for Labradors</Text>
        <View style={styles.tipItem}>
          <Text style={styles.tipBullet}>•</Text>
          <Text style={styles.tipText}>Adult Labradors need 60–80 minutes of exercise per day</Text>
        </View>
        <View style={styles.tipItem}>
          <Text style={styles.tipBullet}>•</Text>
          <Text style={styles.tipText}>Split into two walks — morning and evening works best</Text>
        </View>
        <View style={styles.tipItem}>
          <Text style={styles.tipBullet}>•</Text>
          <Text style={styles.tipText}>6,000+ steps daily helps maintain healthy weight at 28 kg</Text>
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
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 14,
  },
  summaryCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 24,
    padding: 20,
    marginBottom: 14,
    shadowColor: colors.secondary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    marginBottom: 16,
  },
  summaryItem: {
    alignItems: 'center',
    flex: 1,
  },
  summaryEmoji: {
    fontSize: 28,
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 26,
    fontWeight: '800',
  },
  summaryUnit: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '500',
    marginTop: 1,
  },
  summaryDivider: {
    width: 1,
    height: 50,
    backgroundColor: colors.border,
  },
  activityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 10,
    gap: 8,
  },
  activityBadgeEmoji: {
    fontSize: 18,
  },
  activityBadgeText: {
    fontSize: 14,
    fontWeight: '700',
  },
  progressCard: {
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
  progressContainer: {
    marginBottom: 4,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  progressLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  progressValues: {},
  progressCurrent: {
    fontSize: 15,
    fontWeight: '700',
  },
  progressGoal: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  progressTrack: {
    height: 10,
    backgroundColor: colors.border,
    borderRadius: 5,
    overflow: 'hidden',
    marginBottom: 5,
  },
  progressFill: {
    height: '100%',
    borderRadius: 5,
  },
  progressPercent: {
    fontSize: 10,
    fontWeight: '600',
    marginBottom: 4,
  },
  progressSeparator: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 14,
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
  chartSubtitle: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '500',
    marginTop: -10,
    marginBottom: 12,
  },
  chart: {
    borderRadius: 12,
    marginLeft: -8,
  },
  chartFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingHorizontal: 4,
  },
  chartFooterText: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  tipsCard: {
    backgroundColor: colors.secondary + '12',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.secondary + '25',
  },
  tipsTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 12,
  },
  tipItem: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  tipBullet: {
    fontSize: 14,
    color: colors.secondary,
    fontWeight: '700',
    marginTop: 1,
  },
  tipText: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
    flex: 1,
    fontWeight: '400',
  },
});

export default ActivityScreen;
