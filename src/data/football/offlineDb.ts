import { ALL_CLUBS, CLUBS_BY_ID } from './clubs';
import { DATA_VERIFIED_DATE, LEAGUES, LEAGUES_BY_ID, TOP_FLIGHT_LEAGUES } from './leagues';
import { buildPyramidLeagueSquads } from './squads/pyramidSquads';
import { findUefaAssociationClubById, getUefaAssociationClubSquad } from './uefaClubs';
import type { ClubMeta, LeagueId, LeagueMeta, PlayerRecord } from './types';

export const BUNDLED_DATABASE_VERSION = '2026.11.21-2';
export const DATABASE_SCHEMA_VERSION = 1;
export const BUNDLED_PLAYER_COUNT = 3727;

const IDB_NAME = 'fb2027_offline_squad_db';
const IDB_VERSION = 2;
const STORE_META = 'meta';
const STORE_LEAGUES = 'leagues';
const STORE_CLUBS = 'clubs';
const STORE_SQUADS = 'squads';
const STORE_SNAPSHOTS = 'snapshots';
const STORE_CUSTOM_PLAYERS = 'custom_players';

const META_KEY = 'active_meta';
const SNAPSHOT_KEY = 'previous_valid';
const LOCAL_META_STORAGE_KEY = 'fb2027_offline_db_meta_v1';
const LOCAL_CUSTOM_PLAYERS_KEY = 'fb2027_offline_custom_players_v1';

export interface DatabaseMetaRecord {
  version: string;
  bundledVersion: string;
  schemaVersion: number;
  updatedAt: string;
  lastCheckedAt: string | null;
  source: 'bundled' | 'local_update';
  leagueCount: number;
  clubCount: number;
  playerCount: number;
  hasRollbackSnapshot: boolean;
  previousVersion: string | null;
  changelog: string;
  persistedLeagues: LeagueId[];
}

export interface DatabaseSnapshotRecord {
  id: string;
  savedAt: string;
  meta: DatabaseMetaRecord;
  leagues: Record<string, LeagueMeta>;
  clubs: Record<string, ClubMeta>;
  squads: Partial<Record<LeagueId, Record<string, PlayerRecord[]>>>;
}

/**
 * Storage adapter abstraction supporting IndexedDB in browsers/WebViews
 * and deterministic in-memory storage in Node tests or restricted contexts.
 */
export interface OfflineDatabaseStorage {
  readonly backend: 'indexeddb' | 'memory';
  getMeta(): Promise<DatabaseMetaRecord | null>;
  setMeta(meta: DatabaseMetaRecord): Promise<void>;
  getAllLeagueOverrides(): Promise<Record<string, LeagueMeta>>;
  putLeagueOverrides(leagues: Record<string, LeagueMeta>): Promise<void>;
  clearLeagueOverrides(): Promise<void>;
  getAllClubOverrides(): Promise<Record<string, ClubMeta>>;
  putClubOverrides(clubs: Record<string, ClubMeta>): Promise<void>;
  clearClubOverrides(): Promise<void>;
  getLeagueSquads(leagueId: LeagueId): Promise<Record<string, PlayerRecord[]> | null>;
  putLeagueSquads(leagueId: LeagueId, squads: Record<string, PlayerRecord[]>): Promise<void>;
  deleteLeagueSquads(leagueId: LeagueId): Promise<void>;
  getAllPersistedSquadLeagueIds(): Promise<LeagueId[]>;
  clearAllSquads(): Promise<void>;
  getSnapshot(): Promise<DatabaseSnapshotRecord | null>;
  setSnapshot(snapshot: DatabaseSnapshotRecord | null): Promise<void>;
  getAllCustomPlayers?(): Promise<Record<string, PlayerRecord>>;
  putCustomPlayer?(player: PlayerRecord): Promise<void>;
  deleteCustomPlayer?(playerId: string): Promise<void>;
}

function deepClone<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

export function createDefaultBundledMeta(): DatabaseMetaRecord {
  return {
    version: BUNDLED_DATABASE_VERSION,
    bundledVersion: BUNDLED_DATABASE_VERSION,
    schemaVersion: DATABASE_SCHEMA_VERSION,
    updatedAt: `${DATA_VERIFIED_DATE}T00:00:00.000Z`,
    lastCheckedAt: null,
    source: 'bundled',
    leagueCount: LEAGUES.length,
    clubCount: ALL_CLUBS.length,
    playerCount: BUNDLED_PLAYER_COUNT,
    hasRollbackSnapshot: false,
    previousVersion: null,
    changelog:
      'Bundled 2026/27 global football pyramid database (31 divisions across 12 countries, 663 real clubs, 3,727 verified top-flight players + offline pyramid squads).',
    persistedLeagues: [],
  };
}

/**
 * Deterministic in-memory storage adapter (used automatically in Node/test runs
 * or as fallback when IndexedDB is unavailable in restricted browser contexts).
 */
export class InMemoryDatabaseStorage implements OfflineDatabaseStorage {
  readonly backend = 'memory' as const;
  private meta: DatabaseMetaRecord | null = null;
  private leagues: Record<string, LeagueMeta> = {};
  private clubs: Record<string, ClubMeta> = {};
  private squads = new Map<LeagueId, Record<string, PlayerRecord[]>>();
  private snapshot: DatabaseSnapshotRecord | null = null;
  private customPlayers: Record<string, PlayerRecord> = {};

