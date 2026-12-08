// Home. The instrument panel shows what will run: the camera (switch it right here), the
// key threshold as one large reading and the sensitivity as a slim gauge, with Start beside
// a quick camera switch. Below: the last trip, a quick alert-sound toggle and the event count.
import React, { useContext, useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextStyle, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../../theme/ThemeContext';
import { motion, radius, type } from '../../theme/type';
import { AuthContext } from '../../context/AuthContext';
import { useSettings, type MonitoringMode } from '../../hooks/useSettings';
import { useMultiCamSupport } from '../../hooks/useMultiCamSupport';
import { subscribeToTrips } from '../../firebase/tripService';
import { getLastTrip, type TripSummary } from '../../services/tripStore';
import { Backdrop, Button, FadeIn, glass, IconButton, Instrument, Segmented, Telltale, Toggle } from '../../components/ui';
import { useTabBarSpace } from '../../navigation/GlassTabBar';

const LOGO = require('../../assets/logos/dms-logo.png');

const MODE_NAME: Record<MonitoringMode, string> = {
  driver: 'Driver monitoring',
  road: 'Road monitoring',
  both: 'Driver and road',
};

const CAMERA_NAME: Record<MonitoringMode, string> = {
  driver: 'Front camera',
  road: 'Rear camera',
  both: 'Both cameras',
};

/** A figure that rolls to its value when it changes, set in tabular digits. */
function Figure({ value, format, style }: { value: number; format: (v: number) => string; style: TextStyle | TextStyle[] }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = Date.now();
    const a = from.current;
    let raf = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / 600);
      setShown(a + (value - a) * motion.easing(t));
      if (t < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <Text style={[styles.figure, style as any]}>{format(shown)}</Text>;
}

/** One labelled value on the panel, with an optional thin gauge under it. */
function SpecRow({ label, value, fill, color }: { label: string; value: string; fill?: number; color: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.spec}>
      <View style={styles.specHead}>
        <Text style={[type.caption, { color: colors.instrumentText2 }]}>{label}</Text>
        <Text style={[type.meta, { color: colors.instrumentText }]}>{value}</Text>
      </View>
      {fill !== undefined && (
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.max(0, Math.min(100, fill))}%`, backgroundColor: color }]} />
        </View>
      )}
    </View>
  );
}

export default function HomeScreen({ navigation }: any) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = useTabBarSpace();
  const { user } = useContext(AuthContext) as any;
  const uid: string | null = user?.uid ?? null;
  const { settings, update } = useSettings();
  const { checked, supported } = useMultiCamSupport();

  const [lastTrip, setLastTrip] = useState<TripSummary | null>(getLastTrip());
  useEffect(() => {
    if (!uid) {
      setLastTrip(getLastTrip());
      return;
    }
    return subscribeToTrips(uid, (list) => setLastTrip(list[0] ?? getLastTrip()), () => {});
  }, [uid]);

  const bothOk = checked && supported;
  const mode: MonitoringMode = settings.monitoringMode === 'both' && checked && !supported ? 'driver' : settings.monitoringMode;
  const setMode = (m: MonitoringMode) => update({ monitoringMode: m });
  // quick switch: driver -> road -> both (when the phone can) -> driver
  const cycle = () => setMode(mode === 'driver' ? 'road' : mode === 'road' && bothOk ? 'both' : 'driver');

  // the main reading: eyes-closed time for the driver camera, collision time for the road camera
  const roadOnly = mode === 'road';
  const main = roadOnly ? settings.collisionTtcSeconds : settings.drowsinessTimeSeconds;
  const mainLabel = roadOnly ? 'Collision warning at' : 'Drowsiness alert after';
  const sensitivity = Math.round(settings.drowsinessSensitivity);

  const today = new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  const events = lastTrip ? lastTrip.drowsyEvents + lastTrip.hardBrakingEvents + lastTrip.nearMisses : 0;
  const tripTone = !lastTrip ? colors.border : lastTrip.drowsyEvents > 0 ? colors.danger : events > 0 ? colors.warning : colors.success;
  const tripState = !lastTrip ? '' : lastTrip.drowsyEvents > 0 ? 'Drowsiness' : events > 0 ? 'Review' : 'Clean';

  return (
    <Backdrop>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: bottom, paddingHorizontal: 20 }} showsVerticalScrollIndicator={false}>
        <FadeIn index={0} style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[type.caption, { color: colors.text2 }]}>{today}</Text>
            <Text style={[type.display, { color: colors.text, marginTop: 4 }]}>Ready to drive</Text>
          </View>
          <Image source={LOGO} style={[styles.logo, { borderColor: colors.glassEdge }]} />
        </FadeIn>

        {/* the instrument panel */}
        <FadeIn index={1}>
          <Instrument style={styles.instrument}>
            <View style={styles.instHead}>
              <Telltale lit color="#4CD991" />
              <Text style={[type.caption, { color: colors.instrumentText, marginLeft: 8, flex: 1 }]}>{MODE_NAME[mode]}</Text>
              <Text style={[type.meta, { color: colors.instrumentText2 }]}>{CAMERA_NAME[mode]}</Text>
            </View>

            <Text style={[type.caption, { color: colors.instrumentText2, marginTop: 24 }]}>{mainLabel}</Text>
            <View style={styles.readout}>
              <Figure value={main} format={(v) => v.toFixed(1)} style={[styles.reading, { color: colors.instrumentText }]} />
              <Text style={[styles.unit, { color: colors.instrumentText2 }]}>sec</Text>
            </View>

            {!roadOnly && (
              <View style={[styles.specs, { borderTopColor: 'rgba(255,255,255,0.08)' }]}>
                <SpecRow label="Sensitivity" value={`${sensitivity}%`} fill={sensitivity} color={colors.primaryHi} />
                {mode === 'both' && <SpecRow label="Collision warning at" value={`${settings.collisionTtcSeconds.toFixed(1)} s`} color={colors.primaryHi} />}
              </View>
            )}

            <Segmented<MonitoringMode>
              onDark
              style={{ marginTop: 20 }}
              value={mode}
              onChange={setMode}
              options={[
                { key: 'driver', label: 'Driver', icon: 'person-outline' },
                { key: 'road', label: 'Road', icon: 'car-outline' },
                { key: 'both', label: 'Both', icon: 'albums-outline', disabled: !bothOk },
              ]}
            />

            <View style={styles.actions}>
              <IconButton icon="camera-reverse-outline" label={`Switch camera, now ${mode}`} onPress={cycle} size={52} onDark />
              <Button title="Start monitoring" icon="play" onPress={() => navigation.navigate('Camera')} style={{ flex: 1, marginLeft: 12 }} />
            </View>
          </Instrument>
        </FadeIn>

        {/* tiles */}
        <FadeIn index={2} style={styles.tiles}>
          <Pressable onPress={() => navigation.navigate('History')} style={[glass(colors, radius.card), styles.tripTile]}>
            <View style={styles.tileHead}>
              <Text style={[type.label, { color: colors.text }]}>Last trip</Text>
              {lastTrip ? <View style={[styles.dot, { backgroundColor: tripTone }]} /> : null}
            </View>
            {lastTrip ? (
              <>
                <Text style={[type.meta, { color: colors.text2, marginTop: 4 }]}>
                  {new Date(lastTrip.startedAtIso).toLocaleDateString([], { day: 'numeric', month: 'short' })}{' '}
                  {new Date(lastTrip.startedAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </Text>
                <View style={{ flex: 1 }} />
                <View style={styles.tileReading}>
                  <Figure value={Math.round(lastTrip.durationSec / 60)} format={(v) => String(Math.round(v))} style={[styles.tileFigure, { color: colors.text }]} />
                  <Text style={[type.caption, { color: colors.text2, marginLeft: 4 }]}>min</Text>
                </View>
                <Text style={[type.meta, { color: colors.text2, marginTop: 8 }]}>
                  {lastTrip.avgSpeedKmh !== null ? `${lastTrip.distanceKm} km` : 'No GPS data'}
                  {tripState ? ` · ${tripState}` : ''}
                </Text>
              </>
            ) : (
              <>
                <View style={{ flex: 1 }} />
                <Text style={[type.caption, { color: colors.text2 }]}>
                  {uid ? 'Your first trip shows here after monitoring' : 'Sign in to keep your trips'}
                </Text>
              </>
            )}
          </Pressable>

          <View style={styles.tileCol}>
            <View style={[glass(colors, radius.card), styles.smallTile]}>
              <Text style={[type.label, { color: colors.text }]}>Alert sound</Text>
              <View style={styles.tileHead}>
                <Text style={[type.meta, { color: colors.text2 }]}>{settings.alertSound ? 'Beeps on' : 'Muted'}</Text>
                <Toggle value={settings.alertSound} onChange={(v) => update({ alertSound: v })} />
              </View>
            </View>

            <Pressable onPress={() => navigation.navigate('History')} style={[glass(colors, radius.card), styles.smallTile]}>
              <Text style={[type.label, { color: colors.text }]}>Events</Text>
              <View style={styles.tileReading}>
                <Text style={[styles.figure, styles.smallFigure, { color: events > 0 ? tripTone : colors.text }]}>{events}</Text>
                <Text style={[type.meta, { color: colors.text2, marginLeft: 8 }]}>last trip</Text>
              </View>
            </Pressable>
          </View>
        </FadeIn>
      </ScrollView>
    </Backdrop>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  logo: { width: 48, height: 48, borderRadius: 24, borderWidth: 1 },
  instrument: { marginTop: 24, padding: 20 },
  instHead: { flexDirection: 'row', alignItems: 'center' },

  figure: { fontWeight: '400', fontVariant: ['tabular-nums'], includeFontPadding: false },
  readout: { flexDirection: 'row', alignItems: 'baseline', marginTop: 4 },
  reading: { fontSize: 64, lineHeight: 72, letterSpacing: -1.5 },
  unit: { fontSize: 17, lineHeight: 22, marginLeft: 8 },

  specs: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, gap: 16 },
  spec: { gap: 8 },
  specHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  track: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.10)', overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },

  actions: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },

  tiles: { flexDirection: 'row', marginTop: 16, gap: 12 },
  tripTile: { flex: 1, padding: 16, minHeight: 204 },
  tileCol: { flex: 1, gap: 12 },
  smallTile: { flex: 1, padding: 16, justifyContent: 'space-between', minHeight: 96 },
  tileHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  tileReading: { flexDirection: 'row', alignItems: 'baseline', marginTop: 8 },
  tileFigure: { fontSize: 40, lineHeight: 44, letterSpacing: -0.5 },
  smallFigure: { fontSize: 28, lineHeight: 32 },
});
