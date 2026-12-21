/**
 * FOOTBALL BLITZ 2027 — Lightweight Open World Save-State Normalization & Weekly Security Upkeep
 *
 * Kept decoupled from the heavy 2.5D map builder, road network, traffic simulation,
 * and renderer modules so Player Career save loading never pulls in the Open World
 * engine graph until the player actually enters the city.
 */

import type { ClubMeta } from '../../data/football/types';
import type { PlayerCareerSave } from '../playerCareer';
import type { FinancialLedgerEntry, PlayerCareerEconomyState } from '../playerCareerFinance';
import { getLifestyleCatalogItem } from '../playerCareerLifestyle';
import { formatEuroCurrency } from '../playerCareerTransfers';
import { getSecurityUpgradeById, resolveCityThemeForCareer } from './cityCatalog';
import {
  createInitialLifeSimState,
  normalizeLifeSimState,
} from './lifeSimState';
import {
  createInitialActivityProgress,
  normalizeActivityProgress,
} from './activities';
import type {
  OpenWorldDistrictId,
  PlayerOpenWorldState,
  PlayerSecurityState,
  SecurityUpgradeId,
} from './types';

const WORLD_WIDTH_BOUNDS = 220;
const WORLD_HEIGHT_BOUNDS = 160;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function createDefaultSecurityState(): PlayerSecurityState {
  return {
    ownedUpgrades: [],
    bodyguardActive: false,
    privateEntranceUnlocked: false,
    weeklySecurityCost: 0,
    settledWeekKeys: [],
    incidentsHandled: 0,
  };
}

export function computeWeeklySecurityCost(ownedUpgrades: SecurityUpgradeId[]): number {
  let total = 0;
  for (const id of ownedUpgrades) {
    const def = getSecurityUpgradeById(id);
    if (def) total += def.weeklyUpkeep;
  }
  return total;
}

export function computeSecurityProtectionScore(security: PlayerSecurityState): number {
  let score = 0;
  for (const id of security.ownedUpgrades) {
    const def = getSecurityUpgradeById(id);
    if (def) score += def.protectionScore;
  }
  return clamp(score, 0, 100);
}

export function createInitialOpenWorldState(
  leagueId: PlayerCareerSave['leagueId'],
  club?: ClubMeta | null
): PlayerOpenWorldState {
  const theme = resolveCityThemeForCareer(leagueId, club);
  return {
    cityId: theme.cityId,
    currentDistrict: 'residential',
    playerX: 15.5,
    playerY: 22.4,
    facingAngle: Math.PI / 2,
    activeInteriorId: null,
    activeInteriorBuildingId: null,
    activeVehicleId: null,
    activeResidenceId: null,
    timeOfDay: 'afternoon',
    weather: 'clear',
    security: createDefaultSecurityState(),
    visitedDistrictIds: ['residential'],
    visitedBuildingIds: ['bldg-player-apartment'],
    discoveredLandmarks: [],
    npcInteractionCount: 0,
    fanPhotosTaken: 0,
    autographsSigned: 0,
    shirtsSigned: 0,
    streetGamesPlayed: 0,
    lastActivityDayByKey: {},
    recentWorldLog: [`Arrived in ${theme.cityName} (${theme.districtNames.residential}).`],
    lifeSim: createInitialLifeSimState('morning'),
    activityProgress: createInitialActivityProgress(),
  };
}

