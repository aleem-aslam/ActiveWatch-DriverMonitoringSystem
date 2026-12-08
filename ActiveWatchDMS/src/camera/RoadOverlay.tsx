// src/camera/RoadOverlay.tsx
// Boxes around tracked road users (name, distance, speed), a TTC chip, and a warning banner.
// Draws over a full-screen preview that uses resizeMode "cover".
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import { HUD, HUD_MONO } from './hud';
import { ROAD_CLASSES } from '../ml/collision/yoloDecoder';
import type { RoadDetections } from '../ml/collision/useRoadMonitor';
import type { CollisionSnapshot } from '../ml/collision/ttcEstimator';
import type { LaneResult } from '../ml/collision/laneDetector';

const SAFE_SNAPSHOT: CollisionSnapshot = {
  level: 'SAFE', ttcSeconds: null, distanceMeters: null, target: null,
  reason: 'NONE', message: '', leadSpeedKmh: null, youBraking: false, headwaySeconds: null, tracks: [],
};

export default function RoadOverlay({
  dets = { list: [], w: 1, h: 1 },
  road = SAFE_SNAPSHOT,
  view = { w: 0, h: 0 },
  lane = null,
  showHud = true,
}: {
  dets?: RoadDetections;
  road?: CollisionSnapshot;
  view?: { w: number; h: number };
  lane?: LaneResult | null;
  /** false = the screen draws its own TTC chip and warning banner (RoadHud) */
  showHud?: boolean;
}) {
  const boxes = useMemo(() => {
    if (view.w === 0 || view.h === 0) return [];
    const scale = Math.max(view.w / dets.w, view.h / dets.h);
    const dw = dets.w * scale;
    const dh = dets.h * scale;
    const ox = (view.w - dw) / 2;
    const oy = (view.h - dh) / 2;
    return (road.tracks ?? []).map((tr) => {
      const d = tr.det;
      const name = ROAD_CLASSES[d.classId] ?? String(d.classId);
      // clamp to the visible area so labels at the screen edge are not cut off
      const l = Math.max(0, d.x0 * dw + ox);
      const t = Math.max(0, d.y0 * dh + oy);
      const r = Math.min(view.w, d.x1 * dw + ox);
      const b = Math.min(view.h, d.y1 * dh + oy);
      const parts = [name];
      if (tr.distanceM !== null) parts.push(`~${tr.distanceM.toFixed(0)} m`);
      if (tr.speedKmh !== null) parts.push(`${tr.speedKmh.toFixed(0)} km/h`);
      return {
        key: tr.id,
        left: l,
        top: t,
        width: Math.max(0, r - l),
        height: Math.max(0, b - t),
        label: parts.join(' · '),
        risk: tr.risk,
        isTarget: road.target === d,
      };
    });
  }, [dets, road, view]);

  // lane lines (same "cover" mapping as the boxes)
  const laneSegs = useMemo(() => {
    if (!lane || view.w === 0 || view.h === 0) return [];
    const scale = Math.max(view.w / dets.w, view.h / dets.h);
    const dw = dets.w * scale;
    const dh = dets.h * scale;
    const ox = (view.w - dw) / 2;
    const oy = (view.h - dh) / 2;
    return [lane.left, lane.right].map((l) => ({
      x0: l.x0 * dw + ox, y0: l.y0 * dh + oy, x1: l.x1 * dw + ox, y1: l.y1 * dh + oy,
    }));
  }, [lane, dets.w, dets.h, view]);

  const collision = road.level === 'COLLISION';
  const caution = road.level === 'CAUTION' && road.reason !== 'NONE';
  const hasTtc = road.ttcSeconds !== null;

  return (
    <>
      {laneSegs.map((sg, i) => {
        const dx = sg.x1 - sg.x0;
        const dy = sg.y1 - sg.y0;
        const len = Math.hypot(dx, dy);
        return (
          <View
            key={`lane${i}`}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: (sg.x0 + sg.x1) / 2 - len / 2,
              top: (sg.y0 + sg.y1) / 2 - 1,
              width: len,
              height: 2,
              backgroundColor: HUD.idle,
              transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
            }}
          />
        );
      })}

      {boxes.map((b) => {
        const color =
          b.risk === 'COLLISION' ? HUD.red
          : b.risk === 'CAUTION' ? HUD.amber
          : b.isTarget ? HUD.text
          : HUD.idle;
        return (
          <View
            key={b.key}
            pointerEvents="none"
            style={[styles.box, { left: b.left, top: b.top, width: b.width, height: b.height, borderColor: color }]}
          >
            <Text style={styles.label} numberOfLines={1}>{b.label}</Text>
          </View>
        );
      })}

      {showHud && hasTtc && (
        <View pointerEvents="none" style={styles.chip}>
          <Text style={styles.chipText}>
            TTC {road.ttcSeconds!.toFixed(1)} s
            {road.distanceMeters !== null ? `  ·  ${road.distanceMeters.toFixed(0)} m` : ''}
          </Text>
        </View>
      )}

      {showHud && (collision || caution) && (
        <View
          pointerEvents="none"
          style={[styles.banner, { backgroundColor: collision ? HUD.red : HUD.amber }]}
        >
          <Ionicons name="warning" size={24} color={collision ? '#FFFFFF' : HUD.ink} style={{ marginRight: 12 }} />
          <Text style={[styles.bannerText, { color: collision ? '#FFFFFF' : HUD.ink }]}>{road.message || 'Collision warning'}</Text>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  box: { position: 'absolute', borderWidth: 2, borderRadius: 6 },
  label: { color: HUD.text, fontSize: 11, lineHeight: 16, fontFamily: HUD_MONO, maxWidth: '100%', backgroundColor: HUD.glassStrong, alignSelf: 'flex-start', paddingHorizontal: 4, borderBottomRightRadius: 4 },
  chip: {
    position: 'absolute', top: 64, alignSelf: 'center', backgroundColor: HUD.glass, borderWidth: 1, borderColor: HUD.hairline,
    paddingHorizontal: 12, height: 36, justifyContent: 'center', borderRadius: 10,
  },
  chipText: { color: HUD.text, fontSize: 15, fontFamily: HUD_MONO, fontVariant: ['tabular-nums'] },
  banner: {
    position: 'absolute', top: 112, left: 12, right: 12, borderRadius: 24,
    paddingVertical: 16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center',
  },
  bannerText: { fontSize: 20, lineHeight: 24, fontWeight: '600', flexShrink: 1 },
});
