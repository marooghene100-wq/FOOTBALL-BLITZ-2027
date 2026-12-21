import {
  calculatePositionOverall,
  computeGameplayModifiers,
  computeTeamRatingsFromPlayers,
} from './ratings';
import type {
  ClubMeta,
  FormationDefinition,
  FormationId,
  FormationSlot,
  PlayerRecord,
  PositionFit,
  ResolvedLineupPlayer,
  ResolvedTeamLineup,
  TeamLineupSelection,
} from './types';

export const FORMATIONS: Record<FormationId, FormationDefinition> = {
  '4-3-3': {
    id: '4-3-3',
    name: '4-3-3 Attack',
    summary: 'Wide wingers & balanced three-man midfield',
    slots: [
      { slotIndex: 0, label: 'GK', engineRole: 'GK', acceptedPositions: ['GK'], line: 'GK', normX: 0.04, normY: 0.5 },
      { slotIndex: 1, label: 'LB', engineRole: 'LB', acceptedPositions: ['LB', 'LWB', 'CB'], line: 'DEF', normX: 0.21, normY: 0.15 },
      { slotIndex: 2, label: 'CB', engineRole: 'LCB', acceptedPositions: ['CB', 'CDM', 'LB'], line: 'DEF', normX: 0.175, normY: 0.38 },
      { slotIndex: 3, label: 'CB', engineRole: 'RCB', acceptedPositions: ['CB', 'CDM', 'RB'], line: 'DEF', normX: 0.175, normY: 0.62 },
      { slotIndex: 4, label: 'RB', engineRole: 'RB', acceptedPositions: ['RB', 'RWB', 'CB'], line: 'DEF', normX: 0.21, normY: 0.85 },
      { slotIndex: 5, label: 'CDM', engineRole: 'CDM', acceptedPositions: ['CDM', 'CM', 'CB'], line: 'MID', normX: 0.315, normY: 0.5 },
      { slotIndex: 6, label: 'CM', engineRole: 'CM', acceptedPositions: ['CM', 'CDM', 'CAM', 'LM'], line: 'MID', normX: 0.37, normY: 0.3 },
      { slotIndex: 7, label: 'CAM', engineRole: 'CAM', acceptedPositions: ['CAM', 'CM', 'CF', 'RM'], line: 'MID', normX: 0.39, normY: 0.7 },
      { slotIndex: 8, label: 'LW', engineRole: 'LW', acceptedPositions: ['LW', 'LM', 'CF', 'ST', 'RW'], line: 'ATT', normX: 0.455, normY: 0.17 },
      { slotIndex: 9, label: 'ST', engineRole: 'ST', acceptedPositions: ['ST', 'CF', 'LW', 'RW'], line: 'ATT', normX: 0.48, normY: 0.5 },
      { slotIndex: 10, label: 'RW', engineRole: 'RW', acceptedPositions: ['RW', 'RM', 'CF', 'ST', 'LW'], line: 'ATT', normX: 0.455, normY: 0.83 },
    ],
  },
  '4-4-2': {
    id: '4-4-2',
    name: '4-4-2 Classic',
    summary: 'Twin strikers with two solid banks of four',
    slots: [
      { slotIndex: 0, label: 'GK', engineRole: 'GK', acceptedPositions: ['GK'], line: 'GK', normX: 0.04, normY: 0.5 },
      { slotIndex: 1, label: 'LB', engineRole: 'LB', acceptedPositions: ['LB', 'LWB', 'CB'], line: 'DEF', normX: 0.2, normY: 0.15 },
      { slotIndex: 2, label: 'CB', engineRole: 'LCB', acceptedPositions: ['CB', 'CDM', 'LB'], line: 'DEF', normX: 0.17, normY: 0.38 },
      { slotIndex: 3, label: 'CB', engineRole: 'RCB', acceptedPositions: ['CB', 'CDM', 'RB'], line: 'DEF', normX: 0.17, normY: 0.62 },
      { slotIndex: 4, label: 'RB', engineRole: 'RB', acceptedPositions: ['RB', 'RWB', 'CB'], line: 'DEF', normX: 0.2, normY: 0.85 },
      { slotIndex: 5, label: 'LM', engineRole: 'LW', acceptedPositions: ['LM', 'LW', 'LWB', 'CM'], line: 'MID', normX: 0.355, normY: 0.14 },
      { slotIndex: 6, label: 'CM', engineRole: 'CDM', acceptedPositions: ['CM', 'CDM', 'CAM'], line: 'MID', normX: 0.34, normY: 0.39 },
      { slotIndex: 7, label: 'CM', engineRole: 'CM', acceptedPositions: ['CM', 'CDM', 'CAM'], line: 'MID', normX: 0.34, normY: 0.61 },
      { slotIndex: 8, label: 'RM', engineRole: 'RW', acceptedPositions: ['RM', 'RW', 'RWB', 'CM'], line: 'MID', normX: 0.355, normY: 0.86 },
      { slotIndex: 9, label: 'ST', engineRole: 'CAM', acceptedPositions: ['ST', 'CF', 'LW', 'CAM'], line: 'ATT', normX: 0.47, normY: 0.37 },
      { slotIndex: 10, label: 'ST', engineRole: 'ST', acceptedPositions: ['ST', 'CF', 'RW'], line: 'ATT', normX: 0.475, normY: 0.63 },
    ],
  },
  '4-2-3-1': {
    id: '4-2-3-1',
    name: '4-2-3-1 Modern',
    summary: 'Double pivot protecting a creative No. 10 & lone striker',
    slots: [
      { slotIndex: 0, label: 'GK', engineRole: 'GK', acceptedPositions: ['GK'], line: 'GK', normX: 0.04, normY: 0.5 },
      { slotIndex: 1, label: 'LB', engineRole: 'LB', acceptedPositions: ['LB', 'LWB', 'CB'], line: 'DEF', normX: 0.205, normY: 0.15 },
      { slotIndex: 2, label: 'CB', engineRole: 'LCB', acceptedPositions: ['CB', 'CDM', 'LB'], line: 'DEF', normX: 0.17, normY: 0.38 },
      { slotIndex: 3, label: 'CB', engineRole: 'RCB', acceptedPositions: ['CB', 'CDM', 'RB'], line: 'DEF', normX: 0.17, normY: 0.62 },
      { slotIndex: 4, label: 'RB', engineRole: 'RB', acceptedPositions: ['RB', 'RWB', 'CB'], line: 'DEF', normX: 0.205, normY: 0.85 },
      { slotIndex: 5, label: 'CDM', engineRole: 'CDM', acceptedPositions: ['CDM', 'CM', 'CB'], line: 'MID', normX: 0.31, normY: 0.38 },
      { slotIndex: 6, label: 'CDM', engineRole: 'CM', acceptedPositions: ['CDM', 'CM', 'CAM'], line: 'MID', normX: 0.31, normY: 0.62 },
      { slotIndex: 7, label: 'LW', engineRole: 'LW', acceptedPositions: ['LW', 'LM', 'CAM', 'CF'], line: 'ATT', normX: 0.415, normY: 0.17 },
      { slotIndex: 8, label: 'CAM', engineRole: 'CAM', acceptedPositions: ['CAM', 'CF', 'CM', 'ST'], line: 'MID', normX: 0.405, normY: 0.5 },
      { slotIndex: 9, label: 'RW', engineRole: 'RW', acceptedPositions: ['RW', 'RM', 'CAM', 'CF'], line: 'ATT', normX: 0.415, normY: 0.83 },
      { slotIndex: 10, label: 'ST', engineRole: 'ST', acceptedPositions: ['ST', 'CF', 'LW', 'RW'], line: 'ATT', normX: 0.485, normY: 0.5 },
    ],
  },
  '3-5-2': {
    id: '3-5-2',
    name: '3-5-2 Wing-Backs',
    summary: 'Back three with dynamic wing-backs and twin forwards',
    slots: [
      { slotIndex: 0, label: 'GK', engineRole: 'GK', acceptedPositions: ['GK'], line: 'GK', normX: 0.04, normY: 0.5 },
      { slotIndex: 1, label: 'CB', engineRole: 'LCB', acceptedPositions: ['CB', 'LB', 'CDM'], line: 'DEF', normX: 0.18, normY: 0.27 },
      { slotIndex: 2, label: 'CB', engineRole: 'RCB', acceptedPositions: ['CB', 'CDM'], line: 'DEF', normX: 0.165, normY: 0.5 },
      { slotIndex: 3, label: 'CB', engineRole: 'RB', acceptedPositions: ['CB', 'RB', 'CDM'], line: 'DEF', normX: 0.18, normY: 0.73 },
      { slotIndex: 4, label: 'LWB', engineRole: 'LB', acceptedPositions: ['LWB', 'LB', 'LM', 'LW'], line: 'MID', normX: 0.33, normY: 0.12 },
      { slotIndex: 5, label: 'CDM', engineRole: 'CDM', acceptedPositions: ['CDM', 'CM', 'CB'], line: 'MID', normX: 0.305, normY: 0.5 },
      { slotIndex: 6, label: 'CM', engineRole: 'CM', acceptedPositions: ['CM', 'CAM', 'CDM'], line: 'MID', normX: 0.365, normY: 0.33 },
      { slotIndex: 7, label: 'CM', engineRole: 'CAM', acceptedPositions: ['CM', 'CAM', 'CDM'], line: 'MID', normX: 0.365, normY: 0.67 },
      { slotIndex: 8, label: 'RWB', engineRole: 'RW', acceptedPositions: ['RWB', 'RB', 'RM', 'RW'], line: 'MID', normX: 0.33, normY: 0.88 },
      { slotIndex: 9, label: 'ST', engineRole: 'LW', acceptedPositions: ['ST', 'CF', 'LW', 'CAM'], line: 'ATT', normX: 0.47, normY: 0.38 },
      { slotIndex: 10, label: 'ST', engineRole: 'ST', acceptedPositions: ['ST', 'CF', 'RW'], line: 'ATT', normX: 0.475, normY: 0.62 },
    ],
  },
  '3-4-3': {
    id: '3-4-3',
    name: '3-4-3 High Press',
    summary: 'Aggressive back three with wide forwards and box midfield',
    slots: [
      { slotIndex: 0, label: 'GK', engineRole: 'GK', acceptedPositions: ['GK'], line: 'GK', normX: 0.04, normY: 0.5 },
      { slotIndex: 1, label: 'CB', engineRole: 'LCB', acceptedPositions: ['CB', 'LB', 'CDM'], line: 'DEF', normX: 0.18, normY: 0.27 },
      { slotIndex: 2, label: 'CB', engineRole: 'RCB', acceptedPositions: ['CB', 'CDM'], line: 'DEF', normX: 0.165, normY: 0.5 },
      { slotIndex: 3, label: 'CB', engineRole: 'RB', acceptedPositions: ['CB', 'RB', 'CDM'], line: 'DEF', normX: 0.18, normY: 0.73 },
      { slotIndex: 4, label: 'LWB', engineRole: 'LB', acceptedPositions: ['LWB', 'LB', 'LM', 'LW'], line: 'MID', normX: 0.325, normY: 0.13 },
      { slotIndex: 5, label: 'CM', engineRole: 'CDM', acceptedPositions: ['CDM', 'CM', 'CAM'], line: 'MID', normX: 0.33, normY: 0.39 },
      { slotIndex: 6, label: 'CM', engineRole: 'CM', acceptedPositions: ['CM', 'CDM', 'CAM'], line: 'MID', normX: 0.33, normY: 0.61 },
      { slotIndex: 7, label: 'RWB', engineRole: 'CAM', acceptedPositions: ['RWB', 'RB', 'RM', 'RW'], line: 'MID', normX: 0.325, normY: 0.87 },
      { slotIndex: 8, label: 'LW', engineRole: 'LW', acceptedPositions: ['LW', 'LM', 'CF', 'CAM'], line: 'ATT', normX: 0.45, normY: 0.2 },
      { slotIndex: 9, label: 'ST', engineRole: 'ST', acceptedPositions: ['ST', 'CF', 'LW', 'RW'], line: 'ATT', normX: 0.48, normY: 0.5 },
      { slotIndex: 10, label: 'RW', engineRole: 'RW', acceptedPositions: ['RW', 'RM', 'CF', 'CAM'], line: 'ATT', normX: 0.45, normY: 0.8 },
    ],
  },
  '4-1-4-1': {
    id: '4-1-4-1',
    name: '4-1-4-1 Control',
    summary: 'Single holding pivot with compact four-man midfield wall',
    slots: [
      { slotIndex: 0, label: 'GK', engineRole: 'GK', acceptedPositions: ['GK'], line: 'GK', normX: 0.04, normY: 0.5 },
      { slotIndex: 1, label: 'LB', engineRole: 'LB', acceptedPositions: ['LB', 'LWB', 'CB'], line: 'DEF', normX: 0.2, normY: 0.15 },
      { slotIndex: 2, label: 'CB', engineRole: 'LCB', acceptedPositions: ['CB', 'CDM', 'LB'], line: 'DEF', normX: 0.17, normY: 0.38 },
      { slotIndex: 3, label: 'CB', engineRole: 'RCB', acceptedPositions: ['CB', 'CDM', 'RB'], line: 'DEF', normX: 0.17, normY: 0.62 },
      { slotIndex: 4, label: 'RB', engineRole: 'RB', acceptedPositions: ['RB', 'RWB', 'CB'], line: 'DEF', normX: 0.2, normY: 0.85 },
      { slotIndex: 5, label: 'CDM', engineRole: 'CDM', acceptedPositions: ['CDM', 'CM', 'CB'], line: 'MID', normX: 0.29, normY: 0.5 },
      { slotIndex: 6, label: 'LM', engineRole: 'LW', acceptedPositions: ['LM', 'LW', 'LWB', 'CM'], line: 'MID', normX: 0.385, normY: 0.14 },
      { slotIndex: 7, label: 'CM', engineRole: 'CM', acceptedPositions: ['CM', 'CAM', 'CDM'], line: 'MID', normX: 0.375, normY: 0.38 },
      { slotIndex: 8, label: 'CM', engineRole: 'CAM', acceptedPositions: ['CM', 'CAM', 'CDM'], line: 'MID', normX: 0.375, normY: 0.62 },
      { slotIndex: 9, label: 'RM', engineRole: 'RW', acceptedPositions: ['RM', 'RW', 'RWB', 'CM'], line: 'MID', normX: 0.385, normY: 0.86 },
      { slotIndex: 10, label: 'ST', engineRole: 'ST', acceptedPositions: ['ST', 'CF', 'LW', 'RW'], line: 'ATT', normX: 0.48, normY: 0.5 },
    ],
  },
};