  async getMeta(): Promise<DatabaseMetaRecord | null> {
    return this.meta ? deepClone(this.meta) : null;
  }

  async setMeta(meta: DatabaseMetaRecord): Promise<void> {
    this.meta = deepClone(meta);
  }

  async getAllLeagueOverrides(): Promise<Record<string, LeagueMeta>> {
    return deepClone(this.leagues);
  }

  async putLeagueOverrides(leagues: Record<string, LeagueMeta>): Promise<void> {
    for (const [id, rec] of Object.entries(leagues)) {
      this.leagues[id] = deepClone(rec);
    }
  }

  async clearLeagueOverrides(): Promise<void> {
    this.leagues = {};
  }

  async getAllClubOverrides(): Promise<Record<string, ClubMeta>> {
    return deepClone(this.clubs);
  }

  async putClubOverrides(clubs: Record<string, ClubMeta>): Promise<void> {
    for (const [id, rec] of Object.entries(clubs)) {
      this.clubs[id] = deepClone(rec);
    }
  }

  async clearClubOverrides(): Promise<void> {
    this.clubs = {};
  }

  async getLeagueSquads(leagueId: LeagueId): Promise<Record<string, PlayerRecord[]> | null> {
    const found = this.squads.get(leagueId);
    return found ? deepClone(found) : null;
  }

  async putLeagueSquads(leagueId: LeagueId, squads: Record<string, PlayerRecord[]>): Promise<void> {
    this.squads.set(leagueId, deepClone(squads));
  }

  async deleteLeagueSquads(leagueId: LeagueId): Promise<void> {
    this.squads.delete(leagueId);
  }

  async getAllPersistedSquadLeagueIds(): Promise<LeagueId[]> {
    return Array.from(this.squads.keys());
  }

  async clearAllSquads(): Promise<void> {
    this.squads.clear();
  }

  async getSnapshot(): Promise<DatabaseSnapshotRecord | null> {
    return this.snapshot ? deepClone(this.snapshot) : null;
  }

  async setSnapshot(snapshot: DatabaseSnapshotRecord | null): Promise<void> {
    this.snapshot = snapshot ? deepClone(snapshot) : null;
  }

  async getAllCustomPlayers(): Promise<Record<string, PlayerRecord>> {
    return deepClone(this.customPlayers);
  }

  async putCustomPlayer(player: PlayerRecord): Promise<void> {
    this.customPlayers[player.id] = deepClone(player);
  }

  async deleteCustomPlayer(playerId: string): Promise<void> {
    delete this.customPlayers[playerId];
  }
}

/**
 * Browser / Android WebView persistent IndexedDB storage adapter.
 * Stores per-league squads separately so low-end mobile devices never deserialize
 * the entire 3,727-player dataset at once.
 */
