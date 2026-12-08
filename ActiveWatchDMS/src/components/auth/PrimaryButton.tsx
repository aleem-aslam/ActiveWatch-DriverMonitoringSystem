// src/components/auth/PrimaryButton.tsx
// Pill button for the auth screens: glowing blue (filled) or glass (outline), with an
// optional image on the left (the Google logo).
import React from 'react';
import { ActivityIndicator, Image, ImageSourcePropType, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeContext';
import { type } from '../../theme/type';
import { glass, PressScale, primaryFill } from '../ui';

type Props = {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  outline?: boolean;
  image?: ImageSourcePropType;
};

export default function PrimaryButton({ title, onPress, loading, disabled, outline, image }: Props) {
  const { colors } = useTheme();
  const fg = outline ? colors.text : colors.onPrimary;
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={[styles.btn, outline ? glass(colors, 26) : primaryFill(colors), { opacity: disabled && !loading ? 0.5 : 1 }]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {image ? <Image source={image} style={styles.img} /> : null}
          <Text style={[type.button, { color: fg, fontSize: 16 }]}>{title}</Text>
        </View>
      )}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  btn: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  img: { width: 20, height: 20, marginRight: 12 },
});
