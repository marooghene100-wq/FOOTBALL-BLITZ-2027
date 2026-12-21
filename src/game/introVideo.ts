export const OFFICIAL_INTRO_VIDEO_PATH = '/assets/aistudio/lv__20261211105939_3df3cf98.mp4';
export const PLAY_INTRO_STORAGE_KEY = 'fb2027_play_intro_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted storage environments
  }
  return null;
}

/**
 * Loads the persisted "Play Intro" setting.
 * Defaults to true (ON) on first launch so the official opening cinematic plays automatically.
 */
export function loadPlayIntroPreference(storage: StorageLike | null = getDefaultStorage()): boolean {
  if (!storage) return true;
  try {
    const raw = storage.getItem(PLAY_INTRO_STORAGE_KEY);
    if (raw === null) return true;
    if (raw === '0' || raw === 'false') return false;
    if (raw === '1' || raw === 'true') return true;
    return true;
  } catch {
    return true;
  }
}

/**
 * Persists the player's "Play Intro: ON/OFF" preference locally.
 */
export function savePlayIntroPreference(
  enabled: boolean,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(PLAY_INTRO_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore quota or privacy-mode storage errors
  }
}

/**
 * Pure launch gate determining whether the opening cinematic should run.
 * - Plays on first launch by default (when enabled).
 * - Skips when disabled in Settings.
 * - Never replays during the same launch session (e.g., when returning to the main menu).
 * - Never interferes with direct match autostart (?autostart=1).
 */
export function shouldPlayIntroOnLaunch(params: {
  enabled: boolean;
  isAutostart: boolean;
  alreadyPlayedInSession: boolean;
}): boolean {
  if (params.isAutostart) return false;
  if (params.alreadyPlayedInSession) return false;
  return params.enabled;
}

/**
 * Verifies whether the intro video asset URL resolves to a valid video stream
 * (rejecting 404s and SPA HTML fallbacks without downloading the file body).
 */
export async function checkIntroVideoAvailable(
  url: string = OFFICIAL_INTRO_VIDEO_PATH,
  fetchImpl: typeof fetch | undefined = typeof fetch !== 'undefined' ? fetch : undefined
): Promise<{ available: boolean; mimeType: string }> {
  if (!fetchImpl) return { available: false, mimeType: '' };
  try {
    const res = await fetchImpl(url, { method: 'HEAD', cache: 'no-store' });
    if (!res.ok) return { available: false, mimeType: '' };
    const ct = (res.headers.get('content-type') ?? '').toLowerCase();
    if (!ct.startsWith('video/') && ct !== 'application/octet-stream') {
      return { available: false, mimeType: '' };
    }
    const contentLengthHeader = res.headers.get('content-length');
    if (contentLengthHeader !== null && Number(contentLengthHeader) === 0) {
      return { available: false, mimeType: '' };
    }
    return { available: true, mimeType: ct || 'video/mp4' };
  } catch {
    return { available: false, mimeType: '' };
  }
}
