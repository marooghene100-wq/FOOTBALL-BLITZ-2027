import { useEffect, useState } from 'react';
import {
  getActiveDatabaseMeta,
  getOfflineClubs,
  getOfflineDatabaseRevision,
  getOfflineLeagues,
  subscribeOfflineDatabase,
  type DatabaseMetaRecord,
} from '../data/football/offlineDb';
import type { ClubMeta, LeagueId, LeagueMeta } from '../data/football/types';

export interface OfflineDatabaseView {
  meta: DatabaseMetaRecord;
  revision: number;
  leagues: readonly LeagueMeta[];
  clubs: readonly ClubMeta[];
  clubsByLeague: Record<LeagueId, ClubMeta[]>;
  clubsById: Record<string, ClubMeta>;
}

function buildSnapshot(): OfflineDatabaseView {
  const leagues = getOfflineLeagues();
  const clubs = getOfflineClubs();
  const clubsById: Record<string, ClubMeta> = {};
  const clubsByLeague = {} as Record<LeagueId, ClubMeta[]>;

  for (const lg of leagues) {
    clubsByLeague[lg.id] = [];
  }
  for (const club of clubs) {
    clubsById[club.id] = club;
    if (!clubsByLeague[club.leagueId]) {
      clubsByLeague[club.leagueId] = [];
    }
    clubsByLeague[club.leagueId].push(club);
  }

  return {
    meta: getActiveDatabaseMeta(),
    revision: getOfflineDatabaseRevision(),
    leagues,
    clubs,
    clubsByLeague,
    clubsById,
  };
}

export function useOfflineDatabase(): OfflineDatabaseView {
  const [snapshot, setSnapshot] = useState<OfflineDatabaseView>(() => buildSnapshot());

  useEffect(() => {
    const unsubscribe = subscribeOfflineDatabase(() => {
      setSnapshot(buildSnapshot());
    });
    return unsubscribe;
  }, []);

  return snapshot;
}
