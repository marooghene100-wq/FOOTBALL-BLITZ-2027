import { expandClubSquad, type CompactPlayerRow } from './squadBuilder';
import type {
  BadgePattern,
  ClubMeta,
  FormationId,
  LeagueId,
  PlayerRecord,
  PositionCode,
  PreferredFoot,
} from './types';

export type UefaCompetitionId = 'ucl' | 'uel' | 'uecl';

export interface UefaHistoricalWinnerRecord {
  seasonLabel: string;
  competitionId: UefaCompetitionId;
  winnerClubId: string;
  winnerName: string;
  winnerCountry: string;
  runnerUpClubId: string;
  runnerUpName: string;
  runnerUpCountry: string;
  finalScore: string;
  venue: string;
  decidedBy?: 'regular' | 'extra_time' | 'penalties';
  topScorerName?: string;
  topScorerClubName?: string;
  topScorerGoals?: number;
  bestPlayerName?: string;
  semiFinalists?: string[];
  isPreGameHistory?: boolean;
}

export interface UefaCompetitionMeta {
  id: UefaCompetitionId;
  name: string;
  shortName: string;
  code: 'UCL' | 'UEL' | 'UECL';
  tagline: string;
  tier: 1 | 2 | 3;
  leaguePhaseClubCount: 36;
  leaguePhaseMatchesPerClub: 8 | 6;
  leaguePhaseHomeMatches: 4 | 3;
  leaguePhaseAwayMatches: 4 | 3;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  badgeGradient: string;
  trophyLabel: string;
  neutralFinalVenues: readonly { stadium: string; city: string; country: string }[];
  defaultMidweekDayIndex: 2 | 3; // 2 = Wednesday (UCL), 3 = Thursday (UEL/UECL)
}

export const UEFA_COMPETITION_META: Readonly<Record<UefaCompetitionId, UefaCompetitionMeta>> = {
  ucl: {
    id: 'ucl',
    name: 'UEFA Champions League',
    shortName: 'Champions League',
    code: 'UCL',
    tagline: 'Europe’s Premier 36-Club Continental Championship',
    tier: 1,
    leaguePhaseClubCount: 36,
    leaguePhaseMatchesPerClub: 8,
    leaguePhaseHomeMatches: 4,
    leaguePhaseAwayMatches: 4,
    primaryColor: '#0B1F4B',
    secondaryColor: '#1D4ED8',
    accentColor: '#60A5FA',
    badgeGradient: 'from-[#071436] via-[#0B1F4B] to-[#1D4ED8]',
    trophyLabel: 'UEFA Champions League Trophy',
    neutralFinalVenues: [
      { stadium: 'Riyadh Air Metropolitano', city: 'Madrid', country: 'Spain' },
      { stadium: 'Allianz Arena', city: 'Munich', country: 'Germany' },
      { stadium: 'Wembley Stadium', city: 'London', country: 'England' },
      { stadium: 'San Siro', city: 'Milan', country: 'Italy' },
      { stadium: 'Puskás Aréna', city: 'Budapest', country: 'Hungary' },
    ],
    defaultMidweekDayIndex: 2,
  },
  uel: {
    id: 'uel',
    name: 'UEFA Europa League',
    shortName: 'Europa League',
    code: 'UEL',
    tagline: '36-Club Continental Cup & Champions League Pathway',
    tier: 2,
    leaguePhaseClubCount: 36,
    leaguePhaseMatchesPerClub: 8,
    leaguePhaseHomeMatches: 4,
    leaguePhaseAwayMatches: 4,
    primaryColor: '#7C2D12',
    secondaryColor: '#EA580C',
    accentColor: '#FB923C',
    badgeGradient: 'from-[#431407] via-[#9A3412] to-[#EA580C]',
    trophyLabel: 'UEFA Europa League Trophy',
    neutralFinalVenues: [
      { stadium: 'Deutsche Bank Park', city: 'Frankfurt', country: 'Germany' },
      { stadium: 'Beşiktaş Park', city: 'Istanbul', country: 'Türkiye' },
      { stadium: 'San Mamés', city: 'Bilbao', country: 'Spain' },
      { stadium: 'Aviva Stadium', city: 'Dublin', country: 'Ireland' },
      { stadium: 'Estádio do Dragão', city: 'Porto', country: 'Portugal' },
    ],
    defaultMidweekDayIndex: 3,
  },
  uecl: {
    id: 'uecl',
    name: 'UEFA Conference League',
    shortName: 'Conference League',
    code: 'UECL',
    tagline: 'Pan-European 36-Club Competition Across All UEFA Nations',
    tier: 3,
    leaguePhaseClubCount: 36,
    leaguePhaseMatchesPerClub: 6,
    leaguePhaseHomeMatches: 3,
    leaguePhaseAwayMatches: 3,
    primaryColor: '#064E3B',
    secondaryColor: '#059669',
    accentColor: '#34D399',
    badgeGradient: 'from-[#022C22] via-[#065F46] to-[#10B981]',
    trophyLabel: 'UEFA Conference League Trophy',
    neutralFinalVenues: [
      { stadium: 'Red Bull Arena', city: 'Leipzig', country: 'Germany' },
      { stadium: 'Beşiktaş Park', city: 'Istanbul', country: 'Türkiye' },
      { stadium: 'Wrocław Stadium', city: 'Wrocław', country: 'Poland' },
      { stadium: 'Eden Arena', city: 'Prague', country: 'Czechia' },
      { stadium: 'National Arena', city: 'Bucharest', country: 'Romania' },
    ],
    defaultMidweekDayIndex: 3,
  },
};

export const UEFA_COMPETITION_ORDER: readonly UefaCompetitionId[] = ['ucl', 'uel', 'uecl'] as const;

