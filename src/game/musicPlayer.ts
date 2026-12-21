import { useSyncExternalStore } from 'react';
import { soundEngine } from './audio';
import type { AppScreen } from './types';

// ============================================================================
// OFFICIAL FOOTBALL BLITZ 2027 SOUNDTRACKS (REAL UPLOADED AUDIO FILES)
// ============================================================================

export type MusicTrackSource = 'official' | 'imported';

export type MusicMediaKind = 'audio' | 'video';

export type MusicArtworkTheme =
  | 'no-limits'
  | 'this-is-our-time'
  | 'from-the-bottom'
  | 'cant-slow-down'
  | 'we-own-the-night'
  | 'custom'
  | 'video-audio';

export type MusicLibrarySection = 'soundtracks' | 'my-music' | 'favourites';

export type MusicPlaybackMode = 'shuffle' | 'loop-playlist' | 'loop-track';

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  genre: string;
  durationSec: number;
  source: MusicTrackSource;
  /** 'video' when imported from a video file to play its audio track offline */
  mediaKind?: MusicMediaKind;
  /** Root-relative static asset path for official tracks; undefined for IndexedDB imported tracks */
  assetUrl?: string;
  coverGradient: string;
  artworkTheme: MusicArtworkTheme;
  mimeType?: string;
  fileName?: string;
  sizeBytes?: number;
  addedAt?: number;
}

export const DEFAULT_SOUNDTRACK_ID = 'no-limits';

export const OFFICIAL_SOUNDTRACKS: readonly MusicTrack[] = [
  {
    id: 'no-limits',
    title: 'NO LIMITS',
    artist: 'Football Blitz 2027',
    genre: 'Stadium Anthem',
    durationSec: 153,
    source: 'official',
    assetUrl: '/assets/aistudio/Stand_Our_Ground_ac1d91d0.mp3',
    coverGradient: 'linear-gradient(135deg, #f59e0b 0%, #dc2626 54%, #0b1629 100%)',
    artworkTheme: 'no-limits',
    mimeType: 'audio/mpeg',
  },
  {
    id: 'this-is-our-time',
    title: 'THIS IS OUR TIME',
    artist: 'Football Blitz 2027',
    genre: 'Floodlight Anthem',
    durationSec: 160,
    source: 'official',
    assetUrl: '/assets/aistudio/Under_The_Floodlights_d157e1f5.mp3',
    coverGradient: 'linear-gradient(135deg, #0ea5e9 0%, #1d4ed8 58%, #091326 100%)',
    artworkTheme: 'this-is-our-time',
    mimeType: 'audio/mpeg',
  },
  {
    id: 'from-the-bottom',
    title: 'FROM THE BOTTOM',
    artist: 'Football Blitz 2027',
    genre: 'Career Rise',
    durationSec: 176,
    source: 'official',
    assetUrl: '/assets/aistudio/Born_For_The_Moment_a037afba.mp3',
    coverGradient: 'linear-gradient(135deg, #10b981 0%, #0f766e 56%, #071821 100%)',
    artworkTheme: 'from-the-bottom',
    mimeType: 'audio/mpeg',
  },
  {
    id: 'cant-slow-down',
    title: "CAN'T SLOW DOWN",
    artist: 'Football Blitz 2027',
    genre: 'Matchday Rush',
    durationSec: 156,
    source: 'official',
    assetUrl: '/assets/aistudio/Gold_on_the_Floor_3bf06623.mp3',
    coverGradient: 'linear-gradient(135deg, #eab308 0%, #ea580c 56%, #14111d 100%)',
    artworkTheme: 'cant-slow-down',
    mimeType: 'audio/mpeg',
  },
  {
    id: 'we-own-the-night',
    title: 'WE OWN THE NIGHT',
    artist: 'Football Blitz 2027',
    genre: 'Night Arena',
    durationSec: 166,
    source: 'official',
    assetUrl: '/assets/aistudio/The_Final_Whistle_1cbae6bc.mp3',
    coverGradient: 'linear-gradient(135deg, #6366f1 0%, #7c3aed 56%, #0b0f24 100%)',
    artworkTheme: 'we-own-the-night',
    mimeType: 'audio/mpeg',
  },
] as const;

export const ACCEPTED_AUDIO_EXTENSIONS = [
  '.mp3',
  '.wav',
  '.aac',
  '.m4a',
  '.ogg',
  '.flac',
  '.opus',
  '.webm',
] as const;

export const ACCEPTED_VIDEO_EXTENSIONS = [
  '.mp4',
  '.mov',
  '.m4v',
  '.webm',
  '.mkv',
  '.3gp',
  '.ogv',
] as const;

export const VIDEO_FILE_INPUT_ACCEPT =
  'video/*,.mp4,.mov,.m4v,.webm,.mkv,.3gp,.ogv';

export const AUDIO_FILE_INPUT_ACCEPT =
  'audio/*,video/*,.mp3,.wav,.aac,.m4a,.ogg,.flac,.opus,.webm,.mp4,.mov,.m4v,.mkv,.3gp,.ogv';

const CUSTOM_COVER_GRADIENTS = [
  'linear-gradient(135deg, #0ea5e9 0%, #1e3a8a 100%)',
  'linear-gradient(135deg, #14b8a6 0%, #0f172a 100%)',
  'linear-gradient(135deg, #f97316 0%, #7c2d12 100%)',
  'linear-gradient(135deg, #ec4899 0%, #4c1d95 100%)',
  'linear-gradient(135deg, #22c55e 0%, #14532d 100%)',
  'linear-gradient(135deg, #a855f7 0%, #1e1b4b 100%)',
] as const;

// ============================================================================
// PERSISTENT AUDIO SETTINGS
// ============================================================================

export const MUSIC_SETTINGS_STORAGE_KEY = 'fb2027_music_settings_v1';

export interface MusicSettings {
  selectedTrackId: string;
  musicEnabled: boolean;
  musicVolume: number;
  sfxVolume: number;
  playMusicInMatches: boolean;
  continueMusicWhenPaused: boolean;
  showInMatchMusicButton: boolean;
  favouriteTrackIds: string[];
  playbackMode: MusicPlaybackMode;
}

export const DEFAULT_MUSIC_SETTINGS: MusicSettings = {
  selectedTrackId: DEFAULT_SOUNDTRACK_ID,
  musicEnabled: true,
  musicVolume: 0.7,
  sfxVolume: 0.85,
  playMusicInMatches: false,
  continueMusicWhenPaused: false,
  showInMatchMusicButton: false,
  favouriteTrackIds: [],
  playbackMode: 'shuffle',
};

