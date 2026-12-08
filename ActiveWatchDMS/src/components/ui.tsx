// The ActiveWatch component kit.
//   Backdrop      near-black (or cool paper) with a soft blue glow and a faint dot grid
//   Glass         a glass card: vertical sheen, bright top rim, soft drop shadow,
//                 optionally lit from below by a status colour (tint)
//   Instrument    the always-dark panel lit from inside in blue, for the main reading
//   Pressable     PressScale: settles back without bouncing
//   Button        pills: primary (glowing blue), secondary (glass), danger
//   IconButton    round glass button
//   Segmented     options with a sliding blue thumb
//   Toggle        animated switch
//   FadeIn        one short fade-and-rise entrance, staggered by index
//   Telltale      the status dot
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  LayoutChangeEvent,
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useTheme } from '../theme/ThemeContext';
import { motion, radius, type } from '../theme/type';

// ---------- gradient helpers ----------
type Stop = [string, string?];
export const lin = (direction: string, ...stops: Stop[]) => ({
  type: 'linear-gradient' as const,
  direction,
  colorStops: stops.map(([color, at]) => ({ color, positions: at ? [at] : undefined })),
});
export const rad = (x: string, y: string, w: string, h: string, ...stops: Stop[]) => ({
  type: 'radial-gradient' as const,
  shape: 'ellipse' as const,
  size: { x: w, y: h },
  position: { top: y, left: x },
  colorStops: stops.map(([color, at]) => ({ color, positions: at ? [at] : undefined })),
});
/** '#4A74FF' + alpha 0..1 -> rgba() */
export const alpha = (hex: string, a: number) => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

// ---------- backdrop ----------
export function Backdrop({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  return (
    <View style={[{ flex: 1, backgroundColor: colors.background }, style]}>
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundImage: [
              rad('0%', '0%', '90%', '45%', [alpha('#4A74FF', dark ? 0.26 : 0.18)], ['transparent', '100%']),
              rad('100%', '70%', '70%', '35%', [dark ? 'rgba(255,174,69,0.07)' : 'rgba(255,174,69,0.10)'], ['transparent', '100%']),
              rad('50%', '110%', '90%', '35%', [alpha('#4A74FF', dark ? 0.12 : 0.08)], ['transparent', '100%']),
            ],
          } as any,
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            experimental_backgroundImage: [
              { type: 'radial-gradient', shape: 'circle', size: 'closest-side', position: { top: '50%', left: '50%' },
                colorStops: [{ color: colors.dot, positions: ['0%'] }, { color: colors.dot, positions: ['9%'] }, { color: 'transparent', positions: ['14%'] }] },
            ],
            experimental_backgroundSize: [{ x: 18, y: 18 }],
            experimental_backgroundRepeat: 'repeat',
          } as any,
        ]}
      />
      {children}
    </View>
  );
}

// ---------- glass ----------
/** Style for a glass surface. tint lights the card from below in a status colour. */
export function glass(colors: any, r: number = radius.card, tint?: string): ViewStyle {
  const layers: any[] = [lin('180deg', [colors.glassTop], [colors.glassBottom, '100%'])];
  if (tint) layers.unshift(rad('50%', '115%', '95%', '75%', [alpha(tint, 0.42)], ['transparent', '100%']));
  return {
    backgroundColor: colors.card,
    backgroundImage: layers,
    borderRadius: r,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderTopColor: colors.glassEdge,
    boxShadow: [{ offsetX: 0, offsetY: 14, blurRadius: 32, spreadDistance: -8, color: colors.shadow }],
  } as any;
}

export function Glass({ children, style, radius: r, tint }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; radius?: number; tint?: string }) {
  const { colors } = useTheme();
  return <View style={[glass(colors, r, tint), style]}>{children}</View>;
}

