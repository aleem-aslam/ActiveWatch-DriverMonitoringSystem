// src/screens/setup/FirstRunGuide.tsx
import React, { useEffect, useState } from 'react';
import { Modal, PermissionsAndroid, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeContext';
import { type } from '../../theme/type';
import { Backdrop, Button, glass, Instrument } from '../../components/ui';
import { closeSetupGuide, markGuideSeen, showGuideIfFirstRun, useSetupGuideOpen } from './firstRunStore';

const PAGES = ['Welcome', 'Permissions', 'Mount your phone', 'Privacy'];

function MountDiagram({ colors }: { colors: any }) {
  return (
    <Instrument style={styles.diagram}>
      <View style={[styles.horizon, { top: '40%', backgroundColor: colors.primaryHi }]} />
      <Text style={[type.meta, styles.diagramTag, { top: '40%', color: colors.instrumentText }]}>horizon ~40% from top</Text>
      <View style={[styles.road, { borderBottomColor: colors.instrumentText2 }]} />
      <View style={[styles.centerLine, { backgroundColor: colors.instrumentText2 }]} />
    </Instrument>
  );
}

export default function FirstRunGuide() {
  const { colors } = useTheme();
  const open = useSetupGuideOpen();
  const [page, setPage] = useState(0);
  const [cam, setCam] = useState<string | null>(null);
  const [loc, setLoc] = useState<string | null>(null);

  useEffect(() => { showGuideIfFirstRun(); }, []);
  useEffect(() => { if (open) setPage(0); }, [open]);

  async function ask(perm: any, set: (s: string) => void) {
    if (Platform.OS !== 'android') return;
    try { set(await PermissionsAndroid.request(perm)); } catch { set('denied'); }
  }
  const state = (s: string | null) => (s === 'granted' ? 'Allowed' : s ? 'Not allowed' : 'Allow');
  const finish = () => { markGuideSeen(); closeSetupGuide(); };
  const last = page === PAGES.length - 1;

  return (
    <Modal visible={open} animationType="slide" onRequestClose={finish}>
      <Backdrop style={styles.wrap}>
        <View style={styles.pager}>
          {PAGES.map((_, i) => (
            <View key={i} style={[styles.pageDot, { backgroundColor: i === page ? colors.primary : colors.border, width: i === page ? 24 : 8 }]} />
          ))}
        </View>
        <Text style={[type.display, styles.title, { color: colors.text }]}>{PAGES[page]}</Text>

        {page === 0 && (
          <Text style={[styles.body, { color: colors.text }]}>
            ActiveWatch watches for two things while you drive: your own drowsiness (front camera) and the road ahead (rear camera: vehicles, following distance, lane drifting).{'\n\n'}This short guide sets up permissions and shows how to place your phone.
          </Text>
        )}

        {page === 1 && (
          <View>
            <Text style={[styles.body, { color: colors.text }]}>The app needs the camera to see, and location to read your driving speed. Speed is used for time-to-collision and following distance.</Text>
            <Pressable style={[glass(colors), styles.permBtn]} onPress={() => ask(PermissionsAndroid.PERMISSIONS.CAMERA, setCam)}>
              <Text style={[type.label, { color: colors.text }]}>Camera</Text><Text style={[type.caption, { color: cam === 'granted' ? colors.success : colors.text2 }]}>{state(cam)}</Text>
            </Pressable>
            <Pressable style={[glass(colors), styles.permBtn]} onPress={() => ask(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION, setLoc)}>
              <Text style={[type.label, { color: colors.text }]}>Location, for speed</Text><Text style={[type.caption, { color: loc === 'granted' ? colors.success : colors.text2 }]}>{state(loc)}</Text>
            </Pressable>
          </View>
        )}

        {page === 2 && (
          <View>
            <MountDiagram colors={colors} />
            <Text style={[styles.body, { color: colors.text }]}>
              • Hold the phone in a dashboard or windscreen mount, portrait or landscape.{'\n'}
              • Keep it level, not tilted left or right.{'\n'}
              • The rear camera should see the road, with the horizon about 40% from the top.{'\n'}
              • Centre it on the car, pointing straight ahead.{'\n'}
              • Keep the lens clean and the mount firm.
            </Text>
          </View>
        )}

        {page === 3 && (
          <Text style={[styles.body, { color: colors.text }]}>
            Your face is processed on the phone. Video is never uploaded.{'\n\n'}
            Photos of drowsiness or collision warnings are saved only if you turn on "Save incident photos" in Settings, and only when you are signed in.{'\n\n'}
            Trips and event records go to your account only when signed in. You can delete any of them in History.
          </Text>
        )}

        <View style={styles.nav}>
          <Pressable onPress={finish} hitSlop={8}><Text style={[type.body, { color: colors.text2, paddingVertical: 12 }]}>Skip</Text></Pressable>
          <View style={{ flexDirection: 'row' }}>
            {page > 0 && (
              <Button title="Back" variant="secondary" onPress={() => setPage(page - 1)} />
            )}
            <Button title={last ? 'Done' : 'Next'} onPress={() => (last ? finish() : setPage(page + 1))} style={{ marginLeft: 8 }} />
          </View>
        </View>
      </Backdrop>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 24, paddingTop: 64 },
  title: { marginTop: 20, marginBottom: 20 },
  pager: { flexDirection: 'row', gap: 6 },
  pageDot: { height: 8, borderRadius: 4 },
  body: { fontSize: 16, lineHeight: 24 },
  permBtn: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 60, paddingHorizontal: 20, marginTop: 12 },
  diagram: { height: 168, marginBottom: 20, overflow: 'hidden' },
  horizon: { position: 'absolute', left: 0, right: 0, height: 2 },
  diagramTag: { position: 'absolute', left: 12, marginTop: -20 },
  road: { position: 'absolute', bottom: 0, left: '15%', right: '15%', height: 0, borderBottomWidth: 90, borderLeftWidth: 40, borderRightWidth: 40, borderLeftColor: 'transparent', borderRightColor: 'transparent', opacity: 0.25 },
  centerLine: { position: 'absolute', bottom: 0, left: '50%', width: 2, height: '38%' },
  nav: { position: 'absolute', left: 24, right: 24, bottom: 40, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});