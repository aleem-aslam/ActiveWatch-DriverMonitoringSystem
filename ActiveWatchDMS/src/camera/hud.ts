// Colours for everything drawn over the live camera. The HUD is always dark glass over
// video, whatever the app theme. Neutrals match the app's dark ramp; red and amber are
// reserved for warnings, green only says "tracking is working".
import { Platform } from 'react-native';

export const HUD = {
  glass: 'rgba(11,13,20,0.78)',
  glassStrong: 'rgba(11,13,20,0.88)',
  hairline: 'rgba(238,240,245,0.10)',
  text: '#EEF0F5',
  text2: '#A3A9B8',
  muted: '#7A8296',
  ink: '#0B0D14', // text on amber
  red: '#E5484D',
  amber: '#E8A23A',
  green: '#4CC38A',
  idle: 'rgba(238,240,245,0.45)', // boxes and lines that carry no warning
  scrim: 'rgba(11,13,20,0.72)',
};

export const HUD_MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });
