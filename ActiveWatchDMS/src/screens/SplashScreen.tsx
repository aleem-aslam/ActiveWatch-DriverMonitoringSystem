// Splash: the eagle mark rises in with one blue halo sweeping out from it, then the name.
// A row of LED dots runs while the app loads. RootNavigator switches away from this
// automatically once AuthContext.loading becomes false.
import React, { useEffect, useRef } from 'react';
import { Animated, Image, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { motion, type } from '../theme/type';
import { alpha, Backdrop } from '../components/ui';

const LOGO = require('../assets/logos/dms-logo.png');
const DOTS = 7;

export default function SplashScreen() {
  const { colors } = useTheme();
  const logo = useRef(new Animated.Value(0)).current;
  const halo = useRef(new Animated.Value(0)).current;
  const text = useRef(new Animated.Value(0)).current;
  const run = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.spring(logo, { toValue: 1, ...motion.spring, useNativeDriver: true }),
        Animated.timing(halo, { toValue: 1, duration: 1100, easing: motion.easing, useNativeDriver: true }),
      ]),
    ]).start();
    Animated.timing(text, { toValue: 1, duration: motion.enter, delay: 260, easing: motion.easing, useNativeDriver: true }).start();
    // loading indicator: a lit dot travels along the row
    const loop = Animated.loop(Animated.timing(run, { toValue: DOTS, duration: 1100, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [logo, halo, text, run]);

  return (
    <Backdrop style={styles.container}>
      <View style={styles.center}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.halo,
            {
              borderColor: alpha(colors.primary, 0.8),
              opacity: halo.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.9, 0] }),
              transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [0.8, 2.2] }) }],
            },
          ]}
        />
        <Animated.View
          style={{
            opacity: logo,
            transform: [{ scale: logo.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }],
            boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: 40, spreadDistance: 0, color: alpha(colors.primary, 0.55) }],
            borderRadius: 52,
          } as any}
        >
          <Image source={LOGO} style={[styles.logo, { borderColor: colors.glassEdge }]} />
        </Animated.View>

        <Animated.View style={{ alignItems: 'center', opacity: text, transform: [{ translateY: text.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
          <Animated.Text style={[styles.name, { color: colors.text }]}>ActiveWatch</Animated.Text>
          <Animated.Text style={[type.caption, { color: colors.text2, marginTop: 4 }]}>Driver monitoring</Animated.Text>
        </Animated.View>

        <View style={styles.dots}>
          {Array.from({ length: DOTS }).map((_, i) => (
            <Animated.View
              key={i}
              style={[
                styles.dot,
                {
                  backgroundColor: colors.primaryHi,
                  opacity: run.interpolate({
                    inputRange: [i - 1, i, i + 1, i + 2],
                    outputRange: [0.15, 1, 0.35, 0.15],
                    extrapolate: 'clamp',
                  }),
                },
              ]}
            />
          ))}
        </View>
      </View>
    </Backdrop>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  center: { alignItems: 'center' },
  halo: { position: 'absolute', top: 0, width: 104, height: 104, borderRadius: 52, borderWidth: 2 },
  logo: { width: 104, height: 104, borderRadius: 52, borderWidth: 1 },
  name: { fontSize: 28, lineHeight: 34, fontWeight: '500', marginTop: 24 },
  dots: { flexDirection: 'row', marginTop: 40, gap: 8 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
