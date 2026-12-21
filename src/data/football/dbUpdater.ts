import { ALL_CLUBS } from './clubs';
import { LEAGUES } from './leagues';
import {
  BUNDLED_DATABASE_VERSION,
  BUNDLED_PLAYER_COUNT,
  DATABASE_SCHEMA_VERSION,
  createDefaultBundledMeta,
  getOfflineDatabaseStorage,
  loadBundledLeagueSquads,
  refreshOfflineDatabaseState,
  type DatabaseMetaRecord,
  type DatabaseSnapshotRecord,
  type OfflineDatabaseStorage,
} from './offlineDb';
import {
  GOALKEEPER_ATTRIBUTE_KEYS,
  buildDetailedPlayerProfile,
  calculateGoalkeeperDetailedOverall,
  calculatePositionOverall,
  deriveSummaryAttributes,
} from './ratings';
import type {
  ClubMeta,
  DetailedPlayerAttributes,
  FormationId,
  GoalkeeperDetailedAttributes,
  LeagueId,
  LeagueMeta,
  NextSeasonRosterStatus,
  OutfieldAttributeKey,
  OutfieldDetailedAttributes,
  PlayerRecord,
  PositionCode,
  PreferredFoot,
  TeamRatingsSummary,
  VerificationStatus,
} from './types';

export const DEFAULT_MANIFEST_URL = '/database/manifest.json';

const VALID_POSITIONS = new Set<PositionCode>([
  'GK',
  'RB',
  'RWB',
  'CB',
  'LB',
  'LWB',
  'CDM',
  'CM',
  'CAM',
  'RM',
  'LM',
  'RW',
  'LW',
  'CF',
  'ST',
]);

const VALID_FORMATIONS = new Set<FormationId>([
  '4-3-3',
  '4-4-2',
  '4-2-3-1',
  '3-5-2',
  '3-4-3',
  '4-1-4-1',
]);

const VALID_OUTFIELD_KEYS: readonly OutfieldAttributeKey[] = [
  'acceleration',
  'sprintSpeed',
  'agility',
  'stamina',
  'strength',
  'jumping',
  'balance',
  'ballControl',
  'dribbling',
  'shortPassing',
  'longPassing',
  'throughPassing',
  'crossing',
  'finishing',
  'shotPower',
  'longShots',
  'heading',
  'tackling',
  'slidingTackle',
  'vision',
  'composure',
  'attackingPositioning',
  'defensiveAwareness',
  'interceptions',
  'reactions',
  'decisionMaking',
];

export interface DatabaseManifest {
  version: string;
  schemaVersion: number;
  publishedAt: string;
  changelog: string;
  packageUrl?: string;
  leagueCount: number;
  clubCount: number;
  playerCount: number;
}

export interface DatabaseLeaguePatch {
  id: LeagueId;
  name?: string;
  shortName?: string;
  season?: string;
  verifiedDate?: string;
  source?: string;
}

export interface DatabaseClubPatch {
  id: string;
  name?: string;
  shortName?: string;
  stadium?: string;
  tacticalStyle?: string;
  defaultFormation?: FormationId;
  ratings?: TeamRatingsSummary;
}

export interface DatabasePlayerPatch {
  /** Stable player ID — updates existing player in-place without duplicating */
  id: string;
  /** Current league containing the player (optional if derivable from clubId) */
  leagueId?: LeagueId;
  /** Target club ID (supports transferring an existing player cleanly between clubs) */
  clubId?: string;
  fullName?: string;
  shortName?: string;
  nationality?: string;
  age?: number;
  primaryPosition?: PositionCode;
  secondaryPositions?: PositionCode[];
  shirtNumber?: number;
  preferredFoot?: PreferredFoot;
  overall?: number;
  detailedAttributes?: DetailedPlayerAttributes;
  verificationStatus?: VerificationStatus;
  verificationNote?: string;
  registrationSeason?: string;
  nextSeasonStatus?: NextSeasonRosterStatus;
  nextSeasonNote?: string;
}