/** The dark panel lit from inside, used for the main reading on a screen. */
export function Instrument({ children, style, glowColor }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; glowColor?: string }) {
  const { colors } = useTheme();
  const g = glowColor ?? colors.primary;
  return (
    <View
      style={[
        {
          backgroundColor: colors.instrument,
          borderRadius: radius.panel,
          borderWidth: 1,
          borderColor: alpha(g, 0.35),
          borderTopColor: alpha('#FFFFFF', 0.22),
          backgroundImage: [
            rad('50%', '-10%', '110%', '70%', [alpha(g, 0.55)], [alpha(g, 0.12), '55%'], ['transparent', '100%']),
            rad('0%', '100%', '60%', '50%', [alpha(g, 0.28)], ['transparent', '100%']),
            rad('100%', '100%', '60%', '50%', [alpha(g, 0.28)], ['transparent', '100%']),
          ],
          boxShadow: [
            { offsetX: 0, offsetY: 0, blurRadius: 24, spreadDistance: 0, color: alpha(g, 0.25), inset: true },
            { offsetX: 0, offsetY: 18, blurRadius: 40, spreadDistance: -10, color: alpha(g, 0.35) },
          ],
        } as any,
        style,
      ]}
    >
      {children}
    </View>
  );
}

// ---------- press ----------
// layout keys belong on the outer Pressable so flex / margins work for the caller
const OUTER = ['flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical', 'position', 'top', 'left', 'right', 'bottom', 'zIndex'];

export function PressScale({ children, style, scaleTo = 0.96, ...rest }: PressableProps & { style?: StyleProp<ViewStyle>; scaleTo?: number; children: React.ReactNode }) {
  const s = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(s, { toValue: v, ...motion.spring, useNativeDriver: true }).start();
  const flat: any = StyleSheet.flatten(style) ?? {};
  const outer: any = {};
  const inner: any = {};
  Object.keys(flat).forEach((k) => ((OUTER.includes(k) ? outer : inner)[k] = flat[k]));
  if (outer.flex || outer.flexGrow) inner.flexGrow = 1;
  return (
    <Pressable {...rest} style={outer} onPressIn={(e) => { to(scaleTo); rest.onPressIn?.(e); }} onPressOut={(e) => { to(1); rest.onPressOut?.(e); }}>
      <Animated.View style={[inner, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

// ---------- buttons ----------
type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  icon?: string;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function primaryFill(colors: any): ViewStyle {
  return {
    backgroundColor: colors.primary,
    backgroundImage: [lin('180deg', [colors.primaryHi], [colors.primary, '100%'])],
    borderWidth: 1,
    borderColor: alpha('#FFFFFF', 0.18),
    boxShadow: [
      { offsetX: 0, offsetY: 1, blurRadius: 0, spreadDistance: 0, color: alpha('#FFFFFF', 0.35), inset: true },
      { offsetX: 0, offsetY: 10, blurRadius: 28, spreadDistance: -6, color: alpha(colors.primary, 0.6) },
    ],
  } as any;
}

export function Button({ title, onPress, variant = 'primary', icon, loading, disabled, style }: ButtonProps) {
  const { colors } = useTheme();
  const primary = variant === 'primary';
  const fg = primary ? colors.onPrimary : variant === 'danger' ? colors.danger : colors.text;
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={[styles.btn, primary ? primaryFill(colors) : glass(colors, 26), { opacity: disabled ? 0.5 : 1 }, style]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.btnRow}>
          {icon ? <Ionicons name={icon as any} size={18} color={fg} style={{ marginRight: 8 }} /> : null}
          <Text style={[type.button, { color: fg }]}>{title}</Text>
        </View>
      )}
    </PressScale>
  );
}

export function IconButton({ icon, onPress, label, size = 48, active, onDark, style }: { icon: string; onPress: () => void; label: string; size?: number; active?: boolean; onDark?: boolean; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const darkGlass = {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderTopColor: 'rgba(255,255,255,0.28)',
  };
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      scaleTo={0.92}
      style={[active ? primaryFill(colors) : onDark ? darkGlass : glass(colors, size / 2), { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }, style]}
    >
      <Ionicons name={icon as any} size={Math.round(size * 0.44)} color={active ? colors.onPrimary : onDark ? colors.instrumentText : colors.text} />
    </PressScale>
  );
}

// ---------- sections ----------
export function Section({ title, children, style, tint }: { title?: string; children: React.ReactNode; style?: StyleProp<ViewStyle>; tint?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[glass(colors, radius.card, tint), styles.section, style]}>
      {title ? <Text style={[type.heading, { color: colors.text, marginBottom: 4 }]}>{title}</Text> : null}
      {children}
    </View>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <Text style={[type.heading, { color: colors.text }]}>{title}</Text>
      {action ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={[type.caption, { color: colors.text2 }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// ---------- segmented ----------
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  style,
  onDark,
}: {
  options: { key: T; label: string; icon?: string; disabled?: boolean }[];
  value: T;
  onChange: (k: T) => void;
  style?: StyleProp<ViewStyle>;
  /** sits on the dark instrument panel, whatever the theme */
  onDark?: boolean;
}) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const idx = Math.max(0, options.findIndex((o) => o.key === value));
  const x = useRef(new Animated.Value(idx)).current;
  useEffect(() => {
    Animated.spring(x, { toValue: idx, ...motion.spring, useNativeDriver: true }).start();
  }, [idx, x]);
  const seg = w > 0 ? (w - 10) / options.length : 0; // minus border (2) and padding (8)
  const idle = onDark ? colors.instrumentText2 : colors.text2;
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      style={[
        styles.segment,
        onDark
          ? { backgroundColor: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.10)' }
          : { backgroundColor: colors.raised, borderColor: colors.hairline },
        style,
      ]}
    >
      {seg > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            primaryFill(colors),
            { width: seg, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, seg] }) }] },
          ]}
        />
      )}
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            disabled={o.disabled}
            onPress={() => onChange(o.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: on, disabled: o.disabled }}
            style={[styles.segBtn, o.disabled && { opacity: 0.35 }]}
          >
            {o.icon ? <Ionicons name={o.icon as any} size={16} color={on ? colors.onPrimary : idle} style={{ marginRight: 6 }} /> : null}
            <Text style={[type.caption, { color: on ? colors.onPrimary : idle, fontWeight: '500' }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- toggle ----------
export function Toggle({ value, onChange, disabled }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { colors } = useTheme();
  const p = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(p, { toValue: value ? 1 : 0, ...motion.spring, useNativeDriver: true }).start();
  }, [value, p]);
  return (
    <Pressable
      onPress={() => onChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      hitSlop={6}
      style={[styles.track, { backgroundColor: colors.raised, borderColor: colors.hairline, opacity: disabled ? 0.45 : 1 }]}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, primaryFill(colors), { borderRadius: 16, opacity: p }]} />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.knob,
          { transform: [{ translateX: p.interpolate({ inputRange: [0, 1], outputRange: [3, 23] }) }] },
        ]}
      />
    </Pressable>
  );
}

