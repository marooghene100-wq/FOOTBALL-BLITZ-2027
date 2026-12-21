import { useEffect, useState } from 'react';

export type GraphicsPresetId = 'low' | 'medium' | 'high' | 'ultra';
export type ShadowQuality = 'off' | 'low' | 'medium' | 'high' | 'ultra';
export type CrowdQuality = 'low' | 'medium' | 'high' | 'ultra';
export type TextureQuality = 'low' | 'medium' | 'high' | 'ultra';
export type ResolutionScale = 'low' | 'medium' | 'high' | 'native';
export type VisualEffectsQuality = 'low' | 'medium' | 'high' | 'ultra';
export type EnvironmentalDetailQuality = 'low' | 'medium' | 'high' | 'ultra';
export type LightingMood = 'auto' | 'day' | 'dusk' | 'night';

export interface GraphicsSettings {
  preset: GraphicsPresetId | 'custom';
  shadowQuality: ShadowQuality;
  crowdQuality: CrowdQuality;
  textureQuality: TextureQuality;
  environmentalDetail: EnvironmentalDetailQuality;
  resolutionScale: ResolutionScale;
  visualEffects: VisualEffectsQuality;
  lightingMood: LightingMood;
}

export interface GraphicsPresetDefinition {
  id: GraphicsPresetId;
  label: string;
  shortDesc: string;
  settings: Omit<GraphicsSettings, 'preset' | 'lightingMood'>;
}

export const GRAPHICS_PRESETS: Readonly<Record<GraphicsPresetId, GraphicsPresetDefinition>> = {
  low: {
    id: 'low',
    label: 'Low',
    shortDesc: 'Best battery & smooth 60 FPS on entry-level Android devices',
    settings: {
      shadowQuality: 'low',
      crowdQuality: 'low',
      textureQuality: 'low',
      environmentalDetail: 'low',
      resolutionScale: 'low',
      visualEffects: 'low',
    },
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    shortDesc: 'Balanced visual detail & steady framerate for mobile play',
    settings: {
      shadowQuality: 'medium',
      crowdQuality: 'medium',
      textureQuality: 'medium',
      environmentalDetail: 'medium',
      resolutionScale: 'medium',
      visualEffects: 'medium',
    },
  },
  high: {
    id: 'high',
    label: 'High',
    shortDesc: 'Crisp textures, full player detail, directional shadows & rich crowds',
    settings: {
      shadowQuality: 'high',
      crowdQuality: 'high',
      textureQuality: 'high',
      environmentalDetail: 'high',
      resolutionScale: 'high',
      visualEffects: 'high',
    },
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    shortDesc: 'Showpiece volumetric lighting, soft dual shadows, glossy turf, camera flashes & dense crowds',
    settings: {
      shadowQuality: 'ultra',
      crowdQuality: 'ultra',
      textureQuality: 'ultra',
      environmentalDetail: 'ultra',
      resolutionScale: 'native',
      visualEffects: 'ultra',
    },
  },
};

export const GRAPHICS_PRESET_ORDER: readonly GraphicsPresetId[] = [
  'low',
  'medium',
  'high',
  'ultra',
];

export interface DeviceCapabilityInfo {
  isMobile: boolean;
  isAndroid: boolean;
  cores: number;
  memoryGb: number | null;
  dpr: number;
  recommendedPreset: GraphicsPresetId;
  reason: string;
}