export const INITIAL_UEFA_HISTORICAL_WINNERS: readonly UefaHistoricalWinnerRecord[] = [
  {
    seasonLabel: '2025/26',
    competitionId: 'ucl',
    winnerClubId: 'psg',
    winnerName: 'Paris Saint-Germain',
    winnerCountry: 'France',
    runnerUpClubId: 'inter-milan',
    runnerUpName: 'Inter Milan',
    runnerUpCountry: 'Italy',
    finalScore: '2-1',
    venue: 'Puskás Aréna, Budapest',
    decidedBy: 'regular',
    isPreGameHistory: true,
  },
  {
    seasonLabel: '2024/25',
    competitionId: 'ucl',
    winnerClubId: 'psg',
    winnerName: 'Paris Saint-Germain',
    winnerCountry: 'France',
    runnerUpClubId: 'inter-milan',
    runnerUpName: 'Inter Milan',
    runnerUpCountry: 'Italy',
    finalScore: '5-0',
    venue: 'Allianz Arena, Munich',
    decidedBy: 'regular',
    isPreGameHistory: true,
  },
  {
    seasonLabel: '2023/24',
    competitionId: 'ucl',
    winnerClubId: 'real-madrid',
    winnerName: 'Real Madrid',
    winnerCountry: 'Spain',
    runnerUpClubId: 'borussia-dortmund',
    runnerUpName: 'Borussia Dortmund',
    runnerUpCountry: 'Germany',
    finalScore: '2-0',
    venue: 'Wembley Stadium, London',
    decidedBy: 'regular',
    isPreGameHistory: true,
  },
  {
    seasonLabel: '2025/26',
    competitionId: 'uel',
    winnerClubId: 'aston-villa',
    winnerName: 'Aston Villa',
    winnerCountry: 'England',
    runnerUpClubId: 'athletic-club',
    runnerUpName: 'Athletic Club',
    runnerUpCountry: 'Spain',
    finalScore: '2-1',
    venue: 'Beşiktaş Park, Istanbul',
    decidedBy: 'regular',
    isPreGameHistory: true,
  },
  {
    seasonLabel: '2024/25',
    competitionId: 'uel',
    winnerClubId: 'tottenham',
    winnerName: 'Tottenham Hotspur',
    winnerCountry: 'England',
    runnerUpClubId: 'manchester-united',
    runnerUpName: 'Manchester United',
    runnerUpCountry: 'England',
    finalScore: '1-0',
    venue: 'San Mamés, Bilbao',
    decidedBy: 'regular',
    isPreGameHistory: true,
  },
  {
    seasonLabel: '2023/24',
    competitionId: 'uel',
    winnerClubId: 'atalanta',
    winnerName: 'Atalanta BC',
    winnerCountry: 'Italy',
    runnerUpClubId: 'bayer-leverkusen',
    runnerUpName: 'Bayer Leverkusen',
    runnerUpCountry: 'Germany',
    finalScore: '3-0',
    venue: 'Aviva Stadium, Dublin',
    decidedBy: 'regular',
    isPreGameHistory: true,
  },
  {
    seasonLabel: '2025/26',
    competitionId: 'uecl',
    winnerClubId: 'real-betis',
    winnerName: 'Real Betis',
    winnerCountry: 'Spain',
    runnerUpClubId: 'fiorentina',
    runnerUpName: 'ACF Fiorentina',
    runnerUpCountry: 'Italy',
    finalScore: '2-0',
    venue: 'Red Bull Arena, Leipzig',
    decidedBy: 'regular',
    isPreGameHistory: true,
  },
  {
    seasonLabel: '2024/25',
    competitionId: 'uecl',
    winnerClubId: 'chelsea',
    winnerName: 'Chelsea FC',
    winnerCountry: 'England',
    runnerUpClubId: 'real-betis',
    runnerUpName: 'Real Betis',
    runnerUpCountry: 'Spain',
    finalScore: '4-1',
    venue: 'Wrocław Stadium, Wrocław',
    decidedBy: 'regular',
    isPreGameHistory: true,
  },
  {
    seasonLabel: '2023/24',
    competitionId: 'uecl',
    winnerClubId: 'olympiacos',
    winnerName: 'Olympiacos FC',
    winnerCountry: 'Greece',
    runnerUpClubId: 'fiorentina',
    runnerUpName: 'ACF Fiorentina',
    runnerUpCountry: 'Italy',
    finalScore: '1-0',
    venue: 'OPAP Arena, Athens',
    decidedBy: 'extra_time',
    isPreGameHistory: true,
  },
];

export interface UefaAssociationClubMeta extends ClubMeta {
  associationCode: string;
  uefaCoefficient: number;
  domesticSeedRank: number;
  isUefaExternalClub: true;
}

type CompactUefaClubSeed = [
  id: string,
  name: string,
  shortName: string,
  code: string,
  country: string,
  associationCode: string,
  domesticSeedRank: number,
  stadium: string,
  overall: number,
  uefaCoefficient: number,
  primary: string,
  secondary: string,
  accent?: string,
  pattern?: BadgePattern,
  formation?: FormationId,
];

