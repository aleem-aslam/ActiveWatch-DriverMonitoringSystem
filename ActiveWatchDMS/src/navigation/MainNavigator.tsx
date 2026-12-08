// navigation/MainNavigator.tsx
import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import HomeScreen from '../screens/home/HomeScreen';
import HistoryScreen from '../screens/history/HistoryScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';
import SettingsScreen from '../screens/settings/SettingsScreen';
// import CameraScreen from '../camera/DriverCameraScreen';
import CameraScreen from '../camera/CameraScreen';
import CalibrationScreen from '../camera/CalibrationScreen';
import FirstRunGuide from '../screens/setup/FirstRunGuide';
import { useTheme } from '../theme/ThemeContext';
import GlassTabBar from './GlassTabBar';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function Tabs() {
  const { colors } = useTheme();
  return (
    <Tab.Navigator
      tabBar={(props) => <GlassTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background }, animation: 'fade' }}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="History" component={HistoryScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

export default function MainNavigator() {
  return (
    <>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade_from_bottom' }}>
        <Stack.Screen name="Tabs" component={Tabs} />
        <Stack.Screen name="Camera" component={CameraScreen} />
        <Stack.Screen name="Calibration" component={CalibrationScreen} />
      </Stack.Navigator>
      <FirstRunGuide />
    </>
  );
}