export function detectDeviceGraphicsProfile(): DeviceCapabilityInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isMobile: false,
      isAndroid: false,
      cores: 4,
      memoryGb: null,
      dpr: 1,
      recommendedPreset: 'high',
      reason: 'Desktop default',
    };
  }

  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const isMobile = isAndroid || /iPhone|iPad|iPod|Mobile|webOS/i.test(ua);
  const cores = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency > 0
    ? navigator.hardwareConcurrency
    : isMobile
      ? 4
      : 8;
  const navMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const memoryGb = typeof navMem === 'number' && navMem > 0 ? navMem : null;
  const dpr = Math.max(1, window.devicePixelRatio || 1);

  if (isAndroid) {
    if ((memoryGb !== null && memoryGb <= 3) || cores <= 4) {
      return {
        isMobile,
        isAndroid,
        cores,
        memoryGb,
        dpr,
        recommendedPreset: 'low',
        reason: 'Optimised for smooth Android performance',
      };
    }
    if ((memoryGb !== null && memoryGb <= 6) || cores <= 6) {
      return {
        isMobile,
        isAndroid,
        cores,
        memoryGb,
        dpr,
        recommendedPreset: 'medium',
        reason: 'Balanced for Android display & thermals',
      };
    }
    return {
      isMobile,
      isAndroid,
      cores,
      memoryGb,
      dpr,
      recommendedPreset: 'high',
      reason: 'High-performance Android device detected',
    };
  }

  if (isMobile) {
    return {
      isMobile,
      isAndroid,
      cores,
      memoryGb,
      dpr,
      recommendedPreset: cores >= 6 ? 'high' : 'medium',
      reason: 'Tuned for mobile screen & battery',
    };
  }

  if (cores <= 2 || (memoryGb !== null && memoryGb <= 2)) {
    return {
      isMobile,
      isAndroid,
      cores,
      memoryGb,
      dpr,
      recommendedPreset: 'medium',
      reason: 'Balanced for hardware capacity',
    };
  }

  return {
    isMobile,
    isAndroid,
    cores,
    memoryGb,
    dpr,
    recommendedPreset: cores >= 8 && dpr >= 1.5 ? 'ultra' : 'high',
    reason: 'Recommended for this display',
  };
}

export function buildSettingsFromPreset(
  preset: GraphicsPresetId,
  lightingMood: LightingMood = 'auto'
): GraphicsSettings {
  const def = GRAPHICS_PRESETS[preset] ?? GRAPHICS_PRESETS.high;
  return {
    preset,
    ...def.settings,
    lightingMood,
  };
}

export function inferPresetFromSettings(
  s: Omit<GraphicsSettings, 'preset'>
): GraphicsPresetId | 'custom' {
  for (const id of GRAPHICS_PRESET_ORDER) {
    const p = GRAPHICS_PRESETS[id].settings;
    if (
      p.shadowQuality === s.shadowQuality &&
      p.crowdQuality === s.crowdQuality &&
      p.textureQuality === s.textureQuality &&
      p.environmentalDetail === s.environmentalDetail &&
      p.resolutionScale === s.resolutionScale &&
      p.visualEffects === s.visualEffects
    ) {
      return id;
    }
  }
  return 'custom';
}

export function getEffectiveCanvasDpr(
  settings: GraphicsSettings,
  nativeDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
  isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '')
): number {
  const safeNative = Math.max(1, Math.min(3, Number.isFinite(nativeDpr) ? nativeDpr : 1));
  switch (settings.resolutionScale) {
    case 'low':
      return Math.min(safeNative, 1.0);
    case 'medium':
      return Math.min(safeNative, 1.25);
    case 'high':
      return Math.min(safeNative, isAndroid ? 1.55 : 1.75);
    case 'native':
    default:
      // Cap at 2.0 on Android and 2.25 on desktop so ultra-dense mobile screens never stall GPU fill-rate
      return Math.min(safeNative, isAndroid ? 2.0 : 2.25);
  }
}

const STORAGE_KEY = 'fb2027_graphics_settings_v1';

const VALID_SHADOWS = new Set<ShadowQuality>(['off', 'low', 'medium', 'high', 'ultra']);
const VALID_CROWD = new Set<CrowdQuality>(['low', 'medium', 'high', 'ultra']);
const VALID_TEXTURES = new Set<TextureQuality>(['low', 'medium', 'high', 'ultra']);
const VALID_ENV_DETAIL = new Set<EnvironmentalDetailQuality>(['low', 'medium', 'high', 'ultra']);
const VALID_RES = new Set<ResolutionScale>(['low', 'medium', 'high', 'native']);
const VALID_FX = new Set<VisualEffectsQuality>(['low', 'medium', 'high', 'ultra']);
const VALID_MOOD = new Set<LightingMood>(['auto', 'day', 'dusk', 'night']);