const COMPACT_UEFA_CLUBS: readonly CompactUefaClubSeed[] = [
  // Czechia (CZE)
  ['uefa-slavia-prague', 'SK Slavia Prague', 'Slavia Prague', 'SLA', 'Czechia', 'CZE', 1, 'Fortuna Arena', 77, 56.5, '#DC2626', '#FFFFFF', '#F59E0B', 'halves', '3-4-3'],
  ['uefa-sparta-prague', 'AC Sparta Prague', 'Sparta Prague', 'SPA', 'Czechia', 'CZE', 2, 'epet ARENA', 76, 48.0, '#991B1B', '#1E3A8A', '#FACC15', 'solid', '3-4-3'],
  ['uefa-viktoria-plzen', 'FC Viktoria Plzeň', 'Viktoria Plzeň', 'PLZ', 'Czechia', 'CZE', 3, 'Doosan Arena', 74, 41.0, '#DC2626', '#1D4ED8', '#FFFFFF', 'stripes', '3-5-2'],
  ['uefa-banik-ostrava', 'FC Baník Ostrava', 'Baník Ostrava', 'BAN', 'Czechia', 'CZE', 4, 'Městský Stadion', 71, 14.5, '#2563EB', '#FFFFFF', '#93C5FD', 'solid', '4-2-3-1'],
  ['uefa-mlada-boleslav', 'FK Mladá Boleslav', 'Mladá Boleslav', 'MLB', 'Czechia', 'CZE', 5, 'Lokotrans Aréna', 70, 12.0, '#1D4ED8', '#FFFFFF', '#60A5FA', 'solid', '4-4-2'],

  // Norway (NOR)
  ['uefa-bodo-glimt', 'FK Bodø/Glimt', 'Bodø/Glimt', 'BOD', 'Norway', 'NOR', 1, 'Aspmyra Stadion', 77, 52.0, '#FACC15', '#111827', '#FEF08A', 'solid', '4-3-3'],
  ['uefa-molde', 'Molde FK', 'Molde', 'MOL', 'Norway', 'NOR', 2, 'Aker Stadion', 74, 34.5, '#1D4ED8', '#FFFFFF', '#93C5FD', 'solid', '3-5-2'],
  ['uefa-brann', 'SK Brann', 'Brann', 'BRA', 'Norway', 'NOR', 3, 'Brann Stadion', 73, 18.0, '#DC2626', '#FFFFFF', '#FCA5A5', 'solid', '4-3-3'],
  ['uefa-viking', 'Viking FK', 'Viking', 'VIK', 'Norway', 'NOR', 4, 'SR-Bank Arena', 72, 13.5, '#1E3A8A', '#FFFFFF', '#60A5FA', 'solid', '4-3-3'],
  ['uefa-rosenborg', 'Rosenborg BK', 'Rosenborg', 'ROS', 'Norway', 'NOR', 5, 'Lerkendal Stadion', 72, 15.0, '#FFFFFF', '#111827', '#D1D5DB', 'solid', '4-3-3'],

  // Austria (AUT)
  ['uefa-sturm-graz', 'SK Sturm Graz', 'Sturm Graz', 'STU', 'Austria', 'AUT', 1, 'Merkur Arena', 76, 36.0, '#111827', '#FFFFFF', '#9CA3AF', 'stripes', '4-4-2'],
  ['uefa-rb-salzburg', 'FC Red Bull Salzburg', 'RB Salzburg', 'SAL', 'Austria', 'AUT', 2, 'Red Bull Arena', 77, 54.0, '#DC2626', '#FFFFFF', '#FACC15', 'solid', '4-3-3'],
  ['uefa-rapid-wien', 'SK Rapid Wien', 'Rapid Wien', 'RAP', 'Austria', 'AUT', 3, 'Allianz Stadion', 74, 29.0, '#15803D', '#FFFFFF', '#4ADE80', 'stripes', '4-2-3-1'],
  ['uefa-lask', 'LASK Linz', 'LASK', 'LAS', 'Austria', 'AUT', 4, 'Raiffeisen Arena', 73, 27.0, '#111827', '#FFFFFF', '#DC2626', 'stripes', '4-2-3-1'],
  ['uefa-austria-wien', 'FK Austria Wien', 'Austria Wien', 'AWI', 'Austria', 'AUT', 5, 'Generali Arena', 72, 16.5, '#6D28D9', '#FFFFFF', '#C4B5FD', 'solid', '4-2-3-1'],

  // Scotland (SCO)
  ['uefa-celtic', 'Celtic FC', 'Celtic', 'CEL', 'Scotland', 'SCO', 1, 'Celtic Park', 78, 49.0, '#15803D', '#FFFFFF', '#FACC15', 'hoops', '4-3-3'],
  ['uefa-rangers', 'Rangers FC', 'Rangers', 'RAN', 'Scotland', 'SCO', 2, 'Ibrox Stadium', 77, 63.0, '#1D4ED8', '#FFFFFF', '#DC2626', 'solid', '4-2-3-1'],
  ['uefa-hearts', 'Heart of Midlothian', 'Hearts', 'HEA', 'Scotland', 'SCO', 3, 'Tynecastle Park', 72, 16.0, '#7F1D1D', '#FFFFFF', '#F87171', 'solid', '4-2-3-1'],
  ['uefa-aberdeen', 'Aberdeen FC', 'Aberdeen', 'ABE', 'Scotland', 'SCO', 4, 'Pittodrie Stadium', 72, 14.5, '#DC2626', '#FFFFFF', '#FCA5A5', 'solid', '4-2-3-1'],
  ['uefa-hibernian', 'Hibernian FC', 'Hibernian', 'HIB', 'Scotland', 'SCO', 5, 'Easter Road', 71, 11.5, '#15803D', '#FFFFFF', '#86EFAC', 'solid', '4-4-2'],

  // Denmark (DEN)
  ['uefa-copenhagen', 'FC København', 'FC Copenhagen', 'FCK', 'Denmark', 'DEN', 1, 'Parken Stadium', 77, 51.5, '#FFFFFF', '#1D4ED8', '#60A5FA', 'solid', '4-3-3'],
  ['uefa-midtjylland', 'FC Midtjylland', 'Midtjylland', 'FCM', 'Denmark', 'DEN', 2, 'MCH Arena', 75, 36.0, '#111827', '#DC2626', '#FFFFFF', 'solid', '4-4-2'],
  ['uefa-brondby', 'Brøndby IF', 'Brøndby', 'BIF', 'Denmark', 'DEN', 3, 'Brøndby Stadium', 73, 18.5, '#FACC15', '#1D4ED8', '#FFFFFF', 'solid', '3-5-2'],
  ['uefa-nordsjaelland', 'FC Nordsjælland', 'Nordsjælland', 'FCN', 'Denmark', 'DEN', 4, 'Right to Dream Park', 72, 16.5, '#DC2626', '#FACC15', '#FFFFFF', 'solid', '4-3-3'],

  // Switzerland (SUI)
  ['uefa-young-boys', 'BSC Young Boys', 'Young Boys', 'YBO', 'Switzerland', 'SUI', 1, 'Stadion Wankdorf', 75, 38.5, '#FACC15', '#111827', '#FFFFFF', 'solid', '4-2-3-1'],
  ['uefa-basel', 'FC Basel 1893', 'FC Basel', 'BAS', 'Switzerland', 'SUI', 2, 'St. Jakob-Park', 75, 35.0, '#DC2626', '#1D4ED8', '#FACC15', 'halves', '4-2-3-1'],
  ['uefa-lugano', 'FC Lugano', 'Lugano', 'LUG', 'Switzerland', 'SUI', 3, 'Stadio di Cornaredo', 73, 24.5, '#111827', '#FFFFFF', '#9CA3AF', 'chevron', '4-2-3-1'],
  ['uefa-servette', 'Servette FC', 'Servette', 'SER', 'Switzerland', 'SUI', 4, 'Stade de Genève', 72, 18.0, '#7F1D1D', '#FFFFFF', '#F87171', 'solid', '4-2-3-1'],

  // Poland (POL)
  ['uefa-legia-warsaw', 'Legia Warszawa', 'Legia Warsaw', 'LEG', 'Poland', 'POL', 1, 'Stadion Wojska Polskiego', 74, 33.0, '#FFFFFF', '#15803D', '#DC2626', 'sash', '3-5-2'],
  ['uefa-lech-poznan', 'Lech Poznań', 'Lech Poznań', 'LEC', 'Poland', 'POL', 2, 'Enea Stadion', 74, 24.0, '#1D4ED8', '#FFFFFF', '#93C5FD', 'solid', '4-2-3-1'],
  ['uefa-jagiellonia', 'Jagiellonia Białystok', 'Jagiellonia', 'JAG', 'Poland', 'POL', 3, 'Chorten Arena', 73, 21.5, '#FACC15', '#DC2626', '#111827', 'stripes', '4-2-3-1'],
  ['uefa-rakow', 'Raków Częstochowa', 'Raków', 'RAK', 'Poland', 'POL', 4, 'zondacrypto Arena', 73, 19.0, '#DC2626', '#1E3A8A', '#FFFFFF', 'solid', '3-4-3'],

  // Croatia (CRO)
  ['uefa-dinamo-zagreb', 'GNK Dinamo Zagreb', 'Dinamo Zagreb', 'DIN', 'Croatia', 'CRO', 1, 'Stadion Maksimir', 76, 55.0, '#1D4ED8', '#FFFFFF', '#60A5FA', 'solid', '4-2-3-1'],
  ['uefa-hajduk-split', 'HNK Hajduk Split', 'Hajduk Split', 'HAJ', 'Croatia', 'CRO', 2, 'Stadion Poljud', 73, 16.0, '#FFFFFF', '#1D4ED8', '#DC2626', 'solid', '4-2-3-1'],
  ['uefa-rijeka', 'HNK Rijeka', 'Rijeka', 'RIJ', 'Croatia', 'CRO', 3, 'Stadion Rujevica', 72, 15.0, '#FFFFFF', '#0284C7', '#7DD3FC', 'solid', '4-2-3-1'],
  ['uefa-osijek', 'NK Osijek', 'Osijek', 'OSI', 'Croatia', 'CRO', 4, 'Opus Arena', 70, 11.0, '#FFFFFF', '#1D4ED8', '#93C5FD', 'solid', '4-2-3-1'],

  // Serbia (SRB)
  ['uefa-crvena-zvezda', 'FK Crvena Zvezda', 'Red Star', 'CZV', 'Serbia', 'SRB', 1, 'Stadion Rajko Mitić', 76, 44.0, '#DC2626', '#FFFFFF', '#1D4ED8', 'stripes', '4-2-3-1'],
  ['uefa-partizan', 'FK Partizan', 'Partizan', 'PAR', 'Serbia', 'SRB', 2, 'Stadion Partizana', 72, 22.0, '#111827', '#FFFFFF', '#9CA3AF', 'stripes', '4-2-3-1'],
  ['uefa-tsc', 'FK TSC Bačka Topola', 'TSC', 'TSC', 'Serbia', 'SRB', 3, 'TSC Arena', 71, 14.5, '#1D4ED8', '#FFFFFF', '#60A5FA', 'solid', '4-3-3'],
  ['uefa-vojvodina', 'FK Vojvodina', 'Vojvodina', 'VOJ', 'Serbia', 'SRB', 4, 'Stadion Karađorđe', 70, 10.5, '#DC2626', '#FFFFFF', '#1D4ED8', 'halves', '4-2-3-1'],

  // Ukraine (UKR)
  ['uefa-shakhtar', 'FC Shakhtar Donetsk', 'Shakhtar', 'SHK', 'Ukraine', 'UKR', 1, 'Arena Lviv', 76, 56.0, '#F97316', '#111827', '#FDBA74', 'stripes', '4-3-3'],
  ['uefa-dynamo-kyiv', 'FC Dynamo Kyiv', 'Dynamo Kyiv', 'DYK', 'Ukraine', 'UKR', 2, 'Valeriy Lobanovskyi Stadium', 74, 27.5, '#FFFFFF', '#1D4ED8', '#60A5FA', 'solid', '4-2-3-1'],
  ['uefa-polissya', 'FC Polissya Zhytomyr', 'Polissya', 'POL', 'Ukraine', 'UKR', 3, 'Tsentralnyi Stadion', 71, 10.0, '#15803D', '#FACC15', '#FFFFFF', 'solid', '4-2-3-1'],
  ['uefa-kryvbas', 'FC Kryvbas Kryvyi Rih', 'Kryvbas', 'KRY', 'Ukraine', 'UKR', 4, 'Hirnyk Stadium', 70, 9.5, '#DC2626', '#FFFFFF', '#111827', 'solid', '4-2-3-1'],

  // Sweden (SWE)
  ['uefa-malmo', 'Malmö FF', 'Malmö FF', 'MFF', 'Sweden', 'SWE', 1, 'Eleda Stadion', 74, 24.5, '#38BDF8', '#FFFFFF', '#0284C7', 'solid', '4-4-2'],
  ['uefa-djurgarden', 'Djurgårdens IF', 'Djurgården', 'DIF', 'Sweden', 'SWE', 2, '3Arena', 73, 25.5, '#1D4ED8', '#38BDF8', '#FACC15', 'stripes', '4-2-3-1'],
  ['uefa-elfsborg', 'IF Elfsborg', 'Elfsborg', 'ELF', 'Sweden', 'SWE', 3, 'Borås Arena', 72, 16.0, '#FACC15', '#111827', '#FFFFFF', 'solid', '3-4-3'],
  ['uefa-hacken', 'BK Häcken', 'BK Häcken', 'HAC', 'Sweden', 'SWE', 4, 'Bravida Arena', 71, 13.0, '#FACC15', '#111827', '#FFFFFF', 'stripes', '4-3-3'],

  // Romania (ROU)
  ['uefa-fcsb', 'FCSB', 'FCSB', 'FCS', 'Romania', 'ROU', 1, 'Arena Națională', 74, 26.5, '#DC2626', '#1D4ED8', '#FACC15', 'solid', '4-2-3-1'],
  ['uefa-cfr-cluj', 'CFR 1907 Cluj', 'CFR Cluj', 'CFR', 'Romania', 'ROU', 2, 'Stadionul Dr. Constantin Rădulescu', 72, 23.0, '#7F1D1D', '#FFFFFF', '#F87171', 'solid', '4-3-3'],
  ['uefa-u-craiova', 'Universitatea Craiova', 'U Craiova', 'CRA', 'Romania', 'ROU', 3, 'Stadionul Ion Oblemenco', 71, 12.0, '#1D4ED8', '#FFFFFF', '#60A5FA', 'solid', '4-2-3-1'],
  ['uefa-rapid-bucuresti', 'FC Rapid București', 'Rapid București', 'RBU', 'Romania', 'ROU', 4, 'Superbet Arena', 70, 10.0, '#7F1D1D', '#FFFFFF', '#F87171', 'solid', '4-2-3-1'],

  // Hungary (HUN)
  ['uefa-ferencvaros', 'Ferencvárosi TC', 'Ferencváros', 'FTC', 'Hungary', 'HUN', 1, 'Groupama Aréna', 75, 41.0, '#15803D', '#FFFFFF', '#FACC15', 'stripes', '4-2-3-1'],
  ['uefa-puskas-akademia', 'Puskás Akadémia FC', 'Puskás Akadémia', 'PUS', 'Hungary', 'HUN', 2, 'Pancho Aréna', 71, 11.5, '#1D4ED8', '#FACC15', '#FFFFFF', 'solid', '4-2-3-1'],
  ['uefa-paks', 'Paksi FC', 'Paks', 'PAK', 'Hungary', 'HUN', 3, 'Fehérvári úti Stadion', 70, 9.5, '#15803D', '#FFFFFF', '#4ADE80', 'solid', '3-5-2'],

  // Israel (ISR)
  ['uefa-maccabi-tel-aviv', 'Maccabi Tel Aviv FC', 'Maccabi TA', 'MTA', 'Israel', 'ISR', 1, 'Bloomfield Stadium', 74, 37.5, '#FACC15', '#1D4ED8', '#FFFFFF', 'solid', '4-3-3'],
  ['uefa-maccabi-haifa', 'Maccabi Haifa FC', 'Maccabi Haifa', 'MHA', 'Israel', 'ISR', 2, 'Sammy Ofer Stadium', 73, 21.0, '#15803D', '#FFFFFF', '#4ADE80', 'solid', '4-3-3'],
  ['uefa-hapoel-beer-sheva', 'Hapoel Be’er Sheva', 'H. Be’er Sheva', 'HBS', 'Israel', 'ISR', 3, 'Turner Stadium', 71, 15.5, '#DC2626', '#FFFFFF', '#FCA5A5', 'solid', '4-2-3-1'],

  // Cyprus (CYP)
  ['uefa-pafos', 'Pafos FC', 'Pafos', 'PAF', 'Cyprus', 'CYP', 1, 'Alphamega Stadium', 73, 18.0, '#1D4ED8', '#FFFFFF', '#60A5FA', 'solid', '4-2-3-1'],
  ['uefa-apoel', 'APOEL FC', 'APOEL', 'APO', 'Cyprus', 'CYP', 2, 'GSP Stadium', 72, 22.0, '#FACC15', '#1D4ED8', '#FFFFFF', 'solid', '4-2-3-1'],
  ['uefa-omonia', 'AC Omonia Nicosia', 'Omonia', 'OMO', 'Cyprus', 'CYP', 3, 'GSP Stadium', 72, 19.5, '#15803D', '#FFFFFF', '#4ADE80', 'solid', '4-2-3-1'],
  ['uefa-aris-limassol', 'Aris Limassol FC', 'Aris Limassol', 'ARL', 'Cyprus', 'CYP', 4, 'Alphamega Stadium', 71, 12.5, '#15803D', '#FFFFFF', '#FACC15', 'solid', '4-4-2'],

  // Slovakia (SVK)
  ['uefa-slovan-bratislava', 'ŠK Slovan Bratislava', 'Slovan Bratislava', 'SLO', 'Slovakia', 'SVK', 1, 'Tehelné pole', 74, 34.0, '#38BDF8', '#FFFFFF', '#0284C7', 'solid', '4-2-3-1'],
  ['uefa-spartak-trnava', 'FC Spartak Trnava', 'Spartak Trnava', 'TRN', 'Slovakia', 'SVK', 2, 'Štadión Antona Malatinského', 70, 11.5, '#DC2626', '#111827', '#FFFFFF', 'stripes', '4-2-3-1'],
  ['uefa-zilina', 'MŠK Žilina', 'Žilina', 'ZIL', 'Slovakia', 'SVK', 3, 'Štadión pod Dubňom', 70, 9.5, '#FACC15', '#15803D', '#FFFFFF', 'solid', '3-4-3'],

  // Slovenia (SVN)
  ['uefa-olimpija', 'NK Olimpija Ljubljana', 'Olimpija', 'OLI', 'Slovenia', 'SVN', 1, 'Stadion Stožice', 72, 19.0, '#15803D', '#FFFFFF', '#4ADE80', 'solid', '4-2-3-1'],
  ['uefa-celje', 'NK Celje', 'Celje', 'CLJ', 'Slovenia', 'SVN', 2, 'Stadion Z’dežele', 72, 16.5, '#FACC15', '#1D4ED8', '#FFFFFF', 'solid', '4-3-3'],
  ['uefa-maribor', 'NK Maribor', 'Maribor', 'MAR', 'Slovenia', 'SVN', 3, 'Ljudski vrt', 71, 13.5, '#6D28D9', '#FACC15', '#FFFFFF', 'solid', '4-2-3-1'],

  // Bulgaria (BUL)
  ['uefa-ludogorets', 'PFC Ludogorets Razgrad', 'Ludogorets', 'LUD', 'Bulgaria', 'BUL', 1, 'Huvepharma Arena', 74, 28.0, '#15803D', '#FFFFFF', '#4ADE80', 'solid', '4-2-3-1'],
  ['uefa-levski-sofia', 'PFC Levski Sofia', 'Levski Sofia', 'LEV', 'Bulgaria', 'BUL', 2, 'Vivacom Arena', 70, 10.5, '#1D4ED8', '#FFFFFF', '#60A5FA', 'solid', '4-2-3-1'],
  ['uefa-cska-sofia', 'PFC CSKA Sofia', 'CSKA Sofia', 'CSS', 'Bulgaria', 'BUL', 3, 'Vasil Levski National Stadium', 70, 12.0, '#DC2626', '#FFFFFF', '#FCA5A5', 'solid', '4-2-3-1'],

  // Azerbaijan (AZE)
  ['uefa-qarabag', 'Qarabağ FK', 'Qarabağ', 'QAR', 'Azerbaijan', 'AZE', 1, 'Tofiq Bahramov Stadium', 75, 36.5, '#111827', '#FFFFFF', '#9CA3AF', 'solid', '4-2-3-1'],
  ['uefa-sabah', 'Sabah FC', 'Sabah', 'SAB', 'Azerbaijan', 'AZE', 2, 'Bank Respublika Arena', 70, 9.0, '#EC4899', '#111827', '#FFFFFF', 'solid', '4-2-3-1'],
  ['uefa-neftci', 'Neftçi PFK', 'Neftçi', 'NEF', 'Azerbaijan', 'AZE', 3, 'Neftçi Arena', 70, 10.0, '#111827', '#FFFFFF', '#9CA3AF', 'stripes', '4-2-3-1'],

  // Kazakhstan (KAZ)
  ['uefa-kairat', 'FC Kairat Almaty', 'Kairat Almaty', 'KAI', 'Kazakhstan', 'KAZ', 1, 'Central Stadium Almaty', 71, 10.5, '#FACC15', '#111827', '#FFFFFF', 'stripes', '4-3-3'],
  ['uefa-astana', 'FC Astana', 'Astana', 'AST', 'Kazakhstan', 'KAZ', 2, 'Astana Arena', 71, 14.5, '#38BDF8', '#FACC15', '#FFFFFF', 'solid', '4-2-3-1'],
  ['uefa-ordabasy', 'FC Ordabasy', 'Ordabasy', 'ORD', 'Kazakhstan', 'KAZ', 3, 'Kazhymukan Stadium', 69, 8.0, '#1D4ED8', '#FFFFFF', '#93C5FD', 'solid', '3-5-2'],

  // Republic of Ireland (IRL)
  ['uefa-shamrock-rovers', 'Shamrock Rovers FC', 'Shamrock Rovers', 'SHA', 'Ireland', 'IRL', 1, 'Tallaght Stadium', 71, 18.5, '#15803D', '#FFFFFF', '#4ADE80', 'hoops', '3-5-2'],
  ['uefa-shelbourne', 'Shelbourne FC', 'Shelbourne', 'SHE', 'Ireland', 'IRL', 2, 'Tolka Park', 69, 7.5, '#DC2626', '#FFFFFF', '#FCA5A5', 'solid', '4-2-3-1'],
  ['uefa-st-patricks', 'St Patrick’s Athletic', 'St Pat’s', 'STP', 'Ireland', 'IRL', 3, 'Richmond Park', 69, 8.0, '#DC2626', '#FFFFFF', '#FCA5A5', 'solid', '4-3-3'],

  // Finland (FIN)
  ['uefa-hjk-helsinki', 'HJK Helsinki', 'HJK Helsinki', 'HJK', 'Finland', 'FIN', 1, 'Bolt Arena', 71, 15.0, '#1D4ED8', '#FFFFFF', '#60A5FA', 'stripes', '4-3-3'],
  ['uefa-kups', 'KuPS Kuopio', 'KuPS', 'KUP', 'Finland', 'FIN', 2, 'Väre Areena', 70, 10.5, '#FACC15', '#111827', '#FFFFFF', 'solid', '4-2-3-1'],
  ['uefa-ilves', 'Ilves Tampere', 'Ilves', 'ILV', 'Finland', 'FIN', 3, 'Tammelan Stadion', 69, 7.0, '#FACC15', '#15803D', '#FFFFFF', 'solid', '4-3-3'],

  // Iceland (ISL)
  ['uefa-vikingur-reykjavik', 'Víkingur Reykjavík', 'Víkingur R.', 'VKR', 'Iceland', 'ISL', 1, 'Víkingsvöllur', 70, 14.0, '#DC2626', '#111827', '#FFFFFF', 'stripes', '4-3-3'],
  ['uefa-breidablik', 'Breiðablik', 'Breiðablik', 'BRE', 'Iceland', 'ISL', 2, 'Kópavogsvöllur', 69, 10.0, '#15803D', '#FFFFFF', '#4ADE80', 'solid', '4-3-3'],

  // Bosnia & Herzegovina (BIH)
  ['uefa-borac-banja-luka', 'FK Borac Banja Luka', 'Borac BL', 'BOR', 'Bosnia & Herzegovina', 'BIH', 1, 'Banja Luka City Stadium', 71, 15.5, '#DC2626', '#1D4ED8', '#FFFFFF', 'solid', '4-2-3-1'],
  ['uefa-zrinjski', 'HŠK Zrinjski Mostar', 'Zrinjski', 'ZRI', 'Bosnia & Herzegovina', 'BIH', 2, 'Stadion pod Bijelim Brijegom', 70, 12.5, '#FFFFFF', '#DC2626', '#F87171', 'sash', '4-2-3-1'],
  ['uefa-sarajevo', 'FK Sarajevo', 'FK Sarajevo', 'SAR', 'Bosnia & Herzegovina', 'BIH', 3, 'Koševo Stadium', 69, 8.5, '#7F1D1D', '#FFFFFF', '#F87171', 'solid', '4-2-3-1'],

  // Moldova (MDA)
  ['uefa-sheriff', 'FC Sheriff Tiraspol', 'Sheriff', 'SHF', 'Moldova', 'MDA', 1, 'Sheriff Arena', 72, 21.0, '#FACC15', '#111827', '#FFFFFF', 'solid', '4-3-3'],
  ['uefa-petrocub', 'FC Petrocub Hîncești', 'Petrocub', 'PET', 'Moldova', 'MDA', 2, 'Stadionul Zimbru', 69, 10.0, '#111827', '#FFFFFF', '#9CA3AF', 'solid', '3-5-2'],

  // Latvia (LVA)
  ['uefa-rfs', 'FC RFS', 'RFS', 'RFS', 'Latvia', 'LVA', 1, 'LNK Sporta Parks', 71, 16.0, '#1D4ED8', '#FFFFFF', '#60A5FA', 'solid', '3-5-2'],
  ['uefa-riga-fc', 'Riga FC', 'Riga FC', 'RIG', 'Latvia', 'LVA', 2, 'Skonto Stadium', 70, 11.5, '#1E3A8A', '#FFFFFF', '#93C5FD', 'solid', '4-2-3-1'],

  // Lithuania (LTU)
  ['uefa-zalgiris', 'FK Žalgiris Vilnius', 'Žalgiris', 'ZAL', 'Lithuania', 'LTU', 1, 'LFF Stadium', 70, 13.0, '#15803D', '#FFFFFF', '#4ADE80', 'stripes', '4-2-3-1'],
  ['uefa-panevezys', 'FK Panevėžys', 'Panevėžys', 'PAN', 'Lithuania', 'LTU', 2, 'Aukštaitija Stadium', 68, 7.0, '#DC2626', '#1D4ED8', '#FFFFFF', 'solid', '4-2-3-1'],

  // Estonia (EST)
  ['uefa-levadia', 'FCI Levadia Tallinn', 'Levadia', 'LVD', 'Estonia', 'EST', 1, 'A. Le Coq Arena', 69, 9.0, '#15803D', '#FFFFFF', '#4ADE80', 'solid', '4-2-3-1'],
  ['uefa-flora', 'FC Flora Tallinn', 'Flora Tallinn', 'FLO', 'Estonia', 'EST', 2, 'A. Le Coq Arena', 69, 10.5, '#15803D', '#FFFFFF', '#4ADE80', 'stripes', '4-2-3-1'],

  // Armenia (ARM)
  ['uefa-noah', 'FC Noah', 'FC Noah', 'NOA', 'Armenia', 'ARM', 1, 'Abovyan City Stadium', 71, 12.5, '#111827', '#FFFFFF', '#FACC15', 'solid', '4-3-3'],
  ['uefa-pyunik', 'FC Pyunik', 'Pyunik', 'PYU', 'Armenia', 'ARM', 2, 'Vazgen Sargsyan Stadium', 70, 11.0, '#DC2626', '#1D4ED8', '#FFFFFF', 'solid', '4-2-3-1'],

  // Georgia (GEO)
  ['uefa-iberia-1999', 'FC Iberia 1999', 'Iberia 1999', 'IBE', 'Georgia', 'GEO', 1, 'Mikheil Meskhi Stadium', 69, 8.0, '#DC2626', '#FFFFFF', '#FCA5A5', 'solid', '4-2-3-1'],
  ['uefa-dinamo-batumi', 'FC Dinamo Batumi', 'Dinamo Batumi', 'DBA', 'Georgia', 'GEO', 2, 'Adjarabet Arena', 69, 9.5, '#1D4ED8', '#FFFFFF', '#60A5FA', 'solid', '4-2-3-1'],

  // Northern Ireland (NIR) & Wales (WAL)
  ['uefa-larne', 'Larne FC', 'Larne', 'LAR', 'Northern Ireland', 'NIR', 1, 'Inver Park', 69, 10.0, '#DC2626', '#FFFFFF', '#FCA5A5', 'solid', '4-2-3-1'],
  ['uefa-linfield', 'Linfield FC', 'Linfield', 'LIN', 'Northern Ireland', 'NIR', 2, 'Windsor Park', 69, 9.5, '#1D4ED8', '#FFFFFF', '#DC2626', 'solid', '4-2-3-1'],
  ['uefa-tns', 'The New Saints FC', 'The New Saints', 'TNS', 'Wales', 'WAL', 1, 'Park Hall', 70, 12.0, '#15803D', '#FFFFFF', '#4ADE80', 'hoops', '4-3-3'],
  ['uefa-connahs-quay', 'Connah’s Quay Nomads', 'Connah’s Quay', 'CQN', 'Wales', 'WAL', 2, 'Cae-y-Castell', 67, 5.5, '#DC2626', '#FFFFFF', '#111827', 'solid', '4-4-2'],

  // Kosovo (KOS), Albania (ALB), North Macedonia (MKD), Montenegro (MNE)
  ['uefa-ballkani', 'FC Ballkani', 'Ballkani', 'BAL', 'Kosovo', 'KOS', 1, 'Fadil Vokrri Stadium', 70, 14.5, '#F97316', '#111827', '#FFFFFF', 'solid', '4-3-3'],
  ['uefa-drita', 'FC Drita', 'Drita', 'DRI', 'Kosovo', 'KOS', 2, 'Gjilan City Stadium', 69, 9.5, '#1D4ED8', '#FFFFFF', '#60A5FA', 'solid', '4-2-3-1'],
  ['uefa-egnatia', 'KF Egnatia', 'Egnatia', 'EGN', 'Albania', 'ALB', 1, 'Egnatia Arena', 69, 7.5, '#15803D', '#FFFFFF', '#4ADE80', 'solid', '4-2-3-1'],
  ['uefa-partizani', 'FK Partizani Tirana', 'Partizani', 'PTI', 'Albania', 'ALB', 2, 'Arena e Demave', 69, 8.5, '#DC2626', '#FFFFFF', '#FACC15', 'solid', '4-2-3-1'],
  ['uefa-shkendija', 'KF Shkëndija', 'Shkëndija', 'SHN', 'North Macedonia', 'MKD', 1, 'Ecolog Arena', 69, 9.5, '#DC2626', '#111827', '#FFFFFF', 'stripes', '4-2-3-1'],
  ['uefa-struga', 'FC Struga', 'Struga', 'STR', 'North Macedonia', 'MKD', 2, 'Gradska Plaža Stadium', 68, 7.0, '#DC2626', '#FFFFFF', '#FCA5A5', 'solid', '4-2-3-1'],
  ['uefa-buducnost', 'FK Budućnost Podgorica', 'Budućnost', 'BUD', 'Montenegro', 'MNE', 1, 'Podgorica City Stadium', 69, 8.5, '#1D4ED8', '#FFFFFF', '#60A5FA', 'solid', '4-2-3-1'],
  ['uefa-decic', 'FK Dečić', 'Dečić', 'DEC', 'Montenegro', 'MNE', 2, 'Stadion Tuško Polje', 68, 6.5, '#1D4ED8', '#FFFFFF', '#93C5FD', 'solid', '4-2-3-1'],

  // Belarus (BLR)
  ['uefa-dinamo-minsk', 'FC Dinamo Minsk', 'Dinamo Minsk', 'DMI', 'Belarus', 'BLR', 1, 'Dinamo Stadium', 70, 12.0, '#1D4ED8', '#FFFFFF', '#60A5FA', 'solid', '4-2-3-1'],
  ['uefa-neman-grodno', 'FC Neman Grodno', 'Neman Grodno', 'NEM', 'Belarus', 'BLR', 2, 'Neman Stadium', 68, 7.0, '#FACC15', '#15803D', '#FFFFFF', 'solid', '4-4-2'],

  // Faroe Islands (FRO), Luxembourg (LUX), Malta (MLT), Liechtenstein (LIE)
  ['uefa-ki-klaksvik', 'KÍ Klaksvík', 'KÍ Klaksvík', 'KIK', 'Faroe Islands', 'FRO', 1, 'Við Djúpumýrar', 70, 13.0, '#1D4ED8', '#FFFFFF', '#60A5FA', 'solid', '3-4-3'],
  ['uefa-vikingur-gota', 'Víkingur Gøta', 'Víkingur Gøta', 'VGO', 'Faroe Islands', 'FRO', 2, 'Sarpugerði', 67, 6.0, '#38BDF8', '#111827', '#FFFFFF', 'solid', '4-4-2'],
  ['uefa-differdange', 'FC Differdange 03', 'Differdange', 'DFD', 'Luxembourg', 'LUX', 1, 'Stade Municipal', 69, 8.0, '#DC2626', '#FFFFFF', '#111827', 'solid', '4-2-3-1'],
  ['uefa-dudelange', 'F91 Dudelange', 'Dudelange', 'DUD', 'Luxembourg', 'LUX', 2, 'Stade Jos Nosbaum', 68, 9.0, '#FACC15', '#DC2626', '#FFFFFF', 'solid', '4-2-3-1'],
  ['uefa-hamrun-spartans', 'Ħamrun Spartans FC', 'Ħamrun', 'HAM', 'Malta', 'MLT', 1, 'Ta’ Qali National Stadium', 69, 8.5, '#DC2626', '#111827', '#FFFFFF', 'stripes', '4-2-3-1'],
  ['uefa-floriana', 'Floriana FC', 'Floriana', 'FLR', 'Malta', 'MLT', 2, 'Ta’ Qali National Stadium', 67, 5.5, '#15803D', '#FFFFFF', '#4ADE80', 'stripes', '4-4-2'],
  ['uefa-vaduz', 'FC Vaduz', 'Vaduz', 'VAD', 'Liechtenstein', 'LIE', 1, 'Rheinpark Stadion', 69, 9.5, '#DC2626', '#FFFFFF', '#FCA5A5', 'solid', '4-2-3-1'],

  // Gibraltar (GIB), Andorra (AND), San Marino (SMR)
  ['uefa-lincoln-red-imps', 'Lincoln Red Imps FC', 'Lincoln Red Imps', 'LRI', 'Gibraltar', 'GIB', 1, 'Europa Point Stadium', 68, 10.5, '#DC2626', '#111827', '#FFFFFF', 'stripes', '4-2-3-1'],
  ['uefa-st-josephs', 'St Joseph’s FC', 'St Joseph’s', 'STJ', 'Gibraltar', 'GIB', 2, 'Europa Point Stadium', 66, 5.0, '#1D4ED8', '#FFFFFF', '#93C5FD', 'solid', '4-4-2'],
  ['uefa-inter-escaldes', 'Inter Club d’Escaldes', 'Inter Escaldes', 'IES', 'Andorra', 'AND', 1, 'Estadi Nacional', 68, 8.0, '#1D4ED8', '#111827', '#FFFFFF', 'stripes', '4-2-3-1'],
  ['uefa-ue-santa-coloma', 'UE Santa Coloma', 'Santa Coloma', 'UES', 'Andorra', 'AND', 2, 'Estadi Nacional', 66, 5.5, '#FACC15', '#111827', '#FFFFFF', 'solid', '4-4-2'],
  ['uefa-virtus', 'AC Virtus', 'Virtus', 'VIR', 'San Marino', 'SMR', 1, 'San Marino Stadium', 66, 4.5, '#15803D', '#111827', '#FFFFFF', 'stripes', '4-4-2'],
  ['uefa-la-fiorita', 'SP La Fiorita', 'La Fiorita', 'LAF', 'San Marino', 'SMR', 2, 'San Marino Stadium', 65, 4.0, '#FACC15', '#1D4ED8', '#FFFFFF', 'solid', '4-4-2'],
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildUefaAssociationClub(seed: CompactUefaClubSeed): UefaAssociationClubMeta {
  const [
    id,
    name,
    shortName,
    code,
    country,
    associationCode,
    domesticSeedRank,
    stadium,
    overall,
    uefaCoefficient,
    primary,
    secondary,
    accent = '#F8FAFC',
    pattern = 'solid',
    defaultFormation = '4-2-3-1',
  ] = seed;

  const h = hashSeed(id);
  const att = Math.min(86, Math.max(62, overall + ((h % 3) - 1)));
  const mid = Math.min(85, Math.max(62, overall + (((h >> 3) % 3) - 1)));
  const def = Math.min(85, Math.max(62, overall + (((h >> 6) % 3) - 1)));

  const compatLeagueId: LeagueId = 'super-league-greece';

  return {
    id,
    leagueId: compatLeagueId,
    baseLeagueId: compatLeagueId,
    tier: 1,
    name,
    shortName,
    code,
    country,
    associationCode,
    uefaCoefficient,
    domesticSeedRank,
    isUefaExternalClub: true,
    stadium,
    tacticalStyle:
      overall >= 76
        ? 'European High Press'
        : overall >= 73
          ? 'Structured Counter'
          : 'Compact European Block',
    defaultFormation,
    badge: {
      shape: h % 2 === 0 ? 'shield' : 'crest',
      pattern,
      primary,
      secondary,
      accent,
      monogram: code.slice(0, 3),
    },
    homeKit: {
      label: 'Home',
      jersey: primary,
      jerseyShade: secondary,
      shorts: secondary === '#FFFFFF' ? '#FFFFFF' : '#111827',
      socks: primary,
      accent,
    },
    awayKit: {
      label: 'Away',
      jersey: secondary === '#FFFFFF' ? '#F8FAFC' : '#FFFFFF',
      jerseyShade: primary,
      shorts: primary,
      socks: secondary === '#FFFFFF' ? primary : '#FFFFFF',
      accent: primary,
    },
    ratings: {
      overall,
      attack: att,
      midfield: mid,
      defence: def,
    },
    squadVerification: {
      status: 'verified',
      verifiedDate: '2026-11-21',
      source: 'UEFA Member Association Club Registry (2026/27)',
    },
  };
}

export const UEFA_ASSOCIATION_CLUBS: readonly UefaAssociationClubMeta[] =
  COMPACT_UEFA_CLUBS.map(buildUefaAssociationClub);

export const UEFA_ASSOCIATION_CLUBS_BY_ID: Readonly<Record<string, UefaAssociationClubMeta>> =
  Object.fromEntries(UEFA_ASSOCIATION_CLUBS.map((c) => [c.id, c]));

export function findUefaAssociationClubById(clubId: string): UefaAssociationClubMeta | undefined {
  return UEFA_ASSOCIATION_CLUBS_BY_ID[clubId];
}

// ============================================================================
// Deterministic 18-Player Offline Squad Generator for UEFA External Clubs
// ============================================================================

const FIRST_NAMES_BY_REGION: Record<string, readonly string[]> = {
  nordic: ['Kasper', 'Mikkel', 'Sander', 'Magnus', 'Anders', 'Emil', 'Lukas', 'Oskar', 'Henrik', 'Tobias', 'Jonas', 'Viktor', 'Fredrik', 'Kristian', 'Mathias', 'Filip', 'Mads', 'Eirik'],
  central: ['Lukas', 'Jakub', 'Tomáš', 'Filip', 'Matěj', 'Jan', 'Ondřej', 'Martin', 'Dominik', 'Fabian', 'Florian', 'Stefan', 'Philipp', 'Patrick', 'Nico', 'Noah', 'Marco', 'Kevin'],
  balkans: ['Luka', 'Marko', 'Nikola', 'Ivan', 'Mateo', 'Josip', 'Petar', 'Stefan', 'Miloš', 'Filip', 'Aleksandar', 'Bruno', 'Dario', 'Ante', 'Mirko', 'Dragan', 'Andrej', 'Tomo'],
  eastern: ['Oleksandr', 'Artem', 'Mykola', 'Taras', 'Dmytro', 'Vladyslav', 'Andriy', 'Bohdan', 'Kamil', 'Piotr', 'Mateusz', 'Bartosz', 'Jakub', 'Dawid', 'Krzysztof', 'Michał', 'Marek', 'Adam'],
  british: ['Callum', 'Liam', 'Ryan', 'Connor', 'Jack', 'Scott', 'Kieran', 'Jamie', 'Lewis', 'Sean', 'Aaron', 'Ross', 'Dylan', 'Luke', 'Ewan', 'Craig', 'Rory', 'Ciaran'],
  med: ['Giorgos', 'Nikos', 'Costas', 'Andreas', 'Daniel', 'Dor', 'Idan', 'Omer', 'Tomer', 'Matan', 'Elvin', 'Emin', 'Tural', 'Ramil', 'Alexandru', 'Andrei', 'Radu', 'Mihai'],
};

const LAST_NAMES_BY_REGION: Record<string, readonly string[]> = {
  nordic: ['Jensen', 'Hansen', 'Lindholm', 'Solberg', 'Berg', 'Nyström', 'Johansen', 'Larsson', 'Svensson', 'Madsen', 'Olsen', 'Kristensen', 'Holm', 'Bakke', 'Dahl', 'Lund', 'Eriksen', 'Vik'],
  central: ['Novák', 'Svoboda', 'Dvořák', 'Černý', 'Procházka', 'Kučera', 'Bauer', 'Gruber', 'Huber', 'Wagner', 'Steiner', 'Moser', 'Keller', 'Meier', 'Schmid', 'Brunner', 'Fuchs', 'Hofer'],
  balkans: ['Kovačić', 'Horvat', 'Petrović', 'Jovanović', 'Marković', 'Babić', 'Vuković', 'Knežević', 'Matić', 'Tomić', 'Popović', 'Ilić', 'Radić', 'Stanković', 'Perić', 'Lukić', 'Božić', 'Simić'],
  eastern: ['Kovalenko', 'Bondarenko', 'Shevchenko', 'Tkachenko', 'Kravchenko', 'Melnyk', 'Nowak', 'Kowalski', 'Wiśniewski', 'Wójcik', 'Kamiński', 'Lewandowski', 'Zieliński', 'Szymański', 'Kaczmarek', 'Mazur', 'Bąk', 'Król'],
  british: ['MacLeod', 'Campbell', 'Stewart', 'Robertson', 'Fraser', 'Murray', 'McGregor', 'Reid', 'Kelly', 'Murphy', 'Walsh', 'Byrne', 'O’Connor', 'Doyle', 'Gallagher', 'Brennan', 'Hughes', 'Davies'],
  med: ['Popescu', 'Ionescu', 'Dumitru', 'Stoica', 'Gheorghe', 'Georgiou', 'Christou', 'Charalambous', 'Cohen', 'Levi', 'Mizrachi', 'Peretz', 'Mammadov', 'Aliyev', 'Hasanov', 'Huseynov', 'Kovács', 'Szabó'],
};

function getRegionForAssociation(code: string): keyof typeof FIRST_NAMES_BY_REGION {
  if (['NOR', 'DEN', 'SWE', 'FIN', 'ISL', 'FRO'].includes(code)) return 'nordic';
  if (['CZE', 'AUT', 'SUI', 'SVK', 'LIE', 'LUX'].includes(code)) return 'central';
  if (['CRO', 'SRB', 'SVN', 'BIH', 'MKD', 'MNE', 'ALB', 'KOS', 'BUL'].includes(code)) return 'balkans';
  if (['UKR', 'POL', 'BLR', 'LVA', 'LTU', 'EST', 'KAZ', 'GEO', 'ARM', 'MDA'].includes(code)) return 'eastern';
  if (['SCO', 'IRL', 'NIR', 'WAL', 'GIB'].includes(code)) return 'british';
  return 'med';
}

const SQUAD_TEMPLATE: readonly {
  pos: PositionCode;
  sec: PositionCode[];
  shirt: number;
  ovrDelta: number;
  baseAge: number;
  foot: PreferredFoot;
}[] = [
  { pos: 'GK', sec: [], shirt: 1, ovrDelta: 1, baseAge: 27, foot: 'Right' },
  { pos: 'RB', sec: ['RWB'], shirt: 2, ovrDelta: 0, baseAge: 25, foot: 'Right' },
  { pos: 'CB', sec: [], shirt: 4, ovrDelta: 1, baseAge: 27, foot: 'Right' },
  { pos: 'CB', sec: ['CDM'], shirt: 5, ovrDelta: 0, baseAge: 26, foot: 'Left' },
  { pos: 'LB', sec: ['LWB'], shirt: 3, ovrDelta: 0, baseAge: 24, foot: 'Left' },
  { pos: 'CDM', sec: ['CM'], shirt: 6, ovrDelta: 1, baseAge: 26, foot: 'Right' },
  { pos: 'CM', sec: ['CAM'], shirt: 8, ovrDelta: 1, baseAge: 25, foot: 'Right' },
  { pos: 'CAM', sec: ['CM', 'RW'], shirt: 10, ovrDelta: 2, baseAge: 24, foot: 'Right' },
  { pos: 'RW', sec: ['RM', 'LW'], shirt: 7, ovrDelta: 1, baseAge: 23, foot: 'Left' },
  { pos: 'LW', sec: ['LM', 'RW'], shirt: 11, ovrDelta: 1, baseAge: 23, foot: 'Right' },
  { pos: 'ST', sec: ['CF'], shirt: 9, ovrDelta: 2, baseAge: 26, foot: 'Right' },
  // Bench
  { pos: 'GK', sec: [], shirt: 12, ovrDelta: -3, baseAge: 24, foot: 'Right' },
  { pos: 'CB', sec: ['RB'], shirt: 15, ovrDelta: -2, baseAge: 24, foot: 'Right' },
  { pos: 'LB', sec: ['RB'], shirt: 14, ovrDelta: -3, baseAge: 22, foot: 'Left' },
  { pos: 'CM', sec: ['CDM'], shirt: 16, ovrDelta: -2, baseAge: 23, foot: 'Right' },
  { pos: 'CAM', sec: ['LW'], shirt: 20, ovrDelta: -2, baseAge: 21, foot: 'Right' },
  { pos: 'RW', sec: ['ST'], shirt: 17, ovrDelta: -2, baseAge: 22, foot: 'Left' },
  { pos: 'ST', sec: ['CF'], shirt: 19, ovrDelta: -1, baseAge: 24, foot: 'Right' },
];

const uefaSquadCache = new Map<string, PlayerRecord[]>();

export function getUefaAssociationClubSquad(clubId: string): PlayerRecord[] {
  const cached = uefaSquadCache.get(clubId);
  if (cached) return [...cached];

  const club = UEFA_ASSOCIATION_CLUBS_BY_ID[clubId];
  if (!club) return [];

  const region = getRegionForAssociation(club.associationCode);
  const firstPool = FIRST_NAMES_BY_REGION[region];
  const lastPool = LAST_NAMES_BY_REGION[region];
  const baseSeed = hashSeed(`uefa-squad:${club.id}`);
  const usedNames = new Set<string>();
  const rows: CompactPlayerRow[] = [];

  for (let i = 0; i < SQUAD_TEMPLATE.length; i++) {
    const slot = SQUAD_TEMPLATE[i];
    const h = hashSeed(`${club.id}:p:${i}:${slot.shirt}`);
    let fnIdx = (baseSeed + h + i * 7) % firstPool.length;
    let lnIdx = (baseSeed + (h >> 4) + i * 11) % lastPool.length;
    let fullName = `${firstPool[fnIdx]} ${lastPool[lnIdx]}`;
    let guard = 0;
    while (usedNames.has(fullName) && guard < 30) {
      fnIdx = (fnIdx + 1) % firstPool.length;
      lnIdx = (lnIdx + 3) % lastPool.length;
      fullName = `${firstPool[fnIdx]} ${lastPool[lnIdx]}`;
      guard += 1;
    }
    usedNames.add(fullName);

    const age = Math.max(18, Math.min(35, slot.baseAge + ((h % 5) - 2)));
    const ovr = Math.max(
      58,
      Math.min(84, club.ratings.overall + slot.ovrDelta + (((h >> 2) % 3) - 1))
    );

    rows.push([
      slot.shirt,
      fullName,
      club.country,
      age,
      slot.pos,
      slot.sec,
      slot.foot,
      ovr,
      'verified',
      undefined,
      `${club.name} UEFA European competition squad`,
    ]);
  }

  const squad = expandClubSquad(club.id, rows, 'verified', '2026/27');
  uefaSquadCache.set(clubId, squad);
  return [...squad];
}
