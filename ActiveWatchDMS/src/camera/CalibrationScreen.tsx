// The screen compares it to what the app measures and saves a correction factor.
import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, useCameraDevice } from 'react-native-vision-camera';
import { useSettings } from '../hooks/useSettings';
import { useRoadMonitor } from '../ml/collision/useRoadMonitor';
import Ionicons from '@react-native-vector-icons/ionicons';
import { HUD, HUD_MONO } from './hud';

const SAMPLE_MS = 3000;
const MIN_SAMPLES = 8;

export default function CalibrationScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const device = useCameraDevice('back');
  const { settings, update } = useSettings();
  const [text, setText] = useState('10');
  const [msg, setMsg] = useState('Park behind a car, stand still, enter the real distance to it, then tap Measure.');
  const [busy, setBusy] = useState(false);

  // measure with NO correction applied, so the result is the raw error
  const { roadOutput, road, ready } = useRoadMonitor(settings.collisionTtcSeconds, undefined, {
    overrideSpeedKmh: 0, distanceScale: 1, followingWarning: false, laneDepartureWarning: false, nightMode: settings.nightMode,
  });
  const roadRef = useRef(road);
  roadRef.current = road;

  function measure() {
    const real = parseFloat(text.replace(',', '.'));
    if (!(real >= 3 && real <= 60)) { setMsg('Enter a distance between 3 and 60 metres.'); return; }
    setBusy(true);
    setMsg('Measuring… keep the phone still.');
    const samples: number[] = [];
    const id = setInterval(() => {
      const d = roadRef.current.distanceMeters;
      if (d !== null && d > 0) samples.push(d);
    }, 200);
    setTimeout(async () => {
      clearInterval(id);
      setBusy(false);
      if (samples.length < MIN_SAMPLES) { setMsg('No car detected steadily. Make sure one car is clearly in view and try again.'); return; }
      samples.sort((a, b) => a - b);
      const med = samples[Math.floor(samples.length / 2)];
      const k = Math.max(0.4, Math.min(2.5, real / med));
      await update({ distanceScale: Number(k.toFixed(3)) } as any);
      setMsg(`App measured ${med.toFixed(1)} m, real ${real.toFixed(1)} m. Correction saved: ×${k.toFixed(2)}.`);
    }, SAMPLE_MS);
  }

  async function reset() {
    await update({ distanceScale: 1 } as any);
    setMsg('Calibration reset to ×1.00.');
  }

  if (!device) return <View style={styles.container}><Text style={styles.white}>No rear camera found</Text></View>;

  return (
    <View style={styles.container}>
      <Camera style={StyleSheet.absoluteFill} device={device} isActive outputs={[roadOutput]} />
      <Pressable onPress={() => navigation.goBack()} style={[styles.close, { top: insets.top + 8 }]}><Ionicons name="close" size={20} color={HUD.text} /></Pressable>
      <View style={[styles.panel, { bottom: insets.bottom + 12 }]}>
        <Text style={styles.head}>Distance calibration</Text>
        <Text style={styles.sub}>Current correction ×{settings.distanceScale.toFixed(2)}{ready ? '' : ', loading model…'}</Text>
        <Text style={styles.sub}>Detected now {road.distanceMeters !== null ? road.distanceMeters.toFixed(1) + ' m' : '–'}</Text>
        <View style={styles.row}>
          <Text style={styles.white}>Real distance (m)</Text>
          <TextInput value={text} onChangeText={setText} keyboardType="decimal-pad" style={styles.input} />
        </View>
        <Text style={styles.msg}>{msg}</Text>
        <View style={styles.row}>
          <Pressable onPress={reset} style={[styles.btn, { backgroundColor: 'rgba(238,240,245,0.08)', borderColor: HUD.hairline }]}><Text style={styles.white}>Reset</Text></Pressable>
          <Pressable disabled={busy || !ready} onPress={measure} style={[styles.btn, { backgroundColor: HUD.text, borderColor: HUD.text, opacity: busy || !ready ? 0.5 : 1 }]}>
            <Text style={[styles.white, { color: HUD.ink }]}>{busy ? 'Measuring…' : 'Measure'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'black' },
  white: { color: HUD.text, fontSize: 15, fontWeight: '500' },
  close: { position: 'absolute', left: 12, width: 44, height: 44, borderRadius: 22, backgroundColor: HUD.glass, borderWidth: 1, borderColor: HUD.hairline, alignItems: 'center', justifyContent: 'center' },
  panel: { position: 'absolute', left: 12, right: 12, backgroundColor: HUD.glassStrong, borderWidth: 1, borderColor: HUD.hairline, borderRadius: 20, padding: 20 },
  head: { color: HUD.text, fontSize: 17, lineHeight: 22, fontWeight: '500' },
  sub: { color: HUD.text2, fontSize: 13, lineHeight: 18, marginTop: 4, fontFamily: HUD_MONO },
  msg: { color: HUD.text2, fontSize: 14, marginTop: 12, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  input: { backgroundColor: 'rgba(238,240,245,0.08)', borderWidth: 1, borderColor: HUD.hairline, color: HUD.text, minWidth: 80, height: 40, textAlign: 'center', borderRadius: 10, fontFamily: HUD_MONO },
  btn: { flex: 1, marginHorizontal: 4, height: 44, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
