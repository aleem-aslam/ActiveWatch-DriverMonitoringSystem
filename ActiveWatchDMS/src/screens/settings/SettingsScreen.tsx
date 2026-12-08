import React, { useContext } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import Slider from '@react-native-community/slider';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../../theme/ThemeContext';
import { type } from '../../theme/type';
import { AuthContext } from '../../context/AuthContext';
import { useSettings, type MonitoringMode } from '../../hooks/useSettings';
import { useMultiCamSupport } from '../../hooks/useMultiCamSupport';
import { openSetupGuide } from '../setup/firstRunStore';
import { alpha, Backdrop, Button, FadeIn, glass, PressScale, primaryFill, Section, Segmented, Toggle } from '../../components/ui';
import { useTabBarSpace } from '../../navigation/GlassTabBar';
import type { ThemePref } from '../../theme/ThemeContext';

const MODES: { key: MonitoringMode; title: string; sub: string }[] = [
  { key: 'driver', title: 'Driver monitoring', sub: 'Front camera. Detects drowsiness' },
  { key: 'road', title: 'Road monitoring', sub: 'Rear camera. Detects vehicles ahead and warns of a collision' },
  { key: 'both', title: 'Both together', sub: 'Front and rear cameras at the same time' },
];

export default function SettingsScreen({ navigation }: any) {
  const { colors, pref, setPref } = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();

  const { loading, guest } = useContext(AuthContext) as any;
  // settings: shared with the camera, so every change applies immediately.
  // update(): apply now + save to Firebase when signed in. preview(): apply now, no save (slider drag).
  const { settings, update, preview, reset, saving, loggedIn } = useSettings();

  const { checked: multiChecked, supported: multiSupported } = useMultiCamSupport();
  // A saved "both" from another phone shows as "driver" here, matching what the camera will run.
  const activeMode: MonitoringMode =
    settings.monitoringMode === 'both' && multiChecked && !multiSupported ? 'driver' : settings.monitoringMode;

  if (loading) {
    return (
      <Backdrop style={styles.loadingContainer}>
        <ActivityIndicator color={colors.text2} />
      </Backdrop>
    );
  }

  const toggle = ({ value, onChange, disabled }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) => (
    <Toggle value={value} onChange={onChange} disabled={disabled} />
  );

  const row = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <View style={styles.row}>
      <Text style={[type.body, styles.rowLabel, { color: colors.text }]}>{label}</Text>
      {children}
    </View>
  );

  const help = ({ children }: { children: React.ReactNode }) => (
    <Text style={[type.caption, styles.help, { color: colors.text2 }]}>{children}</Text>
  );

  const sliderRow = (p: {
    label: string;
    value: number;
    shown: string;
    help: string;
    min: number;
    max: number;
    step: number;
    k: 'collisionTtcSeconds' | 'drowsinessTimeSeconds' | 'drowsinessSensitivity' | 'alertDurationSeconds' | 'followingGapSeconds';
  }) => (
    <View style={styles.sliderBlock}>
      <View style={styles.sliderHead}>
        <Text style={[type.body, { color: colors.text, flexShrink: 1 }]}>{p.label}</Text>
        <Text style={[type.meta, { color: colors.text, fontSize: 14 }]}>{p.shown}</Text>
      </View>
      {help({ children: p.help })}
      <Slider
        style={styles.slider}
        minimumValue={p.min}
        maximumValue={p.max}
        step={p.step}
        value={p.value}
        minimumTrackTintColor={colors.primary}
        maximumTrackTintColor={colors.border}
        thumbTintColor={colors.primary}
        onValueChange={(v) => preview({ [p.k]: v } as any)}
        onSlidingComplete={(v) => update({ [p.k]: v } as any)}
      />
    </View>
  );

  return (
    <Backdrop>
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: insets.top + 16, paddingBottom: tabSpace }}
    >
      <Text style={[type.display, { color: colors.text }]}>Settings</Text>

      {!loggedIn && (
        <View style={[glass(colors, 20), styles.notice, ]}>
          <Text style={[type.caption, { color: colors.text2 }]}>
            {guest
              ? 'Guest mode: changes apply right away but are only kept for this session. Sign in to save them to your account.'
              : 'Sign in to save these settings to your account.'}
          </Text>
        </View>
      )}

      <FadeIn index={1}>
      <Section title="Monitoring">
        {help({ children: (<>What the camera screen runs when you press Start.</>) })}

        {MODES.map((m) => {
          const disabled = m.key === 'both' && (!multiChecked || !multiSupported);
          const selected = activeMode === m.key;
          return (
            <PressScale
              key={m.key}
              disabled={disabled}
              onPress={() => update({ monitoringMode: m.key })}
              scaleTo={0.98}
              style={[
                styles.modeRow,
                selected
                  ? ({ backgroundColor: alpha(colors.primary, 0.12), borderColor: alpha(colors.primary, 0.6), boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: 18, spreadDistance: -4, color: alpha(colors.primary, 0.45) }] } as any)
                  : { backgroundColor: colors.raised, borderColor: colors.hairline },
                { opacity: disabled ? 0.45 : 1 },
              ]}
            >
              <View style={[styles.radio, selected ? primaryFill(colors) : { borderColor: colors.border }]}>
                {selected && <View style={styles.radioDot} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[type.label, { color: colors.text }]}>{m.title}</Text>
                <Text style={[type.caption, { color: colors.text2, marginTop: 2 }]}>
                  {disabled
                    ? multiChecked
                      ? 'This phone cannot run both cameras at the same time'
                      : 'Checking whether this phone supports it…'
                    : m.sub}
                </Text>
              </View>
            </PressScale>
          );
        })}

        {activeMode !== 'driver' && (
          sliderRow({ label: "Collision warning", value: settings.collisionTtcSeconds, shown: `${settings.collisionTtcSeconds.toFixed(1)} s`, help: "Warn when the time to reach the vehicle ahead drops below this. Higher warns earlier.", min: 1, max: 5, step: 0.1, k: "collisionTtcSeconds" })
        )}
      </Section>
      </FadeIn>

      <FadeIn index={2}>
      <Section title="Detection">
        {sliderRow({ label: "Eyes closed for", value: settings.drowsinessTimeSeconds, shown: `${settings.drowsinessTimeSeconds.toFixed(1)} s`, help: "How long your eyes must stay closed before the drowsiness alert starts.", min: 0.5, max: 3, step: 0.1, k: "drowsinessTimeSeconds" })}
        {sliderRow({ label: "Sensitivity", value: settings.drowsinessSensitivity, shown: `${Math.round(settings.drowsinessSensitivity)}%`, help: "Higher flags drowsiness more easily, so partly closed eyes count. Lower needs eyes more fully closed.", min: 0, max: 100, step: 1, k: "drowsinessSensitivity" })}
        {row({ label: "No-face alert", children: (<>
          {toggle({ value: settings.noFaceAlert, onChange: (v) => update({ noFaceAlert: v }) })}
        </>) })}
        {help({ children: (<>Sound and vibrate if no face is seen for 3 seconds.</>) })}
      </Section>
      </FadeIn>

      <FadeIn index={3}>
      <Section title="Alerts">
        {row({ label: "Alert sound", children: (<>
          {toggle({ value: settings.alertSound, onChange: (v) => update({ alertSound: v }) })}
        </>) })}
        {row({ label: "Vibration", children: (<>
          {toggle({ value: settings.vibration, onChange: (v) => update({ vibration: v }) })}
        </>) })}
        {sliderRow({ label: "Alert length", value: settings.alertDurationSeconds, shown: `${settings.alertDurationSeconds.toFixed(1)} s`, help: "How long each beep and vibration lasts. It repeats until you are alert again.", min: 0.2, max: 2, step: 0.1, k: "alertDurationSeconds" })}
      </Section>
      </FadeIn>

      <FadeIn index={4}>
      <Section title="Road warnings">
        {row({ label: "Following-distance warning", children: (<>
          {toggle({ value: settings.followingWarning, onChange: (v) => update({ followingWarning: v }) })}
        </>) })}
        {settings.followingWarning && (
          sliderRow({ label: "Minimum gap", value: settings.followingGapSeconds, shown: `${settings.followingGapSeconds.toFixed(1)} s`, help: "Warns when the time gap to the car ahead is shorter than this, above about 18 km/h.", min: 0.8, max: 3, step: 0.1, k: "followingGapSeconds" })
        )}

        {row({ label: "Lane-departure warning", children: (<>
          {toggle({ value: settings.laneDepartureWarning, onChange: (v) => update({ laneDepartureWarning: v }) })}
        </>) })}
        {help({ children: (<>Needs visible lane markings. Works above 35 km/h.</>) })}

        <Text style={[type.body, { color: colors.text, marginTop: 20 }]}>Night and low visibility</Text>
        <Segmented
          style={styles.segment}
          value={settings.nightMode}
          onChange={(m) => update({ nightMode: m })}
          options={[
            { key: 'auto', label: 'Auto' },
            { key: 'on', label: 'Always on' },
            { key: 'off', label: 'Off' },
          ]}
        />
        {help({ children: (<>Brightens the picture and lowers the detection threshold in the dark or in rain.</>) })}

        <Button
          title={`Calibrate distance  ×${settings.distanceScale.toFixed(2)}`}
          variant="secondary"
          onPress={() => navigation.navigate('Calibration')}
          style={{ marginTop: 20 }}
        />
      </Section>
      </FadeIn>

      <FadeIn index={5}>
      <Section title="Records">
        {row({ label: "Save incident photos", children: (<>
          {toggle({ value: loggedIn && settings.saveDrowsyImages, disabled: !loggedIn, onChange: (v) => update({ saveDrowsyImages: v }) })}
        </>) })}
        {help({ children: (<>
          {loggedIn
            ? 'Saves a time-stamped photo to your account when drowsiness or a collision warning is detected.'
            : 'Sign in to save snapshots to your account.'}
        </>) })}
      </Section>
      </FadeIn>

      <FadeIn index={6}>
      <Section title="Appearance">
        <Segmented<ThemePref>
          style={styles.segment}
          value={pref}
          onChange={setPref}
          options={[
            { key: 'system', label: 'System', icon: 'phone-portrait-outline' },
            { key: 'light', label: 'Light', icon: 'sunny-outline' },
            { key: 'dark', label: 'Dark', icon: 'moon-outline' },
          ]}
        />
        {help({ children: (<>System follows your phone's light or dark setting.</>) })}
      </Section>
      </FadeIn>

      <FadeIn index={6}>
      <Section title="Privacy">
        {help({ children: (<>
          Your face is processed on the phone and video is never uploaded. Photos are saved only if you turn on "Save incident
          photos" and are signed in. Trips and events go to your account only when you are signed in, and you can delete them in
          History.
        </>) })}
        <Button title="Show setup guide" variant="secondary" onPress={openSetupGuide} style={{ marginTop: 16 }} />
      </Section>
      </FadeIn>

      <Button title={saving ? 'Saving…' : 'Reset to defaults'} variant="danger" onPress={reset} style={{ marginTop: 32 }} />
      <Button title="Start monitoring" icon="play" onPress={() => navigation.navigate('Camera')} style={{ marginTop: 12 }} />
    </ScrollView>
    </Backdrop>
  );
}

const styles = StyleSheet.create({
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notice: { marginTop: 16, padding: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44, marginTop: 12 },
  rowLabel: { flexShrink: 1, paddingRight: 12 },
  help: { marginTop: 4 },
  sliderBlock: { marginTop: 20 },
  sliderHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  slider: { width: '100%', height: 40, marginTop: 4 },
  modeRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 18, padding: 16, marginTop: 8 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFFFFF' },
  segment: { marginTop: 8, marginBottom: 4 },
});