class IndexedDbDatabaseStorage implements OfflineDatabaseStorage {
  readonly backend = 'indexeddb' as const;
  private dbPromise: Promise<IDBDatabase> | null = null;

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META);
        }
        if (!db.objectStoreNames.contains(STORE_LEAGUES)) {
          db.createObjectStore(STORE_LEAGUES);
        }
        if (!db.objectStoreNames.contains(STORE_CLUBS)) {
          db.createObjectStore(STORE_CLUBS);
        }
        if (!db.objectStoreNames.contains(STORE_SQUADS)) {
          db.createObjectStore(STORE_SQUADS);
        }
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          db.createObjectStore(STORE_SNAPSHOTS);
        }
        if (!db.objectStoreNames.contains(STORE_CUSTOM_PLAYERS)) {
          db.createObjectStore(STORE_CUSTOM_PLAYERS);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        this.dbPromise = null;
        reject(req.error ?? new Error('Failed to open offline squad database'));
      };
    });
    return this.dbPromise;
  }

  private async runTx<T>(
    storeName: string,
    mode: IDBTransactionMode,
    op: (store: IDBObjectStore) => IDBRequest<T>
  ): Promise<T> {
    const db = await this.openDb();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const request = op(store);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error(`IDB request failed on ${storeName}`));
    });
  }

  async getMeta(): Promise<DatabaseMetaRecord | null> {
    const res = await this.runTx<DatabaseMetaRecord | undefined>(STORE_META, 'readonly', (s) =>
      s.get(META_KEY)
    );
    return res ?? null;
  }

  async setMeta(meta: DatabaseMetaRecord): Promise<void> {
    await this.runTx(STORE_META, 'readwrite', (s) => s.put(meta, META_KEY));
  }

  async getAllLeagueOverrides(): Promise<Record<string, LeagueMeta>> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_LEAGUES, 'readonly');
      const store = tx.objectStore(STORE_LEAGUES);
      const req = store.openCursor();
      const out: Record<string, LeagueMeta> = {};
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          out[String(cursor.key)] = cursor.value as LeagueMeta;
          cursor.continue();
        } else {
          resolve(out);
        }
      };
      req.onerror = () => reject(req.error ?? new Error('Failed reading leagues'));
    });
  }

  async putLeagueOverrides(leagues: Record<string, LeagueMeta>): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_LEAGUES, 'readwrite');
      const store = tx.objectStore(STORE_LEAGUES);
      for (const [id, rec] of Object.entries(leagues)) {
        store.put(rec, id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed writing leagues'));
    });
  }

  async clearLeagueOverrides(): Promise<void> {
    await this.runTx(STORE_LEAGUES, 'readwrite', (s) => s.clear());
  }

  async getAllClubOverrides(): Promise<Record<string, ClubMeta>> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CLUBS, 'readonly');
      const store = tx.objectStore(STORE_CLUBS);
      const req = store.openCursor();
      const out: Record<string, ClubMeta> = {};
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          out[String(cursor.key)] = cursor.value as ClubMeta;
          cursor.continue();
        } else {
          resolve(out);
        }
      };
      req.onerror = () => reject(req.error ?? new Error('Failed reading clubs'));
    });
  }

  async putClubOverrides(clubs: Record<string, ClubMeta>): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CLUBS, 'readwrite');
      const store = tx.objectStore(STORE_CLUBS);
      for (const [id, rec] of Object.entries(clubs)) {
        store.put(rec, id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed writing clubs'));
    });
  }

  async clearClubOverrides(): Promise<void> {
    await this.runTx(STORE_CLUBS, 'readwrite', (s) => s.clear());
  }

  async getLeagueSquads(leagueId: LeagueId): Promise<Record<string, PlayerRecord[]> | null> {
    const res = await this.runTx<Record<string, PlayerRecord[]> | undefined>(
      STORE_SQUADS,
      'readonly',
      (s) => s.get(leagueId)
    );
    return res ?? null;
  }

  async putLeagueSquads(leagueId: LeagueId, squads: Record<string, PlayerRecord[]>): Promise<void> {
    await this.runTx(STORE_SQUADS, 'readwrite', (s) => s.put(squads, leagueId));
  }

  async deleteLeagueSquads(leagueId: LeagueId): Promise<void> {
    await this.runTx(STORE_SQUADS, 'readwrite', (s) => s.delete(leagueId));
  }

  async getAllPersistedSquadLeagueIds(): Promise<LeagueId[]> {
    const keys = await this.runTx<IDBValidKey[]>(STORE_SQUADS, 'readonly', (s) => s.getAllKeys());
    return keys.map((k) => String(k) as LeagueId);
  }

  async clearAllSquads(): Promise<void> {
    await this.runTx(STORE_SQUADS, 'readwrite', (s) => s.clear());
  }

  async getSnapshot(): Promise<DatabaseSnapshotRecord | null> {
    const res = await this.runTx<DatabaseSnapshotRecord | undefined>(
      STORE_SNAPSHOTS,
      'readonly',
      (s) => s.get(SNAPSHOT_KEY)
    );
    return res ?? null;
  }

  async setSnapshot(snapshot: DatabaseSnapshotRecord | null): Promise<void> {
    if (!snapshot) {
      await this.runTx(STORE_SNAPSHOTS, 'readwrite', (s) => s.delete(SNAPSHOT_KEY));
      return;
    }
    await this.runTx(STORE_SNAPSHOTS, 'readwrite', (s) => s.put(snapshot, SNAPSHOT_KEY));
  }

  async getAllCustomPlayers(): Promise<Record<string, PlayerRecord>> {
    const db = await this.openDb();
    if (!db.objectStoreNames.contains(STORE_CUSTOM_PLAYERS)) return {};
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CUSTOM_PLAYERS, 'readonly');
      const store = tx.objectStore(STORE_CUSTOM_PLAYERS);
      const req = store.openCursor();
      const out: Record<string, PlayerRecord> = {};
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          out[String(cursor.key)] = cursor.value as PlayerRecord;
          cursor.continue();
        } else {
          resolve(out);
        }
      };
      req.onerror = () => reject(req.error ?? new Error('Failed reading custom players'));
    });
  }

  async putCustomPlayer(player: PlayerRecord): Promise<void> {
    const db = await this.openDb();
    if (!db.objectStoreNames.contains(STORE_CUSTOM_PLAYERS)) return;
    await this.runTx(STORE_CUSTOM_PLAYERS, 'readwrite', (s) => s.put(player, player.id));
  }

  async deleteCustomPlayer(playerId: string): Promise<void> {
    const db = await this.openDb();
    if (!db.objectStoreNames.contains(STORE_CUSTOM_PLAYERS)) return;
    await this.runTx(STORE_CUSTOM_PLAYERS, 'readwrite', (s) => s.delete(playerId));
  }
}

function createDefaultStorage(): OfflineDatabaseStorage {
  if (typeof indexedDB !== 'undefined') {
    return new IndexedDbDatabaseStorage();
  }
  return new InMemoryDatabaseStorage();
}

function readCachedLocalMeta(): DatabaseMetaRecord {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(LOCAL_META_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DatabaseMetaRecord>;
        if (
          typeof parsed.version === 'string' &&
          typeof parsed.schemaVersion === 'number' &&
          parsed.schemaVersion === DATABASE_SCHEMA_VERSION
        ) {
          return {
            ...createDefaultBundledMeta(),
            ...parsed,
          };
        }
      }
    }
  } catch {
    // Restricted storage context — silently fall back to bundled metadata
  }
  return createDefaultBundledMeta();
}