// ---------- motion ----------
export function FadeIn({ index = 0, children, style }: { index?: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: motion.enter, delay: index * motion.stagger, easing: motion.easing, useNativeDriver: true }).start();
  }, [v, index]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Status dot; lit in amber by default. */
export function Telltale({ lit, color, size = 8 }: { lit: boolean; color?: string; size?: number }) {
  const { colors } = useTheme();
  const c = lit ? color ?? colors.warning : colors.border;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: c,
        boxShadow: lit ? [{ offsetX: 0, offsetY: 0, blurRadius: 8, spreadDistance: 0, color: c }] : undefined,
      } as any}
    />
  );
}

const styles = StyleSheet.create({
  btn: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  btnRow: { flexDirection: 'row', alignItems: 'center' },
  section: { padding: 20, marginTop: 16 },
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 28, marginBottom: 12 },
  segment: { flexDirection: 'row', borderRadius: 22, borderWidth: 1, padding: 4, height: 44 },
  thumb: { position: 'absolute', top: 3, left: 4, bottom: 3, borderRadius: 18 },
  segBtn: { flex: 1, flexDirection: 'row', borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  track: { width: 52, height: 32, borderRadius: 16, borderWidth: 1, justifyContent: 'center', overflow: 'hidden' },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF', boxShadow: '0 2px 6px rgba(0,0,0,0.3)' } as any,
});