function clamp01(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

export function isOfficialTrackId(trackId: string): boolean {
  return OFFICIAL_SOUNDTRACKS.some((t) => t.id === trackId);
}

/**
 * Safely migrates any legacy track IDs (e.g. the-champions, matchday, after-dark,
 * the-dream, trk_tunnel, trk_champions) to the 5-track official Football Blitz 2027 soundtrack.
 */
export function normalizeOfficialTrackId(trackId: string | undefined | null): string {
  if (!trackId) return DEFAULT_SOUNDTRACK_ID;
  if (isOfficialTrackId(trackId)) return trackId;
  if (trackId.startsWith('custom_')) return trackId;
  switch (trackId) {
    case 'the-champions':
    case 'trk_champions':
      return 'no-limits';
    case 'matchday':
    case 'trk_sprint':
    case 'trk_tunnel':
      return 'cant-slow-down';
    case 'after-dark':
      return 'we-own-the-night';
    case 'the-dream':
    case 'trk_recovery':
      return 'from-the-bottom';
    default:
      return DEFAULT_SOUNDTRACK_ID;
  }
}

export function isMatchAudioExclusiveScene(screen: AppScreen | null): boolean {
  return screen === 'playing' || screen === 'paused' || screen === 'gameover';
}

export function loadMusicSettings(storage?: Pick<Storage, 'getItem'>): MusicSettings {
  try {
    const store =
      storage ?? (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);
    if (!store) return { ...DEFAULT_MUSIC_SETTINGS };
    const raw = store.getItem(MUSIC_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_MUSIC_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<MusicSettings>;
    const isLegacyV1Schema = typeof parsed.musicEnabled !== 'boolean';
    const parsedMode =
      parsed.playbackMode === 'shuffle' ||
      parsed.playbackMode === 'loop-playlist' ||
      parsed.playbackMode === 'loop-track'
        ? parsed.playbackMode
        : DEFAULT_MUSIC_SETTINGS.playbackMode;

    return {
      selectedTrackId: normalizeOfficialTrackId(parsed.selectedTrackId),
      musicEnabled:
        typeof parsed.musicEnabled === 'boolean'
          ? parsed.musicEnabled
          : DEFAULT_MUSIC_SETTINGS.musicEnabled,
      musicVolume: clamp01(parsed.musicVolume, DEFAULT_MUSIC_SETTINGS.musicVolume),
      sfxVolume: clamp01(parsed.sfxVolume, DEFAULT_MUSIC_SETTINGS.sfxVolume),
      // Active football matches stay strictly dedicated to stadium atmosphere & gameplay SFX
      playMusicInMatches: false,
      continueMusicWhenPaused: false,
      showInMatchMusicButton: false,
      favouriteTrackIds: Array.isArray(parsed.favouriteTrackIds)
        ? Array.from(
            new Set(
              parsed.favouriteTrackIds
                .filter((id): id is string => typeof id === 'string' && id.length > 0)
                .map((id) => normalizeOfficialTrackId(id))
            )
          )
        : [],
      // Upgrade legacy single-track loop default to random non-repeating rotation
      playbackMode: isLegacyV1Schema && parsedMode === 'loop-track' ? 'shuffle' : parsedMode,
    };
  } catch {
    return { ...DEFAULT_MUSIC_SETTINGS };
  }
}

export function saveMusicSettings(
  settings: MusicSettings,
  storage?: Pick<Storage, 'setItem'>
): void {
  try {
    const store =
      storage ?? (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);
    if (!store) return;
    store.setItem(MUSIC_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / private mode failures cleanly
  }
}

// ============================================================================
// METADATA & FILE VALIDATION HELPERS (OFFLINE, ZERO EXTERNAL DEPS)
// ============================================================================

export function formatMusicTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function isSupportedAudioFile(file: Pick<File, 'name' | 'type' | 'size'>): boolean {
  if (!file || typeof file.size !== 'number' || file.size <= 0) return false;
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('audio/')) return true;
  if (mime.startsWith('video/')) return false;
  const lowerName = (file.name || '').toLowerCase();
  return ACCEPTED_AUDIO_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
}

export function isSupportedVideoFile(file: Pick<File, 'name' | 'type' | 'size'>): boolean {
  if (!file || typeof file.size !== 'number' || file.size <= 0) return false;
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('video/')) return true;
  if (mime.startsWith('audio/')) return false;
  const lowerName = (file.name || '').toLowerCase();
  return ACCEPTED_VIDEO_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
}

export function isSupportedMediaFile(file: Pick<File, 'name' | 'type' | 'size'>): boolean {
  return isSupportedAudioFile(file) || isSupportedVideoFile(file);
}

export function parseAudioFilenameMetadata(fileName: string): { title: string; artist: string } {
  const baseName = (fileName || 'Untitled Track')
    .replace(/^.*[\\/]/, '')
    .replace(/\.[^/.]+$/, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!baseName) {
    return { title: 'Untitled Track', artist: 'My Music' };
  }

  const dashSplit = baseName.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2 && dashSplit[0].length >= 2 && dashSplit[1].length >= 2) {
    return {
      artist: dashSplit[0].trim(),
      title: dashSplit.slice(1).join(' - ').trim(),
    };
  }

  return {
    title: baseName,
    artist: 'My Music',
  };
}

function decodeId3TextFrame(bytes: Uint8Array): string {
  if (bytes.length <= 1) return '';
  const encoding = bytes[0];
  const payload = bytes.subarray(1);
  try {
    if (encoding === 0 || encoding === 3) {
      const decoder = new TextDecoder(encoding === 3 ? 'utf-8' : 'iso-8859-1');
      return decoder.decode(payload).replace(/\0+$/g, '').trim();
    }
    if (encoding === 1 || encoding === 2) {
      const hasBomLE = payload.length >= 2 && payload[0] === 0xff && payload[1] === 0xfe;
      const hasBomBE = payload.length >= 2 && payload[0] === 0xfe && payload[1] === 0xff;
      const encodingName =
        encoding === 2 || hasBomBE ? 'utf-16be' : hasBomLE ? 'utf-16le' : 'utf-16le';
      const startOffset = hasBomLE || hasBomBE ? 2 : 0;
      const decoder = new TextDecoder(encodingName);
      return decoder.decode(payload.subarray(startOffset)).replace(/\0+$/g, '').trim();
    }
  } catch {
    // Fallback gracefully
  }
  return '';
}

/**
 * Lightweight offline ID3v2.3 / ID3v2.4 header parser to read embedded track title (TIT2)
 * and artist (TPE1) from imported MP3 files without loading the whole file into memory.
 */
