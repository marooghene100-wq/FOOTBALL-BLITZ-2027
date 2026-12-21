import { buildDetailedPlayerProfile, type DetailedStatOverrides } from './attributes';
import type {
  NextSeasonRosterStatus,
  PlayerRecord,
  PositionCode,
  PreferredFoot,
  VerificationStatus,
} from './types';

export type StatOverrides = DetailedStatOverrides;

/**
 * Compact, auditable real-player definition tuple:
 * [shirtNumber, fullName, nationality, age, primaryPosition, secondaryPositions, preferredFoot, targetOvr, verificationStatus?, statOverrides?, verificationNote?, nextSeasonStatus?, nextSeasonNote?]
 */
export type CompactPlayerRow = readonly [
  number,
  string,
  string,
  number,
  PositionCode,
  readonly PositionCode[],
  PreferredFoot,
  number,
  VerificationStatus?,
  StatOverrides?,
  string?,
  NextSeasonRosterStatus?,
  string?,
];

const HAIR_PALETTE = [
  '#1a1715',
  '#261e1a',
  '#3b2b20',
  '#5c3c24',
  '#8d5b34',
  '#c98a3b',
  '#1f1a17',
  '#4c3828',
];

const SKIN_PALETTE = [
  '#f2caa8',
  '#ecc4a0',
  '#e8bc96',
  '#dfa980',
  '#c88d64',
  '#b87d56',
  '#8d5a3b',
  '#6c432b',
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function extractShortName(fullName: string): string {
  const trimmed = fullName.trim();
  const parts = trimmed.split(/\s+/);
  if (parts.length <= 1) return trimmed;
  // Keep multi-word surnames like "van Dijk", "de Jong", "De Bruyne", "Di Lorenzo", "McTominay"
  const last = parts[parts.length - 1];
  const prev = parts[parts.length - 2];
  if (
    /^(van|de|di|da|dos|del|la|le|el|al|mc|mac|st|san)$/i.test(prev) &&
    parts.length >= 2
  ) {
    const prePrev = parts.length >= 3 ? parts[parts.length - 3] : '';
    if (/^(van|de)$/i.test(prePrev)) {
      return `${prePrev} ${prev} ${last}`;
    }
    return `${prev} ${last}`;
  }
  if (/^(jr\.?|júnior|junior|filho|neto)$/i.test(last) && parts.length >= 2) {
    return `${prev} Jr.`;
  }
  return last;
}

export function expandClubSquad(
  clubId: string,
  rows: readonly CompactPlayerRow[],
  defaultStatus: VerificationStatus = 'verified',
  registrationSeason = '2026/27'
): PlayerRecord[] {
  const seenIds = new Set<string>();
  return rows.map((row, idx) => {
    const [
      shirtNumber,
      fullName,
      nationality,
      age,
      primaryPosition,
      secondaryPositions,
      preferredFoot,
      targetOvr,
      explicitStatus,
      overrides,
      verificationNote,
      nextSeasonStatus,
      nextSeasonNote,
    ] = row;

    const baseSlug = `${clubId}-${slugify(fullName)}`;
    let id = baseSlug;
    let suffix = 2;
    while (seenIds.has(id)) {
      id = `${baseSlug}-${suffix++}`;
    }
    seenIds.add(id);

    const seed = hashString(id) + idx * 17;
    const { overall, role, attributes, detailedAttributes, secondaryRatings } =
      buildDetailedPlayerProfile(
        primaryPosition,
        targetOvr,
        seed,
        preferredFoot,
        secondaryPositions,
        overrides,
        fullName
      );

    const hairColor = HAIR_PALETTE[seed % HAIR_PALETTE.length];
    const skinTone = SKIN_PALETTE[Math.floor(seed / 7) % SKIN_PALETTE.length];

    return {
      id,
      clubId,
      fullName,
      shortName: extractShortName(fullName),
      nationality,
      age,
      primaryPosition,
      secondaryPositions: [...secondaryPositions],
      shirtNumber,
      preferredFoot,
      overall,
      role,
      attributes,
      detailedAttributes,
      secondaryRatings,
      hairColor,
      skinTone,
      verificationStatus: explicitStatus ?? defaultStatus,
      verificationNote,
      registrationSeason,
      nextSeasonStatus,
      nextSeasonNote,
    };
  });
}