export const FORMATION_LIST: readonly FormationDefinition[] = [
  FORMATIONS['4-3-3'],
  FORMATIONS['4-4-2'],
  FORMATIONS['4-2-3-1'],
  FORMATIONS['3-5-2'],
  FORMATIONS['3-4-3'],
  FORMATIONS['4-1-4-1'],
];

export function getPositionFit(player: PlayerRecord, slot: FormationSlot): PositionFit {
  if (player.primaryPosition === slot.label) return 'natural';
  if (slot.label === 'GK' || player.primaryPosition === 'GK') return 'out_of_position';
  if (player.secondaryPositions.includes(slot.label)) return 'natural';
  if (slot.acceptedPositions.includes(player.primaryPosition)) return 'secondary';
  if (player.secondaryPositions.some((p) => slot.acceptedPositions.includes(p))) return 'secondary';
  return 'out_of_position';
}

export function getEffectiveOverall(player: PlayerRecord, slot: FormationSlot): number {
  const fit = getPositionFit(player, slot);
  if (player.primaryPosition === slot.label) return player.overall;
  if (slot.label === 'GK' || player.primaryPosition === 'GK') {
    return Math.max(30, player.overall - 24);
  }
  if (player.detailedAttributes && player.detailedAttributes.kind === 'outfield') {
    const posRating = calculatePositionOverall(slot.label, player.detailedAttributes);
    if (fit === 'natural') return Math.min(99, posRating);
    if (fit === 'secondary') return Math.max(40, posRating - 2);
    return Math.max(36, posRating - 7);
  }
  if (fit === 'natural') return player.overall;
  if (fit === 'secondary') return Math.max(40, player.overall - 3);
  return Math.max(38, player.overall - 9);
}

