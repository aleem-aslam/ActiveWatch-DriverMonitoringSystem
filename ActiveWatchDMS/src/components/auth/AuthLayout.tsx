// Shared look of the Login / Register / Forgot-password screens: the eagle mark and a
// short title at the top, the form below, on one calm surface.
import React from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useTheme } from '../../theme/ThemeContext';
import { type } from '../../theme/type';
import ThemedAlertHost from '../alert/ThemedAlertHost';
import { Backdrop, FadeIn, glass } from '../ui';

const LOGO = require('../../assets/logos/dms-logo.png');

type Props = {
  title: string;
  subtitle: string;
  icon?: string; // kept for callers; the eagle mark is used on every auth screen
  compact?: boolean;
  children: React.ReactNode;
};

export default function AuthLayout({ title, subtitle, compact, children }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Backdrop>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: insets.top + (compact ? 32 : 48), paddingBottom: insets.bottom + 24 }}
        bounces={false}
      >
        <FadeIn index={0}>
          <Image source={LOGO} style={[styles.logo, { borderColor: colors.glassEdge }, compact && { width: 56, height: 56, borderRadius: 28 }]} />
          <Text style={[type.display, { color: colors.text, marginTop: 24 }]}>{title}</Text>
          <Text style={[type.body, { color: colors.text2, marginTop: 4, marginBottom: 24 }]}>{subtitle}</Text>
        </FadeIn>
        <FadeIn index={1}>
          <View style={[glass(colors, 32), styles.form]}>{children}</View>
        </FadeIn>
      </ScrollView>
      <ThemedAlertHost />
    </KeyboardAvoidingView>
    </Backdrop>
  );
}

export function FeatureRow({ colors }: { colors: any }) {
  const items = [
    { icon: 'eye-outline', label: 'Drowsiness alerts' },
    { icon: 'car-outline', label: 'Collision warnings' },
    { icon: 'time-outline', label: 'Trip history' },
  ];
  return (
    <View style={[styles.features, { borderTopColor: colors.hairline }]}>
      {items.map((i) => (
        <View key={i.label} style={styles.feature}>
          <View style={[glass(colors, 22), styles.featureIcon]}>
            <Ionicons name={i.icon as any} size={18} color={colors.primary} />
          </View>
          <Text style={[type.caption, { color: colors.text2, marginTop: 8, textAlign: 'center' }]}>{i.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  logo: { width: 72, height: 72, borderRadius: 36, borderWidth: 1 },
  form: { padding: 20 },
  features: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 32, paddingTop: 24, borderTopWidth: StyleSheet.hairlineWidth },
  feature: { alignItems: 'center', flex: 1 },
  featureIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
