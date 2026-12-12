import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { Platform } from 'react-native';

import { colors } from './theme/colors';

import HomeScreen from './screens/HomeScreen';
import ActivityScreen from './screens/ActivityScreen';
import SleepScreen from './screens/SleepScreen';
import SettingsScreen from './screens/SettingsScreen';
import HeartRateScreen from './screens/HeartRateScreen';
import TemperatureScreen from './screens/TemperatureScreen';
import RespiratoryScreen from './screens/RespiratoryScreen';
import ScratchScreen from './screens/ScratchScreen';
import BarkScreen from './screens/BarkScreen';
import WaterIntakeScreen from './screens/WaterIntakeScreen';
import WellnessScreen from './screens/WellnessScreen';
import MapScreen from './screens/MapScreen';
import { TrackerProvider } from './src/TrackerContext';

const Tab = createBottomTabNavigator();
const HomeStack = createNativeStackNavigator();

const headerStyle = {
  headerStyle: { backgroundColor: colors.cardBg },
  headerTintColor: colors.textPrimary,
  headerTitleStyle: { fontWeight: '700', fontSize: 17 },
  headerBackVisible: true,
};

const HomeStackNavigator = () => (
  <HomeStack.Navigator screenOptions={headerStyle}>
    <HomeStack.Screen name="HomeMain" component={HomeScreen} options={{ headerShown: false }} />
    <HomeStack.Screen name="HeartRate" component={HeartRateScreen} options={{ title: 'Heart Rate', headerTintColor: colors.heartRate }} />
    <HomeStack.Screen name="Temperature" component={TemperatureScreen} options={{ title: 'Temperature', headerTintColor: colors.temperature }} />
    <HomeStack.Screen name="Respiratory" component={RespiratoryScreen} options={{ title: 'Respiratory Rate', headerTintColor: colors.respiratory }} />
    <HomeStack.Screen name="Scratch" component={ScratchScreen} options={{ title: 'Scratch & Itch', headerTintColor: colors.scratch }} />
    <HomeStack.Screen name="Bark" component={BarkScreen} options={{ title: 'Bark Monitoring', headerTintColor: colors.bark }} />
    <HomeStack.Screen name="WaterIntake" component={WaterIntakeScreen} options={{ title: 'Water Intake', headerTintColor: colors.water }} />
    <HomeStack.Screen name="Wellness" component={WellnessScreen} options={{ title: 'Wellness Score', headerTintColor: colors.wellness }} />
  </HomeStack.Navigator>
);

const tabBarIcon = (routeName, focused, color, size) => {
  const icons = {
    Home: focused ? 'home' : 'home-outline',
    Map: focused ? 'map' : 'map-outline',
    Activity: focused ? 'footsteps' : 'footsteps-outline',
    Sleep: focused ? 'moon' : 'moon-outline',
    Profile: focused ? 'heart' : 'heart-outline',
  };
  return <Ionicons name={icons[routeName] || 'home-outline'} size={size} color={color} />;
};

export default function App() {
  return (
    <TrackerProvider>
    <NavigationContainer>
      <StatusBar style="auto" />
      <Tab.Navigator
        screenOptions={({ route }) => ({
          tabBarIcon: ({ focused, color, size }) => tabBarIcon(route.name, focused, color, size),
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textSecondary,
          tabBarStyle: {
            backgroundColor: colors.cardBg,
            borderTopWidth: 0,
            elevation: 20,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: -4 },
            shadowOpacity: 0.08,
            shadowRadius: 12,
            height: Platform.OS === 'ios' ? 84 : 64,
            paddingBottom: Platform.OS === 'ios' ? 24 : 8,
            paddingTop: 8,
          },
          tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
          headerStyle: { backgroundColor: colors.background },
          headerTitleStyle: { fontWeight: '700', fontSize: 17, color: colors.textPrimary },
        })}
      >
        <Tab.Screen name="Home" component={HomeStackNavigator} options={{ headerShown: false }} />
        <Tab.Screen name="Map" component={MapScreen} options={{ title: 'Map', headerTitle: 'Live map' }} />
        <Tab.Screen name="Activity" component={ActivityScreen} options={{ title: 'Activity', headerTitle: 'Activity' }} />
        <Tab.Screen name="Sleep" component={SleepScreen} options={{ title: 'Rest', headerTitle: 'Rest' }} />
        <Tab.Screen name="Profile" component={SettingsScreen} options={{ title: 'Profile', headerTitle: 'Settings & Profile' }} />
      </Tab.Navigator>
    </NavigationContainer>
    </TrackerProvider>
  );
}