function writeCachedLocalMeta(meta: DatabaseMetaRecord): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LOCAL_META_STORAGE_KEY, JSON.stringify(meta));
    }
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

function readCachedLocalCustomPlayers(): Record<string, PlayerRecord> {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(LOCAL_CUSTOM_PLAYERS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, PlayerRecord>;
        if (parsed && typeof parsed === 'object') {
          return parsed;
        }
      }
    }
  } catch {
    // Restricted storage context — silently fall back
  }
  return {};
}

function writeCachedLocalCustomPlayers(players: Record<string, PlayerRecord>): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LOCAL_CUSTOM_PLAYERS_KEY, JSON.stringify(players));
    }
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

// ============================================================================
// Runtime Local Database State & Reactive Subscribers
// ============================================================================

let activeStorage: OfflineDatabaseStorage = createDefaultStorage();
let activeMeta: DatabaseMetaRecord = readCachedLocalMeta();
let leagueOverrides: Record<string, LeagueMeta> = {};
let clubOverrides: Record<string, ClubMeta> = {};
let pyramidClubLeagueAssignments: Record<string, LeagueId> = {};
let customPlayersRegistry: Record<string, PlayerRecord> = readCachedLocalCustomPlayers();
let revisionCounter = 0;
let initPromise: Promise<DatabaseMetaRecord> | null = null;

// Per-league runtime memory cache (lazy, bounded by accessed leagues)
// Stores base bundled/persisted squads keyed by each club's baseLeagueId.
const baseLeagueSquadMemoryCache = new Map<LeagueId, Record<string, PlayerRecord[]>>();
// Stores active division squads keyed by current LeagueId (identical to base when no clubs moved).
const leagueSquadMemoryCache = new Map<LeagueId, Record<string, PlayerRecord[]>>();
const inflightLeagueLoads = new Map<LeagueId, Promise<Record<string, PlayerRecord[]>>>();

type DatabaseChangeListener = () => void;
const listeners = new Set<DatabaseChangeListener>();

export function subscribeOfflineDatabase(listener: DatabaseChangeListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyDatabaseChanged(): void {
  revisionCounter += 1;
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Keep notification fan-out isolated
    }
  }
}

export function getOfflineDatabaseRevision(): number {
  return revisionCounter;
}

export function getOfflineDatabaseStorage(): OfflineDatabaseStorage {
  return activeStorage;
}

/**
 * Applies active career/universe promotion & relegation league assignments so every club
 * retains its permanent ID, squad, stadium, and history while competing in its new division.
 * Pass `null` or an empty object to restore the clean 2026/27 baseline (e.g. Exhibition Mode).
 */
export function applyOfflinePyramidAssignments(
  assignments: Record<string, LeagueId> | null | undefined
): void {
  const next: Record<string, LeagueId> = {};
  if (assignments) {
    for (const [clubId, leagueId] of Object.entries(assignments)) {
      if (CLUBS_BY_ID[clubId] && LEAGUES_BY_ID[leagueId]) {
        const baseLeagueId = CLUBS_BY_ID[clubId].baseLeagueId ?? CLUBS_BY_ID[clubId].leagueId;
        if (leagueId !== baseLeagueId) {
          next[clubId] = leagueId;
        }
      }
    }
  }
  const prevKeys = Object.keys(pyramidClubLeagueAssignments);
  const nextKeys = Object.keys(next);
  const unchanged =
    prevKeys.length === nextKeys.length &&
    nextKeys.every((k) => pyramidClubLeagueAssignments[k] === next[k]);
  if (unchanged) return;

  pyramidClubLeagueAssignments = next;
  leagueSquadMemoryCache.clear();
  inflightLeagueLoads.clear();
  notifyDatabaseChanged();
}

export function getActiveOfflinePyramidAssignments(): Record<string, LeagueId> {
  return { ...pyramidClubLeagueAssignments };
}

export function getOfflineClubBaseLeagueId(clubId: string): LeagueId {
  const base = CLUBS_BY_ID[clubId];
  return base?.baseLeagueId ?? base?.leagueId ?? 'premier-league';
}

/**
 * Allows unit tests or custom environments to swap the backing storage adapter
 * and reset in-memory caches cleanly without mutating bundled constants.
 */
export function setOfflineDatabaseStorage(storage: OfflineDatabaseStorage): void {
  activeStorage = storage;
  activeMeta = createDefaultBundledMeta();
  leagueOverrides = {};
  clubOverrides = {};
  pyramidClubLeagueAssignments = {};
  customPlayersRegistry = {};
  baseLeagueSquadMemoryCache.clear();
  leagueSquadMemoryCache.clear();
  inflightLeagueLoads.clear();
  initPromise = null;
  notifyDatabaseChanged();
}

export function getOfflineCustomPlayers(): readonly PlayerRecord[] {
  return Object.values(customPlayersRegistry);
}

export function getOfflineCustomPlayerById(playerId: string): PlayerRecord | undefined {
  return customPlayersRegistry[playerId];
}