export function normalizeOpenWorldState(
  raw: Partial<PlayerOpenWorldState> | null | undefined,
  leagueId: PlayerCareerSave['leagueId'],
  club?: ClubMeta | null,
  ownedLifestyleIds: string[] = []
): PlayerOpenWorldState {
  const expectedTheme = resolveCityThemeForCareer(leagueId, club);
  if (!raw || typeof raw !== 'object') {
    return createInitialOpenWorldState(leagueId, club);
  }

  const cityChanged = Boolean(raw.cityId && raw.cityId !== expectedTheme.cityId);
  const validUpgrades: SecurityUpgradeId[] = Array.isArray(raw.security?.ownedUpgrades)
    ? raw.security!.ownedUpgrades.filter((id): id is SecurityUpgradeId =>
        Boolean(getSecurityUpgradeById(id))
      )
    : [];
  const uniqueUpgrades = Array.from(new Set(validUpgrades));
  const hasBodyguardUpgrade = uniqueUpgrades.some(
    (id) => getSecurityUpgradeById(id)?.unlocksBodyguard
  );
  const hasPrivateEntrance = uniqueUpgrades.some(
    (id) => getSecurityUpgradeById(id)?.unlocksPrivateEntrance
  );

  const security: PlayerSecurityState = {
    ownedUpgrades: uniqueUpgrades,
    bodyguardActive: hasBodyguardUpgrade && (raw.security?.bodyguardActive ?? true),
    privateEntranceUnlocked: hasPrivateEntrance,
    weeklySecurityCost: computeWeeklySecurityCost(uniqueUpgrades),
    settledWeekKeys: Array.isArray(raw.security?.settledWeekKeys)
      ? raw.security!.settledWeekKeys.slice(-80)
      : [],
    incidentsHandled: Math.max(0, Math.round(raw.security?.incidentsHandled ?? 0)),
  };

  const activeVehicleId =
    raw.activeVehicleId && ownedLifestyleIds.includes(raw.activeVehicleId)
      ? raw.activeVehicleId
      : ownedLifestyleIds.find((id) => getLifestyleCatalogItem(id)?.category === 'vehicles') ?? null;

  const activeResidenceId =
    raw.activeResidenceId && ownedLifestyleIds.includes(raw.activeResidenceId)
      ? raw.activeResidenceId
      : ownedLifestyleIds.find((id) => getLifestyleCatalogItem(id)?.category === 'properties') ?? null;

  const validDistricts: OpenWorldDistrictId[] = [
    'residential',
    'football',
    'city_centre',
    'local_sports',
    'recreation',
  ];
  const currentDistrict: OpenWorldDistrictId =
    !cityChanged && raw.currentDistrict && validDistricts.includes(raw.currentDistrict)
      ? raw.currentDistrict
      : 'residential';

  const playerX =
    !cityChanged && typeof raw.playerX === 'number' && Number.isFinite(raw.playerX)
      ? clamp(raw.playerX, 4, WORLD_WIDTH_BOUNDS - 4)
      : 15.5;
  const playerY =
    !cityChanged && typeof raw.playerY === 'number' && Number.isFinite(raw.playerY)
      ? clamp(raw.playerY, 4, WORLD_HEIGHT_BOUNDS - 4)
      : 22.4;

  const visitedDistrictIds = Array.isArray(raw.visitedDistrictIds)
    ? Array.from(
        new Set([
          ...raw.visitedDistrictIds.filter((d): d is OpenWorldDistrictId =>
            validDistricts.includes(d)
          ),
          currentDistrict,
        ])
      )
    : [currentDistrict];

  return {
    cityId: expectedTheme.cityId,
    currentDistrict,
    playerX,
    playerY,
    facingAngle:
      typeof raw.facingAngle === 'number' && Number.isFinite(raw.facingAngle)
        ? raw.facingAngle
        : Math.PI / 2,
    activeInteriorId: cityChanged ? null : raw.activeInteriorId ?? null,
    activeInteriorBuildingId: cityChanged ? null : raw.activeInteriorBuildingId ?? null,
    activeVehicleId,
    activeResidenceId,
    timeOfDay:
      raw.timeOfDay === 'morning' ||
      raw.timeOfDay === 'afternoon' ||
      raw.timeOfDay === 'evening' ||
      raw.timeOfDay === 'night'
        ? raw.timeOfDay
        : 'afternoon',
    weather:
      raw.weather === 'clear' ||
      raw.weather === 'overcast' ||
      raw.weather === 'rain' ||
      raw.weather === 'snow'
        ? raw.weather
        : 'clear',
    security,
    visitedDistrictIds,
    visitedBuildingIds: Array.isArray(raw.visitedBuildingIds)
      ? Array.from(new Set(raw.visitedBuildingIds)).slice(0, 60)
      : ['bldg-player-apartment'],
    discoveredLandmarks: Array.isArray(raw.discoveredLandmarks)
      ? Array.from(new Set(raw.discoveredLandmarks)).slice(0, 40)
      : [],
    npcInteractionCount: Math.max(0, Math.round(raw.npcInteractionCount ?? 0)),
    fanPhotosTaken: Math.max(0, Math.round(raw.fanPhotosTaken ?? 0)),
    autographsSigned: Math.max(0, Math.round(raw.autographsSigned ?? 0)),
    shirtsSigned: Math.max(0, Math.round(raw.shirtsSigned ?? 0)),
    streetGamesPlayed: Math.max(0, Math.round(raw.streetGamesPlayed ?? 0)),
    lastActivityDayByKey:
      raw.lastActivityDayByKey && typeof raw.lastActivityDayByKey === 'object'
        ? { ...raw.lastActivityDayByKey }
        : {},
    recentWorldLog: Array.isArray(raw.recentWorldLog)
      ? raw.recentWorldLog.filter((s): s is string => typeof s === 'string').slice(0, 12)
      : [`Exploring ${expectedTheme.cityName}.`],
    lifeSim: normalizeLifeSimState(
      raw.lifeSim,
      raw.timeOfDay === 'morning' ||
        raw.timeOfDay === 'afternoon' ||
        raw.timeOfDay === 'evening' ||
        raw.timeOfDay === 'night'
        ? raw.timeOfDay
        : 'morning',
      'Moreno',
      ownedLifestyleIds
    ),
    activityProgress: normalizeActivityProgress(raw.activityProgress),
  };
}

export function processWeeklySecurityExpenses(params: {
  openWorld: PlayerOpenWorldState;
  economy: PlayerCareerEconomyState;
  weekKey: string;
  dateLabel: string;
}): {
  openWorld: PlayerOpenWorldState;
  economy: PlayerCareerEconomyState;
  notifications: string[];
} {
  const sec = params.openWorld.security;
  if (sec.weeklySecurityCost <= 0 || sec.settledWeekKeys.includes(params.weekKey)) {
    return { openWorld: params.openWorld, economy: params.economy, notifications: [] };
  }

  const cost = sec.weeklySecurityCost;
  const ledgerEntry: FinancialLedgerEntry = {
    id: `led-sec-wk-${params.weekKey}`,
    weekKey: params.weekKey,
    dateLabel: params.dateLabel,
    type: 'lifestyle_maintenance',
    category: 'expense',
    amount: -cost,
    title: 'Personal & Home Security Retainer',
    detail: `${sec.ownedUpgrades.length} active security service(s)`,
  };

  return {
    openWorld: {
      ...params.openWorld,
      security: {
        ...sec,
        settledWeekKeys: [...sec.settledWeekKeys, params.weekKey].slice(-80),
      },
    },
    economy: {
      ...params.economy,
      walletBalance: Math.max(0, params.economy.walletBalance - cost),
      financialLedger: [ledgerEntry, ...params.economy.financialLedger].slice(0, 80),
    },
    notifications: [`Security Services Retainer: -${formatEuroCurrency(cost)}.`],
  };
}