/**
 * Automatically selects the strongest, position-sensible Starting XI and substitutes
 * from a club's full squad for any of the 6 supported formations.
 */
export function buildBestLineupForFormation(
  clubId: string,
  squad: readonly PlayerRecord[],
  formationId: FormationId
): TeamLineupSelection {
  const formation = FORMATIONS[formationId] ?? FORMATIONS['4-3-3'];
  const used = new Set<string>();
  const starterIds: string[] = new Array(formation.slots.length);

  // Assign GK first, then narrowest specialist roles (CB, LB/RB, ST), then midfielders/wingers
  const slotPriority = [...formation.slots].sort((a, b) => {
    const weight = (s: FormationSlot) => {
      if (s.label === 'GK') return 0;
      if (s.label === 'CB') return 1;
      if (s.label === 'LB' || s.label === 'RB' || s.label === 'LWB' || s.label === 'RWB') return 2;
      if (s.label === 'ST') return 3;
      if (s.label === 'CDM') return 4;
      return 5;
    };
    return weight(a) - weight(b);
  });

  for (const slot of slotPriority) {
    let bestPlayer: PlayerRecord | null = null;
    let bestScore = -Infinity;

    for (const player of squad) {
      if (used.has(player.id)) continue;
      const fit = getPositionFit(player, slot);
      const eff = getEffectiveOverall(player, slot);
      const exactBonus = player.primaryPosition === slot.label ? 6 : 0;
      const fitBonus = fit === 'natural' ? 8 : fit === 'secondary' ? 2 : -14;
      const score = eff + exactBonus + fitBonus;
      if (score > bestScore) {
        bestScore = score;
        bestPlayer = player;
      }
    }

    if (bestPlayer) {
      used.add(bestPlayer.id);
      starterIds[slot.slotIndex] = bestPlayer.id;
    }
  }

  // Remaining players become substitutes sorted by overall (with a backup GK prioritized near top)
  const bench = squad
    .filter((p) => !used.has(p.id))
    .sort((a, b) => {
      if (a.primaryPosition === 'GK' && b.primaryPosition !== 'GK') return -1;
      if (b.primaryPosition === 'GK' && a.primaryPosition !== 'GK') return 1;
      return b.overall - a.overall;
    });

  return {
    clubId,
    formation: formation.id,
    starterIds: starterIds.filter(Boolean),
    benchIds: bench.map((p) => p.id),
  };
}