export async function upsertOfflineCustomPlayer(
  player: PlayerRecord,
  storage: OfflineDatabaseStorage = activeStorage
): Promise<PlayerRecord> {
  const cloned = deepClone(player);
  if (storage === activeStorage) {
    customPlayersRegistry = {
      ...customPlayersRegistry,
      [cloned.id]: cloned,
    };
    writeCachedLocalCustomPlayers(customPlayersRegistry);
    notifyDatabaseChanged();
  }
  try {
    if (storage.putCustomPlayer) {
      await storage.putCustomPlayer(cloned);
    }
  } catch {
    // Local cache mirror remains valid offline even if IndexedDB is restricted
  }
  return cloned;
}

export async function removeOfflineCustomPlayer(
  playerId: string,
  storage: OfflineDatabaseStorage = activeStorage
): Promise<void> {
  if (storage === activeStorage && customPlayersRegistry[playerId]) {
    const next = { ...customPlayersRegistry };
    delete next[playerId];
    customPlayersRegistry = next;
    writeCachedLocalCustomPlayers(customPlayersRegistry);
    notifyDatabaseChanged();
  }
  try {
    if (storage.deleteCustomPlayer) {
      await storage.deleteCustomPlayer(playerId);
    }
  } catch {
    // Ignore restricted IDB cleanup errors
  }
}

export function findOfflinePlayerByIdSync(playerId: string): PlayerRecord | undefined {
  if (customPlayersRegistry[playerId]) return customPlayersRegistry[playerId];
  for (const leagueSquads of leagueSquadMemoryCache.values()) {
    for (const squad of Object.values(leagueSquads)) {
      const found = squad.find((p) => p.id === playerId);
      if (found) return found;
    }
  }
  return undefined;
}

export function getActiveDatabaseMeta(): DatabaseMetaRecord {
  return activeMeta;
}

export function getOfflineLeagues(): readonly LeagueMeta[] {
  if (Object.keys(leagueOverrides).length === 0) return LEAGUES;
  return LEAGUES.map((lg) => leagueOverrides[lg.id] ?? lg);
}

export function getOfflineLeagueById(id: LeagueId): LeagueMeta {
  return leagueOverrides[id] ?? LEAGUES.find((lg) => lg.id === id) ?? LEAGUES[0];
}

function applyPyramidOverrideToClub(club: ClubMeta): ClubMeta {
  const assignedLeagueId = pyramidClubLeagueAssignments[club.id];
  if (!assignedLeagueId || assignedLeagueId === club.leagueId) {
    return club;
  }
  const targetLeague = LEAGUES_BY_ID[assignedLeagueId];
  return {
    ...club,
    leagueId: assignedLeagueId,
    baseLeagueId: club.baseLeagueId ?? club.leagueId,
    tier: targetLeague?.tier ?? club.tier,
    regionalGroup: targetLeague?.groupLabel,
  };
}

export function getOfflineClubs(): readonly ClubMeta[] {
  const hasOverrides = Object.keys(clubOverrides).length > 0;
  const hasAssignments = Object.keys(pyramidClubLeagueAssignments).length > 0;
  if (!hasOverrides && !hasAssignments) return ALL_CLUBS;
  return ALL_CLUBS.map((club) => {
    const base = clubOverrides[club.id] ?? club;
    return hasAssignments ? applyPyramidOverrideToClub(base) : base;
  });
}

export function findOfflineClubById(clubId: string): ClubMeta | undefined {
  const base = clubOverrides[clubId] ?? CLUBS_BY_ID[clubId];
  if (!base) {
    return findUefaAssociationClubById(clubId);
  }
  return applyPyramidOverrideToClub(base);
}

export function getOfflineClubById(clubId: string): ClubMeta {
  return findOfflineClubById(clubId) ?? getOfflineClubs()[0];
}

export function getOfflineClubsForLeague(
  leagueId: LeagueId,
  explicitAssignments?: Record<string, LeagueId> | null
): readonly ClubMeta[] {
  if (explicitAssignments && Object.keys(explicitAssignments).length > 0) {
    const clubs: ClubMeta[] = [];
    for (const rawClub of ALL_CLUBS) {
      const base = clubOverrides[rawClub.id] ?? rawClub;
      const effectiveLeague = explicitAssignments[base.id] ?? base.baseLeagueId ?? base.leagueId;
      if (effectiveLeague === leagueId) {
        const targetLeague = LEAGUES_BY_ID[leagueId];
        clubs.push(
          effectiveLeague === base.leagueId
            ? base
            : {
                ...base,
                leagueId,
                baseLeagueId: base.baseLeagueId ?? base.leagueId,
                tier: targetLeague?.tier ?? base.tier,
                regionalGroup: targetLeague?.groupLabel,
              }
        );
      }
    }
    return clubs;
  }
  return getOfflineClubs().filter((club) => club.leagueId === leagueId);
}

export function getCachedOfflineLeagueSquads(
  leagueId: LeagueId
): Record<string, PlayerRecord[]> | null {
  return leagueSquadMemoryCache.get(leagueId) ?? null;
}

