// src/screens/history/TripCard.tsx
// One finished trip: a glass card lit from below in the trip's status colour (green no
// events, amber road events, red drowsiness), with the counts as plain tabular figures.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';
import { formatDuration, type TripSummary } from '../../services/tripStore';
import { glass, Telltale } from '../../components/ui';
import { radius, type } from '../../theme/type';

function Stat({ label, value, colors, tone }: { label: string; value: number; colors: any; tone: string }) {
  return (
    <View style={[styles.stat, { backgroundColor: colors.raised, borderColor: colors.hairline }]}>
      <Text style={[styles.figure, { color: value > 0 ? tone : colors.text }]}>{value}</Text>
      <Text style={[type.caption, { color: colors.text2, marginTop: 8 }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

export default function TripCard({ trip: t, colors, onDelete }: { trip: TripSummary; colors: any; onDelete?: () => void }) {
  const when = new Date(t.startedAtIso);
  const total = t.drowsyEvents + t.hardBrakingEvents + t.nearMisses;
  const tone = t.drowsyEvents > 0 ? colors.danger : total > 0 ? colors.warning : colors.success;
  return (
    <View style={[glass(colors, radius.card, tone), styles.card]}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={[type.heading, { color: colors.text }]}>
            {when.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })}
          </Text>
          <View style={styles.metaRow}>
            <Ionicons name="time-outline" size={14} color={colors.text2} />
            <Text style={[type.meta, styles.metaText, { color: colors.text2 }]}>
              {when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {formatDuration(t.durationSec)}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Ionicons name="speedometer-outline" size={14} color={colors.text2} />
            <Text style={[type.meta, styles.metaText, { color: colors.text2 }]}>
              {t.avgSpeedKmh !== null ? `${t.distanceKm} km · avg ${t.avgSpeedKmh} · max ${t.maxSpeedKmh} km/h` : 'No GPS data'}
            </Text>
          </View>
        </View>
        <View style={[styles.status, { borderColor: colors.hairline, backgroundColor: colors.raised }]}>
          <Telltale lit color={tone} />
          <Text style={[type.caption, { color: colors.text, marginLeft: 8, fontWeight: '500' }]}>
            {total === 0 ? 'Clean' : `${total} event${total === 1 ? '' : 's'}`}
          </Text>
        </View>
      </View>

      <View style={styles.row}>
        <Stat label="Drowsy" value={t.drowsyEvents} colors={colors} tone={colors.danger} />
        <Stat label="Hard braking" value={t.hardBrakingEvents} colors={colors} tone={colors.warning} />
        <Stat label="Near misses" value={t.nearMisses} colors={colors} tone={colors.warning} />
      </View>
      {onDelete && (
        <Pressable onPress={onDelete} hitSlop={8} style={styles.del} accessibilityLabel="Delete trip">
          <Ionicons name="trash-outline" size={14} color={colors.danger} />
          <Text style={[type.caption, { color: colors.danger, fontWeight: '500', marginLeft: 4 }]}>Delete</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, marginBottom: 12 },
  head: { flexDirection: 'row', alignItems: 'flex-start' },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  metaText: { marginLeft: 6, flexShrink: 1 },
  status: { flexDirection: 'row', alignItems: 'center', height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, marginLeft: 8 },
  row: { flexDirection: 'row', marginTop: 20, gap: 8 },
  stat: { flex: 1, borderRadius: 16, borderWidth: 1, padding: 12 },
  figure: { fontSize: 28, lineHeight: 32, fontWeight: '400', fontVariant: ['tabular-nums'], includeFontPadding: false },
  del: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', marginTop: 12 },
});
