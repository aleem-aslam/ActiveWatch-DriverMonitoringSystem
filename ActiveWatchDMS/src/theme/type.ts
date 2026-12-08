// Shared type, radius and motion values. Readings are large tabular figures
// in the system face; smaller figures use mono with tabular digits.
import { Easing, Platform, TextStyle } from 'react-native';

export const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

export const type = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '500' } as TextStyle,
  title: { fontSize: 28, lineHeight: 34, fontWeight: '500' } as TextStyle,
  heading: { fontSize: 17, lineHeight: 22, fontWeight: '500' } as TextStyle,
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' } as TextStyle,
  label: { fontSize: 15, lineHeight: 20, fontWeight: '500' } as TextStyle,
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' } as TextStyle,
  meta: { fontSize: 12, lineHeight: 16, fontFamily: MONO, fontVariant: ['tabular-nums'] } as TextStyle,
  reading: { fontSize: 28, lineHeight: 32, fontFamily: MONO, fontVariant: ['tabular-nums'] } as TextStyle,
  button: { fontSize: 15, lineHeight: 20, fontWeight: '500' } as TextStyle,
};

// Big rounded shapes, as in the references. Controls are pills.
export const radius = { tag: 8, control: 14, card: 24, panel: 32, pill: 999 };

export const motion = {
  easing: Easing.bezier(0.22, 1, 0.36, 1),
  fast: 180,
  enter: 420,
  stagger: 60,
  // a spring that settles without bouncing
  spring: { damping: 18, stiffness: 220, mass: 0.9 },
};
