// Floating tab bar of frosted glass (real blur of whatever scrolls underneath). Four tabs,
// each a line icon with its label; a quiet surface step slides to the active one. Starting
// a drive lives on Home (the Start monitoring button), so the bar only navigates.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, LayoutChangeEvent, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from '@react-native-community/blur';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useTheme } from '../theme/ThemeContext';
import { motion } from '../theme/type';

const BAR_H = 64;
const INSET = 6;

// one family, outline only: the active tab changes colour, never shape
const ICONS: Record<string, { icon: string; label: string }> = {
  Home: { icon: 'speedometer-outline', label: 'Home' },
  History: { icon: 'time-outline', label: 'History' },
  Profile: { icon: 'person-circle-outline', label: 'Profile' },
  Settings: { icon: 'options-outline', label: 'Settings' },
};

/** Space a screen should leave at the bottom so content can scroll clear of the bar. */
export function useTabBarSpace() {
  const insets = useSafeAreaInsets();
  return insets.bottom + 12 + BAR_H + 16;
}

export default function GlassTabBar({ state, navigation }: BottomTabBarProps) {
  const { colors, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const dark = mode === 'dark';
  const [w, setW] = useState(0);
  const slot = (w - INSET * 2) / state.routes.length;

  const x = useRef(new Animated.Value(state.index)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: state.index, duration: motion.enter, easing: motion.easing, useNativeDriver: true }).start();
  }, [state.index, x]);

  return (
    <View
      style={[styles.wrap, { bottom: insets.bottom + 12 }]}
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
    >
      {/* the glass itself, clipped to the bar */}
      <View
        style={[
          styles.glass,
          {
            borderColor: colors.hairline,
            borderTopColor: colors.glassEdge,
            boxShadow: [{ offsetX: 0, offsetY: 12, blurRadius: 28, spreadDistance: -8, color: dark ? 'rgba(0,0,0,0.55)' : 'rgba(30,41,82,0.14)' }],
          } as any,
        ]}
      >
        {Platform.OS === 'android' || Platform.OS === 'ios' ? (
          <BlurView
            style={StyleSheet.absoluteFill}
            blurType={dark ? 'dark' : 'light'}
            blurAmount={24}
            overlayColor={dark ? 'rgba(14,16,26,0.62)' : 'rgba(255,255,255,0.62)'}
            reducedTransparencyFallbackColor={colors.sheet}
          />
        ) : null}
      </View>

      {/* the active tab: one surface step with a hairline, no colour wash */}
      {slot > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicator,
            {
              width: slot,
              backgroundColor: colors.raised,
              borderColor: colors.hairline,
              transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [INSET, INSET + slot] }) }],
            },
          ]}
        />
      )}

      <View style={styles.row}>
        {state.routes.map((route, i) => {
          const focused = state.index === i;
          const set = ICONS[route.name] ?? { icon: 'ellipse-outline', label: route.name };
          const color = focused ? colors.primary : colors.muted;
          const onPress = () => {
            const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !e.defaultPrevented) navigation.navigate(route.name as never);
          };
          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={set.label}
              style={styles.slot}
            >
              <Ionicons name={set.icon as any} size={22} color={color} />
              <Text style={[styles.label, { color: focused ? colors.text : colors.muted }]}>{set.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 20, right: 20, height: BAR_H },
  glass: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 24, borderWidth: 1, overflow: 'hidden' },
  indicator: { position: 'absolute', top: INSET, height: BAR_H - INSET * 2, borderRadius: 24 - INSET, borderWidth: 1 },
  row: { flex: 1, flexDirection: 'row', paddingHorizontal: INSET },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  label: { fontSize: 11, lineHeight: 14, fontWeight: '500' },
});
