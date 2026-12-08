// src/camera/RoadHud.tsx
// rear camera on screen details
import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import type { CollisionSnapshot } from '../ml/collision/ttcEstimator';
import type { DepartureState } from '../ml/collision/laneDeparture';
import { HUD, HUD_MONO } from './hud';

export type RoadHudProps = {
  top: number; // safe-area top inset
  bottom: number; // safe-area bottom inset
  road: CollisionSnapshot;
  ready: boolean;
  ownKmh: number | null;
  speedSource: string; // "GPS", "TEST 60 km/h", "GPS off" ...
  laneFound: boolean;
  mountMessage: string | null;
  departure: DepartureState;
  visibility: 'normal' | 'night' | 'lowvis';
  eco: boolean;
  gapLimitSeconds: number;
  showDetails: boolean;
  details: string;
  onClose: () => void;
  onCycleSpeed: () => void;
  onToggleDetails: () => void;
};

function tone(level: CollisionSnapshot['level']) {
  return level === 'COLLISION' ? HUD.red : level === 'CAUTION' ? HUD.amber : HUD.green;
}

function Tile({ label, value, unit, color }: { label: string; value: string; unit?: string; color: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label}</Text>
      <View style={styles.tileValue}>
        <Text style={[styles.tileFigure, { color }]}>{value}</Text>
        {unit ? <Text style={styles.tileUnit}>{unit}</Text> : null}
      </View>
    </View>
  );
}

function Chip({ icon, dot, children, onPress }: { icon?: string; dot?: string; children: React.ReactNode; onPress?: () => void }) {
  const body = (
    <>
      {dot ? <View style={[styles.chipDot, { backgroundColor: dot }]} /> : null}
      {icon ? <Ionicons name={icon as any} size={14} color={HUD.text2} style={{ marginRight: 6 }} /> : null}
      <Text style={styles.chipText}>{children}</Text>
    </>
  );
  return onPress ? (
    <Pressable onPress={onPress} style={styles.chip} hitSlop={4}>{body}</Pressable>
  ) : (
    <View style={styles.chip}>{body}</View>
  );
}

