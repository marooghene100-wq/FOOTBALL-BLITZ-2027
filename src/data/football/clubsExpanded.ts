import { DATA_VERIFIED_DATE } from './leagues';
import type {
  BadgePattern,
  ClubKitPalette,
  ClubMeta,
  FormationId,
  LeagueId,
  MlsConference,
  VerificationStatus,
} from './types';

function hexDarken(hex: string, factor = 0.76): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  const r = Math.max(0, Math.min(255, Math.round(((num >> 16) & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((num >> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((num & 255) * factor)));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function makeKit(
  label: string,
  jersey: string,
  shorts: string,
  socks: string,
  accent: string
): ClubKitPalette {
  return {
    label,
    jersey,
    jerseyShade: hexDarken(jersey, 0.77),
    shorts,
    socks,
    accent,
  };
}

/**
 * Compact auditable club tuple:
 * [id, leagueId, name, shortName, code, country, stadium, tacticalStyle, defaultFormation,
 *  shape, pattern, primary, secondary, accent,
 *  homeJersey, homeShorts, homeSocks, awayJersey, awayShorts, awaySocks,
 *  ovr, atk, mid, def, verification, source, conference?, rosterDecisions2027Summary?]
 */
type ExpandedClubTuple = readonly [
  string,
  LeagueId,
  string,
  string,
  string,
  string,
  string,
  string,
  FormationId,
  'circle' | 'shield' | 'diamond' | 'crest',
  BadgePattern,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  number,
  number,
  number,
  number,
  VerificationStatus,
  string,
  MlsConference?,
  string?,
];

function buildExpandedClub(t: ExpandedClubTuple): ClubMeta {
  const [
    id,
    leagueId,
    name,
    shortName,
    code,
    country,
    stadium,
    tacticalStyle,
    defaultFormation,
    shape,
    pattern,
    primary,
    secondary,
    accent,
    homeJersey,
    homeShorts,
    homeSocks,
    awayJersey,
    awayShorts,
    awaySocks,
    ovr,
    atk,
    mid,
    def,
    verification,
    source,
    conference,
    rosterDecisions2027Summary,
  ] = t;

  return {
    id,
    leagueId,
    name,
    shortName,
    code,
    country,
    conference,
    stadium,
    tacticalStyle,
    defaultFormation,
    badge: {
      shape,
      pattern,
      primary,
      secondary,
      accent,
      monogram: code,
    },
    homeKit: makeKit('Home Kit', homeJersey, homeShorts, homeSocks, accent),
    awayKit: makeKit('Away Kit', awayJersey, awayShorts, awaySocks, primary),
    ratings: {
      overall: ovr,
      attack: atk,
      midfield: mid,
      defence: def,
    },
    squadVerification: {
      status: verification,
      verifiedDate: DATA_VERIFIED_DATE,
      source,
      note:
        leagueId === 'mls'
          ? '2026 MLS active roster verified; confirmed 2027 offseason contract/option decisions tracked per player.'
          : verification === 'review_flagged'
            ? 'Club participation verified for 2026/27; some squad depth numbers flagged for ongoing review.'
            : 'First-team squad & 2026 summer transfers verified as of 21 Nov 2026.',
      rosterDecisions2027Summary,
    },
  };
}

const PT_SRC = '2026/27 Liga Portugal Betclic & official club registrations (21 Nov 2026)';
const BE_SRC = '2026/27 Belgian Pro League (18-club format) & club records (21 Nov 2026)';
const NL_SRC = '2026/27 VriendenLoterij Eredivisie & club registrations (21 Nov 2026)';
const TR_SRC = '2026/27 Trendyol Süper Lig (TFF) & club registrations (21 Nov 2026)';
const GR_SRC = '2026/27 Stoiximan Super League Greece & club records (21 Nov 2026)';
const MLS_SRC = '2026 MLS official club rosters & Nov 2026 2027-option announcements (21 Nov 2026)';
const KSA_SRC = '2026/27 Roshn Saudi Pro League (SPL) & club registrations (21 Nov 2026)';

const EXPANDED_CLUB_TUPLES: readonly ExpandedClubTuple[] = [
  // ==================== 6. LIGA PORTUGAL BETCLIC (18 CLUBS — 2026/27) ====================
  ['fc-porto', 'liga-portugal', 'FC Porto', 'Porto', 'FCP', 'Portugal', 'Estádio do Dragão', 'High-Tempo Positional Press', '4-3-3', 'shield', 'stripes', '#1d4ed8', '#ffffff', '#facc15', '#1d4ed8', '#1d4ed8', '#ffffff', '#f59e0b', '#1e293b', '#f59e0b', 79, 79, 81, 78, 'verified', PT_SRC],
  ['sporting-cp', 'liga-portugal', 'Sporting CP', 'Sporting CP', 'SCP', 'Portugal', 'Estádio José Alvalade', 'Fluid 3-4-3 Press', '3-4-3', 'crest', 'hoops', '#15803d', '#ffffff', '#facc15', '#15803d', '#111827', '#15803d', '#111827', '#111827', '#15803d', 79, 78, 79, 80, 'verified', PT_SRC],
  ['sl-benfica', 'liga-portugal', 'SL Benfica', 'Benfica', 'SLB', 'Portugal', 'Estádio da Luz', 'Attacking Wing Control', '4-2-3-1', 'crest', 'solid', '#dc2626', '#ffffff', '#facc15', '#dc2626', '#ffffff', '#dc2626', '#f8fafc', '#111827', '#f8fafc', 79, 77, 79, 80, 'verified', PT_SRC],
  ['sc-braga', 'liga-portugal', 'SC Braga', 'Braga', 'SCB', 'Portugal', 'Estádio Municipal de Braga', 'Vertical Possession', '4-2-3-1', 'shield', 'solid', '#b91c1c', '#ffffff', '#facc15', '#b91c1c', '#ffffff', '#b91c1c', '#0f172a', '#0f172a', '#ef4444', 74, 76, 76, 72, 'verified', PT_SRC],
  ['vitoria-guimaraes', 'liga-portugal', 'Vitória de Guimarães', 'Vitória SC', 'VSC', 'Portugal', 'Estádio D. Afonso Henriques', 'Energetic Press', '4-3-3', 'shield', 'solid', '#f8fafc', '#111827', '#94a3b8', '#f8fafc', '#111827', '#f8fafc', '#111827', '#111827', '#f8fafc', 71, 70, 71, 71, 'review_flagged', PT_SRC],
  ['famalicao', 'liga-portugal', 'FC Famalicão', 'Famalicão', 'FAM', 'Portugal', 'Estádio Municipal 22 de Junho', 'Youthful Counter-Press', '4-2-3-1', 'shield', 'halves', '#1d4ed8', '#ffffff', '#38bdf8', '#1d4ed8', '#ffffff', '#1d4ed8', '#f8fafc', '#1d4ed8', '#f8fafc', 69, 68, 70, 69, 'review_flagged', PT_SRC],
  ['santa-clara', 'liga-portugal', 'Santa Clara', 'Santa Clara', 'STC', 'Portugal', 'Estádio de São Miguel', 'Compact 3-4-3 Counter', '3-4-3', 'shield', 'solid', '#dc2626', '#ffffff', '#facc15', '#dc2626', '#ffffff', '#dc2626', '#ffffff', '#dc2626', '#ffffff', 68, 69, 67, 68, 'review_flagged', PT_SRC],
  ['gil-vicente', 'liga-portugal', 'Gil Vicente', 'Gil Vicente', 'GIL', 'Portugal', 'Estádio Cidade de Barcelos', 'Technical Build-Up', '4-3-3', 'shield', 'solid', '#b91c1c', '#1d4ed8', '#facc15', '#b91c1c', '#b91c1c', '#b91c1c', '#f8fafc', '#1e3a8a', '#f8fafc', 68, 68, 69, 67, 'review_flagged', PT_SRC],
  ['moreirense', 'liga-portugal', 'Moreirense FC', 'Moreirense', 'MOR', 'Portugal', 'Parque Comendador Joaquim de Almeida Freitas', 'Organized Mid-Block', '4-2-3-1', 'shield', 'halves', '#15803d', '#ffffff', '#facc15', '#15803d', '#ffffff', '#15803d', '#1e293b', '#1e293b', '#22c55e', 67, 68, 67, 68, 'review_flagged', PT_SRC],
  ['rio-ave', 'liga-portugal', 'Rio Ave FC', 'Rio Ave', 'RIO', 'Portugal', 'Estádio dos Arcos', 'Direct Wing Play', '4-2-3-1', 'shield', 'stripes', '#15803d', '#ffffff', '#facc15', '#15803d', '#ffffff', '#15803d', '#0f172a', '#0f172a', '#22c55e', 67, 69, 65, 67, 'review_flagged', PT_SRC],
  ['casa-pia', 'liga-portugal', 'Casa Pia AC', 'Casa Pia', 'CAS', 'Portugal', 'Estádio Municipal de Rio Maior', 'Structured Back-Three', '3-4-3', 'shield', 'solid', '#111827', '#ffffff', '#94a3b8', '#111827', '#111827', '#111827', '#f8fafc', '#111827', '#f8fafc', 67, 68, 67, 67, 'review_flagged', PT_SRC],
  ['estoril-praia', 'liga-portugal', 'Estoril Praia', 'Estoril', 'EST', 'Portugal', 'Estádio António Coimbra da Mota', 'Progressive Passing', '3-4-3', 'crest', 'solid', '#facc15', '#1d4ed8', '#1e3a8a', '#facc15', '#1d4ed8', '#facc15', '#1e3a8a', '#1e3a8a', '#facc15', 67, 67, 67, 67, 'review_flagged', PT_SRC],
  ['arouca', 'liga-portugal', 'FC Arouca', 'Arouca', 'ARO', 'Portugal', 'Estádio Municipal de Arouca', 'Quick Transitions', '4-2-3-1', 'shield', 'solid', '#facc15', '#1d4ed8', '#1e40af', '#facc15', '#1d4ed8', '#facc15', '#1d4ed8', '#1d4ed8', '#facc15', 67, 68, 67, 67, 'review_flagged', PT_SRC],
  ['estrela-amadora', 'liga-portugal', 'Estrela da Amadora', 'Estrela', 'EAM', 'Portugal', 'Estádio José Gomes', 'Physical Low-Block', '3-4-3', 'shield', 'stripes', '#dc2626', '#15803d', '#ffffff', '#dc2626', '#ffffff', '#15803d', '#f8fafc', '#111827', '#dc2626', 65, 65, 64, 65, 'review_flagged', PT_SRC],
  ['nacional-madeira', 'liga-portugal', 'CD Nacional', 'Nacional', 'NAC', 'Portugal', 'Estádio da Madeira', 'Island Counter-Attack', '4-3-3', 'shield', 'stripes', '#111827', '#ffffff', '#94a3b8', '#ffffff', '#111827', '#ffffff', '#111827', '#111827', '#f8fafc', 65, 65, 66, 66, 'review_flagged', PT_SRC],
  ['alverca', 'liga-portugal', 'FC Alverca', 'Alverca', 'ALV', 'Portugal', 'Complexo Desportivo FC Alverca', 'Aggressive Pressing', '4-2-3-1', 'shield', 'solid', '#dc2626', '#1d4ed8', '#facc15', '#dc2626', '#1d4ed8', '#dc2626', '#f8fafc', '#1d4ed8', '#f8fafc', 64, 64, 64, 64, 'review_flagged', PT_SRC],
  ['maritimo', 'liga-portugal', 'CS Marítimo', 'Marítimo', 'MAR', 'Portugal', 'Estádio do Marítimo', 'Direct Wing Crosses', '4-2-3-1', 'shield', 'stripes', '#15803d', '#dc2626', '#facc15', '#15803d', '#ffffff', '#dc2626', '#f8fafc', '#15803d', '#f8fafc', 64, 65, 64, 64, 'review_flagged', PT_SRC],
  ['academico-viseu', 'liga-portugal', 'Académico de Viseu', 'Ac. Viseu', 'ACV', 'Portugal', 'Estádio Municipal do Fontelo', 'Compact 4-4-2 Counter', '4-4-2', 'shield', 'solid', '#111827', '#ffffff', '#facc15', '#111827', '#111827', '#ffffff', '#f8fafc', '#111827', '#f8fafc', 63, 65, 62, 63, 'review_flagged', PT_SRC],

  // ==================== 7. BELGIAN PRO LEAGUE (18 CLUBS — 2026/27) ====================
  ['club-brugge', 'belgian-pro-league', 'Club Brugge KV', 'Club Brugge', 'CLU', 'Belgium', 'Jan Breydel Stadium', 'Dynamic Wing Press', '4-2-3-1', 'shield', 'stripes', '#1d4ed8', '#111827', '#facc15', '#1d4ed8', '#111827', '#1d4ed8', '#f8fafc', '#111827', '#f8fafc', 77, 77, 76, 77, 'verified', BE_SRC],
  ['union-sg', 'belgian-pro-league', 'Union Saint-Gilloise', 'Union SG', 'USG', 'Belgium', 'Joseph Marien Stadium', 'Relentless 3-5-2 Press', '3-5-2', 'shield', 'solid', '#facc15', '#1d4ed8', '#ffffff', '#facc15', '#1d4ed8', '#facc15', '#1e3a8a', '#1e3a8a', '#facc15', 73, 73, 72, 74, 'verified', BE_SRC],
  ['rsc-anderlecht', 'belgian-pro-league', 'RSC Anderlecht', 'Anderlecht', 'AND', 'Belgium', 'Lotto Park', 'Possession & Creativity', '4-3-3', 'crest', 'solid', '#6d28d9', '#ffffff', '#facc15', '#6d28d9', '#6d28d9', '#6d28d9', '#f8fafc', '#6d28d9', '#f8fafc', 72, 72, 73, 73, 'verified', BE_SRC],
  ['krc-genk', 'belgian-pro-league', 'KRC Genk', 'Genk', 'GNK', 'Belgium', 'Cegeka Arena', 'Youthful High Tempo', '4-2-3-1', 'shield', 'solid', '#2563eb', '#ffffff', '#38bdf8', '#2563eb', '#2563eb', '#2563eb', '#f8fafc', '#1e3a8a', '#f8fafc', 73, 74, 73, 73, 'verified', BE_SRC],
  ['kaa-gent', 'belgian-pro-league', 'KAA Gent', 'Gent', 'GNT', 'Belgium', 'Planet Group Arena', 'Structured Wing Play', '4-2-3-1', 'circle', 'solid', '#1d4ed8', '#ffffff', '#38bdf8', '#1d4ed8', '#ffffff', '#1d4ed8', '#f8fafc', '#1d4ed8', '#f8fafc', 71, 70, 71, 72, 'review_flagged', BE_SRC],
  ['royal-antwerp', 'belgian-pro-league', 'Royal Antwerp FC', 'Antwerp', 'ANT', 'Belgium', 'Bosuilstadion', 'Physical Counter-Press', '4-2-3-1', 'shield', 'solid', '#dc2626', '#ffffff', '#facc15', '#dc2626', '#ffffff', '#dc2626', '#f8fafc', '#dc2626', '#f8fafc', 72, 72, 71, 72, 'review_flagged', BE_SRC],
  ['standard-liege', 'belgian-pro-league', 'Standard Liège', 'Standard', 'STA', 'Belgium', 'Stade Maurice Dufrasne', 'Passionate Direct Play', '4-3-3', 'shield', 'solid', '#dc2626', '#ffffff', '#facc15', '#dc2626', '#ffffff', '#dc2626', '#111827', '#111827', '#dc2626', 68, 66, 69, 68, 'review_flagged', BE_SRC],
  ['kv-mechelen', 'belgian-pro-league', 'KV Mechelen', 'Mechelen', 'KVM', 'Belgium', 'AFAS Stadion', 'Attacking Transitions', '3-4-3', 'shield', 'stripes', '#facc15', '#dc2626', '#111827', '#facc15', '#111827', '#dc2626', '#111827', '#111827', '#facc15', 68, 69, 68, 68, 'review_flagged', BE_SRC],
  ['sporting-charleroi', 'belgian-pro-league', 'Sporting Charleroi', 'Charleroi', 'CHA', 'Belgium', 'Stade du Pays de Charleroi', 'Compact Mid-Block', '4-2-3-1', 'shield', 'stripes', '#111827', '#ffffff', '#94a3b8', '#111827', '#111827', '#ffffff', '#f8fafc', '#111827', '#f8fafc', 68, 67, 69, 67, 'review_flagged', BE_SRC],
  ['cercle-brugge', 'belgian-pro-league', 'Cercle Brugge KSV', 'Cercle Brugge', 'CER', 'Belgium', 'Jan Breydel Stadium', 'Intense Vertical Press', '4-2-3-1', 'circle', 'halves', '#15803d', '#111827', '#ffffff', '#15803d', '#111827', '#15803d', '#f8fafc', '#15803d', '#f8fafc', 68, 68, 68, 68, 'review_flagged', BE_SRC],
  ['kvc-westerlo', 'belgian-pro-league', 'KVC Westerlo', 'Westerlo', 'WES', 'Belgium', 'Het Kuipje', 'Open Attacking Football', '4-2-3-1', 'shield', 'solid', '#facc15', '#1d4ed8', '#ffffff', '#facc15', '#1d4ed8', '#facc15', '#1d4ed8', '#1d4ed8', '#facc15', 68, 69, 67, 69, 'review_flagged', BE_SRC],
  ['oh-leuven', 'belgian-pro-league', 'OH Leuven', 'OH Leuven', 'OHL', 'Belgium', 'King Power at Den Dreef', 'Balanced 4-3-3', '4-3-3', 'shield', 'solid', '#f8fafc', '#111827', '#dc2626', '#f8fafc', '#111827', '#f8fafc', '#111827', '#111827', '#dc2626', 68, 67, 69, 68, 'review_flagged', BE_SRC],
  ['sint-truiden', 'belgian-pro-league', 'Sint-Truiden', 'STVV', 'STV', 'Belgium', 'Daio Wasabi Stayen Stadium', 'Technical Passing', '3-4-3', 'shield', 'solid', '#facc15', '#1d4ed8', '#111827', '#facc15', '#1d4ed8', '#facc15', '#1e3a8a', '#1e3a8a', '#facc15', 66, 66, 66, 68, 'review_flagged', BE_SRC],
  ['kv-kortrijk', 'belgian-pro-league', 'KV Kortrijk', 'Kortrijk', 'KVK', 'Belgium', 'Guldensporenstadion', 'Direct Counter-Play', '4-4-2', 'shield', 'solid', '#dc2626', '#ffffff', '#facc15', '#dc2626', '#ffffff', '#dc2626', '#f8fafc', '#dc2626', '#f8fafc', 64, 64, 65, 64, 'review_flagged', BE_SRC],
  ['zulte-waregem', 'belgian-pro-league', 'SV Zulte Waregem', 'Zulte Waregem', 'ZWA', 'Belgium', 'Elindus Arena', 'Organized 4-2-3-1', '4-2-3-1', 'shield', 'halves', '#991b1b', '#15803d', '#ffffff', '#991b1b', '#ffffff', '#15803d', '#f8fafc', '#991b1b', '#f8fafc', 64, 65, 64, 64, 'review_flagged', BE_SRC],
  ['raal-la-louviere', 'belgian-pro-league', 'RAAL La Louvière', 'La Louvière', 'RAL', 'Belgium', 'Easi Arena', 'Energetic Press', '3-5-2', 'shield', 'solid', '#15803d', '#ffffff', '#facc15', '#15803d', '#ffffff', '#15803d', '#f8fafc', '#15803d', '#f8fafc', 63, 64, 64, 63, 'review_flagged', BE_SRC],
  ['sk-beveren', 'belgian-pro-league', 'SK Beveren', 'SK Beveren', 'BEV', 'Belgium', 'Freethielstadion', 'Wing Transitions', '4-3-3', 'shield', 'solid', '#facc15', '#1d4ed8', '#ffffff', '#facc15', '#1d4ed8', '#facc15', '#1d4ed8', '#1d4ed8', '#facc15', 63, 63, 64, 63, 'review_flagged', BE_SRC],
  ['lommel-sk', 'belgian-pro-league', 'Lommel SK', 'Lommel', 'LOM', 'Belgium', 'Soevereinstadion', 'Youthful Possession', '4-3-3', 'shield', 'solid', '#15803d', '#ffffff', '#38bdf8', '#15803d', '#ffffff', '#15803d', '#f8fafc', '#15803d', '#f8fafc', 64, 65, 65, 63, 'review_flagged', BE_SRC],

  // ==================== 8. VRIENDENLOTERIJ EREDIVISIE (18 CLUBS — 2026/27) ====================
  ['psv-eindhoven', 'eredivisie', 'PSV Eindhoven', 'PSV', 'PSV', 'Netherlands', 'Philips Stadion', 'Total Attacking Press', '4-3-3', 'shield', 'stripes', '#dc2626', '#ffffff', '#facc15', '#dc2626', '#111827', '#ffffff', '#0f172a', '#0f172a', '#38bdf8', 79, 79, 78, 79, 'verified', NL_SRC],
  ['feyenoord', 'eredivisie', 'Feyenoord', 'Feyenoord', 'FEY', 'Netherlands', 'De Kuip', 'High-Intensity 4-3-3', '4-3-3', 'circle', 'halves', '#dc2626', '#ffffff', '#111827', '#dc2626', '#111827', '#111827', '#0f172a', '#0f172a', '#22c55e', 76, 78, 75, 76, 'verified', NL_SRC],
  ['ajax', 'eredivisie', 'AFC Ajax', 'Ajax', 'AJA', 'Netherlands', 'Johan Cruijff ArenA', 'Positional Possession', '4-3-3', 'circle', 'stripes', '#dc2626', '#ffffff', '#111827', '#ffffff', '#ffffff', '#ffffff', '#0f172a', '#0f172a', '#facc15', 77, 74, 78, 77, 'verified', NL_SRC],
  ['az-alkmaar', 'eredivisie', 'AZ Alkmaar', 'AZ', 'AZA', 'Netherlands', 'AFAS Stadion', 'Youthful Vertical Press', '4-2-3-1', 'shield', 'solid', '#dc2626', '#ffffff', '#111827', '#dc2626', '#ffffff', '#dc2626', '#1e293b', '#1e293b', '#38bdf8', 73, 71, 74, 73, 'verified', NL_SRC],
  ['fc-twente', 'eredivisie', 'FC Twente', 'Twente', 'TWE', 'Netherlands', 'De Grolsch Veste', 'Structured Counter-Press', '4-2-3-1', 'shield', 'solid', '#dc2626', '#ffffff', '#facc15', '#dc2626', '#dc2626', '#dc2626', '#1e3a8a', '#1e3a8a', '#38bdf8', 72, 70, 75, 72, 'verified', NL_SRC],
  ['fc-utrecht', 'eredivisie', 'FC Utrecht', 'Utrecht', 'UTR', 'Netherlands', 'Stadion Galgenwaard', 'Aggressive Direct Press', '4-2-3-1', 'shield', 'sash', '#dc2626', '#ffffff', '#111827', '#dc2626', '#ffffff', '#dc2626', '#111827', '#111827', '#f8fafc', 70, 69, 69, 71, 'review_flagged', NL_SRC],
  ['nec-nijmegen', 'eredivisie', 'N.E.C. Nijmegen', 'N.E.C.', 'NEC', 'Netherlands', 'Goffertstadion', 'Technical Passing', '4-2-3-1', 'shield', 'halves', '#dc2626', '#15803d', '#111827', '#dc2626', '#111827', '#15803d', '#f8fafc', '#111827', '#dc2626', 68, 66, 69, 69, 'review_flagged', NL_SRC],
  ['go-ahead-eagles', 'eredivisie', 'Go Ahead Eagles', 'Go Ahead', 'GAE', 'Netherlands', 'De Adelaarshorst', 'Brave High Press', '4-2-3-1', 'shield', 'stripes', '#dc2626', '#facc15', '#111827', '#dc2626', '#facc15', '#dc2626', '#111827', '#111827', '#facc15', 69, 70, 68, 68, 'review_flagged', NL_SRC],
  ['fc-groningen', 'eredivisie', 'FC Groningen', 'Groningen', 'GRO', 'Netherlands', 'Euroborg', 'Energetic 4-4-2 Press', '4-4-2', 'shield', 'stripes', '#15803d', '#ffffff', '#111827', '#15803d', '#ffffff', '#15803d', '#111827', '#111827', '#22c55e', 68, 68, 68, 68, 'review_flagged', NL_SRC],
  ['sc-heerenveen', 'eredivisie', 'sc Heerenveen', 'Heerenveen', 'HEE', 'Netherlands', 'Abe Lenstra Stadion', 'Open Wing Play', '4-2-3-1', 'shield', 'stripes', '#1d4ed8', '#ffffff', '#dc2626', '#1d4ed8', '#ffffff', '#1d4ed8', '#111827', '#111827', '#38bdf8', 68, 68, 68, 68, 'review_flagged', NL_SRC],
  ['sparta-rotterdam', 'eredivisie', 'Sparta Rotterdam', 'Sparta', 'SPA', 'Netherlands', 'Het Kasteel', 'Organized Counter-Play', '4-2-3-1', 'shield', 'stripes', '#dc2626', '#ffffff', '#111827', '#dc2626', '#111827', '#dc2626', '#0f172a', '#0f172a', '#38bdf8', 68, 69, 67, 68, 'review_flagged', NL_SRC],
  ['fortuna-sittard', 'eredivisie', 'Fortuna Sittard', 'Fortuna', 'FOR', 'Netherlands', 'Fortuna Sittard Stadion', 'Physical Direct Play', '4-2-3-1', 'shield', 'halves', '#facc15', '#15803d', '#111827', '#facc15', '#15803d', '#facc15', '#15803d', '#15803d', '#facc15', 67, 67, 68, 67, 'review_flagged', NL_SRC],
  ['pec-zwolle', 'eredivisie', 'PEC Zwolle', 'PEC Zwolle', 'PEC', 'Netherlands', 'MAC³PARK Stadion', 'Fluid Build-Up', '4-2-3-1', 'shield', 'hoops', '#1d4ed8', '#ffffff', '#38bdf8', '#1d4ed8', '#ffffff', '#1d4ed8', '#111827', '#111827', '#38bdf8', 66, 67, 66, 65, 'review_flagged', NL_SRC],
  ['excelsior-rotterdam', 'eredivisie', 'Excelsior Rotterdam', 'Excelsior', 'EXC', 'Netherlands', 'Van Donge & De Roo Stadion', 'Compact Transition', '4-3-3', 'circle', 'solid', '#dc2626', '#111827', '#ffffff', '#dc2626', '#111827', '#111827', '#f8fafc', '#111827', '#dc2626', 65, 64, 66, 65, 'review_flagged', NL_SRC],
  ['telstar', 'eredivisie', 'SC Telstar', 'Telstar', 'TEL', 'Netherlands', 'BUKO Stadion', 'Fearless Press', '3-4-3', 'shield', 'solid', '#f8fafc', '#1d4ed8', '#facc15', '#f8fafc', '#1d4ed8', '#f8fafc', '#1d4ed8', '#1d4ed8', '#facc15', 63, 63, 64, 64, 'review_flagged', NL_SRC],
  ['ado-den-haag', 'eredivisie', 'ADO Den Haag', 'ADO Den Haag', 'ADO', 'Netherlands', 'Bingoal Stadion', 'Direct Attacking Grit', '4-3-3', 'shield', 'stripes', '#facc15', '#15803d', '#ffffff', '#facc15', '#15803d', '#facc15', '#15803d', '#15803d', '#facc15', 65, 65, 65, 65, 'review_flagged', NL_SRC],
  ['sc-cambuur', 'eredivisie', 'SC Cambuur', 'Cambuur', 'CAM', 'Netherlands', 'Kooi Stadion', 'Front-Foot 4-3-3', '4-3-3', 'shield', 'solid', '#facc15', '#1d4ed8', '#111827', '#facc15', '#1d4ed8', '#facc15', '#1d4ed8', '#1d4ed8', '#facc15', 64, 65, 65, 64, 'review_flagged', NL_SRC],
  ['willem-ii', 'eredivisie', 'Willem II', 'Willem II', 'WIL', 'Netherlands', 'Koning Willem II Stadion', 'Structured 4-2-3-1', '4-2-3-1', 'shield', 'stripes', '#dc2626', '#1d4ed8', '#ffffff', '#dc2626', '#ffffff', '#1d4ed8', '#0f172a', '#0f172a', '#38bdf8', 65, 65, 65, 65, 'review_flagged', NL_SRC],

  // ==================== 9. TRENDYOL SÜPER LİG (18 CLUBS — 2026/27) ====================
  ['galatasaray', 'super-lig', 'Galatasaray', 'Galatasaray', 'GAL', 'Türkiye', 'RAMS Park', 'Aggressive High Press', '4-2-3-1', 'shield', 'halves', '#b91c1c', '#f59e0b', '#111827', '#b91c1c', '#f59e0b', '#b91c1c', '#f8fafc', '#111827', '#f8fafc', 80, 84, 78, 78, 'verified', TR_SRC],
  ['fenerbahce', 'super-lig', 'Fenerbahçe', 'Fenerbahçe', 'FEN', 'Türkiye', 'Ülker Stadyumu', 'Dominant Attacking Width', '4-2-3-1', 'crest', 'stripes', '#facc15', '#1e3a8a', '#ffffff', '#facc15', '#1e3a8a', '#1e3a8a', '#1e3a8a', '#1e3a8a', '#facc15', 78, 77, 78, 78, 'verified', TR_SRC],
  ['besiktas', 'super-lig', 'Beşiktaş', 'Beşiktaş', 'BJK', 'Türkiye', 'Tüpraş Stadyumu', 'Vertical Possession', '4-2-3-1', 'shield', 'stripes', '#111827', '#ffffff', '#dc2626', '#ffffff', '#111827', '#ffffff', '#111827', '#111827', '#ffffff', 76, 80, 76, 74, 'verified', TR_SRC],
  ['trabzonspor', 'super-lig', 'Trabzonspor', 'Trabzonspor', 'TS', 'Türkiye', 'Papara Park', 'Direct Wing Attack', '4-2-3-1', 'shield', 'stripes', '#7f1d1d', '#38bdf8', '#ffffff', '#7f1d1d', '#38bdf8', '#7f1d1d', '#f8fafc', '#7f1d1d', '#38bdf8', 74, 75, 75, 72, 'verified', TR_SRC],
  ['istanbul-basaksehir', 'super-lig', 'İstanbul Başakşehir', 'Başakşehir', 'IBFK', 'Türkiye', 'Başakşehir Fatih Terim Stadyumu', 'Patient Build-Up', '4-3-3', 'circle', 'solid', '#ea580c', '#1e3a8a', '#ffffff', '#ea580c', '#1e3a8a', '#ea580c', '#f8fafc', '#1e3a8a', '#ea580c', 70, 70, 70, 70, 'review_flagged', TR_SRC],
  ['samsunspor', 'super-lig', 'Samsunspor', 'Samsunspor', 'SAM', 'Türkiye', 'Samsun 19 Mayıs Stadyumu', 'Fast Counter-Press', '4-2-3-1', 'shield', 'stripes', '#dc2626', '#ffffff', '#111827', '#dc2626', '#ffffff', '#dc2626', '#111827', '#111827', '#dc2626', 69, 69, 69, 70, 'review_flagged', TR_SRC],
  ['goztepe', 'super-lig', 'Göztepe', 'Göztepe', 'GOZ', 'Türkiye', 'Gürsel Aksel Stadyumu', 'High-Intensity 3-5-2', '3-5-2', 'shield', 'halves', '#facc15', '#dc2626', '#111827', '#facc15', '#dc2626', '#dc2626', '#111827', '#111827', '#facc15', 69, 71, 67, 70, 'review_flagged', TR_SRC],
  ['eyupspor', 'super-lig', 'Eyüpspor', 'Eyüpspor', 'EYP', 'Türkiye', 'Recep Tayyip Erdoğan Stadyumu', 'Structured Mid-Block', '4-2-3-1', 'shield', 'halves', '#6d28d9', '#facc15', '#ffffff', '#6d28d9', '#facc15', '#6d28d9', '#f8fafc', '#6d28d9', '#f8fafc', 69, 70, 68, 69, 'review_flagged', TR_SRC],
  ['caykur-rizespor', 'super-lig', 'Çaykur Rizespor', 'Rizespor', 'RIZ', 'Türkiye', 'Çaykur Didi Stadyumu', 'Wing Transitions', '4-2-3-1', 'shield', 'stripes', '#15803d', '#1d4ed8', '#ffffff', '#15803d', '#1d4ed8', '#15803d', '#f8fafc', '#1d4ed8', '#f8fafc', 68, 68, 69, 69, 'review_flagged', TR_SRC],
  ['kasimpasa', 'super-lig', 'Kasımpaşa', 'Kasımpaşa', 'KAS', 'Türkiye', 'Recep Tayyip Erdoğan Stadyumu', 'Open Attacking Play', '4-1-4-1', 'shield', 'stripes', '#1e3a8a', '#ffffff', '#38bdf8', '#1e3a8a', '#ffffff', '#1e3a8a', '#f8fafc', '#1e3a8a', '#f8fafc', 68, 69, 68, 68, 'review_flagged', TR_SRC],
  ['alanyaspor', 'super-lig', 'Alanyaspor', 'Alanyaspor', 'ALA', 'Türkiye', 'GAİN Park Stadyumu', 'Possession & Pace', '4-2-3-1', 'shield', 'halves', '#ea580c', '#15803d', '#ffffff', '#ea580c', '#15803d', '#ea580c', '#f8fafc', '#15803d', '#ea580c', 68, 68, 67, 68, 'review_flagged', TR_SRC],
  ['gaziantep-fk', 'super-lig', 'Gaziantep FK', 'Gaziantep', 'GFK', 'Türkiye', 'Gaziantep Stadyumu', 'Compact Counter-Attack', '4-2-3-1', 'shield', 'stripes', '#dc2626', '#111827', '#ffffff', '#dc2626', '#111827', '#dc2626', '#f8fafc', '#111827', '#dc2626', 67, 66, 67, 67, 'review_flagged', TR_SRC],
  ['konyaspor', 'super-lig', 'Konyaspor', 'Konyaspor', 'KON', 'Türkiye', 'Konya Büyükşehir Belediye Stadyumu', 'Organized Back Four', '4-2-3-1', 'shield', 'stripes', '#15803d', '#ffffff', '#111827', '#15803d', '#ffffff', '#15803d', '#111827', '#111827', '#22c55e', 67, 67, 66, 68, 'review_flagged', TR_SRC],
  ['kocaelispor', 'super-lig', 'Kocaelispor', 'Kocaelispor', 'KOC', 'Türkiye', 'Kocaeli Stadyumu', 'Physical High Press', '4-2-3-1', 'shield', 'stripes', '#15803d', '#111827', '#ffffff', '#15803d', '#111827', '#15803d', '#f8fafc', '#111827', '#15803d', 66, 67, 66, 66, 'review_flagged', TR_SRC],
  ['genclerbirligi', 'super-lig', 'Gençlerbirliği', 'Gençlerbirliği', 'GEN', 'Türkiye', 'Eryaman Stadyumu', 'Balanced 4-3-3', '4-3-3', 'shield', 'stripes', '#dc2626', '#111827', '#ffffff', '#dc2626', '#111827', '#dc2626', '#f8fafc', '#111827', '#dc2626', 65, 66, 65, 65, 'review_flagged', TR_SRC],
  ['amedspor', 'super-lig', 'Amedspor', 'Amedspor', 'AME', 'Türkiye', 'Diyarbakır Stadyumu', 'High-Energy Counter', '4-2-3-1', 'circle', 'halves', '#15803d', '#dc2626', '#ffffff', '#15803d', '#dc2626', '#15803d', '#f8fafc', '#15803d', '#dc2626', 65, 66, 64, 64, 'review_flagged', TR_SRC],
  ['corum-fk', 'super-lig', 'Çorum FK', 'Çorum FK', 'COR', 'Türkiye', 'Çorum Şehir Stadyumu', 'Direct Mid-Block', '4-2-3-1', 'shield', 'stripes', '#dc2626', '#111827', '#ffffff', '#dc2626', '#111827', '#dc2626', '#f8fafc', '#111827', '#dc2626', 64, 64, 64, 63, 'review_flagged', TR_SRC],
  ['erzurumspor-fk', 'super-lig', 'Erzurumspor FK', 'Erzurumspor', 'ERZ', 'Türkiye', 'Kazım Karabekir Stadyumu', 'Resilient Low-Block', '4-4-2', 'shield', 'stripes', '#2563eb', '#ffffff', '#38bdf8', '#2563eb', '#ffffff', '#2563eb', '#0f172a', '#0f172a', '#38bdf8', 64, 63, 64, 64, 'review_flagged', TR_SRC],

  // ==================== 10. STOIXIMAN SUPER LEAGUE GREECE (14 CLUBS — 2026/27) ====================
  ['olympiacos', 'super-league-greece', 'Olympiacos', 'Olympiacos', 'OLY', 'Greece', 'Georgios Karaiskakis Stadium', 'Intense High Press', '4-2-3-1', 'circle', 'stripes', '#dc2626', '#ffffff', '#facc15', '#dc2626', '#ffffff', '#dc2626', '#0f172a', '#0f172a', '#dc2626', 76, 78, 75, 75, 'verified', GR_SRC],
  ['paok', 'super-league-greece', 'PAOK', 'PAOK', 'PAOK', 'Greece', 'Toumba Stadium', 'Aggressive Pressing', '4-2-3-1', 'shield', 'stripes', '#111827', '#ffffff', '#facc15', '#111827', '#111827', '#ffffff', '#f8fafc', '#111827', '#f8fafc', 75, 78, 73, 75, 'verified', GR_SRC],
  ['aek-athens', 'super-league-greece', 'AEK Athens', 'AEK Athens', 'AEK', 'Greece', 'OPAP Arena', 'Vertical Press & Width', '4-2-3-1', 'shield', 'stripes', '#facc15', '#111827', '#ffffff', '#facc15', '#111827', '#facc15', '#111827', '#111827', '#facc15', 75, 76, 75, 73, 'verified', GR_SRC],
  ['panathinaikos', 'super-league-greece', 'Panathinaikos', 'Panathinaikos', 'PAO', 'Greece', 'Olympic Stadium Athens', 'Possession & Control', '4-3-3', 'circle', 'solid', '#15803d', '#ffffff', '#22c55e', '#15803d', '#ffffff', '#15803d', '#f8fafc', '#15803d', '#f8fafc', 76, 77, 76, 74, 'verified', GR_SRC],
  ['aris-thessaloniki', 'super-league-greece', 'Aris', 'Aris', 'ARIS', 'Greece', 'Kleanthis Vikelidis Stadium', 'Counter-Attacking Pace', '4-2-3-1', 'shield', 'stripes', '#facc15', '#111827', '#ffffff', '#facc15', '#111827', '#facc15', '#111827', '#111827', '#facc15', 71, 72, 68, 71, 'verified', GR_SRC],
  ['atromitos', 'super-league-greece', 'Atromitos', 'Atromitos', 'ATR', 'Greece', 'Peristeri Stadium', 'Compact Mid-Block', '4-2-3-1', 'shield', 'solid', '#1d4ed8', '#ffffff', '#38bdf8', '#1d4ed8', '#1d4ed8', '#ffffff', '#f8fafc', '#1d4ed8', '#f8fafc', 67, 67, 68, 66, 'review_flagged', GR_SRC],
  ['asteras-tripolis', 'super-league-greece', 'Asteras Tripolis', 'Asteras', 'AST', 'Greece', 'Theodoros Kolokotronis Stadium', 'Disciplined Defense', '4-2-3-1', 'shield', 'stripes', '#facc15', '#1d4ed8', '#ffffff', '#facc15', '#1d4ed8', '#facc15', '#1d4ed8', '#1d4ed8', '#facc15', 66, 67, 64, 66, 'review_flagged', GR_SRC],
  ['ofi-crete', 'super-league-greece', 'OFI', 'OFI', 'OFI', 'Greece', 'Theodoros Vardinogiannis Stadium', 'Direct Home Intensity', '4-2-3-1', 'shield', 'solid', '#111827', '#ffffff', '#94a3b8', '#111827', '#111827', '#ffffff', '#f8fafc', '#111827', '#f8fafc', 66, 68, 66, 66, 'review_flagged', GR_SRC],
  ['panetolikos', 'super-league-greece', 'Panetolikos', 'Panetolikos', 'PAN', 'Greece', 'Panetolikos Stadium', 'Structured Back-Three', '3-5-2', 'shield', 'solid', '#facc15', '#1d4ed8', '#ffffff', '#facc15', '#1d4ed8', '#facc15', '#1e3a8a', '#1e3a8a', '#facc15', 65, 65, 65, 64, 'review_flagged', GR_SRC],
  ['levadiakos', 'super-league-greece', 'Levadiakos', 'Levadiakos', 'LEV', 'Greece', 'Levadia Municipal Stadium', 'Compact Counter', '4-2-3-1', 'shield', 'solid', '#15803d', '#1d4ed8', '#ffffff', '#15803d', '#1d4ed8', '#15803d', '#f8fafc', '#15803d', '#f8fafc', 64, 65, 62, 64, 'review_flagged', GR_SRC],
  ['volos-nps', 'super-league-greece', 'Volos', 'Volos', 'VOL', 'Greece', 'Panthessaliko Stadium', 'Direct 4-2-3-1', '4-2-3-1', 'shield', 'solid', '#dc2626', '#1d4ed8', '#ffffff', '#dc2626', '#1d4ed8', '#dc2626', '#f8fafc', '#1d4ed8', '#dc2626', 64, 64, 65, 64, 'review_flagged', GR_SRC],
  ['kifisia', 'super-league-greece', 'Kifisia', 'Kifisia', 'KIF', 'Greece', 'Michalis Kritikopoulos Stadium', 'Organized Transitions', '4-2-3-1', 'shield', 'solid', '#1e3a8a', '#ffffff', '#38bdf8', '#1e3a8a', '#1e3a8a', '#ffffff', '#f8fafc', '#1e3a8a', '#f8fafc', 63, 64, 63, 63, 'review_flagged', GR_SRC],
  ['iraklis-1908', 'super-league-greece', 'Iraklis 1908', 'Iraklis', 'IRA', 'Greece', 'Kaftanzoglio Stadium', 'Passionate Direct Play', '4-3-3', 'shield', 'stripes', '#2563eb', '#ffffff', '#38bdf8', '#2563eb', '#ffffff', '#2563eb', '#f8fafc', '#2563eb', '#f8fafc', 64, 63, 65, 63, 'review_flagged', GR_SRC],
  ['kalamata', 'super-league-greece', 'Kalamata', 'Kalamata', 'KAL', 'Greece', 'Kalamata Municipal Stadium', 'Resilient 4-4-2', '4-4-2', 'shield', 'solid', '#111827', '#ffffff', '#94a3b8', '#111827', '#111827', '#111827', '#f8fafc', '#111827', '#f8fafc', 63, 63, 63, 63, 'review_flagged', GR_SRC],

  // ==================== 11. MAJOR LEAGUE SOCCER — EASTERN CONFERENCE (15 CLUBS — 2026) ====================
  ['inter-miami', 'mls', 'Inter Miami CF', 'Inter Miami', 'MIA', 'United States', 'Miami Freedom Park', 'Possession & Star Playmaking', '4-3-3', 'circle', 'solid', '#f472b6', '#111827', '#ffffff', '#f472b6', '#111827', '#f472b6', '#111827', '#111827', '#f472b6', 76, 74, 84, 72, 'verified', MLS_SRC, 'Eastern', '2026 playoff core intact; select veteran 2027 option decisions pending postseason completion.'],
  ['fc-cincinnati', 'mls', 'FC Cincinnati', 'Cincinnati', 'CIN', 'United States', 'TQL Stadium', 'Dynamic 3-5-2 Press', '3-5-2', 'shield', 'sash', '#1d4ed8', '#ea580c', '#ffffff', '#1d4ed8', '#1d4ed8', '#ea580c', '#f8fafc', '#1d4ed8', '#ea580c', 72, 70, 73, 71, 'verified', MLS_SRC, 'Eastern', '2026 core led by Evander & Kévin Denkey; 2027 option decisions pending playoff finish.'],
  ['columbus-crew', 'mls', 'Columbus Crew', 'Columbus', 'CLB', 'United States', 'Lower.com Field', 'Fluid Positional Football', '3-4-3', 'shield', 'solid', '#facc15', '#111827', '#ffffff', '#facc15', '#111827', '#facc15', '#111827', '#111827', '#facc15', 71, 74, 69, 71, 'verified', MLS_SRC, 'Eastern', '2026 DP core under contract for 2027; remaining squad options pending final review.'],
  ['nycfc', 'mls', 'New York City FC', 'NYCFC', 'NYC', 'United States', 'Yankee Stadium', 'Technical Short Passing', '4-2-3-1', 'circle', 'solid', '#38bdf8', '#1e3a8a', '#ea580c', '#38bdf8', '#ffffff', '#38bdf8', '#0f172a', '#0f172a', '#ea580c', 68, 69, 67, 68, 'review_flagged', MLS_SRC, 'Eastern', '2026 active roster; 2027 club options tracked individually.'],
  ['ny-red-bulls', 'mls', 'New York Red Bulls', 'NY Red Bulls', 'RBNY', 'United States', 'Sports Illustrated Stadium', 'Relentless Gegenpress', '4-2-3-1', 'shield', 'solid', '#dc2626', '#ffffff', '#facc15', '#dc2626', '#dc2626', '#dc2626', '#f8fafc', '#dc2626', '#f8fafc', 68, 73, 65, 66, 'review_flagged', MLS_SRC, 'Eastern', '2026 active roster; 2027 contract options tracked per player.'],
  ['orlando-city', 'mls', 'Orlando City SC', 'Orlando City', 'ORL', 'United States', 'Inter&Co Stadium', 'Vertical Counter-Press', '4-2-3-1', 'shield', 'solid', '#6d28d9', '#facc15', '#ffffff', '#6d28d9', '#6d28d9', '#6d28d9', '#f8fafc', '#6d28d9', '#f8fafc', 69, 72, 67, 68, 'review_flagged', MLS_SRC, 'Eastern', '2026 roster verified; 2027 free agency & option statuses tracked separately.'],
  ['charlotte-fc', 'mls', 'Charlotte FC', 'Charlotte FC', 'CLT', 'United States', 'Bank of America Stadium', 'Disciplined Press', '4-3-3', 'circle', 'solid', '#0284c7', '#111827', '#ffffff', '#0284c7', '#ffffff', '#0284c7', '#111827', '#111827', '#38bdf8', 67, 70, 68, 66, 'review_flagged', MLS_SRC, 'Eastern', '2026 roster active; 2027 offseason decisions tracked per player.'],
  ['philadelphia-union', 'mls', 'Philadelphia Union', 'Philadelphia', 'PHI', 'United States', 'Subaru Park', 'Direct Diamond Press', '4-4-2', 'shield', 'sash', '#1e3a8a', '#facc15', '#38bdf8', '#1e3a8a', '#1e3a8a', '#facc15', '#facc15', '#1e3a8a', '#facc15', 68, 73, 66, 69, 'review_flagged', MLS_SRC, 'Eastern', '2026 roster active; 2027 contract decisions tracked per player.'],
  ['atlanta-united', 'mls', 'Atlanta United FC', 'Atlanta Utd', 'ATL', 'United States', 'Mercedes-Benz Stadium', 'Fast Transition Attack', '4-2-3-1', 'circle', 'stripes', '#991b1b', '#111827', '#facc15', '#991b1b', '#111827', '#991b1b', '#f8fafc', '#111827', '#facc15', 69, 74, 69, 67, 'review_flagged', MLS_SRC, 'Eastern', '2026 roster active; confirmed 2027 core & pending options marked separately.'],
  ['nashville-sc', 'mls', 'Nashville SC', 'Nashville SC', 'NSH', 'United States', 'GEODIS Park', 'Compact Counter-Attack', '4-2-3-1', 'shield', 'solid', '#facc15', '#1e3a8a', '#ffffff', '#facc15', '#facc15', '#1e3a8a', '#1e3a8a', '#1e3a8a', '#facc15', 68, 68, 69, 68, 'review_flagged', MLS_SRC, 'Eastern', '2026 roster active; 2027 option decisions tracked per player.'],
  ['chicago-fire', 'mls', 'Chicago Fire FC', 'Chicago Fire', 'CHI', 'United States', 'Soldier Field', 'Direct Wing Play', '4-2-3-1', 'shield', 'solid', '#dc2626', '#1e3a8a', '#ffffff', '#dc2626', '#dc2626', '#dc2626', '#f8fafc', '#1e3a8a', '#dc2626', 67, 71, 66, 66, 'review_flagged', MLS_SRC, 'Eastern', '2026 roster active; 2027 offseason decisions tracked per player.'],
  ['new-england-revolution', 'mls', 'New England Revolution', 'New England', 'NE', 'United States', 'Gillette Stadium', 'Creative Midfield Play', '4-2-3-1', 'circle', 'sash', '#1e3a8a', '#dc2626', '#ffffff', '#1e3a8a', '#1e3a8a', '#dc2626', '#f8fafc', '#1e3a8a', '#dc2626', 68, 69, 70, 65, 'review_flagged', MLS_SRC, 'Eastern', '2026 roster active; 2027 option statuses tracked per player.'],
  ['dc-united', 'mls', 'D.C. United', 'D.C. United', 'DCU', 'United States', 'Audi Field', 'Physical Direct Attack', '4-2-3-1', 'shield', 'solid', '#111827', '#dc2626', '#ffffff', '#111827', '#111827', '#dc2626', '#f8fafc', '#111827', '#dc2626', 66, 68, 66, 64, 'review_flagged', MLS_SRC, 'Eastern', '2026 roster active; 2027 contract options tracked per player.'],
  ['toronto-fc', 'mls', 'Toronto FC', 'Toronto FC', 'TOR', 'Canada', 'BMO Field', 'Attacking Width', '3-4-3', 'shield', 'solid', '#dc2626', '#1e293b', '#94a3b8', '#dc2626', '#1e293b', '#dc2626', '#f8fafc', '#1e293b', '#dc2626', 67, 69, 67, 64, 'review_flagged', MLS_SRC, 'Eastern', '2026 roster active; 2027 option statuses tracked per player.'],
  ['cf-montreal', 'mls', 'CF Montréal', 'CF Montréal', 'MTL', 'Canada', 'Stade Saputo', 'Youthful Back-Three', '3-4-3', 'circle', 'stripes', '#1d4ed8', '#111827', '#94a3b8', '#1d4ed8', '#111827', '#1d4ed8', '#f8fafc', '#111827', '#1d4ed8', 64, 64, 62, 65, 'review_flagged', MLS_SRC, 'Eastern', '2026 roster active; 2027 contract decisions tracked per player.'],

  // ==================== 11. MAJOR LEAGUE SOCCER — WESTERN CONFERENCE (15 CLUBS — 2026) ====================
  ['lafc', 'mls', 'Los Angeles FC', 'LAFC', 'LAFC', 'United States', 'BMO Stadium', 'Explosive Wing Transitions', '4-3-3', 'shield', 'solid', '#111827', '#d4af37', '#ffffff', '#111827', '#111827', '#d4af37', '#f8fafc', '#111827', '#d4af37', 72, 74, 70, 71, 'verified', MLS_SRC, 'Western', '2026 star core (Son Heung-Min, Bouanga, Lloris); 2027 decisions tracked per player.'],
  ['la-galaxy', 'mls', 'LA Galaxy', 'LA Galaxy', 'LAG', 'United States', 'Dignity Health Sports Park', 'Possession & Creativity', '4-3-3', 'shield', 'sash', '#f8fafc', '#1e3a8a', '#facc15', '#f8fafc', '#f8fafc', '#1e3a8a', '#1e3a8a', '#1e3a8a', '#facc15', 72, 76, 73, 68, 'verified', MLS_SRC, 'Western', 'Nov 2026 decisions confirmed: 20 players under contract for 2027; Yoshida departing, Lozano loan ended to San Diego FC.'],
  ['seattle-sounders', 'mls', 'Seattle Sounders FC', 'Seattle', 'SEA', 'United States', 'Lumen Field', 'Structured Control', '4-2-3-1', 'shield', 'solid', '#16a34a', '#1e3a8a', '#4ade80', '#16a34a', '#1e3a8a', '#16a34a', '#1e3a8a', '#1e3a8a', '#4ade80', 71, 70, 73, 70, 'verified', MLS_SRC, 'Western', '2026 roster active; 2027 contract & option updates marked per player.'],
  ['san-diego-fc', 'mls', 'San Diego FC', 'San Diego FC', 'SDFC', 'United States', 'Snapdragon Stadium', 'Modern Progressive Press', '4-3-3', 'shield', 'solid', '#0f172a', '#0ea5e9', '#f97316', '#0f172a', '#0f172a', '#0ea5e9', '#f8fafc', '#0f172a', '#0ea5e9', 68, 66, 73, 67, 'verified', MLS_SRC, 'Western', 'Nov 2026 decisions confirmed: 22 under contract for 2027 (Tverskov, Dreyer, McVey, Ingvartsen); Bakambu/Pellegrino/Vines options declined; Boateng retired.'],
  ['minnesota-united', 'mls', 'Minnesota United FC', 'Minnesota Utd', 'MIN', 'United States', 'Allianz Field', 'Vertical Counter-Attack', '3-4-3', 'shield', 'sash', '#334155', '#38bdf8', '#ffffff', '#334155', '#334155', '#38bdf8', '#f8fafc', '#334155', '#38bdf8', 67, 68, 68, 66, 'review_flagged', MLS_SRC, 'Western', '2026 roster active; 2027 option decisions tracked per player.'],
  ['vancouver-whitecaps', 'mls', 'Vancouver Whitecaps FC', 'Vancouver', 'VAN', 'Canada', 'BC Place', 'Energetic Wing Play', '3-4-3', 'diamond', 'hoops', '#f8fafc', '#1e3a8a', '#38bdf8', '#f8fafc', '#1e3a8a', '#f8fafc', '#1e3a8a', '#1e3a8a', '#38bdf8', 69, 73, 69, 68, 'review_flagged', MLS_SRC, 'Western', '2026 roster active; 2027 option statuses tracked per player.'],
  ['real-salt-lake', 'mls', 'Real Salt Lake', 'Real Salt Lake', 'RSL', 'United States', 'America First Field', 'High-Altitude Press', '4-2-3-1', 'shield', 'solid', '#991b1b', '#1e3a8a', '#facc15', '#991b1b', '#1e3a8a', '#991b1b', '#facc15', '#1e3a8a', '#facc15', 68, 68, 70, 67, 'review_flagged', MLS_SRC, 'Western', '2026 roster active; 2027 option decisions tracked per player.'],
  ['houston-dynamo', 'mls', 'Houston Dynamo FC', 'Houston', 'HOU', 'United States', 'Shell Energy Stadium', 'Technical Possession', '4-3-3', 'diamond', 'solid', '#f97316', '#111827', '#ffffff', '#f97316', '#111827', '#f97316', '#111827', '#111827', '#f97316', 67, 68, 69, 66, 'review_flagged', MLS_SRC, 'Western', '2026 roster active; 2027 option decisions tracked per player.'],
  ['colorado-rapids', 'mls', 'Colorado Rapids', 'Colorado', 'COL', 'United States', "Dick's Sporting Goods Park", 'Direct Transition Press', '4-2-3-1', 'shield', 'solid', '#881337', '#38bdf8', '#ffffff', '#881337', '#38bdf8', '#881337', '#f8fafc', '#881337', '#38bdf8', 66, 68, 65, 66, 'review_flagged', MLS_SRC, 'Western', '2026 roster active (incl. Ibrahim Sadiq); 2027 option statuses tracked per player.'],
  ['portland-timbers', 'mls', 'Portland Timbers', 'Portland', 'POR', 'United States', 'Providence Park', 'Attacking Counter-Play', '4-2-3-1', 'circle', 'chevron', '#14532d', '#facc15', '#ffffff', '#14532d', '#14532d', '#facc15', '#f8fafc', '#14532d', '#facc15', 68, 70, 69, 68, 'review_flagged', MLS_SRC, 'Western', '2026 roster active; 2027 option statuses tracked per player.'],
  ['austin-fc', 'mls', 'Austin FC', 'Austin FC', 'ATX', 'United States', 'Q2 Stadium', 'Structured Wing Build-Up', '4-2-3-1', 'shield', 'stripes', '#16a34a', '#111827', '#ffffff', '#16a34a', '#111827', '#111827', '#f8fafc', '#111827', '#16a34a', 69, 72, 66, 68, 'review_flagged', MLS_SRC, 'Western', '2026 roster active; 2027 option statuses tracked per player.'],
  ['fc-dallas', 'mls', 'FC Dallas', 'FC Dallas', 'DAL', 'United States', 'Toyota Stadium', 'Academy Speed & Width', '3-4-3', 'shield', 'hoops', '#dc2626', '#1e3a8a', '#ffffff', '#dc2626', '#1e3a8a', '#dc2626', '#f8fafc', '#1e3a8a', '#dc2626', 68, 72, 66, 68, 'review_flagged', MLS_SRC, 'Western', '2026 roster active; 2027 option decisions tracked per player.'],
  ['st-louis-city', 'mls', 'St. Louis CITY SC', 'St. Louis CITY', 'STL', 'United States', 'Energizer Park', 'High-Energy Gegenpress', '4-2-3-1', 'shield', 'solid', '#e11d48', '#1e3a8a', '#facc15', '#e11d48', '#1e3a8a', '#e11d48', '#f8fafc', '#1e3a8a', '#e11d48', 68, 66, 69, 67, 'review_flagged', MLS_SRC, 'Western', '2026 roster active; 2027 option statuses tracked per player.'],
  ['san-jose-earthquakes', 'mls', 'San Jose Earthquakes', 'San Jose', 'SJ', 'United States', 'PayPal Park', 'Direct Wing Attack', '4-2-3-1', 'shield', 'solid', '#1d4ed8', '#111827', '#ffffff', '#1d4ed8', '#111827', '#1d4ed8', '#f8fafc', '#111827', '#1d4ed8', 66, 67, 65, 66, 'review_flagged', MLS_SRC, 'Western', '2026 roster active; 2027 option decisions tracked per player.'],
  ['sporting-kc', 'mls', 'Sporting Kansas City', 'Sporting KC', 'SKC', 'United States', "Children's Mercy Park", 'Possession 4-3-3', '4-3-3', 'shield', 'stripes', '#38bdf8', '#1e3a8a', '#ffffff', '#38bdf8', '#1e3a8a', '#38bdf8', '#1e3a8a', '#1e3a8a', '#38bdf8', 66, 66, 67, 65, 'review_flagged', MLS_SRC, 'Western', '2026 roster active; 2027 offseason decisions tracked per player.'],

  // ==================== 12. SAUDI PRO LEAGUE (18 CLUBS — 2026/27) ====================
  ['al-hilal', 'saudi-pro-league', 'Al-Hilal', 'Al-Hilal', 'HIL', 'Saudi Arabia', 'Kingdom Arena', 'Dominant High-Tempo Possession', '4-2-3-1', 'shield', 'solid', '#1d4ed8', '#ffffff', '#38bdf8', '#1d4ed8', '#1d4ed8', '#1d4ed8', '#f8fafc', '#1d4ed8', '#f8fafc', 81, 81, 83, 79, 'verified', KSA_SRC],
  ['al-nassr', 'saudi-pro-league', 'Al-Nassr', 'Al-Nassr', 'NAS', 'Saudi Arabia', 'Al-Awwal Park', 'Front-Foot Attacking Press', '4-2-3-1', 'circle', 'solid', '#facc15', '#1d4ed8', '#ffffff', '#facc15', '#1d4ed8', '#facc15', '#1e3a8a', '#1e3a8a', '#facc15', 77, 80, 73, 76, 'verified', KSA_SRC],
  ['al-ittihad', 'saudi-pro-league', 'Al-Ittihad', 'Al-Ittihad', 'ITT', 'Saudi Arabia', 'King Abdullah Sports City', 'Fast Transition & Width', '4-2-3-1', 'shield', 'stripes', '#facc15', '#111827', '#ffffff', '#facc15', '#111827', '#111827', '#111827', '#111827', '#facc15', 77, 81, 77, 75, 'verified', KSA_SRC],
  ['al-ahli-saudi', 'saudi-pro-league', 'Al-Ahli', 'Al-Ahli', 'AHL', 'Saudi Arabia', 'King Abdullah Sports City', 'Creative Wing Play', '4-2-3-1', 'shield', 'solid', '#15803d', '#ffffff', '#facc15', '#15803d', '#ffffff', '#15803d', '#f8fafc', '#15803d', '#f8fafc', 77, 81, 76, 76, 'verified', KSA_SRC],
  ['al-qadsiah', 'saudi-pro-league', 'Al-Qadsiah', 'Al-Qadsiah', 'QAD', 'Saudi Arabia', 'Prince Mohamed bin Fahd Stadium', 'High-Tempo Progressive Press', '3-5-2', 'shield', 'solid', '#dc2626', '#facc15', '#ffffff', '#dc2626', '#dc2626', '#facc15', '#f8fafc', '#dc2626', '#facc15', 74, 79, 72, 75, 'verified', KSA_SRC],
  ['neom-sc', 'saudi-pro-league', 'NEOM SC', 'NEOM SC', 'NEO', 'Saudi Arabia', 'King Khalid Sport City Stadium', 'Modern Structured Press', '4-3-3', 'diamond', 'solid', '#0f172a', '#06b6d4', '#facc15', '#0f172a', '#0f172a', '#06b6d4', '#f8fafc', '#0f172a', '#06b6d4', 70, 73, 71, 67, 'review_flagged', KSA_SRC],
  ['al-ettifaq', 'saudi-pro-league', 'Al-Ettifaq', 'Al-Ettifaq', 'ETT', 'Saudi Arabia', 'EGO Stadium', 'Organized 4-3-3', '4-3-3', 'shield', 'solid', '#15803d', '#dc2626', '#ffffff', '#15803d', '#15803d', '#dc2626', '#f8fafc', '#15803d', '#f8fafc', 70, 71, 74, 67, 'review_flagged', KSA_SRC],
  ['al-shabab-saudi', 'saudi-pro-league', 'Al-Shabab', 'Al-Shabab', 'SHB', 'Saudi Arabia', 'Al-Shabab Club Stadium', 'Technical Counter-Attack', '4-2-3-1', 'shield', 'solid', '#f8fafc', '#111827', '#f97316', '#f8fafc', '#111827', '#f8fafc', '#111827', '#111827', '#f97316', 70, 76, 69, 67, 'review_flagged', KSA_SRC],
  ['al-diriyah', 'saudi-pro-league', 'Al-Diriyah', 'Al-Diriyah', 'DIR', 'Saudi Arabia', 'Prince Faisal bin Fahd Stadium', 'Ambitious Wing Play', '4-2-3-1', 'shield', 'solid', '#92400e', '#facc15', '#ffffff', '#92400e', '#111827', '#92400e', '#f8fafc', '#92400e', '#facc15', 65, 68, 64, 64, 'review_flagged', KSA_SRC],
  ['al-khaleej', 'saudi-pro-league', 'Al-Khaleej', 'Al-Khaleej', 'KHL', 'Saudi Arabia', 'Prince Mohamed bin Fahd Stadium', 'Compact Mid-Block', '4-2-3-1', 'shield', 'halves', '#15803d', '#facc15', '#ffffff', '#15803d', '#facc15', '#15803d', '#f8fafc', '#15803d', '#facc15', 65, 67, 65, 65, 'review_flagged', KSA_SRC],
  ['al-kholood', 'saudi-pro-league', 'Al-Kholood', 'Al-Kholood', 'KHO', 'Saudi Arabia', 'Al-Hazem Club Stadium', 'Direct Counter-Play', '4-2-3-1', 'shield', 'stripes', '#dc2626', '#15803d', '#ffffff', '#dc2626', '#15803d', '#dc2626', '#f8fafc', '#dc2626', '#f8fafc', 66, 65, 67, 65, 'review_flagged', KSA_SRC],
  ['al-riyadh', 'saudi-pro-league', 'Al-Riyadh', 'Al-Riyadh', 'RIY', 'Saudi Arabia', 'Prince Faisal bin Fahd Stadium', 'Disciplined 4-4-2', '4-4-2', 'shield', 'stripes', '#dc2626', '#111827', '#ffffff', '#dc2626', '#111827', '#dc2626', '#f8fafc', '#111827', '#dc2626', 64, 63, 64, 64, 'review_flagged', KSA_SRC],
  ['al-fayha', 'saudi-pro-league', 'Al-Fayha', 'Al-Fayha', 'FAY', 'Saudi Arabia', "Al Majma'ah Sports City", 'Resilient Defensive Block', '4-2-3-1', 'shield', 'solid', '#f97316', '#1d4ed8', '#ffffff', '#f97316', '#1d4ed8', '#f97316', '#1d4ed8', '#1d4ed8', '#f97316', 64, 67, 65, 63, 'review_flagged', KSA_SRC],
  ['al-hazem', 'saudi-pro-league', 'Al-Hazem', 'Al-Hazem', 'HAZ', 'Saudi Arabia', 'Al-Hazem Club Stadium', 'Direct Wing Counters', '4-2-3-1', 'shield', 'stripes', '#dc2626', '#facc15', '#1d4ed8', '#dc2626', '#1d4ed8', '#facc15', '#f8fafc', '#1d4ed8', '#dc2626', 62, 62, 62, 63, 'review_flagged', KSA_SRC],
  ['al-faisaly-saudi', 'saudi-pro-league', 'Al-Faisaly', 'Al-Faisaly', 'FAI', 'Saudi Arabia', "Al Majma'ah Sports City", 'Compact Counter-Attack', '4-4-2', 'shield', 'solid', '#7f1d1d', '#ffffff', '#facc15', '#7f1d1d', '#ffffff', '#7f1d1d', '#f8fafc', '#7f1d1d', '#f8fafc', 62, 63, 61, 62, 'review_flagged', KSA_SRC],
  ['al-fateh', 'saudi-pro-league', 'Al-Fateh', 'Al-Fateh', 'FAT', 'Saudi Arabia', 'Al-Fateh Club Stadium', 'Technical Passing', '4-2-3-1', 'shield', 'solid', '#1d4ed8', '#15803d', '#ffffff', '#1d4ed8', '#ffffff', '#15803d', '#f8fafc', '#1d4ed8', '#f8fafc', 66, 68, 65, 64, 'review_flagged', KSA_SRC],
  ['al-taawoun', 'saudi-pro-league', 'Al-Taawoun', 'Al-Taawoun', 'TAA', 'Saudi Arabia', 'King Abdullah Sport City Stadium', 'Structured Counter-Press', '4-3-3', 'shield', 'solid', '#facc15', '#1e3a8a', '#ffffff', '#facc15', '#1e3a8a', '#facc15', '#1e3a8a', '#1e3a8a', '#facc15', 67, 69, 67, 65, 'review_flagged', KSA_SRC],
  ['abha', 'saudi-pro-league', 'Abha', 'Abha', 'ABH', 'Saudi Arabia', 'Prince Sultan bin Abdul Aziz Stadium', 'High-Altitude Low-Block', '4-4-2', 'shield', 'stripes', '#dc2626', '#1d4ed8', '#ffffff', '#dc2626', '#1d4ed8', '#dc2626', '#f8fafc', '#1d4ed8', '#dc2626', 62, 62, 62, 61, 'review_flagged', KSA_SRC],
];

export const EXPANDED_CLUBS: readonly ClubMeta[] = EXPANDED_CLUB_TUPLES.map(buildExpandedClub);
