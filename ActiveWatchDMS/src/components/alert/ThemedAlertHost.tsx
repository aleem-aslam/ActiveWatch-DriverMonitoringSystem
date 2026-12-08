// Renders the themed dialog. Mounted once inside AuthLayout (login/register screens).
// To use the same dialog everywhere, also mount <ThemedAlertHost /> once near the app root,
// inside the ThemeProvider, and call showAlert(...) instead of Alert.alert(...).
import React, { useEffect, useRef } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useTheme } from '../../theme/ThemeContext';
import { motion, radius, type as t } from '../../theme/type';
import { alpha, glass, PressScale, primaryFill } from '../ui';
import { AlertButton, hideAlert, registerHost, useActiveAlert, useIsPrimaryHost } from './alertStore';


export default function ThemedAlertHost() {
  const alert = useActiveAlert();
  const hostId = useRef(Symbol('alert-host')).current;
  useEffect(() => registerHost(hostId), [hostId]);
  const primary = useIsPrimaryHost(hostId);
  const { colors } = useTheme();
  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(8)).current;

  useEffect(() => {
    if (!alert) return;
    fade.setValue(0);
    rise.setValue(8);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 200, easing: motion.easing, useNativeDriver: true }),
      Animated.timing(rise, { toValue: 0, duration: 200, easing: motion.easing, useNativeDriver: true }),
    ]).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alert?.id]);

  if (!alert || !primary) return null;

  const type = alert.type ?? 'info';
  // The icon carries the meaning; buttons stay in the neutral palette.
  const tone = type === 'error' ? colors.danger : type === 'success' ? colors.success : type === 'warning' ? colors.warning : colors.text2;
  const icon = type === 'error' ? 'alert-circle-outline' : type === 'success' ? 'checkmark-circle-outline' : type === 'warning' ? 'warning-outline' : 'information-circle-outline';
  const buttons: AlertButton[] = alert.buttons?.length ? alert.buttons : [{ text: 'OK' }];

  const press = (b: AlertButton) => {
    hideAlert();
    b.onPress?.();
  };

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={hideAlert}>
      <Animated.View style={[styles.backdrop, { opacity: fade }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={hideAlert} />
        <Animated.View
          style={[
            styles.card,
            { backgroundColor: colors.sheet, borderColor: colors.hairline, borderTopColor: colors.glassEdge, boxShadow: [{ offsetX: 0, offsetY: 24, blurRadius: 48, spreadDistance: -8, color: 'rgba(0,0,0,0.5)' }], transform: [{ translateY: rise }] } as any,
          ]}
        >
          <View style={[styles.iconRing, { backgroundColor: alpha(tone, 0.14), borderColor: alpha(tone, 0.4), boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: 20, spreadDistance: -4, color: alpha(tone, 0.5) }] } as any]}>
            <Ionicons name={icon as any} size={24} color={tone} />
          </View>

          <Text style={[t.heading, styles.title, { color: colors.text }]}>{alert.title}</Text>
          {alert.message ? <Text style={[t.body, styles.message, { color: colors.text2 }]}>{alert.message}</Text> : null}

          <View style={[styles.buttons, buttons.length > 1 && { flexDirection: 'row' }]}>
            {buttons.map((b, i) => {
              const cancel = b.style === 'cancel';
              const destructive = b.style === 'destructive';
              const fg = cancel ? colors.text : '#FFFFFF';
              const fill = cancel
                ? glass(colors, 24)
                : destructive
                ? ({ backgroundColor: colors.danger, boxShadow: [{ offsetX: 0, offsetY: 8, blurRadius: 24, spreadDistance: -6, color: alpha(colors.danger, 0.6) }] } as any)
                : primaryFill(colors);
              return (
                <View key={i} style={buttons.length > 1 ? { flex: 1, marginLeft: i === 0 ? 0 : 8 } : undefined}>
                  <PressScale onPress={() => press(b)} style={[styles.btn, fill]}>
                    <Text style={[t.button, { color: fg }]}>{b.text}</Text>
                  </PressScale>
                </View>
              );
            })}
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(3,4,8,0.7)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 380, borderRadius: radius.panel, borderWidth: 1, padding: 24, alignItems: 'flex-start' },
  iconRing: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { marginTop: 16 },
  message: { marginTop: 4 },
  buttons: { alignSelf: 'stretch', marginTop: 24 },
  btn: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
});