/**
 * Swaps two players anywhere across Starting XI (`slot:0..10`) or Bench (`bench:0..N`).
 */
export function swapLineupSelection(
  selection: TeamLineupSelection,
  source: { zone: 'starter' | 'bench'; index: number },
  target: { zone: 'starter' | 'bench'; index: number }
): TeamLineupSelection {
  if (source.zone === target.zone && source.index === target.index) return selection;

  const starterIds = [...selection.starterIds];
  const benchIds = [...selection.benchIds];

  if (source.zone === 'starter' && target.zone === 'starter') {
    const tmp = starterIds[source.index];
    starterIds[source.index] = starterIds[target.index];
    starterIds[target.index] = tmp;
  } else if (source.zone === 'bench' && target.zone === 'bench') {
    const tmp = benchIds[source.index];
    benchIds[source.index] = benchIds[target.index];
    benchIds[target.index] = tmp;
  } else if (source.zone === 'starter' && target.zone === 'bench') {
    const tmp = starterIds[source.index];
    starterIds[source.index] = benchIds[target.index];
    benchIds[target.index] = tmp;
  } else {
    const tmp = benchIds[source.index];
    benchIds[source.index] = starterIds[target.index];
    starterIds[target.index] = tmp;
  }

  return {
    ...selection,
    starterIds,
    benchIds,
  };
}