export interface DatabaseUpdatePackage {
  version: string;
  schemaVersion: number;
  publishedAt: string;
  changelog: string;
  leagueUpdates?: DatabaseLeaguePatch[];
  clubUpdates?: DatabaseClubPatch[];
  playerUpdates?: DatabasePlayerPatch[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export interface ApplyUpdateResult {
  applied: boolean;
  rolledBack: boolean;
  version: string;
  updatedLeagues: number;
  updatedClubs: number;
  updatedPlayers: number;
  error?: string;
}

export interface UpdateCheckResult {
  status: 'offline' | 'offline_fallback' | 'up_to_date' | 'updated' | 'error_rolled_back';
  currentVersion: string;
  remoteVersion?: string;
  message: string;
  updatedPlayers?: number;
}

function isValidRatingInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 99;
}

function hashPlayerId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function parseVersionSegments(version: string): number[] | null {
  const trimmed = version.trim();
  if (!/^\d+(\.\d+)*(-?\d+)?$/.test(trimmed)) return null;
  const parts = trimmed.split(/[.-]/).map((segment) => Number.parseInt(segment, 10));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  return parts;
}

/**
 * Compares two database version strings (e.g. "2026.11.21-1" vs "2026.12.01-1").
 * Returns >0 if a > b, <0 if a < b, 0 if equal.
 */
export function compareDatabaseVersions(a: string, b: string): number {
  const segA = parseVersionSegments(a);
  const segB = parseVersionSegments(b);
  if (!segA || !segB) {
    return a.localeCompare(b);
  }
  const maxLen = Math.max(segA.length, segB.length);
  for (let i = 0; i < maxLen; i++) {
    const numA = segA[i] ?? 0;
    const numB = segB[i] ?? 0;
    if (numA !== numB) return numA > numB ? 1 : -1;
  }
  return 0;
}

function validateDetailedAttributes(
  attrs: DetailedPlayerAttributes,
  expectedPos: PositionCode | undefined,
  prefix: string,
  errors: string[]
): void {
  if (!attrs || typeof attrs !== 'object') {
    errors.push(`${prefix}: detailedAttributes must be an object`);
    return;
  }
  if (attrs.kind === 'goalkeeper') {
    if (expectedPos && expectedPos !== 'GK') {
      errors.push(`${prefix}: goalkeeper detailedAttributes cannot be assigned to ${expectedPos}`);
    }
    const gk = attrs as GoalkeeperDetailedAttributes;
    for (const key of GOALKEEPER_ATTRIBUTE_KEYS) {
      if (!isValidRatingInt(gk[key])) {
        errors.push(`${prefix}: invalid GK attribute ${key}=${String(gk[key])}`);
      }
    }
    return;
  }
  if (attrs.kind === 'outfield') {
    if (expectedPos === 'GK') {
      errors.push(`${prefix}: outfield detailedAttributes cannot be assigned to GK`);
    }
    const out = attrs as OutfieldDetailedAttributes;
    for (const key of VALID_OUTFIELD_KEYS) {
      if (!isValidRatingInt(out[key])) {
        errors.push(`${prefix}: invalid outfield attribute ${key}=${String(out[key])}`);
      }
    }
    return;
  }
  errors.push(`${prefix}: unknown detailedAttributes kind`);
}

/**
 * Strictly validates an update package BEFORE touching any persisted local data.
 * Rejects invalid schema, bad versions, duplicate IDs, unknown club/league IDs,
 * and out-of-range ratings/attributes.
 */
export function validateDatabaseUpdatePackage(pkg: unknown): ValidationResult {
  const errors: string[] = [];
  if (!pkg || typeof pkg !== 'object') {
    return { valid: false, errors: ['Update package must be a JSON object'] };
  }

  const candidate = pkg as Partial<DatabaseUpdatePackage>;

  if (typeof candidate.version !== 'string' || !parseVersionSegments(candidate.version)) {
    errors.push('Invalid or missing database version string');
  }
  if (candidate.schemaVersion !== DATABASE_SCHEMA_VERSION) {
    errors.push(
      `Unsupported database schemaVersion: expected ${DATABASE_SCHEMA_VERSION}, got ${String(candidate.schemaVersion)}`
    );
  }
  if (typeof candidate.publishedAt !== 'string' || candidate.publishedAt.trim().length < 8) {
    errors.push('Missing or invalid publishedAt timestamp');
  }
  if (typeof candidate.changelog !== 'string' || candidate.changelog.trim().length === 0) {
    errors.push('Missing changelog description');
  }

  const knownLeagueIds = new Set<string>(LEAGUES.map((l) => l.id));
  const knownClubIds = new Set<string>(ALL_CLUBS.map((c) => c.id));

  if (candidate.leagueUpdates !== undefined) {
    if (!Array.isArray(candidate.leagueUpdates)) {
      errors.push('leagueUpdates must be an array');
    } else {
      const seenLeagues = new Set<string>();
      for (const lp of candidate.leagueUpdates) {
        if (!lp || typeof lp.id !== 'string' || !knownLeagueIds.has(lp.id)) {
          errors.push(`Unknown league ID in leagueUpdates: ${String(lp?.id)}`);
          continue;
        }
        if (seenLeagues.has(lp.id)) {
          errors.push(`Duplicate league ID in leagueUpdates: ${lp.id}`);
        }
        seenLeagues.add(lp.id);
      }
    }
  }

  if (candidate.clubUpdates !== undefined) {
    if (!Array.isArray(candidate.clubUpdates)) {
      errors.push('clubUpdates must be an array');
    } else {
      const seenClubs = new Set<string>();
      for (const cp of candidate.clubUpdates) {
        if (!cp || typeof cp.id !== 'string' || !knownClubIds.has(cp.id)) {
          errors.push(`Unknown club ID in clubUpdates: ${String(cp?.id)}`);
          continue;
        }
        if (seenClubs.has(cp.id)) {
          errors.push(`Duplicate club ID in clubUpdates: ${cp.id}`);
        }
        seenClubs.add(cp.id);
        if (cp.defaultFormation !== undefined && !VALID_FORMATIONS.has(cp.defaultFormation)) {
          errors.push(`Invalid formation on club ${cp.id}: ${String(cp.defaultFormation)}`);
        }
        if (cp.ratings !== undefined) {
          const r = cp.ratings;
          if (
            !isValidRatingInt(r.overall) ||
            !isValidRatingInt(r.attack) ||
            !isValidRatingInt(r.midfield) ||
            !isValidRatingInt(r.defence)
          ) {
            errors.push(`Invalid team ratings on club ${cp.id}`);
          }
        }
      }
    }
  }

  if (candidate.playerUpdates !== undefined) {
    if (!Array.isArray(candidate.playerUpdates)) {
      errors.push('playerUpdates must be an array');
    } else {
      const seenPlayers = new Set<string>();
      for (const pp of candidate.playerUpdates) {
        if (!pp || typeof pp.id !== 'string' || pp.id.trim().length === 0) {
          errors.push('Player update missing stable id');
          continue;
        }
        if (seenPlayers.has(pp.id)) {
          errors.push(`Duplicate player ID in playerUpdates: ${pp.id}`);
        }
        seenPlayers.add(pp.id);

        if (pp.leagueId !== undefined && !knownLeagueIds.has(pp.leagueId)) {
          errors.push(`Player ${pp.id}: unknown leagueId ${String(pp.leagueId)}`);
        }
        if (pp.clubId !== undefined && !knownClubIds.has(pp.clubId)) {
          errors.push(`Player ${pp.id}: unknown clubId ${String(pp.clubId)}`);
        }
        if (pp.overall !== undefined && !isValidRatingInt(pp.overall)) {
          errors.push(`Player ${pp.id}: overall must be integer 1..99`);
        }
        if (pp.shirtNumber !== undefined && !isValidRatingInt(pp.shirtNumber)) {
          errors.push(`Player ${pp.id}: shirtNumber must be integer 1..99`);
        }
        if (
          pp.age !== undefined &&
          (typeof pp.age !== 'number' || !Number.isInteger(pp.age) || pp.age < 14 || pp.age > 50)
        ) {
          errors.push(`Player ${pp.id}: age must be integer 14..50`);
        }
        if (pp.primaryPosition !== undefined && !VALID_POSITIONS.has(pp.primaryPosition)) {
          errors.push(`Player ${pp.id}: invalid primaryPosition ${String(pp.primaryPosition)}`);
        }
        if (pp.secondaryPositions !== undefined) {
          if (
            !Array.isArray(pp.secondaryPositions) ||
            pp.secondaryPositions.some((pos) => !VALID_POSITIONS.has(pos))
          ) {
            errors.push(`Player ${pp.id}: invalid secondaryPositions`);
          }
        }
        if (pp.detailedAttributes !== undefined) {
          validateDetailedAttributes(
            pp.detailedAttributes,
            pp.primaryPosition,
            `Player ${pp.id}`,
            errors
          );
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

function applyPatchToExistingPlayer(existing: PlayerRecord, patch: DatabasePlayerPatch): PlayerRecord {
  const nextPos = patch.primaryPosition ?? existing.primaryPosition;
  const nextSecondary = patch.secondaryPositions ?? existing.secondaryPositions;
  const nextClubId = patch.clubId ?? existing.clubId;
  const nextFoot = patch.preferredFoot ?? existing.preferredFoot;

  let nextDetailed = existing.detailedAttributes;
  let nextSummary = existing.attributes;
  let nextOverall = existing.overall;
  let nextRole = existing.role;
  let nextSecondaryRatings = existing.secondaryRatings;

  if (patch.detailedAttributes) {
    nextDetailed = patch.detailedAttributes;
    nextSummary = deriveSummaryAttributes(patch.detailedAttributes);
    nextOverall =
      patch.detailedAttributes.kind === 'goalkeeper'
        ? calculateGoalkeeperDetailedOverall(patch.detailedAttributes)
        : calculatePositionOverall(nextPos, patch.detailedAttributes);
  } else if (patch.overall !== undefined || patch.primaryPosition !== undefined) {
    const targetOvr = patch.overall ?? existing.overall;
    const seed = hashPlayerId(existing.id);
    const rebuilt = buildDetailedPlayerProfile(
      nextPos,
      targetOvr,
      seed,
      nextFoot,
      nextSecondary,
      undefined,
      patch.fullName ?? existing.fullName
    );
    nextDetailed = rebuilt.detailedAttributes;
    nextSummary = rebuilt.attributes;
    nextOverall = rebuilt.overall;
    nextRole = rebuilt.role;
    nextSecondaryRatings = rebuilt.secondaryRatings;
  }

  return {
    ...existing,
    id: existing.id, // Stable ID strictly preserved
    clubId: nextClubId,
    fullName: patch.fullName ?? existing.fullName,
    shortName: patch.shortName ?? existing.shortName,
    nationality: patch.nationality ?? existing.nationality,
    age: patch.age ?? existing.age,
    primaryPosition: nextPos,
    secondaryPositions: nextSecondary,
    shirtNumber: patch.shirtNumber ?? existing.shirtNumber,
    preferredFoot: nextFoot,
    overall: nextOverall,
    attributes: nextSummary,
    detailedAttributes: nextDetailed,
    role: nextRole,
    secondaryRatings: nextSecondaryRatings,
    verificationStatus: patch.verificationStatus ?? existing.verificationStatus,
    verificationNote: patch.verificationNote ?? existing.verificationNote,
    registrationSeason: patch.registrationSeason ?? existing.registrationSeason,
    nextSeasonStatus: patch.nextSeasonStatus ?? existing.nextSeasonStatus,
    nextSeasonNote: patch.nextSeasonNote ?? existing.nextSeasonNote,
  };
}

async function loadLeagueSquadsForMutation(
  leagueId: LeagueId,
  storage: OfflineDatabaseStorage
): Promise<Record<string, PlayerRecord[]>> {
  const stored = await storage.getLeagueSquads(leagueId);
  if (stored) {
    return JSON.parse(JSON.stringify(stored)) as Record<string, PlayerRecord[]>;
  }
  const bundled = await loadBundledLeagueSquads(leagueId);
  return JSON.parse(JSON.stringify(bundled)) as Record<string, PlayerRecord[]>;
}

/**
 * Restores the previous valid database snapshot cleanly.
 */
export async function rollbackDatabaseUpdate(
  storage: OfflineDatabaseStorage = getOfflineDatabaseStorage()
): Promise<{ restored: boolean; version: string }> {
  const snapshot = await storage.getSnapshot();
  if (!snapshot) {
    const current = (await storage.getMeta()) ?? createDefaultBundledMeta();
    return { restored: false, version: current.version };
  }

  await storage.clearLeagueOverrides();
  if (Object.keys(snapshot.leagues).length > 0) {
    await storage.putLeagueOverrides(snapshot.leagues);
  }

  await storage.clearClubOverrides();
  if (Object.keys(snapshot.clubs).length > 0) {
    await storage.putClubOverrides(snapshot.clubs);
  }

  const touchedLeagues = Object.keys(snapshot.squads) as LeagueId[];
  for (const leagueId of touchedLeagues) {
    const snapSquads = snapshot.squads[leagueId];
    if (snapSquads) {
      await storage.putLeagueSquads(leagueId, snapSquads);
    } else {
      await storage.deleteLeagueSquads(leagueId);
    }
  }

  const restoredMeta: DatabaseMetaRecord = {
    ...snapshot.meta,
    hasRollbackSnapshot: false,
    previousVersion: null,
  };
  await storage.setMeta(restoredMeta);
  await storage.setSnapshot(null);

  await refreshOfflineDatabaseState(storage, touchedLeagues.length > 0 ? touchedLeagues : undefined);
  return { restored: true, version: restoredMeta.version };
}

/**
 * Resets local overrides back to the clean bundled 2026/27 offline database.
 */
export async function resetToBundledDatabase(
  storage: OfflineDatabaseStorage = getOfflineDatabaseStorage()
): Promise<DatabaseMetaRecord> {
  await storage.clearLeagueOverrides();
  await storage.clearClubOverrides();
  await storage.clearAllSquads();
  await storage.setSnapshot(null);
  const bundledMeta = createDefaultBundledMeta();
  await storage.setMeta(bundledMeta);
  return refreshOfflineDatabaseState(storage);
}

/**
 * Validates and atomically applies a versioned database update package.
 * - Preserves stable league, club, and player IDs.
 * - Updates existing records in-place (zero duplication, even on cross-club transfers).
 * - Snapshots prior valid state before writing and automatically rolls back if any step fails.
 */
export async function applyDatabaseUpdatePackage(
  pkg: DatabaseUpdatePackage,
  storage: OfflineDatabaseStorage = getOfflineDatabaseStorage()
): Promise<ApplyUpdateResult> {
  const currentMeta = (await storage.getMeta()) ?? createDefaultBundledMeta();

  // 1. Validate completely before mutating anything
  const validation = validateDatabaseUpdatePackage(pkg);
  if (!validation.valid) {
    return {
      applied: false,
      rolledBack: false,
      version: currentMeta.version,
      updatedLeagues: 0,
      updatedClubs: 0,
      updatedPlayers: 0,
      error: validation.errors[0] ?? 'Invalid update package',
    };
  }

  // 2. Skip if package is not newer than current local version
  if (compareDatabaseVersions(pkg.version, currentMeta.version) <= 0) {
    return {
      applied: false,
      rolledBack: false,
      version: currentMeta.version,
      updatedLeagues: 0,
      updatedClubs: 0,
      updatedPlayers: 0,
      error: `Local database v${currentMeta.version} is already up to date`,
    };
  }

  const clubToLeague = new Map<string, LeagueId>(ALL_CLUBS.map((c) => [c.id, c.leagueId]));

  // Determine affected leagues upfront for snapshot & minimal memory footprint
  const affectedLeagues = new Set<LeagueId>();
  const playerPatches = pkg.playerUpdates ?? [];
  for (const pp of playerPatches) {
    if (pp.leagueId) affectedLeagues.add(pp.leagueId);
    if (pp.clubId) {
      const targetLeague = clubToLeague.get(pp.clubId);
      if (targetLeague) affectedLeagues.add(targetLeague);
    }
  }

  // If any player patch omits both leagueId and current clubId, scan leagues lazily to locate them
  const needsGlobalScan = playerPatches.some((pp) => !pp.leagueId);
  const leaguesToLoad: LeagueId[] = needsGlobalScan
    ? LEAGUES.map((l) => l.id)
    : Array.from(affectedLeagues);

  // 3. Build complete pre-update snapshot BEFORE any writes
  const [prevLeagueOverrides, prevClubOverrides] = await Promise.all([
    storage.getAllLeagueOverrides(),
    storage.getAllClubOverrides(),
  ]);

  const workingSquads = new Map<LeagueId, Record<string, PlayerRecord[]>>();
  const snapshotSquads: Partial<Record<LeagueId, Record<string, PlayerRecord[]>>> = {};

  for (const leagueId of leaguesToLoad) {
    const existingPersisted = await storage.getLeagueSquads(leagueId);
    if (existingPersisted) {
      snapshotSquads[leagueId] = JSON.parse(JSON.stringify(existingPersisted)) as Record<
        string,
        PlayerRecord[]
      >;
    }
    const loaded = await loadLeagueSquadsForMutation(leagueId, storage);
    workingSquads.set(leagueId, loaded);
  }

  const snapshot: DatabaseSnapshotRecord = {
    id: 'previous_valid',
    savedAt: new Date().toISOString(),
    meta: currentMeta,
    leagues: prevLeagueOverrides,
    clubs: prevClubOverrides,
    squads: snapshotSquads,
  };

  // Prepare updated overlays in memory first
  const nextLeagueOverrides: Record<string, LeagueMeta> = { ...prevLeagueOverrides };
  let updatedLeaguesCount = 0;
  for (const lp of pkg.leagueUpdates ?? []) {
    const base = nextLeagueOverrides[lp.id] ?? LEAGUES.find((l) => l.id === lp.id);
    if (!base) continue;
    nextLeagueOverrides[lp.id] = {
      ...base,
      name: lp.name ?? base.name,
      shortName: lp.shortName ?? base.shortName,
      season: lp.season ?? base.season,
      verifiedDate: lp.verifiedDate ?? base.verifiedDate,
      source: lp.source ?? base.source,
    };
    updatedLeaguesCount += 1;
  }

  const nextClubOverrides: Record<string, ClubMeta> = { ...prevClubOverrides };
  let updatedClubsCount = 0;
  for (const cp of pkg.clubUpdates ?? []) {
    const base = nextClubOverrides[cp.id] ?? ALL_CLUBS.find((c) => c.id === cp.id);
    if (!base) continue;
    nextClubOverrides[cp.id] = {
      ...base,
      name: cp.name ?? base.name,
      shortName: cp.shortName ?? base.shortName,
      stadium: cp.stadium ?? base.stadium,
      tacticalStyle: cp.tacticalStyle ?? base.tacticalStyle,
      defaultFormation: cp.defaultFormation ?? base.defaultFormation,
      ratings: cp.ratings ?? base.ratings,
    };
    updatedClubsCount += 1;
  }

  // Locate and update players in-place by stable player ID (never duplicating!)
  const mutatedLeagueIds = new Set<LeagueId>();
  let updatedPlayersCount = 0;

  for (const pp of playerPatches) {
    let foundLeagueId: LeagueId | null = null;
    let foundClubId: string | null = null;
    let foundIndex = -1;

    for (const [leagueId, clubMap] of workingSquads.entries()) {
      for (const [clubId, roster] of Object.entries(clubMap)) {
        const idx = roster.findIndex((p) => p.id === pp.id);
        if (idx !== -1) {
          foundLeagueId = leagueId;
          foundClubId = clubId;
          foundIndex = idx;
          break;
        }
      }
      if (foundIndex !== -1) break;
    }

    if (foundIndex !== -1 && foundLeagueId && foundClubId) {
      const sourceLeagueMap = workingSquads.get(foundLeagueId)!;
      const existingPlayer = sourceLeagueMap[foundClubId][foundIndex];
      const updatedPlayer = applyPatchToExistingPlayer(existingPlayer, pp);
      const destClubId = updatedPlayer.clubId;
      const destLeagueId = clubToLeague.get(destClubId) ?? foundLeagueId;

      if (destClubId === foundClubId && destLeagueId === foundLeagueId) {
        // In-place update at same club
        sourceLeagueMap[foundClubId][foundIndex] = updatedPlayer;
        mutatedLeagueIds.add(foundLeagueId);
      } else {
        // Transfer existing player cleanly without duplication
        sourceLeagueMap[foundClubId].splice(foundIndex, 1);
        mutatedLeagueIds.add(foundLeagueId);

        let destLeagueMap = workingSquads.get(destLeagueId);
        if (!destLeagueMap) {
          const prevDest = await storage.getLeagueSquads(destLeagueId);
          if (prevDest) {
            snapshotSquads[destLeagueId] = JSON.parse(JSON.stringify(prevDest)) as Record<
              string,
              PlayerRecord[]
            >;
          }
          destLeagueMap = await loadLeagueSquadsForMutation(destLeagueId, storage);
          workingSquads.set(destLeagueId, destLeagueMap);
        }
        if (!destLeagueMap[destClubId]) {
          destLeagueMap[destClubId] = [];
        }
        // Ensure zero duplicate IDs at destination club
        destLeagueMap[destClubId] = destLeagueMap[destClubId].filter((p) => p.id !== updatedPlayer.id);
        destLeagueMap[destClubId].push(updatedPlayer);
        mutatedLeagueIds.add(destLeagueId);
      }
      updatedPlayersCount += 1;
    } else if (pp.clubId && pp.fullName && pp.primaryPosition && pp.overall !== undefined) {
      // Optional validated addition of a brand-new player (when stable ID does not yet exist)
      const destLeagueId = clubToLeague.get(pp.clubId);
      if (!destLeagueId) continue;
      let destLeagueMap = workingSquads.get(destLeagueId);
      if (!destLeagueMap) {
        destLeagueMap = await loadLeagueSquadsForMutation(destLeagueId, storage);
        workingSquads.set(destLeagueId, destLeagueMap);
      }
      const rebuilt = buildDetailedPlayerProfile(
        pp.primaryPosition,
        pp.overall,
        hashPlayerId(pp.id),
        pp.preferredFoot ?? 'Right',
        pp.secondaryPositions ?? [],
        undefined,
        pp.fullName
      );
      const newPlayer: PlayerRecord = {
        id: pp.id,
        clubId: pp.clubId,
        fullName: pp.fullName,
        shortName: pp.shortName ?? pp.fullName.split(' ').slice(-1)[0],
        nationality: pp.nationality ?? 'Unknown',
        age: pp.age ?? 22,
        primaryPosition: pp.primaryPosition,
        secondaryPositions: pp.secondaryPositions ?? [],
        shirtNumber: pp.shirtNumber ?? 99,
        preferredFoot: pp.preferredFoot ?? 'Right',
        overall: rebuilt.overall,
        attributes: rebuilt.attributes,
        detailedAttributes: pp.detailedAttributes ?? rebuilt.detailedAttributes,
        role: rebuilt.role,
        secondaryRatings: rebuilt.secondaryRatings,
        hairColor: '#1f2937',
        skinTone: '#d9a074',
        verificationStatus: pp.verificationStatus ?? 'verified',
        verificationNote: pp.verificationNote,
        registrationSeason: pp.registrationSeason ?? '2026/27',
        nextSeasonStatus: pp.nextSeasonStatus,
        nextSeasonNote: pp.nextSeasonNote,
      };
      if (!destLeagueMap[pp.clubId]) destLeagueMap[pp.clubId] = [];
      destLeagueMap[pp.clubId].push(newPlayer);
      mutatedLeagueIds.add(destLeagueId);
      updatedPlayersCount += 1;
    }
  }

  // Only keep snapshot squad entries for leagues that are actually being written
  const trimmedSnapshotSquads: Partial<Record<LeagueId, Record<string, PlayerRecord[]>>> = {};
  for (const leagueId of mutatedLeagueIds) {
    if (snapshotSquads[leagueId]) {
      trimmedSnapshotSquads[leagueId] = snapshotSquads[leagueId];
    }
  }
  snapshot.squads = trimmedSnapshotSquads;

  // 4. Persist snapshot and apply mutations atomically; roll back on ANY write error
  try {
    await storage.setSnapshot(snapshot);

    if (updatedLeaguesCount > 0) {
      await storage.putLeagueOverrides(nextLeagueOverrides);
    }
    if (updatedClubsCount > 0) {
      await storage.putClubOverrides(nextClubOverrides);
    }
    for (const leagueId of mutatedLeagueIds) {
      const updatedMap = workingSquads.get(leagueId);
      if (updatedMap) {
        await storage.putLeagueSquads(leagueId, updatedMap);
      }
    }

    const persistedLeagues = await storage.getAllPersistedSquadLeagueIds();
    const nextMeta: DatabaseMetaRecord = {
      version: pkg.version,
      bundledVersion: BUNDLED_DATABASE_VERSION,
      schemaVersion: DATABASE_SCHEMA_VERSION,
      updatedAt: pkg.publishedAt,
      lastCheckedAt: new Date().toISOString(),
      source: 'local_update',
      leagueCount: LEAGUES.length,
      clubCount: ALL_CLUBS.length,
      playerCount: BUNDLED_PLAYER_COUNT,
      hasRollbackSnapshot: true,
      previousVersion: currentMeta.version,
      changelog: pkg.changelog,
      persistedLeagues,
    };
    await storage.setMeta(nextMeta);
    await refreshOfflineDatabaseState(storage, Array.from(mutatedLeagueIds));

    return {
      applied: true,
      rolledBack: false,
      version: nextMeta.version,
      updatedLeagues: updatedLeaguesCount,
      updatedClubs: updatedClubsCount,
      updatedPlayers: updatedPlayersCount,
    };
  } catch (err) {
    // Automatic rollback to previous valid database state
    try {
      await rollbackDatabaseUpdate(storage);
    } catch {
      await refreshOfflineDatabaseState(storage);
    }
    return {
      applied: false,
      rolledBack: true,
      version: currentMeta.version,
      updatedLeagues: 0,
      updatedClubs: 0,
      updatedPlayers: 0,
      error: err instanceof Error ? err.message : 'Storage write failed; rolled back safely',
    };
  }
}

export interface OptionalUpdateCheckOptions {
  manifestUrl?: string;
  storage?: OfflineDatabaseStorage;
  fetchImpl?: typeof fetch;
  isOnline?: boolean;
  timeoutMs?: number;
}

/**
 * Optional, non-blocking database update check.
 * - Never throws and never blocks offline gameplay.
 * - Immediately skips network calls when offline.
 * - Checks version first so it NEVER re-downloads the database when already up to date.
 * - Validates and atomically applies updates, preserving the previous valid DB if anything fails.
 */
export async function checkForOptionalDatabaseUpdate(
  options: OptionalUpdateCheckOptions = {}
): Promise<UpdateCheckResult> {
  const storage = options.storage ?? getOfflineDatabaseStorage();
  const currentMeta = (await storage.getMeta()) ?? createDefaultBundledMeta();
  const isOnline =
    options.isOnline ?? (typeof navigator !== 'undefined' ? navigator.onLine : true);

  if (!isOnline) {
    return {
      status: 'offline',
      currentVersion: currentMeta.version,
      message: `Offline mode — using local squad database v${currentMeta.version}.`,
    };
  }

  const fetchFn = options.fetchImpl ?? (typeof fetch === 'function' ? fetch : null);
  if (!fetchFn) {
    return {
      status: 'offline_fallback',
      currentVersion: currentMeta.version,
      message: `Using local offline squad database v${currentMeta.version}.`,
    };
  }

  const manifestUrl = options.manifestUrl ?? DEFAULT_MANIFEST_URL;
  const timeoutMs = options.timeoutMs ?? 4000;

  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    let manifestRes: Response;
    try {
      manifestRes = await fetchFn(manifestUrl, {
        cache: 'no-store',
        signal: controller?.signal,
      });
    } finally {
      if (timer) clearTimeout(timer);
    }

    if (!manifestRes.ok) {
      return {
        status: 'offline_fallback',
        currentVersion: currentMeta.version,
        message: `Using local squad database v${currentMeta.version}.`,
      };
    }

    const manifest = (await manifestRes.json()) as Partial<DatabaseManifest>;
    if (
      typeof manifest.version !== 'string' ||
      manifest.schemaVersion !== DATABASE_SCHEMA_VERSION
    ) {
      return {
        status: 'offline_fallback',
        currentVersion: currentMeta.version,
        message: `Local squad database v${currentMeta.version} active.`,
      };
    }

    // Record check timestamp locally
    const checkedMeta: DatabaseMetaRecord = {
      ...currentMeta,
      lastCheckedAt: new Date().toISOString(),
    };
    await storage.setMeta(checkedMeta);
    await refreshOfflineDatabaseState(storage, []);

    // Skip download completely if local DB is already at or newer than remote version
    if (compareDatabaseVersions(manifest.version, currentMeta.version) <= 0) {
      return {
        status: 'up_to_date',
        currentVersion: currentMeta.version,
        remoteVersion: manifest.version,
        message: `Squad database is up to date (v${currentMeta.version}).`,
      };
    }

    if (!manifest.packageUrl) {
      return {
        status: 'up_to_date',
        currentVersion: currentMeta.version,
        remoteVersion: manifest.version,
        message: `Squad database v${currentMeta.version} is active.`,
      };
    }

    // Download optional delta package
    const pkgRes = await fetchFn(manifest.packageUrl, { cache: 'no-store' });
    if (!pkgRes.ok) {
      return {
        status: 'error_rolled_back',
        currentVersion: currentMeta.version,
        remoteVersion: manifest.version,
        message: `Update download unavailable — kept local database v${currentMeta.version}.`,
      };
    }

    const pkg = (await pkgRes.json()) as DatabaseUpdatePackage;
    const applyRes = await applyDatabaseUpdatePackage(pkg, storage);
    if (!applyRes.applied) {
      return {
        status: 'error_rolled_back',
        currentVersion: applyRes.version,
        remoteVersion: manifest.version,
        message: `Update validation failed — kept valid local database v${applyRes.version}.`,
      };
    }

    return {
      status: 'updated',
      currentVersion: applyRes.version,
      remoteVersion: manifest.version,
      updatedPlayers: applyRes.updatedPlayers,
      message: `Updated local squad database to v${applyRes.version}.`,
    };
  } catch {
    // Graceful silent offline fallback — never surface network errors during gameplay
    return {
      status: 'offline_fallback',
      currentVersion: currentMeta.version,
      message: `Offline safe — using local squad database v${currentMeta.version}.`,
    };
  }
}
