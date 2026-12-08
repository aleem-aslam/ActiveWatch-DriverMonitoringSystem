// Theme: the user picks System, Light or Dark. "System" follows the phone and updates
// live when the phone switches. The choice is kept on the phone in a small file.
import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import RNFS from 'react-native-fs';
import { getColors, ThemeColors } from './colors';

export type ThemePref = 'system' | 'light' | 'dark';

interface ThemeContextType {
  mode: 'light' | 'dark'; // what is shown now
  pref: ThemePref; // what the user chose
  colors: ThemeColors;
  setPref: (p: ThemePref) => void;
  toggleTheme: () => void; // kept for older callers
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);
const FILE = `${RNFS.DocumentDirectoryPath}/theme-pref.txt`;

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref>('system');

  useEffect(() => {
    RNFS.readFile(FILE, 'utf8')
      .then((v) => {
        if (v === 'light' || v === 'dark' || v === 'system') setPrefState(v);
      })
      .catch(() => {}); // no file yet: keep "system"
  }, []);

  const setPref = (p: ThemePref) => {
    setPrefState(p);
    RNFS.writeFile(FILE, p, 'utf8').catch((e) => console.warn('[theme] not saved', e));
  };

  const mode: 'light' | 'dark' = pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref;
  const toggleTheme = () => setPref(mode === 'dark' ? 'light' : 'dark');

  return (
    <ThemeContext.Provider value={{ mode, pref, colors: getColors(mode === 'dark'), setPref, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside ThemeProvider');
  return context;
}