/**
 * Convenience helper to swap two players anywhere across Starting XI or Bench by player ID.
 */
export function swapPlayersById(
  selection: TeamLineupSelection,
  idA: string,
  idB: string
): TeamLineupSelection {
  if (idA === idB) return selection;
  const locate = (id: string): { zone: 'starter' | 'bench'; index: number } | null => {
    const sIdx = selection.starterIds.indexOf(id);
    if (sIdx >= 0) return { zone: 'starter', index: sIdx };
    const bIdx = selection.benchIds.indexOf(id);
    if (bIdx >= 0) return { zone: 'bench', index: bIdx };
    return null;
  };
  const locA = locate(idA);
  const locB = locate(idB);
  if (!locA || !locB) return selection;
  return swapLineupSelection(selection, locA, locB);
}

export function resolveTeamLineup(
  club: ClubMeta,
  squad: readonly PlayerRecord[],
  selection?: TeamLineupSelection | null
): ResolvedTeamLineup {
  const effectiveSelection =
    selection && selection.clubId === club.id && selection.starterIds.length === 11
      ? selection
      : buildBestLineupForFormation(club.id, squad, club.defaultFormation);

  const formation = FORMATIONS[effectiveSelection.formation] ?? FORMATIONS['4-3-3'];
  const byId = new Map(squad.map((p) => [p.id, p]));

  const starters: ResolvedLineupPlayer[] = formation.slots.map((slot, idx) => {
    const player = byId.get(effectiveSelection.starterIds[idx]) ?? squad[idx % squad.length];
    const fit = getPositionFit(player, slot);
    const effectiveOverall = getEffectiveOverall(player, slot);
    const modifiers = computeGameplayModifiers(player, fit);
    return {
      slot,
      player,
      fit,
      effectiveOverall,
      modifiers,
    };
  });

  const starterIdSet = new Set(starters.map((s) => s.player.id));
  const bench = effectiveSelection.benchIds
    .map((id) => byId.get(id))
    .filter((p): p is PlayerRecord => Boolean(p && !starterIdSet.has(p.id)));

  // Append any unreferenced squad players to bench cleanly
  const benchSet = new Set(bench.map((b) => b.id));
  for (const p of squad) {
    if (!starterIdSet.has(p.id) && !benchSet.has(p.id)) {
      bench.push(p);
    }
  }

  const ratings = computeTeamRatingsFromPlayers(
    starters.map((s) => ({ effectiveOverall: s.effectiveOverall, line: s.slot.line }))
  );

  return {
    club,
    formation: formation.id,
    starters,
    bench,
    ratings,
  };
}