export default function RoadHud(p: RoadHudProps) {
  const { road } = p;
  const color = tone(road.level);
  const warning = road.level !== 'SAFE' && road.reason !== 'NONE';

  // A collision warning blinks like a dashboard lamp, so it reads in peripheral vision.
  // Nothing else on the HUD moves.
  const blink = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (road.level !== 'COLLISION') {
      blink.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(blink, { toValue: 0.82, duration: 350, useNativeDriver: true }),
        Animated.timing(blink, { toValue: 1, duration: 350, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [road.level, blink]);

  const status = !p.ready ? 'Starting…' : road.level === 'COLLISION' ? 'Warning' : road.level === 'CAUTION' ? 'Caution' : 'All clear';
  const statusColor = !p.ready ? HUD.muted : color;

  const dist = road.distanceMeters !== null ? Math.round(road.distanceMeters).toString() : '–';
  const ttc = road.ttcSeconds !== null ? road.ttcSeconds.toFixed(1) : '–';
  const lead = road.leadSpeedKmh !== null ? Math.round(road.leadSpeedKmh).toString() : '–';

  const subtitle =
    road.reason === 'HARD_BRAKING' ? 'The vehicle ahead is slowing down fast'
    : road.reason === 'CROSSING' ? 'Something is crossing into your path'
    : road.reason === 'TAILGATING'
      ? `Gap ${road.headwaySeconds !== null ? road.headwaySeconds.toFixed(1) : '–'} s, keep at least ${p.gapLimitSeconds.toFixed(1)} s`
    : 'You are closing in on the vehicle ahead';

  // lane departure only shows when there is no collision-type warning (that one matters more)
  const drifting = p.departure === 'DRIFT_LEFT' || p.departure === 'DRIFT_RIGHT';
  const showDeparture = drifting && !warning;

  // white on red passes contrast at this size; amber needs dark ink
  const warnInk = color === HUD.amber ? HUD.ink : '#FFFFFF';

  return (
    <>
      {/* top bar */}
      <View style={[styles.topBar, { top: p.top + 8 }]} pointerEvents="box-none">
        <Pressable onPress={p.onClose} style={styles.roundBtn} hitSlop={8} accessibilityLabel="Stop monitoring">
          <Ionicons name="close" size={20} color={HUD.text} />
        </Pressable>

        <Pressable onLongPress={p.onToggleDetails} style={styles.pill}>
          <View style={[styles.dot, { backgroundColor: statusColor }]} />
          <Text style={styles.pillText}>{status}</Text>
        </Pressable>

        <View style={styles.speedPill}>
          <Text style={styles.speedValue}>{p.ownKmh !== null ? Math.round(p.ownKmh) : '–'}</Text>
          <Text style={styles.speedUnit}>km/h</Text>
        </View>
      </View>

      {/* warning card */}
      {warning && (
        <Animated.View
          collapsable={false}
          pointerEvents="none"
          style={[styles.warning, { top: p.top + 64, backgroundColor: color, opacity: blink }]}
        >
          <Ionicons name="warning" size={28} color={warnInk} style={styles.warnIcon} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.warnTitle, { color: warnInk }]}>{road.message || 'Collision warning'}</Text>
            <Text style={[styles.warnSub, { color: warnInk }]}>{subtitle}</Text>
          </View>
        </Animated.View>
      )}

      {showDeparture && (
        <View collapsable={false} pointerEvents="none" style={[styles.warning, { top: p.top + 64, backgroundColor: HUD.amber }]}>
          <Ionicons
            name={p.departure === 'DRIFT_LEFT' ? 'arrow-back' : 'arrow-forward'}
            size={28}
            color={HUD.ink}
            style={styles.warnIcon}
          />
          <View style={{ flex: 1 }}>
            <Text style={[styles.warnTitle, { color: HUD.ink }]}>Lane departure</Text>
            <Text style={[styles.warnSub, { color: HUD.ink }]}>Drifting {p.departure === 'DRIFT_LEFT' ? 'left' : 'right'}, steer back</Text>
          </View>
        </View>
      )}

      {/* mount hint */}
      {p.mountMessage && (
        <View pointerEvents="none" style={[styles.hint, { bottom: p.bottom + 152 }]}>
          <Ionicons name="phone-portrait-outline" size={16} color={HUD.text2} style={{ marginRight: 8 }} />
          <Text style={styles.hintText}>{p.mountMessage}</Text>
        </View>
      )}

      {/* bottom panel */}
      <View style={[styles.panel, { bottom: p.bottom + 12 }]}>
        <View style={styles.tiles}>
          <Tile label="Ahead" value={dist} unit={dist === '–' ? undefined : 'm'} color={road.distanceMeters !== null ? color : HUD.text} />
          <View style={styles.divider} />
          <Tile label="Collision in" value={ttc} unit={ttc === '–' ? undefined : 's'} color={road.ttcSeconds !== null ? color : HUD.text} />
          <View style={styles.divider} />
          <Tile label="Car ahead" value={lead} unit={lead === '–' ? undefined : 'km/h'} color={HUD.text} />
        </View>

        <View style={styles.chips}>
          <Chip dot={p.laneFound ? HUD.green : HUD.muted}>{p.laneFound ? 'Lane found' : 'No lane'}</Chip>
          {p.visibility !== 'normal' && (
            <Chip icon={p.visibility === 'night' ? 'moon-outline' : 'cloudy-outline'}>
              {p.visibility === 'night' ? 'Night mode' : 'Low visibility'}
            </Chip>
          )}
          {p.eco && <Chip icon="thermometer-outline">Eco, phone hot</Chip>}
          {road.headwaySeconds !== null && <Chip>Gap {road.headwaySeconds.toFixed(1)} s</Chip>}
          <Chip icon="speedometer-outline" onPress={p.onCycleSpeed}>{p.speedSource}</Chip>
        </View>

        {p.showDetails && <Text style={styles.details}>{p.details}</Text>}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  topBar: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  roundBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: HUD.glass, borderWidth: 1, borderColor: HUD.hairline, borderTopColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', backgroundColor: HUD.glass, borderWidth: 1, borderColor: HUD.hairline, paddingHorizontal: 16, height: 40, borderRadius: 20 },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  pillText: { color: HUD.text, fontSize: 15, fontWeight: '500' },
  speedPill: { minWidth: 64, height: 44, borderRadius: 22, backgroundColor: HUD.glass, borderWidth: 1, borderColor: HUD.hairline, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  speedValue: { color: HUD.text, fontSize: 18, lineHeight: 20, fontFamily: HUD_MONO, fontVariant: ['tabular-nums'] },
  speedUnit: { color: HUD.muted, fontSize: 10, lineHeight: 12 },

  warning: { position: 'absolute', left: 12, right: 12, borderRadius: 24, paddingVertical: 16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' },
  warnIcon: { marginRight: 12 },
  warnTitle: { fontSize: 20, lineHeight: 24, fontWeight: '600' },
  warnSub: { fontSize: 14, lineHeight: 20, marginTop: 2, opacity: 0.9 },

  hint: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: HUD.glassStrong, borderWidth: 1, borderColor: HUD.hairline, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12 },
  hintText: { color: HUD.text, fontSize: 14, lineHeight: 20, flexShrink: 1 },

  panel: { position: 'absolute', left: 12, right: 12, backgroundColor: HUD.glass, borderWidth: 1, borderColor: HUD.hairline, borderTopColor: 'rgba(255,255,255,0.18)', borderRadius: 28, paddingVertical: 20, paddingHorizontal: 12 },
  tiles: { flexDirection: 'row', alignItems: 'center' },
  tile: { flex: 1, alignItems: 'center' },
  tileLabel: { color: HUD.muted, fontSize: 12, lineHeight: 16 },
  tileValue: { flexDirection: 'row', alignItems: 'baseline', marginTop: 8 },
  tileFigure: { fontSize: 28, lineHeight: 32, fontWeight: '400', fontVariant: ['tabular-nums'], includeFontPadding: false },
  tileUnit: { fontSize: 12, color: HUD.text2, marginLeft: 4 },
  divider: { width: StyleSheet.hairlineWidth, height: 40, backgroundColor: HUD.hairline },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 12 },
  chip: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(238,240,245,0.08)', borderRadius: 14, height: 28, paddingHorizontal: 8, marginHorizontal: 4, marginTop: 4 },
  chipDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
  chipText: { color: HUD.text2, fontSize: 12 },
  details: { color: HUD.muted, fontSize: 11, textAlign: 'center', marginTop: 12, fontFamily: HUD_MONO },
});