export async function extractId3MetadataFromBlob(
  blob: Blob
): Promise<{ title?: string; artist?: string }> {
  try {
    const slice = blob.slice(0, Math.min(blob.size, 65536));
    const buf = new Uint8Array(await slice.arrayBuffer());
    if (buf.length < 10 || buf[0] !== 0x49 || buf[1] !== 0x44 || buf[2] !== 0x33) {
      return {};
    }
    const versionMajor = buf[3];
    if (versionMajor !== 3 && versionMajor !== 4) return {};
    const tagSize =
      ((buf[6] & 0x7f) << 21) |
      ((buf[7] & 0x7f) << 14) |
      ((buf[8] & 0x7f) << 7) |
      (buf[9] & 0x7f);
    const limit = Math.min(buf.length, 10 + tagSize);

    let offset = 10;
    let title: string | undefined;
    let artist: string | undefined;

    while (offset + 10 <= limit) {
      const frameId = String.fromCharCode(
        buf[offset],
        buf[offset + 1],
        buf[offset + 2],
        buf[offset + 3]
      );
      if (!/^[A-Z0-9]{4}$/.test(frameId)) break;
      const frameSize =
        versionMajor === 4
          ? ((buf[offset + 4] & 0x7f) << 21) |
            ((buf[offset + 5] & 0x7f) << 14) |
            ((buf[offset + 6] & 0x7f) << 7) |
            (buf[offset + 7] & 0x7f)
          : (buf[offset + 4] << 24) |
            (buf[offset + 5] << 16) |
            (buf[offset + 6] << 8) |
            buf[offset + 7];
      if (frameSize <= 0 || offset + 10 + frameSize > limit) break;
      if (frameId === 'TIT2' && !title) {
        const decoded = decodeId3TextFrame(buf.subarray(offset + 10, offset + 10 + frameSize));
        if (decoded) title = decoded;
      } else if (frameId === 'TPE1' && !artist) {
        const decoded = decodeId3TextFrame(buf.subarray(offset + 10, offset + 10 + frameSize));
        if (decoded) artist = decoded;
      }
      if (title && artist) break;
      offset += 10 + frameSize;
    }

    return { title, artist };
  } catch {
    return {};
  }
}

async function probeMediaDurationSec(blob: Blob, isVideo = false): Promise<number> {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    typeof URL === 'undefined'
  ) {
    return 0;
  }
  return new Promise<number>((resolve) => {
    const objectUrl = URL.createObjectURL(blob);
    const media: HTMLMediaElement = isVideo
      ? document.createElement('video')
      : typeof Audio !== 'undefined'
        ? new Audio()
        : document.createElement('audio');
    media.preload = 'metadata';
    media.muted = true;
    if (isVideo && 'playsInline' in media) {
      (media as HTMLVideoElement).playsInline = true;
    }
    let settled = false;

    const finish = (dur: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      media.removeAttribute('src');
      media.load();
      URL.revokeObjectURL(objectUrl);
      resolve(Number.isFinite(dur) && dur > 0 ? Math.round(dur) : 0);
    };

    const timer = window.setTimeout(() => finish(0), 3000);
    media.onloadedmetadata = () => finish(media.duration);
    media.onerror = () => finish(0);
    media.src = objectUrl;
  });
}

// ============================================================================
// OFFLINE INDEXEDDB STORAGE FOR IMPORTED CUSTOM MUSIC (STREAMED ON DEMAND)
// ============================================================================

const CUSTOM_MUSIC_DB_NAME = 'fb2027_custom_music_v1';
const CUSTOM_MUSIC_DB_VERSION = 1;
const STORE_TRACKS = 'tracks';
const STORE_BLOBS = 'blobs';

interface StoredBlobRecord {
  id: string;
  blob: Blob;
}

class CustomMusicStore {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private memoryTracks = new Map<string, MusicTrack>();
  private memoryBlobs = new Map<string, Blob>();

