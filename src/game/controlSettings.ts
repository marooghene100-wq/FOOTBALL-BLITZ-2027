import { useSyncExternalStore } from 'react';

export interface ControlLayoutSettings {
  /** Scale multiplier for right-side action buttons (0.85 .. 1.25) */
  buttonScale: number;
  /** Scale multiplier for the left virtual joystick (0.85 .. 1.25) */
  joystickScale: number;
  /** Extra vertical margin above the bottom edge in px (-8 .. 28) */
  bottomOffsetPx: number;
  /** Extra horizontal inset from left/right screen edges in px (-6 .. 24) */
  sideOffsetPx: number;
}

export const DEFAULT_CONTROL_LAYOUT_SETTINGS: ControlLayoutSettings = {
  buttonScale: 1.0,
  joystickScale: 1.0,
  bottomOffsetPx: 0,
  sideOffsetPx: 0,
};

const STORAGE_KEY = 'football_blitz_2027_control_layout_v1';

function clampNum(v: number, lo: number, hi: number, fallback: number): number {
  if (!Number.isFinite(v)) return fallback;
  return Math.max(lo, Math.min(hi, v));
}

export function normalizeControlLayoutSettings(
  raw?: Partial<ControlLayoutSettings> | null
): ControlLayoutSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CONTROL_LAYOUT_SETTINGS };
  }
  return {
    buttonScale: Math.round(clampNum(Number(raw.buttonScale), 0.85, 1.25, 1.0) * 100) / 100,
    joystickScale: Math.round(clampNum(Number(raw.joystickScale), 0.85, 1.25, 1.0) * 100) / 100,
    bottomOffsetPx: Math.round(clampNum(Number(raw.bottomOffsetPx), -8, 28, 0)),
    sideOffsetPx: Math.round(clampNum(Number(raw.sideOffsetPx), -6, 24, 0)),
  };
}

let cachedSettings: ControlLayoutSettings = loadControlLayoutSettings();
const listeners = new Set<() => void>();

export function loadControlLayoutSettings(): ControlLayoutSettings {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_CONTROL_LAYOUT_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONTROL_LAYOUT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ControlLayoutSettings>;
    return normalizeControlLayoutSettings(parsed);
  } catch {
    return { ...DEFAULT_CONTROL_LAYOUT_SETTINGS };
  }
}

export function getControlLayoutSettings(): ControlLayoutSettings {
  return cachedSettings;
}

export function updateControlLayoutSettings(
  patch: Partial<ControlLayoutSettings>
): ControlLayoutSettings {
  cachedSettings = normalizeControlLayoutSettings({ ...cachedSettings, ...patch });
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cachedSettings));
    } catch {
      // Ignore storage quota or private mode issues
    }
  }
  for (const listener of listeners) {
    listener();
  }
  return cachedSettings;
}

export function resetControlLayoutSettings(): ControlLayoutSettings {
  return updateControlLayoutSettings(DEFAULT_CONTROL_LAYOUT_SETTINGS);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useControlLayoutSettings(): {
  settings: ControlLayoutSettings;
  updateSettings: (patch: Partial<ControlLayoutSettings>) => void;
  resetSettings: () => void;
} {
  const settings = useSyncExternalStore(
    subscribe,
    getControlLayoutSettings,
    () => DEFAULT_CONTROL_LAYOUT_SETTINGS
  );
  return {
    settings,
    updateSettings: (patch) => {
      updateControlLayoutSettings(patch);
    },
    resetSettings: () => {
      resetControlLayoutSettings();
    },
  };
}

/**
 * Classifies a touch gesture on the defensive Tackle button into either a
 * Tap (Standing Tackle) or Swipe Up (Slide Tackle), accounting for rotated landscape mode.
 */
export function classifyTackleTouchGesture(
  dxScreen: number,
  dyScreen: number,
  rotated: boolean,
  thresholdPx = 22
): 'standing' | 'slide' {
  // In normal orientation, swiping up is negative screen Y.
  // In rotated (+90deg CW) landscape mode, logical "up" points toward +screen X.
  const logicalUpDelta = rotated ? dxScreen : -dyScreen;
  const logicalHorizDelta = rotated ? Math.abs(dyScreen) : Math.abs(dxScreen);
  if (logicalUpDelta >= thresholdPx && logicalUpDelta >= logicalHorizDelta * 0.72) {
    return 'slide';
  }
  return 'standing';
}