export function normalizeGraphicsSettings(
  raw: Partial<GraphicsSettings> | null | undefined,
  fallbackPreset: GraphicsPresetId = 'high'
): GraphicsSettings {
  const base = buildSettingsFromPreset(fallbackPreset, 'auto');
  if (!raw || typeof raw !== 'object') return base;

  const shadowQuality = VALID_SHADOWS.has(raw.shadowQuality as ShadowQuality)
    ? (raw.shadowQuality as ShadowQuality)
    : base.shadowQuality;
  const crowdQuality = VALID_CROWD.has(raw.crowdQuality as CrowdQuality)
    ? (raw.crowdQuality as CrowdQuality)
    : base.crowdQuality;
  const textureQuality = VALID_TEXTURES.has(raw.textureQuality as TextureQuality)
    ? (raw.textureQuality as TextureQuality)
    : base.textureQuality;
  const environmentalDetail = VALID_ENV_DETAIL.has(
    raw.environmentalDetail as EnvironmentalDetailQuality
  )
    ? (raw.environmentalDetail as EnvironmentalDetailQuality)
    : textureQuality;
  const resolutionScale = VALID_RES.has(raw.resolutionScale as ResolutionScale)
    ? (raw.resolutionScale as ResolutionScale)
    : base.resolutionScale;
  const visualEffects = VALID_FX.has(raw.visualEffects as VisualEffectsQuality)
    ? (raw.visualEffects as VisualEffectsQuality)
    : base.visualEffects;
  const lightingMood = VALID_MOOD.has(raw.lightingMood as LightingMood)
    ? (raw.lightingMood as LightingMood)
    : base.lightingMood;

  const core = {
    shadowQuality,
    crowdQuality,
    textureQuality,
    environmentalDetail,
    resolutionScale,
    visualEffects,
    lightingMood,
  };

  return {
    preset: inferPresetFromSettings(core),
    ...core,
  };
}

export function loadGraphicsSettings(): GraphicsSettings {
  const rec = detectDeviceGraphicsProfile().recommendedPreset;
  if (typeof window === 'undefined') {
    return buildSettingsFromPreset(rec);
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildSettingsFromPreset(rec);
    const parsed = JSON.parse(raw) as Partial<GraphicsSettings>;
    return normalizeGraphicsSettings(parsed, rec);
  } catch {
    return buildSettingsFromPreset(rec);
  }
}

export function saveGraphicsSettings(settings: GraphicsSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

type Listener = (next: GraphicsSettings) => void;

class GraphicsSettingsStore {
  private current: GraphicsSettings;
  private listeners = new Set<Listener>();

  constructor() {
    this.current = loadGraphicsSettings();
  }

  get(): GraphicsSettings {
    return this.current;
  }

  setPreset(preset: GraphicsPresetId): GraphicsSettings {
    const next = buildSettingsFromPreset(preset, this.current.lightingMood);
    this.commit(next);
    return next;
  }

  update(patch: Partial<Omit<GraphicsSettings, 'preset'>>): GraphicsSettings {
    const merged = {
      shadowQuality: patch.shadowQuality ?? this.current.shadowQuality,
      crowdQuality: patch.crowdQuality ?? this.current.crowdQuality,
      textureQuality: patch.textureQuality ?? this.current.textureQuality,
      environmentalDetail: patch.environmentalDetail ?? this.current.environmentalDetail,
      resolutionScale: patch.resolutionScale ?? this.current.resolutionScale,
      visualEffects: patch.visualEffects ?? this.current.visualEffects,
      lightingMood: patch.lightingMood ?? this.current.lightingMood,
    };
    const next: GraphicsSettings = {
      preset: inferPresetFromSettings(merged),
      ...merged,
    };
    this.commit(next);
    return next;
  }

  resetToRecommended(): GraphicsSettings {
    const rec = detectDeviceGraphicsProfile().recommendedPreset;
    const next = buildSettingsFromPreset(rec, 'auto');
    this.commit(next);
    return next;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private commit(next: GraphicsSettings): void {
    this.current = next;
    saveGraphicsSettings(next);
    this.listeners.forEach((fn) => fn(next));
  }
}

export const graphicsSettingsStore = new GraphicsSettingsStore();

export function useGraphicsSettings(): {
  settings: GraphicsSettings;
  deviceProfile: DeviceCapabilityInfo;
  setPreset: (preset: GraphicsPresetId) => void;
  updateSetting: (patch: Partial<Omit<GraphicsSettings, 'preset'>>) => void;
  resetToRecommended: () => void;
} {
  const [settings, setSettings] = useState<GraphicsSettings>(() => graphicsSettingsStore.get());
  const [deviceProfile] = useState<DeviceCapabilityInfo>(() => detectDeviceGraphicsProfile());

  useEffect(() => {
    return graphicsSettingsStore.subscribe(setSettings);
  }, []);

  return {
    settings,
    deviceProfile,
    setPreset: (preset) => {
      graphicsSettingsStore.setPreset(preset);
    },
    updateSetting: (patch) => {
      graphicsSettingsStore.update(patch);
    },
    resetToRecommended: () => {
      graphicsSettingsStore.resetToRecommended();
    },
  };
}