  private openDb(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') {
      return Promise.resolve(null);
    }
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const request = indexedDB.open(CUSTOM_MUSIC_DB_NAME, CUSTOM_MUSIC_DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_TRACKS)) {
            db.createObjectStore(STORE_TRACKS, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORE_BLOBS)) {
            db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    return this.dbPromise;
  }

  public async listTracks(): Promise<MusicTrack[]> {
    const db = await this.openDb();
    if (!db) {
      return Array.from(this.memoryTracks.values()).sort(
        (a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0)
      );
    }
    return new Promise<MusicTrack[]>((resolve) => {
      try {
        const tx = db.transaction(STORE_TRACKS, 'readonly');
        const req = tx.objectStore(STORE_TRACKS).getAll();
        req.onsuccess = () => {
          const list = Array.isArray(req.result) ? (req.result as MusicTrack[]) : [];
          resolve(list.sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0)));
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  public async saveTrack(track: MusicTrack, blob: Blob): Promise<void> {
    const db = await this.openDb();
    if (!db) {
      this.memoryTracks.set(track.id, track);
      this.memoryBlobs.set(track.id, blob);
      return;
    }
    return new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction([STORE_TRACKS, STORE_BLOBS], 'readwrite');
        tx.objectStore(STORE_TRACKS).put(track);
        tx.objectStore(STORE_BLOBS).put({ id: track.id, blob } satisfies StoredBlobRecord);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to store custom music track'));
      } catch (err) {
        reject(err);
      }
    });
  }

  public async getBlob(trackId: string): Promise<Blob | null> {
    const db = await this.openDb();
    if (!db) {
      return this.memoryBlobs.get(trackId) ?? null;
    }
    return new Promise<Blob | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_BLOBS, 'readonly');
        const req = tx.objectStore(STORE_BLOBS).get(trackId);
        req.onsuccess = () => {
          const rec = req.result as StoredBlobRecord | undefined;
          resolve(rec?.blob ?? null);
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  public async deleteTrack(trackId: string): Promise<void> {
    this.memoryTracks.delete(trackId);
    this.memoryBlobs.delete(trackId);
    const db = await this.openDb();
    if (!db) return;
    return new Promise<void>((resolve) => {
      try {
        const tx = db.transaction([STORE_TRACKS, STORE_BLOBS], 'readwrite');
        tx.objectStore(STORE_TRACKS).delete(trackId);
        tx.objectStore(STORE_BLOBS).delete(trackId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  public async updateDuration(trackId: string, durationSec: number): Promise<void> {
    const rounded = Math.round(durationSec);
    if (!Number.isFinite(rounded) || rounded <= 0) return;
    const mem = this.memoryTracks.get(trackId);
    if (mem) {
      this.memoryTracks.set(trackId, { ...mem, durationSec: rounded });
    }
    const db = await this.openDb();
    if (!db) return;
    return new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_TRACKS, 'readwrite');
        const store = tx.objectStore(STORE_TRACKS);
        const getReq = store.get(trackId);
        getReq.onsuccess = () => {
          const existing = getReq.result as MusicTrack | undefined;
          if (existing && existing.durationSec !== rounded) {
            store.put({ ...existing, durationSec: rounded });
          }
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

// ============================================================================
// UNIFIED SHARED MUSIC PLAYER SINGLETON
// ============================================================================

export interface ImportMusicResult {
  imported: MusicTrack[];
  skipped: { fileName: string; reason: string }[];
}

export interface MusicPlayerSnapshot {
  officialTracks: readonly MusicTrack[];
  importedTracks: readonly MusicTrack[];
  allTracks: readonly MusicTrack[];
  favouriteTracks: readonly MusicTrack[];
  currentTrack: MusicTrack;
  isPlaying: boolean;
  isLoading: boolean;
  isMuted: boolean;
  currentTimeSec: number;
  durationSec: number;
  settings: MusicSettings;
  activeScene: AppScreen | null;
  pausedByScenePolicy: boolean;
  autoplayBlocked: boolean;
  statusMessage: string | null;
  errorMessage: string | null;
  libraryLoaded: boolean;
}

type Listener = () => void;

export class SharedMusicPlayer {
  private audio: HTMLAudioElement | null = null;
  private videoAudio: HTMLVideoElement | null = null;
  private activeMediaKind: MusicMediaKind = 'audio';
  private store = new CustomMusicStore();
  private settings: MusicSettings;
  private importedTracks: MusicTrack[] = [];
  private libraryLoaded = false;
  private libraryLoadPromise: Promise<void> | null = null;

  private activeTrackId: string;
  private loadedSourceTrackId: string | null = null;
  private activeObjectUrl: string | null = null;
  private shuffleBag: string[] = [];
  private playbackHistory: string[] = [];
  private storageRef: Storage | undefined;

  private isPlaying = false;
  private isLoading = false;
  private globalMuted = false;
  private currentTimeSec = 0;
  private liveDurationSec = 0;

  private activeScene: AppScreen | null = null;
  private userManuallyPaused = false;
  private pausedByScenePolicy = false;
  private resumeAfterScenePolicy = false;
  private ceremonyMuted = false;
  private pausedByVisibility = false;
  private hasAutoStartedAfterIntro = false;
  private autoplayBlocked = false;
  private unlockListenersBound = false;

  private statusMessage: string | null = null;
  private errorMessage: string | null = null;
  private switchToken = 0;
  private fadeTimerId: number | null = null;
  private lastTimeEmitMs = 0;

  private listeners = new Set<Listener>();
  private snapshot: MusicPlayerSnapshot;

  constructor(storage?: Storage) {
    this.storageRef = storage;
    this.settings = loadMusicSettings(storage);
    this.activeTrackId = this.settings.selectedTrackId;
    soundEngine.setSfxVolume(this.settings.sfxVolume);

    this.snapshot = this.buildSnapshot();

    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      this.bindLifecycleListeners();
      void this.ensureLibraryLoaded();
    }
  }

  private persistSettings(): void {
    saveMusicSettings(this.settings, this.storageRef);
  }

  private getActiveMediaElement(): HTMLMediaElement | null {
    return this.activeMediaKind === 'video' ? this.videoAudio : this.audio;
  }

  /**
   * Handles mobile / Android app suspension and resume cleanly without audio leaks or overlap.
   */
  public handleVisibilityChange(hidden: boolean): void {
    const media = this.getActiveMediaElement();
    if (hidden) {
      if (this.isPlaying) {
        this.pausedByVisibility = true;
        this.cancelFade();
        if (media) {
          media.pause();
        }
        this.isPlaying = false;
        this.emit();
      }
    } else if (this.pausedByVisibility) {
      this.pausedByVisibility = false;
      if (
        this.settings.musicEnabled &&
        this.canPlayInCurrentScene() &&
        !this.userManuallyPaused
      ) {
        void this.playInternal(false);
      }
    }
  }

  private bindLifecycleListeners(): void {
    document.addEventListener('visibilitychange', () => {
      this.handleVisibilityChange(document.hidden);
    });
    window.addEventListener('pagehide', () => {
      this.handleVisibilityChange(true);
    });
    window.addEventListener('pageshow', () => {
      if (!document.hidden) {
        this.handleVisibilityChange(false);
      }
    });
  }

  private armAutoplayUnlock(): void {
    if (typeof window === 'undefined' || this.unlockListenersBound) return;
    this.unlockListenersBound = true;
    const onGesture = () => {
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
      window.removeEventListener('touchend', onGesture, true);
      this.unlockListenersBound = false;
      if (
        this.autoplayBlocked &&
        this.canPlayInCurrentScene() &&
        !this.userManuallyPaused &&
        !this.pausedByScenePolicy
      ) {
        this.autoplayBlocked = false;
        void this.playInternal(false);
      }
    };
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true, passive: true });
    window.addEventListener('touchend', onGesture, { capture: true, passive: true });
  }

  private attachMediaListeners(el: HTMLMediaElement, kind: MusicMediaKind): void {
    el.addEventListener('loadedmetadata', () => {
      if (this.activeMediaKind !== kind) return;
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
      if (dur > 0) {
        this.liveDurationSec = dur;
        const current = this.getCurrentTrack();
        if (current.source === 'imported' && Math.abs(current.durationSec - dur) >= 1) {
          const rounded = Math.round(dur);
          this.importedTracks = this.importedTracks.map((t) =>
            t.id === current.id ? { ...t, durationSec: rounded } : t
          );
          void this.store.updateDuration(current.id, rounded);
        }
        this.emit();
      }
    });

    el.addEventListener('timeupdate', () => {
      if (this.activeMediaKind !== kind) return;
      const now = Date.now();
      this.currentTimeSec = el.currentTime || 0;
      if (now - this.lastTimeEmitMs >= 250) {
        this.lastTimeEmitMs = now;
        this.emit();
      }
    });

    el.addEventListener('playing', () => {
      if (this.activeMediaKind !== kind) return;
      this.isPlaying = true;
      this.isLoading = false;
      this.autoplayBlocked = false;
      this.errorMessage = null;
      this.emit();
    });

    el.addEventListener('pause', () => {
      if (this.activeMediaKind !== kind) return;
      if (this.isPlaying) {
        this.isPlaying = false;
        this.emit();
      }
    });

    el.addEventListener('ended', () => {
      if (this.activeMediaKind !== kind) return;
      void this.handleTrackEnded();
    });

    el.addEventListener('error', () => {
      if (this.activeMediaKind !== kind || !el.getAttribute('src')) return;
      const failedTrack = this.getCurrentTrack();
      this.isLoading = false;
      this.isPlaying = false;
      if (failedTrack.source === 'imported') {
        this.errorMessage = `Unable to play audio from "${failedTrack.title}". Switched back to NO LIMITS.`;
        void this.selectTrack(DEFAULT_SOUNDTRACK_ID, false);
      } else {
        this.errorMessage = `Unable to load "${failedTrack.title}".`;
        this.emit();
      }
    });
  }

  private ensureMediaElementForTrack(track: MusicTrack): HTMLMediaElement | null {
    if (typeof window === 'undefined' || typeof document === 'undefined') return null;
    const neededKind: MusicMediaKind = track.mediaKind === 'video' ? 'video' : 'audio';

    // Pause and release the inactive element whenever switching between audio and video-audio
    if (neededKind !== this.activeMediaKind) {
      const prevEl = this.getActiveMediaElement();
      if (prevEl) {
        prevEl.pause();
        prevEl.removeAttribute('src');
        prevEl.load();
      }
      this.activeMediaKind = neededKind;
    }

    if (neededKind === 'video') {
      if (this.videoAudio) return this.videoAudio;
      const v = document.createElement('video');
      // Stream on demand only — keeps memory footprint minimal on Android devices
      v.preload = 'none';
      v.playsInline = true;
      v.setAttribute('playsinline', 'true');
      v.crossOrigin = 'anonymous';
      v.volume = this.getTargetVolume();
      this.attachMediaListeners(v, 'video');
      this.videoAudio = v;
      return v;
    }

    if (this.audio) return this.audio;
    if (typeof Audio === 'undefined') return null;
    const el = new Audio();
    // Stream only the single active track on demand — never preload all 5 MP3s at once
    el.preload = 'none';
    el.crossOrigin = 'anonymous';
    el.volume = this.getTargetVolume();
    this.attachMediaListeners(el, 'audio');
    this.audio = el;
    return el;
  }

  private getTargetVolume(): number {
    if (this.globalMuted || !this.settings.musicEnabled) return 0;
    return clamp01(this.settings.musicVolume, 0.7);
  }

  private cancelFade(): void {
    if (this.fadeTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.fadeTimerId);
      this.fadeTimerId = null;
    }
  }

  private fadeVolume(targetVol: number, durationMs: number): Promise<void> {
    const el = this.getActiveMediaElement();
    if (!el || typeof window === 'undefined' || durationMs <= 0) {
      if (el) el.volume = Math.max(0, Math.min(1, targetVol));
      return Promise.resolve();
    }
    this.cancelFade();
    const startVol = el.volume;
    const clampedTarget = Math.max(0, Math.min(1, targetVol));
    if (Math.abs(startVol - clampedTarget) < 0.015) {
      el.volume = clampedTarget;
      return Promise.resolve();
    }

    const steps = Math.max(3, Math.round(durationMs / 25));
    let step = 0;
    return new Promise<void>((resolve) => {
      this.fadeTimerId = window.setInterval(() => {
        step += 1;
        const t = Math.min(1, step / steps);
        el.volume = Math.max(0, Math.min(1, startVol + (clampedTarget - startVol) * t));
        if (t >= 1) {
          this.cancelFade();
          resolve();
        }
      }, 25);
    });
  }

  private revokeActiveObjectUrl(): void {
    if (this.activeObjectUrl && typeof URL !== 'undefined') {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
  }

  public async ensureLibraryLoaded(): Promise<void> {
    if (this.libraryLoaded) return;
    if (!this.libraryLoadPromise) {
      this.libraryLoadPromise = this.store
        .listTracks()
        .then((tracks) => {
          this.importedTracks = tracks;
          this.libraryLoaded = true;
          // If persisted selectedTrackId was a deleted imported track, gracefully fall back
          if (!this.findTrackById(this.activeTrackId)) {
            this.activeTrackId = DEFAULT_SOUNDTRACK_ID;
            this.settings = { ...this.settings, selectedTrackId: DEFAULT_SOUNDTRACK_ID };
            this.persistSettings();
          }
          this.emit();
        })
        .catch(() => {
          this.libraryLoaded = true;
          this.emit();
        });
    }
    return this.libraryLoadPromise;
  }

  public getAllTracks(): MusicTrack[] {
    return [...OFFICIAL_SOUNDTRACKS, ...this.importedTracks];
  }

  public findTrackById(trackId: string): MusicTrack | undefined {
    const normalized = normalizeOfficialTrackId(trackId);
    return (
      OFFICIAL_SOUNDTRACKS.find((t) => t.id === normalized) ??
      this.importedTracks.find((t) => t.id === trackId)
    );
  }

  public getCurrentTrack(): MusicTrack {
    return this.findTrackById(this.activeTrackId) ?? OFFICIAL_SOUNDTRACKS[0];
  }

  public getTracksForSection(section: MusicLibrarySection): MusicTrack[] {
    if (section === 'soundtracks') return [...OFFICIAL_SOUNDTRACKS];
    if (section === 'my-music') return [...this.importedTracks];
    const favSet = new Set(this.settings.favouriteTrackIds);
    return this.getAllTracks().filter((t) => favSet.has(t.id));
  }

  public isFavourite(trackId: string): boolean {
    return this.settings.favouriteTrackIds.includes(trackId);
  }

  private buildSnapshot(): MusicPlayerSnapshot {
    const allTracks = this.getAllTracks();
    const favSet = new Set(this.settings.favouriteTrackIds);
    const favouriteTracks = allTracks.filter((t) => favSet.has(t.id));
    const currentTrack = this.getCurrentTrack();
    const durationSec =
      this.liveDurationSec > 0 ? this.liveDurationSec : currentTrack.durationSec;

    return {
      officialTracks: OFFICIAL_SOUNDTRACKS,
      importedTracks: this.importedTracks,
      allTracks,
      favouriteTracks,
      currentTrack,
      isPlaying: this.isPlaying,
      isLoading: this.isLoading,
      isMuted: this.globalMuted,
      currentTimeSec: this.currentTimeSec,
      durationSec,
      settings: this.settings,
      activeScene: this.activeScene,
      pausedByScenePolicy: this.pausedByScenePolicy,
      autoplayBlocked: this.autoplayBlocked,
      statusMessage: this.statusMessage,
      errorMessage: this.errorMessage,
      libraryLoaded: this.libraryLoaded,
    };
  }

  private emit(): void {
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
  }

  public subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): MusicPlayerSnapshot => {
    return this.snapshot;
  };

  private canPlayInCurrentScene(): boolean {
    if (!this.settings.musicEnabled) return false;
    if (this.ceremonyMuted) return false;
    if (this.activeScene === 'intro') return false;
    if (isMatchAudioExclusiveScene(this.activeScene)) return false;
    return true;
  }

  public setCeremonyMuted(active: boolean): void {
    if (this.ceremonyMuted === active) return;
    this.ceremonyMuted = active;
    if (active) {
      if (this.isPlaying || this.resumeAfterScenePolicy) {
        this.resumeAfterScenePolicy = true;
      }
      this.pausedByScenePolicy = true;
      const activeEl = this.getActiveMediaElement();
      if (activeEl && !activeEl.paused) {
        this.cancelFade();
        activeEl.pause();
      }
      this.isPlaying = false;
      this.emit();
    } else {
      const shouldResume =
        this.pausedByScenePolicy &&
        this.resumeAfterScenePolicy &&
        !this.userManuallyPaused &&
        this.canPlayInCurrentScene();
      this.pausedByScenePolicy = false;
      if (shouldResume) {
        this.resumeAfterScenePolicy = false;
        void this.playInternal(false);
      } else {
        this.emit();
      }
    }
  }

  /**
   * Synchronizes the shared music playback lifecycle with the current game screen.
   * Plays soundtrack strictly in menus (Main Menu, Exhibition Setup, Career Mode menus,
   * loading/post-match screens) and NEVER during the intro or active football matches
   * so stadium atmosphere, crowd chants, whistles, and match SFX own match audio.
   */
  public syncSceneContext(screen: AppScreen): void {
    const prevScene = this.activeScene;
    this.activeScene = screen;

    if (screen === 'intro') {
      // Never overlap the opening intro cinematic's original audio
      this.pausedByScenePolicy = true;
      this.resumeAfterScenePolicy = false;
      const activeEl = this.getActiveMediaElement();
      if (activeEl && !activeEl.paused) {
        this.cancelFade();
        activeEl.pause();
      }
      this.isPlaying = false;
      this.emit();
      return;
    }

    if (isMatchAudioExclusiveScene(screen)) {
      // Strictly silence menu soundtrack during active matches (playing, paused, gameover)
      if (this.isPlaying || this.resumeAfterScenePolicy) {
        this.resumeAfterScenePolicy = true;
      }
      this.pausedByScenePolicy = true;
      const activeEl = this.getActiveMediaElement();
      if (activeEl && !activeEl.paused) {
        void this.fadeOutAndPause(260);
      } else {
        this.isPlaying = false;
        this.emit();
      }
      return;
    }

    // Menu scene
    const wasPausedByPolicy = this.pausedByScenePolicy;
    this.pausedByScenePolicy = false;

    if (!this.settings.musicEnabled) {
      this.isPlaying = false;
      if (prevScene !== screen) {
        this.emit();
      }
      return;
    }

    if (wasPausedByPolicy && this.resumeAfterScenePolicy && !this.userManuallyPaused) {
      this.resumeAfterScenePolicy = false;
      void this.playInternal(false);
      return;
    }

    // First arrival on main menu after launch/intro:
    // Start the soundtrack seamlessly (rotating randomly across all 5 songs when in shuffle mode)
    if (!this.hasAutoStartedAfterIntro && !this.userManuallyPaused) {
      this.hasAutoStartedAfterIntro = true;
      void this.playInternal(false);
      return;
    }

    if (prevScene !== screen) {
      this.emit();
    }
  }

  private async fadeOutAndPause(durationMs: number): Promise<void> {
    const token = ++this.switchToken;
    await this.fadeVolume(0, durationMs);
    if (token !== this.switchToken) return;
    const activeEl = this.getActiveMediaElement();
    if (activeEl) {
      activeEl.pause();
      activeEl.volume = this.getTargetVolume();
    }
    this.isPlaying = false;
    this.emit();
  }

  private async resolveTrackUrl(track: MusicTrack): Promise<string | null> {
    if (track.source === 'official') {
      return track.assetUrl ?? null;
    }
    const blob = await this.store.getBlob(track.id);
    if (!blob || typeof URL === 'undefined') return null;
    this.revokeActiveObjectUrl();
    const url = URL.createObjectURL(blob);
    this.activeObjectUrl = url;
    return url;
  }

  private async playInternal(userInitiated: boolean): Promise<void> {
    if (userInitiated) {
      this.userManuallyPaused = false;
      this.resumeAfterScenePolicy = false;
      this.hasAutoStartedAfterIntro = true;
      this.errorMessage = null;
      if (!this.settings.musicEnabled) {
        this.settings = { ...this.settings, musicEnabled: true };
        this.persistSettings();
      }
    }

    // Never allow soundtrack playback over intro video or active football matches
    if (!this.canPlayInCurrentScene()) {
      this.isPlaying = false;
      this.pausedByScenePolicy =
        this.activeScene === 'intro' || isMatchAudioExclusiveScene(this.activeScene);
      this.emit();
      return;
    }

    this.pausedByScenePolicy = false;
    await this.ensureLibraryLoaded();
    const track = this.getCurrentTrack();
    const el = this.ensureMediaElementForTrack(track);

    if (!el) {
      // Non-DOM test environment: update logical playback state cleanly
      this.isPlaying = true;
      this.liveDurationSec = track.durationSec;
      this.emit();
      return;
    }

    const token = ++this.switchToken;

    if (this.loadedSourceTrackId !== track.id || !el.src) {
      this.isLoading = true;
      this.currentTimeSec = 0;
      this.liveDurationSec = track.durationSec;
      this.emit();

      const nextUrl = await this.resolveTrackUrl(track);
      if (token !== this.switchToken) return;

      if (!nextUrl) {
        this.isLoading = false;
        this.errorMessage = `Track "${track.title}" is no longer available locally.`;
        if (track.source === 'imported') {
          await this.selectTrack(DEFAULT_SOUNDTRACK_ID, userInitiated);
        } else {
          this.emit();
        }
        return;
      }

      if (track.source === 'official') {
        this.revokeActiveObjectUrl();
      }
      // Pause and reset before assigning new source to guarantee zero overlapping tracks
      el.pause();
      el.src = nextUrl;
      el.currentTime = 0;
      this.loadedSourceTrackId = track.id;
    }

    el.volume = 0;
    try {
      await el.play();
      if (token !== this.switchToken) return;
      this.isPlaying = true;
      this.isLoading = false;
      this.autoplayBlocked = false;
      this.emit();
      await this.fadeVolume(this.getTargetVolume(), 360);
    } catch {
      if (token !== this.switchToken) return;
      this.isPlaying = false;
      this.isLoading = false;
      if (!userInitiated) {
        this.autoplayBlocked = true;
        this.armAutoplayUnlock();
      }
      this.emit();
    }
  }

  public async handleTrackEnded(): Promise<void> {
    if (!this.canPlayInCurrentScene()) {
      this.isPlaying = false;
      this.emit();
      return;
    }
    const el = this.getActiveMediaElement();
    if (this.settings.playbackMode === 'loop-track') {
      this.currentTimeSec = 0;
      if (el) {
        el.currentTime = 0;
        try {
          await el.play();
        } catch {
          this.isPlaying = false;
          this.emit();
        }
      } else {
        this.isPlaying = true;
        this.emit();
      }
      return;
    }
    // Natural transition to next track (random non-repeating in 'shuffle' mode)
    await this.nextTrack('all', true);
  }

  private pickNextShuffleTrack(pool: MusicTrack[]): MusicTrack {
    if (pool.length <= 1) return pool[0];
    const poolIds = new Set(pool.map((t) => t.id));
    this.shuffleBag = this.shuffleBag.filter((id) => poolIds.has(id));

    if (this.shuffleBag.length === 0) {
      // Build a fresh Fisher-Yates shuffled cycle of all tracks in the pool
      const fresh = pool.map((t) => t.id);
      for (let i = fresh.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = fresh[i];
        fresh[i] = fresh[j];
        fresh[j] = tmp;
      }
      // Strictly avoid playing the same track twice consecutively across cycle boundaries
      if (fresh[0] === this.activeTrackId && fresh.length > 1) {
        const swapIdx = 1 + Math.floor(Math.random() * (fresh.length - 1));
        const tmp = fresh[0];
        fresh[0] = fresh[swapIdx];
        fresh[swapIdx] = tmp;
      }
      this.shuffleBag = fresh;
    }

    // Pull the next non-repeating candidate from the bag
    let chosenIdx = this.shuffleBag.findIndex((id) => id !== this.activeTrackId);
    if (chosenIdx === -1) {
      this.shuffleBag = [];
      const fallbackPool = pool.filter((t) => t.id !== this.activeTrackId);
      return fallbackPool[Math.floor(Math.random() * fallbackPool.length)] ?? pool[0];
    }

    const [chosenId] = this.shuffleBag.splice(chosenIdx, 1);
    return pool.find((t) => t.id === chosenId) ?? pool[0];
  }

  public async play(): Promise<void> {
    await this.playInternal(true);
  }

  public async pause(): Promise<void> {
    this.userManuallyPaused = true;
    this.resumeAfterScenePolicy = false;
    this.autoplayBlocked = false;
    if (!this.getActiveMediaElement()) {
      this.isPlaying = false;
      this.emit();
      return;
    }
    await this.fadeOutAndPause(200);
  }

  public async togglePlay(): Promise<void> {
    if (this.isPlaying) {
      await this.pause();
    } else {
      await this.play();
    }
  }

  public async selectTrack(trackId: string, autoPlay = true): Promise<void> {
    await this.ensureLibraryLoaded();
    const target = this.findTrackById(trackId) ?? OFFICIAL_SOUNDTRACKS[0];
    const prevTrackId = this.activeTrackId;
    const isSameTrack = target.id === prevTrackId;

    if (!isSameTrack && prevTrackId) {
      this.playbackHistory.push(prevTrackId);
      if (this.playbackHistory.length > 24) {
        this.playbackHistory.shift();
      }
    }

    this.activeTrackId = target.id;
    this.errorMessage = null;
    this.settings = { ...this.settings, selectedTrackId: target.id };
    this.persistSettings();

    if (isSameTrack) {
      if (autoPlay && !this.isPlaying && this.canPlayInCurrentScene()) {
        await this.playInternal(true);
      } else {
        this.emit();
      }
      return;
    }

    // Smoothly fade out the previous track before switching to prevent overlap or clicks
    const token = ++this.switchToken;
    const activeEl = this.getActiveMediaElement();
    if (activeEl && !activeEl.paused) {
      await this.fadeVolume(0, 240);
      if (token !== this.switchToken) return;
      activeEl.pause();
    }

    this.loadedSourceTrackId = null;
    this.currentTimeSec = 0;
    this.liveDurationSec = target.durationSec;
    this.isPlaying = false;
    this.emit();

    if (autoPlay && this.canPlayInCurrentScene()) {
      await this.playInternal(true);
    }
  }

  public async nextTrack(
    scope: MusicLibrarySection | 'all' = 'all',
    autoPlay = true
  ): Promise<void> {
    const list =
      scope === 'all' ? this.getAllTracks() : this.getTracksForSection(scope);
    const pool = list.length > 0 ? list : [...OFFICIAL_SOUNDTRACKS];

    if (this.settings.playbackMode === 'shuffle' && pool.length > 1) {
      const next = this.pickNextShuffleTrack(pool);
      await this.selectTrack(next.id, autoPlay);
      return;
    }

    const idx = pool.findIndex((t) => t.id === this.activeTrackId);
    const next = pool[(idx + 1 + pool.length) % pool.length];
    await this.selectTrack(next.id, autoPlay);
  }

  public async prevTrack(
    scope: MusicLibrarySection | 'all' = 'all',
    autoPlay = true
  ): Promise<void> {
    // If more than 3.5 seconds into a track, restart track first like standard players
    if (this.currentTimeSec > 3.5 && this.getActiveMediaElement()) {
      this.seek(0);
      return;
    }
    const list =
      scope === 'all' ? this.getAllTracks() : this.getTracksForSection(scope);
    const pool = list.length > 0 ? list : [...OFFICIAL_SOUNDTRACKS];

    if (this.settings.playbackMode === 'shuffle' && pool.length > 1) {
      const poolIds = new Set(pool.map((t) => t.id));
      while (this.playbackHistory.length > 0) {
        const prevId = this.playbackHistory.pop()!;
        if (prevId !== this.activeTrackId && poolIds.has(prevId)) {
          await this.selectTrack(prevId, autoPlay);
          return;
        }
      }
      const fallback = this.pickNextShuffleTrack(pool);
      await this.selectTrack(fallback.id, autoPlay);
      return;
    }

    const idx = pool.findIndex((t) => t.id === this.activeTrackId);
    const prev = pool[(idx - 1 + pool.length) % pool.length];
    await this.selectTrack(prev.id, autoPlay);
  }

  public seek(seconds: number): void {
    const maxDur =
      this.liveDurationSec > 0 ? this.liveDurationSec : this.getCurrentTrack().durationSec;
    const clamped = Math.max(0, Math.min(maxDur || 0, seconds));
    this.currentTimeSec = clamped;
    const activeEl = this.getActiveMediaElement();
    if (activeEl && Number.isFinite(clamped)) {
      try {
        activeEl.currentTime = clamped;
      } catch {
        // Ignore seek before metadata ready
      }
    }
    this.emit();
  }

  public setMusicEnabled(enabled: boolean): void {
    this.settings = { ...this.settings, musicEnabled: enabled };
    this.persistSettings();
    if (!enabled) {
      this.userManuallyPaused = false;
      this.resumeAfterScenePolicy = false;
      this.autoplayBlocked = false;
      if (this.getActiveMediaElement()) {
        void this.fadeOutAndPause(200);
      } else {
        this.isPlaying = false;
        this.emit();
      }
      return;
    }
    this.userManuallyPaused = false;
    if (this.canPlayInCurrentScene()) {
      void this.playInternal(true);
    } else {
      this.emit();
    }
  }

  public setMusicVolume(volume: number): void {
    const nextVol = clamp01(volume, this.settings.musicVolume);
    this.settings = { ...this.settings, musicVolume: nextVol };
    this.persistSettings();
    this.cancelFade();
    const targetVol = this.getTargetVolume();
    if (this.audio) this.audio.volume = targetVol;
    if (this.videoAudio) this.videoAudio.volume = targetVol;
    this.emit();
  }

  public setSfxVolume(volume: number): void {
    const nextVol = clamp01(volume, this.settings.sfxVolume);
    this.settings = { ...this.settings, sfxVolume: nextVol };
    this.persistSettings();
    soundEngine.setSfxVolume(nextVol);
    this.emit();
  }

  public setGlobalMuted(muted: boolean): void {
    this.globalMuted = muted;
    this.cancelFade();
    const targetVol = this.getTargetVolume();
    if (this.audio) this.audio.volume = targetVol;
    if (this.videoAudio) this.videoAudio.volume = targetVol;
    this.emit();
  }

  /**
   * Soundtrack playback is strictly disabled during active football matches so stadium
   * atmosphere, crowd chants, whistles, and match SFX remain dedicated to live gameplay.
   */
  public setPlayMusicInMatches(_enabled: boolean): void {
    this.settings = { ...this.settings, playMusicInMatches: false };
    this.persistSettings();
    if (isMatchAudioExclusiveScene(this.activeScene) && this.isPlaying) {
      this.pausedByScenePolicy = true;
      this.resumeAfterScenePolicy = true;
      void this.fadeOutAndPause(200);
      return;
    }
    this.emit();
  }

  public setContinueMusicWhenPaused(_enabled: boolean): void {
    this.settings = { ...this.settings, continueMusicWhenPaused: false };
    this.persistSettings();
    this.emit();
  }

  public setShowInMatchMusicButton(_visible: boolean): void {
    this.settings = { ...this.settings, showInMatchMusicButton: false };
    this.persistSettings();
    this.emit();
  }

  public setPlaybackMode(mode: MusicPlaybackMode): void {
    this.settings = { ...this.settings, playbackMode: mode };
    this.persistSettings();
    this.emit();
  }

  public toggleFavourite(trackId: string): void {
    const exists = this.settings.favouriteTrackIds.includes(trackId);
    const favouriteTrackIds = exists
      ? this.settings.favouriteTrackIds.filter((id) => id !== trackId)
      : [...this.settings.favouriteTrackIds, trackId];
    this.settings = { ...this.settings, favouriteTrackIds };
    this.persistSettings();
    this.emit();
  }

  public clearNotices(): void {
    if (this.statusMessage || this.errorMessage) {
      this.statusMessage = null;
      this.errorMessage = null;
      this.emit();
    }
  }

  /**
   * Imports one or more local audio OR video files (playing the video's audio track)
   * from the user's device into Football Blitz 2027's offline local library (IndexedDB).
   * Never uploads files and never modifies original files.
   */
  public async importAudioFiles(
    files: FileList | File[],
    options?: { autoPlayFirst?: boolean }
  ): Promise<ImportMusicResult> {
    await this.ensureLibraryLoaded();
    const list = Array.from(files ?? []);
    const imported: MusicTrack[] = [];
    const skipped: { fileName: string; reason: string }[] = [];

    for (let i = 0; i < list.length; i += 1) {
      const file = list[i];
      const fileName = file?.name || `Track ${i + 1}`;
      if (!isSupportedMediaFile(file)) {
        skipped.push({
          fileName,
          reason: file?.size === 0 ? 'File is empty' : 'Unsupported audio/video format',
        });
        continue;
      }

      const isVideo = isSupportedVideoFile(file);

      try {
        const fallbackMeta = parseAudioFilenameMetadata(fileName);
        const id3 = isVideo ? {} : await extractId3MetadataFromBlob(file);
        const durationSec = await probeMediaDurationSec(file, isVideo);
        const id = `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        const colorIdx = (this.importedTracks.length + imported.length) % CUSTOM_COVER_GRADIENTS.length;

        const track: MusicTrack = {
          id,
          title: id3.title || fallbackMeta.title,
          artist: id3.artist || (isVideo ? 'Video Audio' : fallbackMeta.artist),
          genre: isVideo ? 'Video Audio' : 'Imported Music',
          durationSec,
          source: 'imported',
          mediaKind: isVideo ? 'video' : 'audio',
          coverGradient: CUSTOM_COVER_GRADIENTS[colorIdx],
          artworkTheme: isVideo ? 'video-audio' : 'custom',
          mimeType: file.type || (isVideo ? 'video/mp4' : 'audio/mpeg'),
          fileName,
          sizeBytes: file.size,
          addedAt: Date.now() + i,
        };

        await this.store.saveTrack(track, file);
        imported.push(track);
      } catch {
        skipped.push({ fileName, reason: isVideo ? 'Could not read video file' : 'Could not read audio file' });
      }
    }

    if (imported.length > 0) {
      this.importedTracks = [...imported.slice().reverse(), ...this.importedTracks];
      const videoCount = imported.filter((t) => t.mediaKind === 'video').length;
      if (imported.length === 1) {
        this.statusMessage =
          imported[0].mediaKind === 'video'
            ? `Ready to play audio from video "${imported[0].title}".`
            : `Imported "${imported[0].title}" to My Music.`;
      } else if (videoCount === imported.length) {
        this.statusMessage = `Imported audio from ${imported.length} videos to My Music.`;
      } else {
        this.statusMessage = `Imported ${imported.length} tracks to My Music.`;
      }
      this.errorMessage =
        skipped.length > 0
          ? `${skipped.length} file${skipped.length > 1 ? 's' : ''} skipped (unsupported or unreadable).`
          : null;
    } else if (skipped.length > 0) {
      this.statusMessage = null;
      this.errorMessage = `Could not import: ${skipped[0].fileName} (${skipped[0].reason}).`;
    }

    this.emit();

    if (options?.autoPlayFirst && imported.length > 0) {
      await this.selectTrack(imported[0].id, true);
    }

    return { imported, skipped };
  }

  /**
   * Removes an imported track from the Football Blitz 2027 library ONLY.
   * Never touches or deletes the original audio or video file stored on the player's device.
   */
  public async removeImportedTrack(trackId: string): Promise<void> {
    await this.ensureLibraryLoaded();
    const target = this.importedTracks.find((t) => t.id === trackId);
    if (!target) return;

    await this.store.deleteTrack(trackId);
    this.importedTracks = this.importedTracks.filter((t) => t.id !== trackId);

    const nextFavs = this.settings.favouriteTrackIds.filter((id) => id !== trackId);
    const wasPlayingRemoved = this.activeTrackId === trackId;

    this.settings = {
      ...this.settings,
      favouriteTrackIds: nextFavs,
      selectedTrackId: wasPlayingRemoved ? DEFAULT_SOUNDTRACK_ID : this.settings.selectedTrackId,
    };
    this.persistSettings();
    this.statusMessage = `Removed "${target.title}" from My Music (original device file untouched).`;
    this.errorMessage = null;

    if (wasPlayingRemoved) {
      const shouldResume = this.isPlaying;
      this.cancelFade();
      const activeEl = this.getActiveMediaElement();
      if (activeEl) {
        activeEl.pause();
        activeEl.removeAttribute('src');
        activeEl.load();
      }
      this.revokeActiveObjectUrl();
      this.loadedSourceTrackId = null;
      this.activeTrackId = DEFAULT_SOUNDTRACK_ID;
      this.currentTimeSec = 0;
      this.liveDurationSec = OFFICIAL_SOUNDTRACKS[0].durationSec;
      this.isPlaying = false;
      this.emit();
      if (shouldResume && this.canPlayInCurrentScene()) {
        await this.playInternal(true);
      }
    } else {
      this.emit();
    }
  }
}

export const musicPlayer = new SharedMusicPlayer();

export function useSharedMusicPlayer(): MusicPlayerSnapshot {
  return useSyncExternalStore(musicPlayer.subscribe, musicPlayer.getSnapshot);
}
