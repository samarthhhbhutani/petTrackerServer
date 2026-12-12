import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '../theme/colors';
import { useTracker } from '../src/TrackerContext';
import { ago } from '../src/adapt';

const PetHeader = () => {
  const { view, summary, mode } = useTracker();
  const petData = view.petData;
  const demo = mode === 'demo';
  const online = demo || Boolean(summary?.online);
  const battery = demo ? 92 : summary?.battery;
  return (
    <LinearGradient
      colors={['#FF6B6B', '#FF8E8E', '#FFB3B3']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.container}
    >
      <View style={styles.topRow}>
        <View>
          <Text style={styles.greeting}>{demo ? 'Demo mode' : 'Bloop collar'}</Text>
          <Text style={styles.subGreeting}>{demo ? `${petData.name} (demo)` : online ? `${petData.name} is online 🐾` : `${petData.name} is offline`}</Text>
        </View>
        <View style={styles.syncBadge}>
          <View style={styles.syncDot} />
          <Text style={styles.syncText}>{demo ? 'Demo' : online ? 'Live' : 'Offline'}</Text>
        </View>
      </View>

      <View style={styles.petRow}>
        <View style={styles.avatarContainer}>
          <Text style={styles.avatar}>{petData.avatar}</Text>
        </View>

        <View style={styles.petInfo}>
          <Text style={styles.petName}>{petData.name}</Text>
          <Text style={styles.petBreed}>{petData.breed}</Text>
          <View style={styles.metaRow}>
            <View style={styles.metaPill}>
              <Text style={styles.metaText}>⚖️ {petData.weight}</Text>
            </View>
          </View>
        </View>

        <View style={styles.healthScore}>
          <Text style={styles.healthScoreNumber}>{battery != null ? `${battery}%` : '–'}</Text>
          <Text style={styles.healthScoreLabel}>Battery</Text>
        </View>
      </View>

      <Text style={styles.lastSynced}>{demo ? 'Demo data' : `Last heard from the collar: ${ago(summary?.lastSeen)}`}</Text>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 20,
    paddingTop: 14,
    paddingBottom: 22,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  greeting: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.85)',
    fontWeight: '500',
  },
  subGreeting: {
    fontSize: 15,
    color: '#FFFFFF',
    fontWeight: '700',
    marginTop: 2,
  },
  syncBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 5,
  },
  syncDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#00FF9F',
  },
  syncText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  petRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarContainer: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  avatar: {
    fontSize: 38,
  },
  petInfo: {
    flex: 1,
  },
  petName: {
    fontSize: 26,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  petBreed: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.8)',
    fontWeight: '500',
    marginBottom: 8,
  },
  metaRow: {
    flexDirection: 'row',
    gap: 8,
  },
  metaPill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  metaText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  healthScore: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 16,
    padding: 10,
    minWidth: 60,
  },
  healthScoreNumber: {
    fontSize: 26,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  healthScoreLabel: {
    fontSize: 9,
    color: 'rgba(255,255,255,0.8)',
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 12,
  },
  lastSynced: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.6)',
    marginTop: 12,
    fontWeight: '500',
  },
});

export default PetHeader;