export function getOfflineSquadForClub(clubId: string): PlayerRecord[] {
  const uefaExternal = findUefaAssociationClubById(clubId);
  if (uefaExternal) {
    return getUefaAssociationClubSquad(clubId);
  }
  const club = findOfflineClubById(clubId);
  if (!club) return [];
  const activeLeagueSquads = leagueSquadMemoryCache.get(club.leagueId);
  if (activeLeagueSquads?.[club.id]) {
    return [...activeLeagueSquads[club.id]];
  }
  const baseLeagueId = club.baseLeagueId ?? getOfflineClubBaseLeagueId(club.id);
  const baseSquads =
    baseLeagueSquadMemoryCache.get(baseLeagueId) ?? leagueSquadMemoryCache.get(baseLeagueId);
  return baseSquads?.[club.id] ? [...baseSquads[club.id]] : [];
}

function normalizeNationalityMatchKey(nationality: string): string {
  const trimmed = nationality.trim();
  if (trimmed === 'USA' || trimmed === 'U.S.A.' || trimmed === 'United States of America') {
    return 'United States';
  }
  return trimmed;
}

/**
 * Synchronously returns all players matching `nationality` from currently cached offline leagues,
 * sorted by descending overall rating. Never includes custom career players.
 */
export function getOfflinePlayersByNationality(nationality: string): PlayerRecord[] {
  const target = normalizeNationalityMatchKey(nationality);
  const seen = new Set<string>();
  const matches: PlayerRecord[] = [];
  for (const leagueSquads of leagueSquadMemoryCache.values()) {
    for (const squad of Object.values(leagueSquads)) {
      for (const player of squad) {
        if (player.isCreatedPlayer) continue;
        if (normalizeNationalityMatchKey(player.nationality) === target && !seen.has(player.id)) {
          seen.add(player.id);
          matches.push(player);
        }
      }
    }
  }
  return matches.sort((a, b) => b.overall - a.overall);
}

/**
 * Ensures all 12 top-flight offline leagues are loaded into the local memory cache and returns
 * the verified player pool for `nationality` sorted by descending overall rating.
 */
export async function loadOfflinePlayersByNationality(
  nationality: string,
  storage: OfflineDatabaseStorage = activeStorage
): Promise<PlayerRecord[]> {
  await Promise.all(TOP_FLIGHT_LEAGUES.map((lg) => loadLeagueSquadsFromLocalDb(lg.id, storage)));
  return getOfflinePlayersByNationality(nationality);
}

export function clearLeagueMemoryCache(leagueId?: LeagueId): void {
  if (leagueId) {
    baseLeagueSquadMemoryCache.delete(leagueId);
    leagueSquadMemoryCache.delete(leagueId);
    inflightLeagueLoads.delete(leagueId);
  } else {
    baseLeagueSquadMemoryCache.clear();
    leagueSquadMemoryCache.clear();
    inflightLeagueLoads.clear();
  }
}

/**
 * Loads the bundled TypeScript squad module for a single league.
 * Bundled directly inside the application package & precached by Service Worker,
 * so it requires ZERO internet connection even on first launch in airplane mode.
 */
export async function loadBundledLeagueSquads(
  leagueId: LeagueId
): Promise<Record<string, PlayerRecord[]>> {
  switch (leagueId) {
    case 'premier-league': {
      const mod = await import('./squads/premier-league');
      return mod.PREMIER_LEAGUE_SQUADS;
    }
    case 'la-liga': {
      const mod = await import('./squads/la-liga');
      return mod.LA_LIGA_SQUADS;
    }
    case 'bundesliga': {
      const mod = await import('./squads/bundesliga');
      return mod.BUNDESLIGA_SQUADS;
    }
    case 'serie-a': {
      const mod = await import('./squads/serie-a');
      return mod.SERIE_A_SQUADS;
    }
    case 'ligue-1': {
      const mod = await import('./squads/ligue-1');
      return mod.LIGUE_1_SQUADS;
    }
    case 'liga-portugal': {
      const mod = await import('./squads/liga-portugal');
      return mod.LIGA_PORTUGAL_SQUADS;
    }
    case 'belgian-pro-league': {
      const mod = await import('./squads/belgian-pro-league');
      return mod.BELGIAN_PRO_LEAGUE_SQUADS;
    }
    case 'eredivisie': {
      const mod = await import('./squads/eredivisie');
      return mod.EREDIVISIE_SQUADS;
    }
    case 'super-lig': {
      const mod = await import('./squads/super-lig');
      return mod.SUPER_LIG_SQUADS;
    }
    case 'super-league-greece': {
      const mod = await import('./squads/super-league-greece');
      return mod.SUPER_LEAGUE_GREECE_SQUADS;
    }
    case 'mls': {
      const mod = await import('./squads/mls');
      return mod.MLS_SQUADS;
    }
    case 'saudi-pro-league': {
      const mod = await import('./squads/saudi-pro-league');
      return mod.SAUDI_PRO_LEAGUE_SQUADS;
    }
    case 'efl-championship':
    case 'efl-league-one':
    case 'efl-league-two':
    case 'segunda-division':
    case 'primera-federacion-g1':
    case 'primera-federacion-g2':
    case '2-bundesliga':
    case '3-liga':
    case 'serie-b':
    case 'serie-c-a':
    case 'serie-c-b':
    case 'serie-c-c':
    case 'ligue-2':
    case 'championnat-national':
    case 'liga-portugal-2':
    case 'liga-3-a':
    case 'liga-3-b':
    case 'challenger-pro-league':
    case 'eerste-divisie':
    case 'tff-1-lig':
    case 'super-league-2-greece':
    case 'saudi-first-division':
    default:
      return buildPyramidLeagueSquads(leagueId);
  }
}

