import {
  getCachedOfflineLeagueSquads,
  getOfflineClubById,
  loadLeagueSquadsFromLocalDb,
} from './offlineDb';
import { findUefaAssociationClubById, getUefaAssociationClubSquad } from './uefaClubs';
import type { LeagueId, PlayerRecord } from './types';

/**
 * Loads a league's squad dataset strictly from the local offline database
 * (memory cache -> persistent IndexedDB -> bundled offline league chunk).
 * Keeps memory footprint tiny on Android/mobile while working 100% offline.
 */
export async function loadLeagueSquads(
  leagueId: LeagueId
): Promise<Record<string, PlayerRecord[]>> {
  return loadLeagueSquadsFromLocalDb(leagueId);
}

export async function loadClubSquad(clubId: string): Promise<PlayerRecord[]> {
  if (findUefaAssociationClubById(clubId)) {
    return getUefaAssociationClubSquad(clubId);
  }
  const club = getOfflineClubById(clubId);
  const leagueSquads = await loadLeagueSquadsFromLocalDb(club.leagueId);
  if (leagueSquads[club.id]) return leagueSquads[club.id];
  if (club.baseLeagueId && club.baseLeagueId !== club.leagueId) {
    const baseSquads = await loadLeagueSquadsFromLocalDb(club.baseLeagueId);
    return baseSquads[club.id] ?? [];
  }
  return [];
}

export function getCachedClubSquad(clubId: string): PlayerRecord[] | null {
  if (findUefaAssociationClubById(clubId)) {
    return getUefaAssociationClubSquad(clubId);
  }
  const club = getOfflineClubById(clubId);
  const leagueSquads = getCachedOfflineLeagueSquads(club.leagueId);
  if (leagueSquads?.[club.id]) return leagueSquads[club.id];
  if (club.baseLeagueId && club.baseLeagueId !== club.leagueId) {
    const baseSquads = getCachedOfflineLeagueSquads(club.baseLeagueId);
    if (baseSquads?.[club.id]) return baseSquads[club.id];
  }
  return null;
}

export function isLeagueSquadLoaded(leagueId: LeagueId): boolean {
  return getCachedOfflineLeagueSquads(leagueId) !== null;
}

