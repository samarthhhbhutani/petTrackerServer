import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Switch,
} from 'react-native';
import { colors } from '../theme/colors';
import { useTrackerView } from '../src/TrackerContext';

const SettingRow = ({ icon, label, value, onPress, type, switchValue, onSwitch }) => (
  <TouchableOpacity
    style={styles.settingRow}
    onPress={type === 'toggle' ? undefined : onPress}
    activeOpacity={type === 'toggle' ? 1 : 0.7}
  >
    <View style={styles.settingLeft}>
      <Text style={styles.settingIcon}>{icon}</Text>
      <Text style={styles.settingLabel}>{label}</Text>
    </View>
    {type === 'toggle' ? (
      <Switch
        value={switchValue}
        onValueChange={onSwitch}
        trackColor={{ false: colors.border, true: colors.primary + '80' }}
        thumbColor={switchValue ? colors.primary : '#FFFFFF'}
        ios_backgroundColor={colors.border}
      />
    ) : (
      <View style={styles.settingRight}>
        {value ? <Text style={styles.settingValue}>{value}</Text> : null}
        <Text style={styles.settingChevron}>›</Text>
      </View>
    )}
  </TouchableOpacity>
);

const SectionHeader = ({ title }) => (
  <Text style={styles.sectionHeader}>{title}</Text>
);

const SettingsScreen = () => {
  const { petData } = useTrackerView();
  const [notifications, setNotifications] = useState(true);
  const [heartRateAlerts, setHeartRateAlerts] = useState(true);
  const [tempAlerts, setTempAlerts] = useState(true);
  const [activityReminders, setActivityReminders] = useState(false);
  const [nightMode, setNightMode] = useState(false);

  return (
    <ScrollView
      style={styles.container}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.scrollContent}
    >
      <View style={styles.profileCard}>
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarEmoji}>{petData.avatar}</Text>
        </View>
        <View style={styles.profileInfo}>
          <Text style={styles.profileName}>{petData.name}</Text>
          <Text style={styles.profileBreed}>{petData.breed} · {petData.age}</Text>
          <Text style={styles.profileWeight}>Weight: {petData.weight}</Text>
        </View>
        <TouchableOpacity style={styles.editButton} activeOpacity={0.8}>
          <Text style={styles.editButtonText}>Edit</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.collarCard}>
        <View style={styles.collarLeft}>
          <View style={styles.collarIconContainer}>
            <Text style={styles.collarIcon}>📡</Text>
          </View>
          <View>
            <Text style={styles.collarTitle}>PawSense Collar</Text>
            <Text style={styles.collarModel}>Model: PS-100 · Firmware 2.1.4</Text>
          </View>
        </View>
        <View style={styles.connectedBadge}>
          <View style={styles.connectedDot} />
          <Text style={styles.connectedText}>Connected</Text>
        </View>
      </View>

      <View style={styles.card}>
        <SectionHeader title="Notifications" />
        <SettingRow
          icon="🔔"
          label="Push Notifications"
          type="toggle"
          switchValue={notifications}
          onSwitch={setNotifications}
        />
        <View style={styles.divider} />
        <SettingRow
          icon="❤️"
          label="Heart Rate Alerts"
          type="toggle"
          switchValue={heartRateAlerts}
          onSwitch={setHeartRateAlerts}
        />
        <View style={styles.divider} />
        <SettingRow
          icon="🌡️"
          label="Temperature Alerts"
          type="toggle"
          switchValue={tempAlerts}
          onSwitch={setTempAlerts}
        />
        <View style={styles.divider} />
        <SettingRow
          icon="⚡"
          label="Activity Reminders"
          type="toggle"
          switchValue={activityReminders}
          onSwitch={setActivityReminders}
        />
      </View>

      <View style={styles.card}>
        <SectionHeader title="Pet Profile" />
        <SettingRow icon="🐾" label="Pet Details" value={petData.name} />
        <View style={styles.divider} />
        <SettingRow icon="🎂" label="Birthday" value="Not set" />
        <View style={styles.divider} />
        <SettingRow icon="⚖️" label="Weight" value={petData.weight} />
        <View style={styles.divider} />
        <SettingRow icon="💉" label="Vaccination Records" value="" />
        <View style={styles.divider} />
        <SettingRow icon="🏥" label="Vet Information" value="" />
      </View>

      <View style={styles.card}>
        <SectionHeader title="App Settings" />
        <SettingRow
          icon="🌙"
          label="Night Mode"
          type="toggle"
          switchValue={nightMode}
          onSwitch={setNightMode}
        />
        <View style={styles.divider} />
        <SettingRow icon="📊" label="Units (Metric/Imperial)" value="Metric" />
        <View style={styles.divider} />
        <SettingRow icon="🔄" label="Sync Frequency" value="Real-time" />
        <View style={styles.divider} />
        <SettingRow icon="💾" label="Export Health Data" value="" />
      </View>

      <View style={styles.card}>
        <SectionHeader title="Support" />
        <SettingRow icon="📖" label="User Guide" value="" />
        <View style={styles.divider} />
        <SettingRow icon="💬" label="Contact Support" value="" />
        <View style={styles.divider} />
        <SettingRow icon="⭐" label="Rate PawSense" value="" />
        <View style={styles.divider} />
        <SettingRow icon="📋" label="Privacy Policy" value="" />
      </View>

      <View style={styles.versionContainer}>
        <Text style={styles.versionText}>PawSense v1.0.0</Text>
        <Text style={styles.versionSub}>Made with ❤️ for pet lovers</Text>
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
  profileCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 24,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
    gap: 14,
  },
  avatarCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary + '20',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.primary + '30',
  },
  avatarEmoji: {
    fontSize: 32,
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  profileBreed: {
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '500',
    marginTop: 1,
  },
  profileWeight: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '400',
    marginTop: 2,
  },
  editButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  editButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  collarCard: {
    backgroundColor: colors.secondary + '15',
    borderRadius: 20,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.secondary + '30',
  },
  collarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  collarIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.secondary + '25',
    alignItems: 'center',
    justifyContent: 'center',
  },
  collarIcon: {
    fontSize: 20,
  },
  collarTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  collarModel: {
    fontSize: 10,
    color: colors.textSecondary,
    fontWeight: '500',
    marginTop: 1,
  },
  connectedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.success + '18',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 5,
  },
  connectedDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.success,
  },
  connectedText: {
    color: colors.success,
    fontSize: 11,
    fontWeight: '700',
  },
  card: {
    backgroundColor: colors.cardBg,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  sectionHeader: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    paddingTop: 10,
    paddingBottom: 4,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  settingIcon: {
    fontSize: 18,
    width: 24,
    textAlign: 'center',
  },
  settingLabel: {
    fontSize: 14,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  settingRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  settingValue: {
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '400',
  },
  settingChevron: {
    fontSize: 20,
    color: colors.textSecondary,
    fontWeight: '300',
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginLeft: 36,
  },
  versionContainer: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  versionText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  versionSub: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '400',
    marginTop: 2,
  },
});

export default SettingsScreen;