/**
 * Bootstraps the persistent local database on launch with ZERO network calls.
 * - On fresh install (online or airplane mode): seeds local metadata immediately from bundled DB.
 * - On subsequent launches: hydrates active version & any previously saved league/club overrides.
 */
export async function initializeOfflineDatabase(
  storage: OfflineDatabaseStorage = activeStorage
): Promise<DatabaseMetaRecord> {
  if (storage === activeStorage && initPromise) {
    return initPromise;
  }

  const run = (async (): Promise<DatabaseMetaRecord> => {
    try {
      let storedMeta = await storage.getMeta();
      if (!storedMeta || storedMeta.schemaVersion !== DATABASE_SCHEMA_VERSION) {
        storedMeta = createDefaultBundledMeta();
        await storage.setMeta(storedMeta);
      }

      const [storedLeagues, storedClubs, persistedLeagues, storedCustomPlayers] = await Promise.all([
        storage.getAllLeagueOverrides(),
        storage.getAllClubOverrides(),
        storage.getAllPersistedSquadLeagueIds(),
        storage.getAllCustomPlayers ? storage.getAllCustomPlayers() : Promise.resolve({}),
      ]);

      const mergedMeta: DatabaseMetaRecord = {
        ...storedMeta,
        persistedLeagues,
      };

      if (storage === activeStorage) {
        leagueOverrides = storedLeagues;
        clubOverrides = storedClubs;
        if (Object.keys(storedCustomPlayers).length > 0) {
          customPlayersRegistry = {
            ...customPlayersRegistry,
            ...storedCustomPlayers,
          };
          writeCachedLocalCustomPlayers(customPlayersRegistry);
        }
        activeMeta = mergedMeta;
        writeCachedLocalMeta(mergedMeta);
        notifyDatabaseChanged();
      }
      return mergedMeta;
    } catch {
      // If IndexedDB is blocked (e.g. strict private browsing), transparently switch to memory
      const fallback = createDefaultBundledMeta();
      if (storage === activeStorage) {
        activeStorage = new InMemoryDatabaseStorage();
        activeMeta = fallback;
        leagueOverrides = {};
        clubOverrides = {};
        notifyDatabaseChanged();
      }
      return fallback;
    }
  })();

  if (storage === activeStorage) {
    initPromise = run;
  }
  return run;
}

/**
 * Loads a single league's squads strictly from local storage (IndexedDB -> bundled app data).
 * Never requires an internet connection. Persists bundled leagues into local storage lazily
 * on first access so subsequent offline sessions can also read straight from local DB.
 */
async function loadBaseLeagueSquadsFromLocalDb(
  baseLeagueId: LeagueId,
  storage: OfflineDatabaseStorage
): Promise<Record<string, PlayerRecord[]>> {
  const useSharedCache = storage === activeStorage;
  if (useSharedCache) {
    const cached = baseLeagueSquadMemoryCache.get(baseLeagueId);
    if (cached) return cached;
  }

  try {
    const persisted = await storage.getLeagueSquads(baseLeagueId);
    if (persisted && Object.keys(persisted).length > 0) {
      if (useSharedCache) {
        baseLeagueSquadMemoryCache.set(baseLeagueId, persisted);
      }
      return persisted;
    }
  } catch {
    // Fall through smoothly to bundled league dataset
  }

  const bundled = await loadBundledLeagueSquads(baseLeagueId);
  if (useSharedCache) {
    baseLeagueSquadMemoryCache.set(baseLeagueId, bundled);
  }
  // Persist top-flight leagues in background; lower pyramid squads are fast deterministic builds
  if ((LEAGUES_BY_ID[baseLeagueId]?.tier ?? 1) === 1) {
    void persistLeagueSeedNonBlocking(baseLeagueId, bundled, storage);
  }
  return bundled;
}

/**
 * Loads a single league's squads strictly from local storage (IndexedDB -> bundled app data).
 * Never requires an internet connection. Automatically resolves squads for promoted/relegated
 * clubs via their permanent club ID and `baseLeagueId` without duplicating club records.
 */
