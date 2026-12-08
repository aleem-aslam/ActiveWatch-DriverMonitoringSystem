// src/camera/LoadingSpinner.tsx
// A thin spinning ring shown while a model loads.
import React, { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import { HUD } from './hud';

export default function LoadingSpinner({ size = 40, color = HUD.text }: { size?: number; color?: string }) {
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const a = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [spin]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <Animated.View
      accessibilityLabel="Loading"
      style={{
        width: size, height: size, borderRadius: size / 2, borderWidth: 2,
        borderColor: HUD.hairline, borderTopColor: color, transform: [{ rotate }],
      }}
    />
  );
}
