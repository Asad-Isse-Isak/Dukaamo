import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { colors } from '@dukaamo/design-tokens';

export type ThemeMode = 'light' | 'dark';

const THEME_KEY = 'dukaamo_mobile_theme';
const memoryStore = new Map<string, string>();

async function readStoredMode(): Promise<string | null> {
  if (Platform.OS === 'web') return memoryStore.get(THEME_KEY) ?? null;
  return SecureStore.getItemAsync(THEME_KEY);
}

async function writeStoredMode(value: string): Promise<void> {
  if (Platform.OS === 'web') {
    memoryStore.set(THEME_KEY, value);
    return;
  }
  await SecureStore.setItemAsync(THEME_KEY, value);
}

type TokenColors = { [K in keyof typeof colors]: string };

/**
 * Theme palette. It exposes every design-token color key (so screens can switch
 * `colors.x` -> `theme.x` one-for-one) plus a small set of friendly semantic
 * aliases used by the account screens.
 */
export type ThemePalette = TokenColors & {
  mode: ThemeMode;
  isDark: boolean;
  text: string;
  textMuted: string;
  primary: string;
  accent: string;
  surfaceMuted: string;
  danger: string;
};

const lightPalette: ThemePalette = {
  mode: 'light',
  isDark: false,
  ...colors,
  text: colors.darkNavy,
  textMuted: colors.mutedText,
  primary: colors.primaryEmerald,
  accent: colors.accentGreen,
  surfaceMuted: colors.softMint,
  danger: colors.error,
};

const darkPalette: ThemePalette = {
  mode: 'dark',
  isDark: true,
  ...colors,
  background: '#0B1220',
  surface: '#111C2E',
  softMint: '#11251F',
  darkNavy: '#F1F5F9',
  primaryText: '#F1F5F9',
  secondaryText: '#CBD5E1',
  mutedText: '#94A3B8',
  neutralGray: '#334155',
  border: '#1F2A3A',
  mintBorder: '#1E4D3D',
  primaryEmerald: '#10B981',
  accentGreen: '#34D399',
  error: '#F87171',
  dangerSurface: '#3B1D1D',
  success: '#34D399',
  warning: '#FBBF24',
  warningSurface: '#3B2F12',
  information: '#38BDF8',
  infoSurface: '#0E2A3A',
  disabled: '#475569',
  inverseText: '#0B1220',
  text: '#F1F5F9',
  textMuted: '#94A3B8',
  primary: '#10B981',
  accent: '#34D399',
  surfaceMuted: '#11251F',
  danger: '#F87171',
};

type ThemeContextValue = {
  theme: ThemePalette;
  mode: ThemeMode;
  isDark: boolean;
  setMode: (mode: ThemeMode) => void;
  toggle: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('light');

  useEffect(() => {
    let active = true;
    void readStoredMode().then((stored) => {
      if (active && (stored === 'light' || stored === 'dark')) {
        setModeState(stored);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    void writeStoredMode(next);
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const theme = mode === 'dark' ? darkPalette : lightPalette;
    return {
      theme,
      mode,
      isDark: theme.isDark,
      setMode,
      toggle: () => setMode(mode === 'dark' ? 'light' : 'dark'),
    };
  }, [mode, setMode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

const fallbackTheme: ThemeContextValue = {
  theme: lightPalette,
  mode: 'light',
  isDark: false,
  setMode: () => undefined,
  toggle: () => undefined,
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext) ?? fallbackTheme;
}