export async function loadLeagueSquadsFromLocalDb(
  leagueId: LeagueId,
  storage: OfflineDatabaseStorage = activeStorage
): Promise<Record<string, PlayerRecord[]>> {
  const useSharedCache = storage === activeStorage;
  if (useSharedCache) {
    const cached = leagueSquadMemoryCache.get(leagueId);
    if (cached) return cached;

    const existing = inflightLeagueLoads.get(leagueId);
    if (existing) return existing;
  }

  const promise = (async (): Promise<Record<string, PlayerRecord[]>> => {
    try {
      const hasAssignments = Object.keys(pyramidClubLeagueAssignments).length > 0;
      if (!hasAssignments) {
        const baseSquads = await loadBaseLeagueSquadsFromLocalDb(leagueId, storage);
        if (useSharedCache) {
          leagueSquadMemoryCache.set(leagueId, baseSquads);
        }
        return baseSquads;
      }

      // Dynamic pyramid mode: assemble squads for all clubs currently competing in `leagueId`
      const activeClubs = getOfflineClubsForLeague(leagueId);
      const neededBaseLeagues = Array.from(
        new Set<LeagueId>(activeClubs.map((c) => c.baseLeagueId ?? getOfflineClubBaseLeagueId(c.id)))
      );
      const baseSquadMaps = await Promise.all(
        neededBaseLeagues.map(async (bl) => [bl, await loadBaseLeagueSquadsFromLocalDb(bl, storage)] as const)
      );
      const byBaseLeague = new Map<LeagueId, Record<string, PlayerRecord[]>>(baseSquadMaps);
      const assembled: Record<string, PlayerRecord[]> = {};
      for (const club of activeClubs) {
        const bl = club.baseLeagueId ?? getOfflineClubBaseLeagueId(club.id);
        const squad = byBaseLeague.get(bl)?.[club.id];
        if (squad) {
          assembled[club.id] = squad;
        }
      }
      if (useSharedCache) {
        leagueSquadMemoryCache.set(leagueId, assembled);
      }
      return assembled;
    } finally {
      if (useSharedCache) {
        inflightLeagueLoads.delete(leagueId);
      }
    }
  })();

  if (useSharedCache) {
    inflightLeagueLoads.set(leagueId, promise);
  }
  return promise;
}

async function persistLeagueSeedNonBlocking(
  leagueId: LeagueId,
  squads: Record<string, PlayerRecord[]>,
  storage: OfflineDatabaseStorage
): Promise<void> {
  try {
    await storage.putLeagueSquads(leagueId, squads);
    const persistedLeagues = await storage.getAllPersistedSquadLeagueIds();
    const currentMeta = (await storage.getMeta()) ?? createDefaultBundledMeta();
    if (!currentMeta.persistedLeagues.includes(leagueId)) {
      const nextMeta: DatabaseMetaRecord = {
        ...currentMeta,
        persistedLeagues,
      };
      await storage.setMeta(nextMeta);
      if (storage === activeStorage) {
        activeMeta = nextMeta;
        writeCachedLocalMeta(nextMeta);
      }
    }
  } catch {
    // Never surface background persistence issues during gameplay
  }
}

/**
 * Internal helper used by the versioned updater to refresh runtime state
 * immediately after an atomic update, rollback, or reset.
 */
export async function refreshOfflineDatabaseState(
  storage: OfflineDatabaseStorage = activeStorage,
  touchedLeagues?: readonly LeagueId[]
): Promise<DatabaseMetaRecord> {
  const [storedMeta, storedLeagues, storedClubs, persistedLeagues] = await Promise.all([
    storage.getMeta(),
    storage.getAllLeagueOverrides(),
    storage.getAllClubOverrides(),
    storage.getAllPersistedSquadLeagueIds(),
  ]);

  const nextMeta: DatabaseMetaRecord = {
    ...(storedMeta ?? createDefaultBundledMeta()),
    persistedLeagues,
  };

  if (storage === activeStorage) {
    leagueOverrides = storedLeagues;
    clubOverrides = storedClubs;
    activeMeta = nextMeta;
    writeCachedLocalMeta(nextMeta);
    if (touchedLeagues && touchedLeagues.length > 0) {
      for (const lg of touchedLeagues) {
        baseLeagueSquadMemoryCache.delete(lg);
        leagueSquadMemoryCache.delete(lg);
        inflightLeagueLoads.delete(lg);
      }
    } else {
      baseLeagueSquadMemoryCache.clear();
      leagueSquadMemoryCache.clear();
      inflightLeagueLoads.clear();
    }
    notifyDatabaseChanged();
  }

  return nextMeta;
}

/**
 * Optionally pre-seeds all 12 top-flight leagues into local IndexedDB one league at a time
 * when the device is idle, without blocking UI or keeping all leagues in RAM.
 */
export async function preseedAllLeaguesToLocalDb(
  storage: OfflineDatabaseStorage = activeStorage
): Promise<number> {
  const existing = new Set(await storage.getAllPersistedSquadLeagueIds());
  let seededCount = existing.size;

  for (const league of TOP_FLIGHT_LEAGUES) {
    if (existing.has(league.id)) continue;
    try {
      const squads = await loadBundledLeagueSquads(league.id);
      await storage.putLeagueSquads(league.id, squads);
      seededCount += 1;
    } catch {
      // Stop silently on storage pressure — bundled fallback still works 100% offline
      break;
    }
  }

  const persistedLeagues = await storage.getAllPersistedSquadLeagueIds();
  const meta = (await storage.getMeta()) ?? createDefaultBundledMeta();
  const updatedMeta: DatabaseMetaRecord = {
    ...meta,
    persistedLeagues,
  };
  await storage.setMeta(updatedMeta);
  if (storage === activeStorage) {
    activeMeta = updatedMeta;
    writeCachedLocalMeta(updatedMeta);
    notifyDatabaseChanged();
  }
  return seededCount;
}
