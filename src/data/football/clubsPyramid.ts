import { DATA_VERIFIED_DATE, LEAGUES_BY_ID } from './leagues';
import type {
  BadgePattern,
  ClubKitPalette,
  ClubMeta,
  FormationId,
  LeagueId,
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
 * Compact verified lower-division club seed tuple:
 * [id, name, shortName, code, stadium, primary, secondary, ovr, opts?]
 */
interface PyramidClubOpts {
  pattern?: BadgePattern;
  formation?: FormationId;
  style?: string;
  isReserveTeam?: boolean;
  parentClubId?: string;
  hasTopFlightLicense?: boolean;
  regionalGroup?: string;
}

type PyramidSeedTuple = readonly [
  string, // id
  string, // name
  string, // shortName
  string, // code
  string, // stadium
  string, // primary hex
  string, // secondary hex
  number, // overall rating
  PyramidClubOpts?,
];

const FORMATIONS: readonly FormationId[] = [
  '4-2-3-1',
  '4-3-3',
  '4-4-2',
  '3-5-2',
  '4-1-4-1',
  '3-4-3',
];

const STYLES = [
  'Direct Counter',
  'Compact Press',
  'Wing Play',
  'Possession Build',
  'High Tempo',
  'Balanced Mid-Block',
];

const SHAPES: readonly ClubMeta['badge']['shape'][] = ['shield', 'crest', 'circle', 'diamond'];
const PATTERNS: readonly BadgePattern[] = ['solid', 'stripes', 'halves', 'hoops', 'sash', 'chevron'];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function buildDivisionClubs(
  leagueId: LeagueId,
  country: string,
  tier: number,
  source: string,
  seeds: readonly PyramidSeedTuple[],
  defaultRegionalGroup?: string
): ClubMeta[] {
  return seeds.map((seed, idx) => {
    const [id, name, shortName, code, stadium, primary, secondary, ovr, opts] = seed;
    const h = hashSeed(id);
    const formation = opts?.formation ?? FORMATIONS[h % FORMATIONS.length];
    const style = opts?.style ?? STYLES[(h >> 3) % STYLES.length];
    const shape = SHAPES[(h >> 5) % SHAPES.length];
    const pattern = opts?.pattern ?? PATTERNS[(h >> 7) % PATTERNS.length];
    const accent = secondary === '#ffffff' || secondary === '#f8fafc' ? '#f59e0b' : secondary;
    const awayJersey =
      primary === '#ffffff' || primary === '#f8fafc' ? '#0f172a' : '#f8fafc';
    const awayShorts =
      primary === '#ffffff' || primary === '#f8fafc' ? '#1e293b' : primary;
    const atk = Math.max(52, Math.min(82, ovr + ((h % 3) - 1)));
    const mid = Math.max(52, Math.min(82, ovr + (((h >> 2) % 3) - 1)));
    const def = Math.max(52, Math.min(82, ovr + (((h >> 4) % 3) - 1)));
    const isReserve = Boolean(opts?.isReserveTeam);

    return {
      id,
      leagueId,
      baseLeagueId: leagueId,
      tier,
      name,
      shortName,
      code,
      country,
      regionalGroup: opts?.regionalGroup ?? defaultRegionalGroup,
      isReserveTeam: isReserve || undefined,
      parentClubId: opts?.parentClubId,
      hasTopFlightLicense: opts?.hasTopFlightLicense ?? !isReserve,
      stadium,
      tacticalStyle: style,
      defaultFormation: formation,
      badge: {
        shape,
        pattern,
        primary,
        secondary,
        accent,
        monogram: code,
      },
      homeKit: makeKit('Home Kit', primary, secondary, primary, accent),
      awayKit: makeKit('Away Kit', awayJersey, awayShorts, awayJersey, primary),
      ratings: {
        overall: ovr,
        attack: atk,
        midfield: mid,
        defence: def,
      },
      squadVerification: {
        status: 'verified',
        verifiedDate: DATA_VERIFIED_DATE,
        source: `${source} (#${idx + 1})`,
        note: isReserve
          ? `Reserve / B side linked to ${opts?.parentClubId ?? 'parent club'} (ineligible for top-flight or same-division promotion)`
          : `${LEAGUES_BY_ID[leagueId]?.name ?? leagueId} 2026/27 pyramid member`,
      },
    };
  });
}

// ============================================================================
// ENGLAND — EFL CHAMPIONSHIP (24), LEAGUE ONE (24), LEAGUE TWO (24)
// ============================================================================

const EFL_CHAMPIONSHIP_SEEDS: readonly PyramidSeedTuple[] = [
  ['west-ham-united', 'West Ham United', 'West Ham', 'WHU', 'London Stadium', '#7a263a', '#1bb1e7', 76],
  ['wolverhampton-wanderers', 'Wolverhampton Wanderers', 'Wolves', 'WOL', 'Molineux Stadium', '#fdb913', '#231f20', 75],
  ['burnley', 'Burnley', 'Burnley', 'BUR', 'Turf Moor', '#6c1d45', '#99d6ea', 75],
  ['southampton', 'Southampton', 'Southampton', 'SOU', "St Mary's Stadium", '#d71920', '#ffffff', 74, { pattern: 'stripes' }],
  ['sheffield-united', 'Sheffield United', 'Sheff Utd', 'SHU', 'Bramall Lane', '#ee2737', '#ffffff', 74, { pattern: 'stripes' }],
  ['middlesbrough', 'Middlesbrough', 'Middlesbrough', 'MID', 'Riverside Stadium', '#e11b22', '#ffffff', 73],
  ['west-bromwich-albion', 'West Bromwich Albion', 'West Brom', 'WBA', 'The Hawthorns', '#122f67', '#ffffff', 73, { pattern: 'stripes' }],
  ['norwich-city', 'Norwich City', 'Norwich', 'NOR', 'Carrow Road', '#fff200', '#00a650', 73],
  ['watford', 'Watford', 'Watford', 'WAT', 'Vicarage Road', '#fbee23', '#111827', 72],
  ['bristol-city', 'Bristol City', 'Bristol City', 'BRC', 'Ashton Gate', '#e21a23', '#ffffff', 72],
  ['blackburn-rovers', 'Blackburn Rovers', 'Blackburn', 'BLB', 'Ewood Park', '#009ee0', '#ffffff', 72, { pattern: 'halves' }],
  ['birmingham-city', 'Birmingham City', 'Birmingham', 'BIR', "St Andrew's", '#0000ff', '#ffffff', 72],
  ['millwall', 'Millwall', 'Millwall', 'MIL', 'The Den', '#00194a', '#ffffff', 71],
  ['swansea-city', 'Swansea City', 'Swansea', 'SWA', 'Swansea.com Stadium', '#ffffff', '#111827', 71],
  ['stoke-city', 'Stoke City', 'Stoke City', 'STK', 'bet365 Stadium', '#e03a3e', '#ffffff', 71, { pattern: 'stripes' }],
  ['qpr', 'Queens Park Rangers', 'QPR', 'QPR', 'Loftus Road', '#1d5ba4', '#ffffff', 71, { pattern: 'hoops' }],
  ['preston-north-end', 'Preston North End', 'Preston', 'PNE', 'Deepdale', '#ffffff', '#1e3a8a', 71],
  ['derby-county', 'Derby County', 'Derby County', 'DER', 'Pride Park Stadium', '#ffffff', '#111827', 71],
  ['cardiff-city', 'Cardiff City', 'Cardiff City', 'CAR', 'Cardiff City Stadium', '#0070b5', '#ffffff', 70],
  ['portsmouth', 'Portsmouth', 'Portsmouth', 'POR', 'Fratton Park', '#001489', '#ffffff', 70],
  ['wrexham', 'Wrexham', 'Wrexham', 'WRX', 'STōK Cae Ras', '#e41e26', '#ffffff', 70],
  ['charlton-athletic', 'Charlton Athletic', 'Charlton', 'CHA', 'The Valley', '#d4021d', '#ffffff', 69],
  ['bolton-wanderers', 'Bolton Wanderers', 'Bolton', 'BOL', 'Toughsheet Community Stadium', '#ffffff', '#1e3a8a', 69],
  ['lincoln-city', 'Lincoln City', 'Lincoln City', 'LIN', 'LNER Stadium', '#d4171f', '#ffffff', 68, { pattern: 'stripes' }],
];

const EFL_LEAGUE_ONE_SEEDS: readonly PyramidSeedTuple[] = [
  ['leicester-city', 'Leicester City', 'Leicester', 'LEI', 'King Power Stadium', '#003090', '#fdbe11', 72],
  ['luton-town', 'Luton Town', 'Luton Town', 'LUT', 'Kenilworth Road', '#f78f1e', '#002d62', 70],
  ['sheffield-wednesday', 'Sheffield Wednesday', 'Sheff Wed', 'SHW', 'Hillsborough Stadium', '#0066b3', '#ffffff', 69, { pattern: 'stripes' }],
  ['plymouth-argyle', 'Plymouth Argyle', 'Plymouth', 'PLY', 'Home Park', '#005943', '#ffffff', 69],
  ['oxford-united', 'Oxford United', 'Oxford Utd', 'OXF', 'Kassam Stadium', '#f7e400', '#002b5c', 68],
  ['huddersfield-town', 'Huddersfield Town', 'Huddersfield', 'HUD', "John Smith's Stadium", '#0e63ad', '#ffffff', 68, { pattern: 'stripes' }],
  ['barnsley', 'Barnsley', 'Barnsley', 'BAR', 'Oakwell', '#e31b23', '#ffffff', 67],
  ['stockport-county', 'Stockport County', 'Stockport', 'STO', 'Edgeley Park', '#0057b8', '#ffffff', 67],
  ['wycombe-wanderers', 'Wycombe Wanderers', 'Wycombe', 'WYC', 'Adams Park', '#1d3c6a', '#6cb4ee', 67, { pattern: 'halves' }],
  ['reading', 'Reading', 'Reading', 'REA', 'Select Car Leasing Stadium', '#004494', '#ffffff', 67, { pattern: 'hoops' }],
  ['blackpool', 'Blackpool', 'Blackpool', 'BLP', 'Bloomfield Road', '#f68712', '#ffffff', 66],
  ['peterborough-united', 'Peterborough United', 'Peterborough', 'PET', 'Weston Homes Stadium', '#005ca9', '#ffffff', 66],
  ['wigan-athletic', 'Wigan Athletic', 'Wigan', 'WIG', 'Brick Community Stadium', '#1d5ba4', '#ffffff', 66, { pattern: 'stripes' }],
  ['leyton-orient', 'Leyton Orient', 'Leyton Orient', 'LEY', 'Gaughan Group Stadium', '#e30613', '#ffffff', 65],
  ['mansfield-town', 'Mansfield Town', 'Mansfield', 'MAN', 'One Call Stadium', '#f7c600', '#0038a8', 65],
  ['bradford-city', 'Bradford City', 'Bradford', 'BRA', 'Valley Parade', '#7d1e32', '#f5a800', 65, { pattern: 'stripes' }],
  ['doncaster-rovers', 'Doncaster Rovers', 'Doncaster', 'DON', 'Eco-Power Stadium', '#e30613', '#ffffff', 65, { pattern: 'hoops' }],
  ['stevenage', 'Stevenage', 'Stevenage', 'STE', 'Lamex Stadium', '#d71920', '#ffffff', 64, { pattern: 'stripes' }],
  ['burton-albion', 'Burton Albion', 'Burton', 'BRT', 'Pirelli Stadium', '#ffd100', '#111827', 64],
  ['afc-wimbledon', 'AFC Wimbledon', 'Wimbledon', 'WIM', 'Plough Lane', '#002395', '#ffdd00', 64],
  ['mk-dons', 'Milton Keynes Dons', 'MK Dons', 'MKD', 'Stadium MK', '#ffffff', '#111827', 64],
  ['notts-county', 'Notts County', 'Notts County', 'NOT', 'Meadow Lane', '#111827', '#ffffff', 64, { pattern: 'stripes' }],
  ['cambridge-united', 'Cambridge United', 'Cambridge', 'CAM', 'Abbey Stadium', '#f5b800', '#111827', 63],
  ['bromley', 'Bromley', 'Bromley', 'BRO', 'Hayes Lane', '#ffffff', '#111827', 63],
];

const EFL_LEAGUE_TWO_SEEDS: readonly PyramidSeedTuple[] = [
  ['rotherham-united', 'Rotherham United', 'Rotherham', 'ROT', 'New York Stadium', '#d71920', '#ffffff', 64],
  ['exeter-city', 'Exeter City', 'Exeter City', 'EXE', 'St James Park', '#d71920', '#ffffff', 63, { pattern: 'stripes' }],
  ['northampton-town', 'Northampton Town', 'Northampton', 'NTH', 'Sixfields Stadium', '#7c2233', '#ffffff', 63],
  ['port-vale', 'Port Vale', 'Port Vale', 'PVA', 'Vale Park', '#ffffff', '#111827', 63],
  ['bristol-rovers', 'Bristol Rovers', 'Bristol Rov', 'BRR', 'Memorial Stadium', '#0055a5', '#ffffff', 63, { pattern: 'halves' }],
  ['shrewsbury-town', 'Shrewsbury Town', 'Shrewsbury', 'SHR', 'Croud Meadow', '#004494', '#ffce00', 62],
  ['chesterfield', 'Chesterfield', 'Chesterfield', 'CHS', 'SMH Group Stadium', '#0057b8', '#ffffff', 62],
  ['walsall', 'Walsall', 'Walsall', 'WAL', 'Bescot Stadium', '#e30613', '#ffffff', 62],
  ['crewe-alexandra', 'Crewe Alexandra', 'Crewe', 'CRE', 'Mornflake Stadium', '#e30613', '#ffffff', 61],
  ['gillingham', 'Gillingham', 'Gillingham', 'GIL', 'Priestfield Stadium', '#0055a5', '#ffffff', 61],
  ['swindon-town', 'Swindon Town', 'Swindon', 'SWI', 'County Ground', '#d71920', '#ffffff', 61],
  ['salford-city', 'Salford City', 'Salford City', 'SAL', 'Peninsula Stadium', '#d71920', '#ffffff', 61],
  ['grimsby-town', 'Grimsby Town', 'Grimsby', 'GRI', 'Blundell Park', '#111827', '#ffffff', 60, { pattern: 'stripes' }],
  ['fleetwood-town', 'Fleetwood Town', 'Fleetwood', 'FLE', 'Highbury Stadium', '#d71920', '#ffffff', 60],
  ['colchester-united', 'Colchester United', 'Colchester', 'COL', 'JobServe Community Stadium', '#0055a5', '#ffffff', 60, { pattern: 'stripes' }],
  ['crawley-town', 'Crawley Town', 'Crawley', 'CRA', 'Broadfield Stadium', '#d71920', '#ffffff', 60],
  ['cheltenham-town', 'Cheltenham Town', 'Cheltenham', 'CHL', 'Whaddon Road', '#d71920', '#ffffff', 60, { pattern: 'stripes' }],
  ['tranmere-rovers', 'Tranmere Rovers', 'Tranmere', 'TRA', 'Prenton Park', '#ffffff', '#0055a5', 60],
  ['oldham-athletic', 'Oldham Athletic', 'Oldham', 'OLD', 'Boundary Park', '#0055a5', '#ffffff', 60],
  ['york-city', 'York City', 'York City', 'YOR', 'LNER Community Stadium', '#d71920', '#1e3a8a', 60],
  ['rochdale', 'Rochdale', 'Rochdale', 'ROC', 'Spotland Stadium', '#004494', '#111827', 59],
  ['barnet', 'Barnet', 'Barnet', 'BNT', 'The Hive Stadium', '#f59e0b', '#111827', 59],
  ['newport-county', 'Newport County', 'Newport', 'NEW', 'Rodney Parade', '#f5b800', '#111827', 59],
  ['accrington-stanley', 'Accrington Stanley', 'Accrington', 'ACC', 'Wham Stadium', '#d71920', '#ffffff', 59],
];

// ============================================================================
// SPAIN — SEGUNDA DIVISIÓN (22), PRIMERA FEDERACIÓN G1 (20) & G2 (20)
// ============================================================================

const SEGUNDA_DIVISION_SEEDS: readonly PyramidSeedTuple[] = [
  ['girona-fc', 'Girona FC', 'Girona', 'GIR', 'Estadi Montilivi', '#e11d48', '#ffffff', 75, { pattern: 'stripes' }],
  ['rcd-mallorca', 'RCD Mallorca', 'Mallorca', 'MLL', 'Estadi Mallorca Son Moix', '#d71920', '#111827', 74],
  ['ud-las-palmas', 'UD Las Palmas', 'Las Palmas', 'LPA', 'Estadio Gran Canaria', '#facc15', '#1d4ed8', 74],
  ['cd-leganes', 'CD Leganés', 'Leganés', 'LEG', 'Estadio Municipal de Butarque', '#1d4ed8', '#ffffff', 73, { pattern: 'stripes' }],
  ['real-valladolid', 'Real Valladolid', 'Valladolid', 'VLL', 'Estadio José Zorrilla', '#6d28d9', '#ffffff', 73, { pattern: 'stripes' }],
  ['ud-almeria', 'UD Almería', 'Almería', 'ALM', 'UD Almería Stadium', '#dc2626', '#ffffff', 73, { pattern: 'stripes' }],
  ['granada-cf', 'Granada CF', 'Granada', 'GRA', 'Estadio Nuevo Los Cármenes', '#dc2626', '#ffffff', 73, { pattern: 'hoops' }],
  ['cadiz-cf', 'Cádiz CF', 'Cádiz', 'CAD', 'Estadio Nuevo Mirandilla', '#facc15', '#1d4ed8', 72],
  ['real-oviedo', 'Real Oviedo', 'Oviedo', 'OVI', 'Estadio Carlos Tartiere', '#1d4ed8', '#ffffff', 72],
  ['sporting-gijon', 'Real Sporting de Gijón', 'Sporting', 'SPG', 'El Molinón', '#dc2626', '#ffffff', 72, { pattern: 'stripes' }],
  ['sd-eibar', 'SD Eibar', 'Eibar', 'EIB', 'Estadio Municipal de Ipurua', '#1d4ed8', '#991b1b', 71, { pattern: 'stripes' }],
  ['cd-tenerife', 'CD Tenerife', 'Tenerife', 'TEN', 'Estadio Heliodoro Rodríguez López', '#ffffff', '#1d4ed8', 71],
  ['burgos-cf', 'Burgos CF', 'Burgos', 'BUR', 'Estadio El Plantío', '#ffffff', '#111827', 70],
  ['albacete-balompie', 'Albacete Balompié', 'Albacete', 'ALB', 'Estadio Carlos Belmonte', '#ffffff', '#dc2626', 70],
  ['cd-castellon', 'CD Castellón', 'Castellón', 'CAS', 'Nou Estadi Castàlia', '#111827', '#ffffff', 70, { pattern: 'stripes' }],
  ['cordoba-cf', 'Córdoba CF', 'Córdoba', 'COR', 'Estadio Nuevo Arcángel', '#15803d', '#ffffff', 70, { pattern: 'stripes' }],
  ['cd-eldense', 'CD Eldense', 'Eldense', 'ELD', 'Estadio Nuevo Pepico Amat', '#1d4ed8', '#dc2626', 69, { pattern: 'stripes' }],
  ['fc-andorra', 'FC Andorra', 'Andorra', 'AND', 'Estadi Nacional', '#1d4ed8', '#facc15', 69],
  ['ce-sabadell', 'CE Sabadell', 'Sabadell', 'SAB', 'Estadi de la Nova Creu Alta', '#1d4ed8', '#ffffff', 68, { pattern: 'halves' }],
  ['ad-ceuta-fc', 'AD Ceuta FC', 'Ceuta', 'CEU', 'Estadio Alfonso Murube', '#ffffff', '#111827', 68],
  ['real-sociedad-b', 'Real Sociedad B', 'R. Sociedad B', 'RSB', 'Instalaciones de Zubieta', '#0055a5', '#ffffff', 68, { pattern: 'stripes', isReserveTeam: true, parentClubId: 'real-sociedad' }],
  ['celta-vigo-fortuna', 'Celta Vigo Fortuna', 'Celta Fortuna', 'CLB', 'Estadio de Balaídos', '#7dd3fc', '#ffffff', 68, { isReserveTeam: true, parentClubId: 'celta-vigo' }],
];

const PRIMERA_FED_G1_SEEDS: readonly PyramidSeedTuple[] = [
  ['cd-mirandes', 'CD Mirandés', 'Mirandés', 'MIR', 'Estadio Municipal de Anduva', '#dc2626', '#111827', 67],
  ['racing-de-ferrol', 'Racing de Ferrol', 'Racing Ferrol', 'RFE', 'Estadio de A Malata', '#15803d', '#ffffff', 67],
  ['cultural-leonesa', 'Cultural y Deportiva Leonesa', 'Cultural', 'CUL', 'Estadio Reino de León', '#ffffff', '#dc2626', 66],
  ['sd-ponferradina', 'SD Ponferradina', 'Ponferradina', 'PON', 'Estadio El Toralín', '#1d4ed8', '#ffffff', 66, { pattern: 'stripes' }],
  ['cd-lugo', 'CD Lugo', 'Lugo', 'LUG', 'Estadio Anxo Carro', '#dc2626', '#ffffff', 66, { pattern: 'stripes' }],
  ['bilbao-athletic', 'Bilbao Athletic', 'Bilbao Ath', 'BAT', 'Instalaciones de Lezama', '#dc2626', '#ffffff', 66, { pattern: 'stripes', isReserveTeam: true, parentClubId: 'athletic-bilbao' }],
  ['deportivo-fabril', 'Deportivo Fabril', 'Dep. Fabril', 'FAB', 'Cidade Deportiva de Abegondo', '#1d4ed8', '#ffffff', 65, { pattern: 'stripes', isReserveTeam: true, parentClubId: 'deportivo-la-coruna' }],
  ['ud-logrones', 'UD Logroñés', 'Logroñés', 'LOG', 'Estadio Las Gaunas', '#dc2626', '#ffffff', 65, { pattern: 'stripes' }],
  ['pontevedra-cf', 'Pontevedra CF', 'Pontevedra', 'PNT', 'Estadio Municipal de Pasarón', '#7f1d1d', '#ffffff', 65],
  ['barakaldo-cf', 'Barakaldo CF', 'Barakaldo', 'BKL', 'Estadio de Lasesarre', '#facc15', '#111827', 64, { pattern: 'stripes' }],
  ['unionistas-salamanca', 'Unionistas de Salamanca', 'Unionistas', 'UNI', 'Estadio Reina Sofía', '#111827', '#ffffff', 64],
  ['ad-merida', 'AD Mérida', 'Mérida', 'MER', 'Estadio Romano José Fouto', '#ffffff', '#111827', 64],
  ['zamora-cf', 'Zamora CF', 'Zamora', 'ZAM', 'Estadio Ruta de la Plata', '#dc2626', '#ffffff', 64, { pattern: 'stripes' }],
  ['real-union', 'Real Unión', 'Real Unión', 'RUN', 'Stadium Gal', '#ffffff', '#111827', 64],
  ['real-aviles-industrial', 'Real Avilés Industrial', 'Real Avilés', 'AVI', 'Estadio Román Suárez Puerta', '#1d4ed8', '#ffffff', 63, { pattern: 'stripes' }],
  ['cp-cacereno', 'CP Cacereño', 'Cacereño', 'CAC', 'Estadio Príncipe Felipe', '#15803d', '#ffffff', 63],
  ['arenas-club', 'Arenas Club', 'Arenas Getxo', 'ARE', 'Campo Municipal de Gobela', '#dc2626', '#111827', 63, { pattern: 'stripes' }],
  ['cd-extremadura', 'CD Extremadura', 'Extremadura', 'EXT', 'Estadio Francisco de la Hera', '#1d4ed8', '#dc2626', 63, { pattern: 'stripes' }],
  ['ud-ourense', 'UD Ourense', 'UD Ourense', 'OUR', 'Estadio de O Couto', '#dc2626', '#1d4ed8', 62],
  ['cd-coria', 'CD Coria', 'CD Coria', 'CRI', 'Estadio La Isla', '#38bdf8', '#ffffff', 62],
];

const PRIMERA_FED_G2_SEEDS: readonly PyramidSeedTuple[] = [
  ['real-zaragoza', 'Real Zaragoza', 'Zaragoza', 'ZAR', 'La Romareda', '#ffffff', '#1d4ed8', 70],
  ['sd-huesca', 'SD Huesca', 'Huesca', 'HUE', 'Estadio El Alcoraz', '#1e3a8a', '#991b1b', 68, { pattern: 'stripes' }],
  ['fc-cartagena', 'FC Cartagena', 'Cartagena', 'CTG', 'Estadio Cartagonova', '#111827', '#ffffff', 67, { pattern: 'stripes' }],
  ['real-madrid-castilla', 'Real Madrid Castilla', 'RM Castilla', 'RMC', 'Estadio Alfredo Di Stéfano', '#ffffff', '#f59e0b', 68, { isReserveTeam: true, parentClubId: 'real-madrid' }],
  ['villarreal-b', 'Villarreal CF B', 'Villarreal B', 'VLB', 'Ciudad Deportiva José Manuel Llaneza', '#facc15', '#1d4ed8', 67, { isReserveTeam: true, parentClubId: 'villarreal' }],
  ['atletico-madrileno', 'Atlético Madrileño', 'Atlético B', 'ATB', 'Centro Deportivo Alcalá de Henares', '#dc2626', '#ffffff', 67, { pattern: 'stripes', isReserveTeam: true, parentClubId: 'atletico-madrid' }],
  ['real-murcia', 'Real Murcia CF', 'Real Murcia', 'MUR', 'Estadio Enrique Roca de Murcia', '#dc2626', '#ffffff', 66],
  ['gimnastic-tarragona', 'Gimnàstic de Tarragona', 'Nàstic', 'NAS', 'Nou Estadi Costa Daurada', '#dc2626', '#ffffff', 66],
  ['ud-ibiza', 'UD Ibiza', 'Ibiza', 'IBZ', 'Estadi Municipal de Can Misses', '#38bdf8', '#ffffff', 66],
  ['hercules-alicante', 'Hércules de Alicante CF', 'Hércules', 'HER', 'Estadio José Rico Pérez', '#1d4ed8', '#ffffff', 65, { pattern: 'stripes' }],
  ['ad-alcorcon', 'AD Alcorcón', 'Alcorcón', 'ALC', 'Estadio Municipal de Santo Domingo', '#facc15', '#1d4ed8', 65],
  ['antequera-cf', 'Antequera CF', 'Antequera', 'ANT', 'Estadio El Maulí', '#15803d', '#ffffff', 64],
  ['algeciras-cf', 'Algeciras CF', 'Algeciras', 'ALG', 'Estadio Nuevo Mirador', '#dc2626', '#ffffff', 64, { pattern: 'stripes' }],
  ['ce-europa', 'CE Europa', 'CE Europa', 'EUR', 'Nou Sardenya', '#ffffff', '#1d4ed8', 64, { pattern: 'sash' }],
  ['ue-sant-andreu', 'UE Sant Andreu', 'Sant Andreu', 'SAD', 'Estadi Narcís Sala', '#facc15', '#dc2626', 64, { pattern: 'stripes' }],
  ['real-jaen', 'Real Jaén CF', 'Real Jaén', 'JAE', 'Nuevo Estadio de La Victoria', '#ffffff', '#7c3aed', 63],
  ['rayo-majadahonda', 'CF Rayo Majadahonda', 'Majadahonda', 'MAJ', 'Estadio Cerro del Espino', '#ffffff', '#dc2626', 63, { pattern: 'sash' }],
  ['cd-teruel', 'CD Teruel', 'CD Teruel', 'TER', 'Estadio Pinilla', '#dc2626', '#1d4ed8', 63],
  ['aguilas-fc', 'Águilas FC', 'Águilas', 'AGU', 'Estadio El Rubial', '#1d4ed8', '#ffffff', 62],
  ['juventud-torremolinos', 'Juventud de Torremolinos CF', 'Torremolinos', 'TOR', 'Estadio El Pozuelo', '#15803d', '#ffffff', 62],
];

// ============================================================================
// GERMANY — 2. BUNDESLIGA (18) & 3. LIGA (20)
// ============================================================================

const BUNDESLIGA_2_SEEDS: readonly PyramidSeedTuple[] = [
  ['vfl-wolfsburg', 'VfL Wolfsburg', 'Wolfsburg', 'WOB', 'Volkswagen Arena', '#65b32e', '#ffffff', 75],
  ['fc-st-pauli', 'FC St. Pauli', 'St. Pauli', 'STP', 'Millerntor-Stadion', '#5a3a22', '#ffffff', 73],
  ['vfl-bochum', 'VfL Bochum', 'Bochum', 'BOC', 'Vonovia Ruhrstadion', '#005ca9', '#ffffff', 73],
  ['fc-heidenheim', '1. FC Heidenheim', 'Heidenheim', 'HDH', 'Voith-Arena', '#dc2626', '#1d4ed8', 73],
  ['holstein-kiel', 'Holstein Kiel', 'Holstein Kiel', 'KIE', 'Holstein-Stadion', '#004b93', '#dc2626', 72],
  ['hertha-bsc', 'Hertha BSC', 'Hertha BSC', 'BSC', 'Olympiastadion Berlin', '#005ca9', '#ffffff', 73, { pattern: 'stripes' }],
  ['hannover-96', 'Hannover 96', 'Hannover 96', 'H96', 'Heinz von Heiden Arena', '#dc2626', '#111827', 72],
  ['fc-kaiserslautern', '1. FC Kaiserslautern', 'Kaiserslautern', 'FCK', 'Fritz-Walter-Stadion', '#dc2626', '#ffffff', 72],
  ['fc-nurnberg', '1. FC Nürnberg', 'Nürnberg', 'FCN', 'Max-Morlock-Stadion', '#8b1d2c', '#111827', 71],
  ['karlsruher-sc', 'Karlsruher SC', 'Karlsruhe', 'KSC', 'BBBank Wildpark', '#0055a5', '#ffffff', 71],
  ['sv-darmstadt-98', 'SV Darmstadt 98', 'Darmstadt', 'D98', 'Merck-Stadion am Böllenfalltor', '#004b93', '#ffffff', 71],
  ['fc-magdeburg', '1. FC Magdeburg', 'Magdeburg', 'FCM', 'Avnet Arena', '#0055a5', '#ffffff', 70],
  ['greuther-furth', 'SpVgg Greuther Fürth', 'Greuther Fürth', 'SGF', 'Sportpark Ronhof', '#15803d', '#ffffff', 70],
  ['dynamo-dresden', 'Dynamo Dresden', 'Dresden', 'SGD', 'Rudolf-Harbig-Stadion', '#facc15', '#111827', 70],
  ['arminia-bielefeld', 'Arminia Bielefeld', 'Bielefeld', 'DSC', 'SchücoArena', '#111827', '#1d4ed8', 69],
  ['eintracht-braunschweig', 'Eintracht Braunschweig', 'Braunschweig', 'EBS', 'Eintracht-Stadion', '#facc15', '#1d4ed8', 69],
  ['energie-cottbus', 'FC Energie Cottbus', 'Cottbus', 'FCE', 'LEAG Energie Stadion', '#dc2626', '#ffffff', 68],
  ['vfl-osnabruck', 'VfL Osnabrück', 'Osnabrück', 'OSN', 'Stadion an der Bremer Brücke', '#6d28d9', '#ffffff', 68],
];

const LIGA_3_SEEDS: readonly PyramidSeedTuple[] = [
  ['preussen-munster', 'Preußen Münster', 'Münster', 'PRM', 'Preußenstadion', '#15803d', '#111827', 67],
  ['jahn-regensburg', 'SSV Jahn Regensburg', 'Regensburg', 'REG', 'Jahnstadion Regensburg', '#dc2626', '#ffffff', 67],
  ['hansa-rostock', 'Hansa Rostock', 'Hansa Rostock', 'FCH', 'Ostseestadion', '#0055a5', '#ffffff', 67],
  ['wehen-wiesbaden', 'SV Wehen Wiesbaden', 'Wiesbaden', 'SVW', 'BRITA-Arena', '#dc2626', '#111827', 67],
  ['fc-saarbrucken', '1. FC Saarbrücken', 'Saarbrücken', 'FCS', 'Ludwigsparkstadion', '#004b93', '#111827', 66],
  ['rot-weiss-essen', 'Rot-Weiss Essen', 'RW Essen', 'RWE', 'Stadion an der Hafenstraße', '#dc2626', '#ffffff', 66],
  ['fc-ingolstadt-04', 'FC Ingolstadt 04', 'Ingolstadt', 'FCI', 'Audi-Sportpark', '#111827', '#dc2626', 66],
  ['msv-duisburg', 'MSV Duisburg', 'Duisburg', 'MSV', 'Schauinsland-Reisen-Arena', '#0055a5', '#ffffff', 65, { pattern: 'hoops' }],
  ['alemannia-aachen', 'Alemannia Aachen', 'Aachen', 'AAC', 'Tivoli', '#facc15', '#111827', 65],
  ['waldhof-mannheim', 'SV Waldhof Mannheim', 'Mannheim', 'SVW', 'Carl-Benz-Stadion', '#0055a5', '#111827', 65],
  ['viktoria-koln', 'FC Viktoria Köln', 'Viktoria Köln', 'VIK', 'Sportpark Höhenberg', '#dc2626', '#111827', 65],
  ['sc-verl', 'SC Verl', 'SC Verl', 'VER', 'Sportclub Arena', '#111827', '#ffffff', 64],
  ['vfb-stuttgart-ii', 'VfB Stuttgart II', 'Stuttgart II', 'VFB2', 'WIRmachenDRUCK Arena', '#ffffff', '#dc2626', 65, { isReserveTeam: true, parentClubId: 'vfb-stuttgart' }],
  ['tsg-hoffenheim-ii', 'TSG Hoffenheim II', 'Hoffenheim II', 'TSG2', 'Dietmar-Hopp-Stadion', '#0055a5', '#ffffff', 65, { isReserveTeam: true, parentClubId: 'tsg-hoffenheim' }],
  ['fortuna-dusseldorf-ii', 'Fortuna Düsseldorf II', 'Düsseldorf II', 'F952', 'Paul-Janes-Stadion', '#dc2626', '#ffffff', 63, { isReserveTeam: true }],
  ['sv-meppen', 'SV Meppen', 'SV Meppen', 'MEP', 'Hänsch-Arena', '#0055a5', '#ffffff', 63],
  ['wurzburger-kickers', 'Würzburger Kickers', 'Würzburg', 'FWK', 'Akon Arena', '#dc2626', '#ffffff', 63],
  ['fortuna-koln', 'Fortuna Köln', 'Fortuna Köln', 'FKO', 'Südstadion', '#dc2626', '#ffffff', 63],
  ['sonnenhof-grossaspach', 'SG Sonnenhof Großaspach', 'Großaspach', 'SGA', 'WIRmachenDRUCK Arena', '#dc2626', '#111827', 62],
  ['tsv-havelse', 'TSV Havelse', 'TSV Havelse', 'HAV', 'Wilhelm-Langrehr-Stadion', '#dc2626', '#ffffff', 62],
];

// ============================================================================
// ITALY — SERIE B (20) & SERIE C GIRONE A (20), GIRONE B (20), GIRONE C (20)
// ============================================================================

const SERIE_B_SEEDS: readonly PyramidSeedTuple[] = [
  ['hellas-verona', 'Hellas Verona', 'Verona', 'VER', 'Stadio Marcantonio Bentegodi', '#1e3a8a', '#facc15', 74],
  ['cremonese', 'US Cremonese', 'Cremonese', 'CRE', 'Stadio Giovanni Zini', '#64748b', '#dc2626', 73, { pattern: 'stripes' }],
  ['pisa-sc', 'Pisa SC', 'Pisa', 'PIS', 'Arena Garibaldi', '#111827', '#1d4ed8', 73, { pattern: 'stripes' }],
  ['empoli', 'Empoli FC', 'Empoli', 'EMP', 'Stadio Carlo Castellani', '#0055a5', '#ffffff', 73],
  ['palermo', 'Palermo FC', 'Palermo', 'PAL', 'Stadio Renzo Barbera', '#f472b6', '#111827', 73],
  ['sampdoria', 'UC Sampdoria', 'Sampdoria', 'SAM', 'Stadio Luigi Ferraris', '#0055a5', '#ffffff', 72, { pattern: 'hoops' }],
  ['catanzaro', 'US Catanzaro', 'Catanzaro', 'CAT', 'Stadio Nicola Ceravolo', '#facc15', '#dc2626', 71, { pattern: 'stripes' }],
  ['cesena', 'Cesena FC', 'Cesena', 'CES', 'Stadio Dino Manuzzi', '#ffffff', '#111827', 71],
  ['modena', 'Modena FC', 'Modena', 'MOD', 'Stadio Alberto Braglia', '#facc15', '#1d4ed8', 71],
  ['juve-stabia', 'SS Juve Stabia', 'Juve Stabia', 'JST', 'Stadio Romeo Menti', '#facc15', '#1e3a8a', 70, { pattern: 'stripes' }],
  ['sudtirol', 'FC Südtirol', 'Südtirol', 'SUD', 'Stadio Druso', '#ffffff', '#dc2626', 70],
  ['mantova', 'Mantova 1911', 'Mantova', 'MAN', 'Stadio Danilo Martelli', '#ffffff', '#dc2626', 69, { pattern: 'sash' }],
  ['carrarese', 'Carrarese Calcio', 'Carrarese', 'CAR', 'Stadio dei Marmi', '#1d4ed8', '#facc15', 69],
  ['padova', 'Calcio Padova', 'Padova', 'PAD', 'Stadio Euganeo', '#ffffff', '#dc2626', 69],
  ['vicenza', 'LR Vicenza', 'Vicenza', 'VIC', 'Stadio Romeo Menti', '#dc2626', '#ffffff', 69, { pattern: 'stripes' }],
  ['avellino', 'US Avellino', 'Avellino', 'AVE', 'Stadio Partenio-Adriano Lombardi', '#15803d', '#ffffff', 69],
  ['benevento', 'Benevento Calcio', 'Benevento', 'BEN', 'Stadio Ciro Vigorito', '#facc15', '#dc2626', 69, { pattern: 'stripes' }],
  ['ascoli', 'Ascoli Calcio', 'Ascoli', 'ASC', 'Stadio Cino e Lillo Del Duca', '#111827', '#ffffff', 68, { pattern: 'stripes' }],
  ['arezzo', 'SS Arezzo', 'Arezzo', 'ARE', 'Stadio Città di Arezzo', '#7f1d1d', '#ffffff', 68],
  ['virtus-entella', 'Virtus Entella', 'Entella', 'ENT', 'Stadio Comunale di Chiavari', '#38bdf8', '#ffffff', 68, { pattern: 'stripes' }],
];

const SERIE_C_A_SEEDS: readonly PyramidSeedTuple[] = [
  ['cittadella', 'AS Cittadella', 'Cittadella', 'CIT', 'Stadio Pier Cesare Tombolato', '#7f1d1d', '#ffffff', 67],
  ['union-brescia', 'Union Brescia', 'Brescia', 'BRE', 'Stadio Mario Rigamonti', '#1d4ed8', '#ffffff', 67, { pattern: 'chevron' }],
  ['juventus-next-gen', 'Juventus Next Gen', 'Juve Next Gen', 'JNG', 'Stadio Pozzo-La Marmora', '#111827', '#ffffff', 66, { pattern: 'stripes', isReserveTeam: true, parentClubId: 'juventus' }],
  ['lecco', 'Calcio Lecco 1912', 'Lecco', 'LEC', 'Stadio Rigamonti-Ceppi', '#1d4ed8', '#38bdf8', 65, { pattern: 'stripes' }],
  ['novara', 'Novara FC', 'Novara', 'NOV', 'Stadio Silvio Piola', '#0284c7', '#ffffff', 65],
  ['pro-vercelli', 'FC Pro Vercelli 1892', 'Pro Vercelli', 'PVE', 'Stadio Silvio Piola', '#ffffff', '#111827', 65],
  ['trento', 'AC Trento 1921', 'Trento', 'TRE', 'Stadio Briamasco', '#facc15', '#1d4ed8', 64],
  ['albinoleffe', 'UC AlbinoLeffe', 'AlbinoLeffe', 'ALB', 'AlbinoLeffe Stadium', '#38bdf8', '#1e3a8a', 64],
  ['renate', 'AC Renate', 'Renate', 'REN', 'Stadio Città di Meda', '#1d4ed8', '#111827', 64, { pattern: 'stripes' }],
  ['lumezzane', 'FC Lumezzane', 'Lumezzane', 'LUM', 'Stadio Tullio Saleri', '#dc2626', '#1e3a8a', 64],
  ['carpi', 'AC Carpi', 'Carpi', 'CRP', 'Stadio Sandro Cabassi', '#ffffff', '#dc2626', 64],
  ['alcione-milano', 'Alcione Milano', 'Alcione', 'ALC', 'Stadio Ernesto Breda', '#f97316', '#1d4ed8', 63],
  ['giana-erminio', 'AS Giana Erminio', 'Giana Erminio', 'GIA', 'Stadio Città di Gorgonzola', '#38bdf8', '#ffffff', 63],
  ['pergolettese', 'US Pergolettese', 'Pergolettese', 'PER', 'Stadio Giuseppe Voltini', '#facc15', '#1d4ed8', 63],
  ['arzignano-valchiampo', 'FC Arzignano Valchiampo', 'Arzignano', 'ARZ', 'Stadio Tommaso Dal Molin', '#facc15', '#38bdf8', 63],
  ['treviso', 'Treviso FBC', 'Treviso', 'TRV', 'Stadio Omobono Tenni', '#38bdf8', '#ffffff', 63],
  ['dolomiti-bellunesi', 'Dolomiti Bellunesi', 'Dolomiti', 'DOL', 'Stadio Polisportivo', '#15803d', '#ec4899', 62],
  ['desenzano', 'Calcio Desenzano', 'Desenzano', 'DES', 'Stadio Tre Stelle', '#ffffff', '#1d4ed8', 62],
  ['folgore-caratese', 'Folgore Caratese', 'Caratese', 'FOL', 'Sportitalia Village', '#1d4ed8', '#ffffff', 62],
  ['ospitaletto-franciacorta', 'Ospitaletto Franciacorta', 'Ospitaletto', 'OSP', 'Stadio Gino Corioni', '#f97316', '#ffffff', 62],
];

const SERIE_C_B_SEEDS: readonly PyramidSeedTuple[] = [
  ['spezia', 'Spezia Calcio', 'Spezia', 'SPE', 'Stadio Alberto Picco', '#ffffff', '#111827', 68],
  ['reggiana', 'AC Reggiana 1919', 'Reggiana', 'REG', 'Mapei Stadium', '#7f1d1d', '#ffffff', 67],
  ['pescara', 'Delfino Pescara 1936', 'Pescara', 'PES', 'Stadio Adriatico', '#ffffff', '#38bdf8', 67, { pattern: 'stripes' }],
  ['perugia', 'AC Perugia Calcio', 'Perugia', 'PRG', 'Stadio Renato Curi', '#dc2626', '#ffffff', 66],
  ['atalanta-u23', 'Atalanta U23', 'Atalanta U23', 'ATA2', 'Stadio Comunale di Caravaggio', '#111827', '#1d4ed8', 66, { pattern: 'stripes', isReserveTeam: true, parentClubId: 'atalanta' }],
  ['torres', 'SEF Torres 1903', 'Torres', 'TOR', 'Stadio Vanni Sanna', '#dc2626', '#1d4ed8', 65, { pattern: 'stripes' }],
  ['livorno', 'US Livorno 1915', 'Livorno', 'LIV', 'Stadio Armando Picchi', '#7f1d1d', '#ffffff', 65],
  ['vis-pesaro', 'Vis Pesaro dal 1898', 'Vis Pesaro', 'VIS', 'Stadio Tonino Benelli', '#dc2626', '#ffffff', 64, { pattern: 'stripes' }],
  ['gubbio', 'AS Gubbio 1910', 'Gubbio', 'GUB', 'Stadio Pietro Barbetti', '#dc2626', '#1e3a8a', 64],
  ['latina', 'Latina Calcio 1932', 'Latina', 'LAT', 'Stadio Domenico Francioni', '#1d4ed8', '#111827', 64, { pattern: 'stripes' }],
  ['campobasso', 'Campobasso FC', 'Campobasso', 'CMP', 'Stadio Antonio Molinari', '#dc2626', '#1e3a8a', 64],
  ['sambenedettese', 'US Sambenedettese', 'Sambenedettese', 'SMB', 'Stadio Riviera delle Palme', '#dc2626', '#1d4ed8', 64],
  ['ravenna', 'Ravenna FC', 'Ravenna', 'RAV', 'Stadio Bruno Benelli', '#facc15', '#dc2626', 64],
  ['pineto', 'Pineto Calcio', 'Pineto', 'PIN', 'Stadio Pavone-Mariani', '#ffffff', '#1d4ed8', 63],
  ['pianese', 'US Pianese', 'Pianese', 'PIA', 'Stadio Comunale di Piancastagnaio', '#111827', '#ffffff', 63, { pattern: 'stripes' }],
  ['forli', 'Forlì FC', 'Forlì', 'FOR', 'Stadio Tullo Morgagni', '#dc2626', '#ffffff', 63],
  ['grosseto', 'US Grosseto 1912', 'Grosseto', 'GRO', 'Stadio Carlo Zecchini', '#dc2626', '#ffffff', 63],
  ['guidonia-montecelio', 'Guidonia Montecelio', 'Guidonia', 'GUI', 'Stadio Comunale Guidonia', '#dc2626', '#1e3a8a', 62],
  ['ostiamare', 'AS Ostiamare Lido', 'Ostiamare', 'OST', 'Stadio Anco Marzio', '#6d28d9', '#ffffff', 62],
  ['vado', 'FC Vado', 'Vado', 'VAD', 'Stadio Ferruccio Chittolina', '#dc2626', '#1d4ed8', 62],
];

const SERIE_C_C_SEEDS: readonly PyramidSeedTuple[] = [
  ['salernitana', 'US Salernitana 1919', 'Salernitana', 'SAL', 'Stadio Arechi', '#7f1d1d', '#ffffff', 68],
  ['bari', 'SSC Bari', 'Bari', 'BAR', 'Stadio San Nicola', '#ffffff', '#dc2626', 68],
  ['cosenza', 'Cosenza Calcio', 'Cosenza', 'COS', 'Stadio San Vito-Gigi Marulla', '#dc2626', '#1e3a8a', 67, { pattern: 'stripes' }],
  ['catania', 'Catania FC', 'Catania', 'CTN', 'Stadio Angelo Massimino', '#dc2626', '#38bdf8', 67, { pattern: 'stripes' }],
  ['crotone', 'FC Crotone', 'Crotone', 'CRO', 'Stadio Ezio Scida', '#dc2626', '#1e3a8a', 66, { pattern: 'stripes' }],
  ['inter-u23', 'Inter U23', 'Inter U23', 'INT2', 'U-Power Stadium / Konami Center', '#1d4ed8', '#111827', 66, { pattern: 'stripes', isReserveTeam: true, parentClubId: 'inter-milan' }],
  ['foggia', 'Calcio Foggia 1920', 'Foggia', 'FOG', 'Stadio Pino Zaccheria', '#dc2626', '#111827', 65, { pattern: 'stripes' }],
  ['audace-cerignola', 'Audace Cerignola', 'Cerignola', 'CER', 'Stadio Domenico Monterisi', '#facc15', '#1d4ed8', 65, { pattern: 'stripes' }],
  ['monopoli', 'SS Monopoli 1966', 'Monopoli', 'MON', 'Stadio Vito Simone Veneziani', '#15803d', '#ffffff', 65, { pattern: 'stripes' }],
  ['potenza', 'Potenza Calcio', 'Potenza', 'POT', 'Stadio Alfredo Viviani', '#dc2626', '#1d4ed8', 64],
  ['picerno', 'AZ Picerno', 'Picerno', 'PIC', 'Stadio Donato Curcio', '#dc2626', '#1e3a8a', 64],
  ['casertana', 'Casertana FC', 'Casertana', 'CST', 'Stadio Alberto Pinto', '#dc2626', '#1d4ed8', 64, { pattern: 'stripes' }],
  ['giugliano', 'Giugliano Calcio 1928', 'Giugliano', 'GIU', 'Stadio Alberto De Cristofaro', '#facc15', '#1d4ed8', 64],
  ['sorrento', 'Sorrento Calcio', 'Sorrento', 'SOR', 'Stadio Italia', '#dc2626', '#111827', 63, { pattern: 'stripes' }],
  ['cavese', 'Cavese 1919', 'Cavese', 'CAV', 'Stadio Simonetta Lamberti', '#1d4ed8', '#ffffff', 63],
  ['altamura', 'Team Altamura', 'Altamura', 'ALT', 'Stadio Tonino D’Angelo', '#dc2626', '#ffffff', 63],
  ['casarano', 'Casarano Calcio', 'Casarano', 'CSR', 'Stadio Giuseppe Capozza', '#dc2626', '#38bdf8', 63],
  ['barletta', 'Barletta 1922', 'Barletta', 'BRL', 'Stadio Cosimo Puttilli', '#dc2626', '#ffffff', 62],
  ['scafatese', 'Scafatese FC', 'Scafatese', 'SCA', 'Stadio Giovanni Vitiello', '#facc15', '#1d4ed8', 62],
  ['savoia', 'Savoia 1908', 'Savoia', 'SAV', 'Stadio Alfredo Giraud', '#ffffff', '#111827', 62],
];

// ============================================================================
// FRANCE — LIGUE 2 (18) & CHAMPIONNAT NATIONAL / LIGUE 3 (18)
// ============================================================================

const LIGUE_2_SEEDS: readonly PyramidSeedTuple[] = [
  ['fc-nantes', 'FC Nantes', 'Nantes', 'FCN', 'Stade de la Beaujoire', '#facc15', '#15803d', 74],
  ['stade-de-reims', 'Stade de Reims', 'Reims', 'SDR', 'Stade Auguste-Delaune', '#dc2626', '#ffffff', 74],
  ['montpellier-hsc', 'Montpellier HSC', 'Montpellier', 'MHSC', 'Stade de la Mosson', '#1e3a8a', '#f97316', 73],
  ['as-saint-etienne', 'AS Saint-Étienne', 'Saint-Étienne', 'ASSE', 'Stade Geoffroy-Guichard', '#15803d', '#ffffff', 73],
  ['fc-metz', 'FC Metz', 'Metz', 'FCM', 'Stade Saint-Symphorien', '#7f1d1d', '#ffffff', 73],
  ['ea-guingamp', 'EA Guingamp', 'Guingamp', 'EAG', 'Stade de Roudourou', '#dc2626', '#111827', 71],
  ['usl-dunkerque', 'USL Dunkerque', 'Dunkerque', 'USLD', 'Stade Marcel-Tribut', '#ffffff', '#1d4ed8', 70],
  ['stade-lavallois', 'Stade Lavallois', 'Laval', 'LAV', 'Stade Francis-Le Basser', '#f97316', '#111827', 70],
  ['fc-annecy', 'FC Annecy', 'Annecy', 'FCA', 'Parc des Sports', '#dc2626', '#ffffff', 70],
  ['grenoble-foot-38', 'Grenoble Foot 38', 'Grenoble', 'GF38', 'Stade des Alpes', '#1d4ed8', '#ffffff', 70],
  ['clermont-foot', 'Clermont Foot 63', 'Clermont', 'CF63', 'Stade Gabriel-Montpied', '#7f1d1d', '#1d4ed8', 70],
  ['pau-fc', 'Pau FC', 'Pau FC', 'PAU', 'Nouste Camp', '#facc15', '#1d4ed8', 69],
  ['rodez-af', 'Rodez AF', 'Rodez', 'RAF', 'Stade Paul-Lignon', '#dc2626', '#facc15', 69],
  ['red-star-fc', 'Red Star FC', 'Red Star', 'RED', 'Stade Bauer', '#15803d', '#ffffff', 69],
  ['as-nancy-lorraine', 'AS Nancy Lorraine', 'Nancy', 'ASNL', 'Stade Marcel-Picot', '#ffffff', '#dc2626', 69],
  ['fc-sochaux', 'FC Sochaux-Montbéliard', 'Sochaux', 'FCSM', 'Stade Auguste-Bonal', '#facc15', '#1e3a8a', 69],
  ['dijon-fco', 'Dijon FCO', 'Dijon', 'DFCO', 'Stade Gaston-Gérard', '#dc2626', '#111827', 68],
  ['us-boulogne', 'US Boulogne CO', 'Boulogne', 'USBCO', 'Stade de la Libération', '#dc2626', '#111827', 67, { pattern: 'stripes' }],
];

const CHAMPIONNAT_NATIONAL_SEEDS: readonly PyramidSeedTuple[] = [
  ['amiens-sc', 'Amiens SC', 'Amiens', 'ASC', 'Stade de la Licorne', '#ffffff', '#111827', 67],
  ['sc-bastia', 'SC Bastia', 'Bastia', 'SCB', 'Stade Armand-Cesari', '#1d4ed8', '#ffffff', 67],
  ['sm-caen', 'SM Caen', 'SM Caen', 'SMC', 'Stade Michel-d’Ornano', '#1d4ed8', '#dc2626', 67, { pattern: 'stripes' }],
  ['valenciennes-fc', 'Valenciennes FC', 'Valenciennes', 'VAFC', 'Stade du Hainaut', '#dc2626', '#ffffff', 66],
  ['fc-rouen', 'FC Rouen 1899', 'FC Rouen', 'FCR', 'Stade Robert-Diochon', '#dc2626', '#ffffff', 65],
  ['us-orleans', 'US Orléans', 'Orléans', 'USO', 'Stade de la Source', '#facc15', '#dc2626', 65],
  ['us-concarneau', 'US Concarneau', 'Concarneau', 'USC', 'Stade Guy-Piriou', '#1d4ed8', '#dc2626', 65],
  ['quevilly-rouen', 'Quevilly-Rouen Métropole', 'QRM', 'QRM', 'Stade Robert-Diochon', '#dc2626', '#facc15', 65],
  ['fc-versailles-78', 'FC Versailles 78', 'Versailles', 'FCV', 'Stade Jean-Bouin', '#1e3a8a', '#ffffff', 65],
  ['as-cannes', 'AS Cannes', 'AS Cannes', 'CAN', 'Stade Pierre-de-Coubertin', '#dc2626', '#ffffff', 65],
  ['fc-villefranche', 'FC Villefranche Beaujolais', 'Villefranche', 'FCVB', 'Stade Armand-Chouffet', '#1d4ed8', '#ffffff', 64],
  ['bourg-en-bresse', 'Bourg-en-Bresse Péronnas', 'Bourg-Péronnas', 'FBBP', 'Stade Marcel-Verchère', '#1d4ed8', '#ffffff', 64],
  ['paris-13-atletico', 'Paris 13 Atletico', 'Paris 13', 'P13', 'Stade Pelé', '#15803d', '#111827', 63],
  ['aubagne-air-bel', 'Aubagne Air Bel', 'Aubagne', 'AUB', 'Stade de Lattre-de-Tassigny', '#facc15', '#1d4ed8', 63],
  ['fc-fleury-91', 'FC Fleury 91', 'Fleury 91', 'FLE', 'Stade Walter-Felder', '#dc2626', '#111827', 63],
  ['le-puy-foot-43', 'Le Puy Foot 43', 'Le Puy', 'LPF', 'Stade Charles-Massot', '#38bdf8', '#ffffff', 63],
  ['la-roche-vf', 'La Roche VF', 'La Roche', 'LRV', 'Stade Henri-Desgrange', '#dc2626', '#ffffff', 62],
  ['thionville-lusitanos', 'US Thionville Lusitanos', 'Thionville', 'THI', 'Stade de Guentrange', '#1d4ed8', '#ffffff', 62],
];

// ============================================================================
// PORTUGAL — LIGA PORTUGAL 2 (18), LIGA 3 SÉRIE A (10) & SÉRIE B (10)
// ============================================================================

const LIGA_PORTUGAL_2_SEEDS: readonly PyramidSeedTuple[] = [
  ['cd-tondela', 'CD Tondela', 'Tondela', 'TON', 'Estádio João Cardoso', '#facc15', '#15803d', 70],
  ['afs-vila-das-aves', 'AFS Vila das Aves', 'AFS', 'AFS', 'Estádio do CD Aves', '#dc2626', '#ffffff', 70],
  ['sc-farense', 'SC Farense', 'Farense', 'FAR', 'Estádio de São Luís', '#111827', '#ffffff', 70],
  ['fc-vizela', 'FC Vizela', 'Vizela', 'VIZ', 'Estádio do FC Vizela', '#1d4ed8', '#ffffff', 70],
  ['gd-chaves', 'GD Chaves', 'Chaves', 'CHA', 'Estádio Municipal Eng. Manuel Branco Teixeira', '#dc2626', '#1d4ed8', 69, { pattern: 'stripes' }],
  ['portimonense', 'Portimonense SC', 'Portimonense', 'PTM', 'Estádio Municipal de Portimão', '#111827', '#ffffff', 69, { pattern: 'stripes' }],
  ['uniao-de-leiria', 'UD Leiria', 'U. Leiria', 'UDL', 'Estádio Dr. Magalhães Pessoa', '#ffffff', '#dc2626', 69],
  ['scu-torreense', 'SCU Torreense', 'Torreense', 'TOR', 'Estádio Manuel Marques', '#dc2626', '#1e3a8a', 68],
  ['fc-penafiel', 'FC Penafiel', 'Penafiel', 'PEN', 'Estádio Municipal 25 de Abril', '#dc2626', '#111827', 68, { pattern: 'stripes' }],
  ['leixoes-sc', 'Leixões SC', 'Leixões', 'LEI', 'Estádio do Mar', '#dc2626', '#ffffff', 68],
  ['cd-feirense', 'CD Feirense', 'Feirense', 'FEI', 'Estádio Marcolino de Castro', '#1d4ed8', '#ffffff', 68],
  ['fc-felgueiras', 'FC Felgueiras 1932', 'Felgueiras', 'FEL', 'Estádio Dr. Machado de Matos', '#1d4ed8', '#dc2626', 67],
  ['academica-coimbra', 'Académica de Coimbra', 'Académica', 'ACA', 'Estádio Cidade de Coimbra', '#111827', '#ffffff', 67],
  ['lusitania-lourosa', 'Lusitânia de Lourosa', 'Lusitânia', 'LUS', 'Estádio do Lusitânia', '#facc15', '#111827', 66],
  ['amarante-fc', 'Amarante FC', 'Amarante', 'AMA', 'Estádio Municipal de Amarante', '#111827', '#ffffff', 66],
  ['sl-benfica-b', 'SL Benfica B', 'Benfica B', 'SLBB', 'Benfica Campus', '#dc2626', '#ffffff', 69, { isReserveTeam: true, parentClubId: 'sl-benfica' }],
  ['fc-porto-b', 'FC Porto B', 'Porto B', 'FCPB', 'Estádio Luís Filipe Menezes', '#1d4ed8', '#ffffff', 68, { pattern: 'stripes', isReserveTeam: true, parentClubId: 'fc-porto' }],
  ['sporting-cp-b', 'Sporting CP B', 'Sporting B', 'SCPB', 'Estádio Aurélio Pereira', '#15803d', '#ffffff', 68, { pattern: 'hoops', isReserveTeam: true, parentClubId: 'sporting-cp' }],
];

const LIGA_3_A_SEEDS: readonly PyramidSeedTuple[] = [
  ['pacos-de-ferreira', 'FC Paços de Ferreira', 'Paços Ferreira', 'PAC', 'Estádio Capital do Móvel', '#facc15', '#15803d', 66],
  ['varzim-sc', 'Varzim SC', 'Varzim', 'VAR', 'Estádio do Varzim SC', '#111827', '#ffffff', 65, { pattern: 'stripes' }],
  ['cd-trofense', 'CD Trofense', 'Trofense', 'TRO', 'Estádio do CD Trofense', '#dc2626', '#ffffff', 64],
  ['ad-fafe', 'AD Fafe', 'AD Fafe', 'FAF', 'Parque Municipal dos Desportos', '#facc15', '#111827', 64],
  ['vitoria-sc-b', 'Vitória SC B', 'Vitória B', 'VSCB', 'Pista de Atletismo Gémeos Castro', '#ffffff', '#111827', 64, { isReserveTeam: true, parentClubId: 'vitoria-guimaraes' }],
  ['usc-paredes', 'USC Paredes', 'Paredes', 'PAR', 'Cidade Desportiva de Paredes', '#1d4ed8', '#ffffff', 63],
  ['sao-joao-de-ver', 'SC São João de Ver', 'S. João Ver', 'SJV', 'Estádio SC São João de Ver', '#1d4ed8', '#ffffff', 63],
  ['leca-fc', 'Leça FC', 'Leça FC', 'LEC', 'Estádio do Leça FC', '#15803d', '#ffffff', 63],
  ['ad-marco-09', 'AD Marco 09', 'Marco 09', 'MAR', 'Estádio Municipal do Marco de Canaveses', '#dc2626', '#ffffff', 62],
  ['sc-vianense', 'SC Vianense', 'Vianense', 'VIA', 'Estádio Dr. José de Matos', '#1d4ed8', '#ffffff', 62],
];

const LIGA_3_B_SEEDS: readonly PyramidSeedTuple[] = [
  ['ud-oliveirense', 'UD Oliveirense', 'Oliveirense', 'OLI', 'Estádio Carlos Osório', '#dc2626', '#1e3a8a', 66],
  ['cd-mafra', 'CD Mafra', 'CD Mafra', 'MAF', 'Estádio Municipal de Mafra', '#facc15', '#15803d', 66],
  ['cf-os-belenenses', 'CF Os Belenenses', 'Belenenses', 'BEL', 'Estádio do Restelo', '#1d4ed8', '#ffffff', 65],
  ['atletico-cp', 'Atlético CP', 'Atlético CP', 'ACP', 'Estádio da Tapadinha', '#facc15', '#1d4ed8', 64],
  ['sc-covilha', 'SC Covilhã', 'SC Covilhã', 'COV', 'Estádio Municipal José Santos Pinto', '#15803d', '#ffffff', 64],
  ['caldas-sc', 'Caldas SC', 'Caldas SC', 'CAL', 'Campo da Mata', '#111827', '#ffffff', 63],
  ['uniao-de-santarem', 'UD Santarém', 'U. Santarém', 'SAN', 'Campo Chã das Padeiras', '#dc2626', '#111827', 63],
  ['lusitano-evora', 'Lusitano GC Évora', 'Lusitano Évora', 'EVO', 'Campo Estrela', '#15803d', '#ffffff', 63],
  ['louletano-dc', 'Louletano DC', 'Louletano', 'LOU', 'Estádio Algarve', '#dc2626', '#ffffff', 62],
  ['vitoria-de-sernache', 'GD Vitória de Sernache', 'V. Sernache', 'SER', 'Estádio Municipal Nuno Álvares Pereira', '#dc2626', '#ffffff', 62],
];

// ============================================================================
// BELGIUM — CHALLENGER PRO LEAGUE (15)
// ============================================================================

const CHALLENGER_PRO_SEEDS: readonly PyramidSeedTuple[] = [
  ['fcv-dender-eh', 'FCV Dender EH', 'Dender', 'DEN', 'Dender Football Complex', '#1d4ed8', '#111827', 70],
  ['k-beerschot-va', 'K. Beerschot VA', 'Beerschot', 'BEE', 'Olympisch Stadion', '#6d28d9', '#ffffff', 69],
  ['kas-eupen', 'KAS Eupen', 'Eupen', 'EUP', 'Kehrwegstadion', '#111827', '#ffffff', 69],
  ['patro-eisden', 'Patro Eisden Maasmechelen', 'Patro Eisden', 'PAT', 'Patro Stadion', '#6d28d9', '#ffffff', 68],
  ['ksc-lokeren', 'KSC Lokeren-Temse', 'Lokeren', 'LOK', 'Daknamstadion', '#ffffff', '#111827', 68],
  ['k-lierse-sk', 'K. Lierse S.K.', 'Lierse', 'LIE', 'Herman Vanderpoortenstadion', '#facc15', '#111827', 67],
  ['rfc-liege', 'RFC Liège', 'RFC Liège', 'RFCL', 'Stade de Rocourt', '#dc2626', '#1d4ed8', 67, { pattern: 'stripes' }],
  ['rfc-seraing', 'RFC Seraing', 'Seraing', 'SER', 'Stade du Pairay', '#dc2626', '#111827', 66],
  ['francs-borains', 'Royal Francs Borains', 'Francs Borains', 'RFB', 'Stade Robert Urbain', '#15803d', '#ffffff', 66],
  ['sporting-hasselt', 'Sporting Hasselt', 'Hasselt', 'HAS', 'Stedelijk Sportstadion', '#ffffff', '#15803d', 65],
  ['excelsior-virton', 'Royal Excelsior Virton', 'Virton', 'VIR', 'Stade Yvan Georges', '#15803d', '#ffffff', 65, { hasTopFlightLicense: false }],
  ['club-nxt', 'Club NXT', 'Club NXT', 'NXT', 'The NEST (Roeselare)', '#1d4ed8', '#111827', 67, { pattern: 'stripes', isReserveTeam: true, parentClubId: 'club-brugge', hasTopFlightLicense: false }],
  ['rsca-futures', 'RSCA Futures', 'RSCA Futures', 'RSCAF', 'King Baudouin Stadium', '#6d28d9', '#ffffff', 66, { isReserveTeam: true, parentClubId: 'rsc-anderlecht', hasTopFlightLicense: false }],
  ['jong-genk', 'Jong Genk', 'Jong Genk', 'JGNK', 'Cegeka Arena', '#1d4ed8', '#ffffff', 66, { isReserveTeam: true, parentClubId: 'krc-genk', hasTopFlightLicense: false }],
  ['jong-kaa-gent', 'Jong KAA Gent', 'Jong Gent', 'JGNT', 'Planet Group Arena', '#1d4ed8', '#ffffff', 66, { isReserveTeam: true, parentClubId: 'kaa-gent', hasTopFlightLicense: false }],
];

// ============================================================================
// NETHERLANDS — EERSTE DIVISIE / KEUKEN KAMPIOEN DIVISIE (20)
// ============================================================================

const EERSTE_DIVISIE_SEEDS: readonly PyramidSeedTuple[] = [
  ['heracles-almelo', 'Heracles Almelo', 'Heracles', 'HER', 'Asito Stadion', '#111827', '#ffffff', 71, { pattern: 'stripes' }],
  ['nac-breda', 'NAC Breda', 'NAC Breda', 'NAC', 'Rat Verlegh Stadion', '#facc15', '#111827', 71, { pattern: 'sash' }],
  ['fc-volendam', 'FC Volendam', 'Volendam', 'VOL', 'Kras Stadion', '#f97316', '#111827', 70],
  ['almere-city', 'Almere City FC', 'Almere City', 'ALM', 'Yanmar Stadion', '#dc2626', '#ffffff', 70],
  ['rkc-waalwijk', 'RKC Waalwijk', 'RKC Waalwijk', 'RKC', 'Mandemakers Stadion', '#facc15', '#1d4ed8', 70],
  ['de-graafschap', 'De Graafschap', 'De Graafschap', 'GRA', 'De Vijverberg', '#1d4ed8', '#ffffff', 69, { pattern: 'hoops' }],
  ['roda-jc', 'Roda JC Kerkrade', 'Roda JC', 'ROD', 'Parkstad Limburg Stadion', '#facc15', '#111827', 69],
  ['fc-emmen', 'FC Emmen', 'FC Emmen', 'EMM', 'De Oude Meerdijk', '#dc2626', '#ffffff', 69],
  ['fc-dordrecht', 'FC Dordrecht', 'Dordrecht', 'DOR', 'Matchoholic Stadion', '#15803d', '#ffffff', 68],
  ['vitesse', 'Vitesse', 'Vitesse', 'VIT', 'GelreDome', '#facc15', '#111827', 68, { pattern: 'stripes' }],
  ['vvv-venlo', 'VVV-Venlo', 'VVV-Venlo', 'VVV', 'Covebo Stadion - De Koel', '#facc15', '#111827', 68],
  ['fc-den-bosch', 'FC Den Bosch', 'Den Bosch', 'DBO', 'Stadion De Vliert', '#1d4ed8', '#ffffff', 67],
  ['fc-eindhoven', 'FC Eindhoven', 'FC Eindhoven', 'EIN', 'Jan Louwers Stadion', '#1d4ed8', '#ffffff', 67],
  ['helmond-sport', 'Helmond Sport', 'Helmond', 'HEL', 'GS Staalwerken Stadion', '#dc2626', '#111827', 67],
  ['mvv-maastricht', 'MVV Maastricht', 'MVV', 'MVV', 'De Geusselt', '#dc2626', '#ffffff', 67],
  ['top-oss', 'TOP Oss', 'TOP Oss', 'OSS', 'Frans Heesen Stadion', '#dc2626', '#ffffff', 66],
  ['jong-ajax', 'Jong Ajax', 'Jong Ajax', 'JAJ', 'Sportpark De Toekomst', '#ffffff', '#dc2626', 69, { isReserveTeam: true, parentClubId: 'ajax' }],
  ['jong-psv', 'Jong PSV', 'Jong PSV', 'JPSV', 'De Herdgang', '#dc2626', '#ffffff', 68, { pattern: 'stripes', isReserveTeam: true, parentClubId: 'psv-eindhoven' }],
  ['jong-az', 'Jong AZ', 'Jong AZ', 'JAZ', 'AFAS Trainingscomplex', '#dc2626', '#ffffff', 68, { isReserveTeam: true, parentClubId: 'az-alkmaar' }],
  ['jong-fc-utrecht', 'Jong FC Utrecht', 'Jong Utrecht', 'JUT', 'Sportcomplex Zoudenbalch', '#dc2626', '#ffffff', 66, { isReserveTeam: true, parentClubId: 'fc-utrecht' }],
];

// ============================================================================
// TURKEY — TFF 1. LİG (20)
// ============================================================================

const TFF_1_LIG_SEEDS: readonly PyramidSeedTuple[] = [
  ['antalyaspor', 'Antalyaspor', 'Antalyaspor', 'ANT', 'Corendon Airlines Park', '#dc2626', '#ffffff', 72],
  ['kayserispor', 'Kayserispor', 'Kayserispor', 'KAY', 'RHG Enertürk Enerji Stadyumu', '#facc15', '#dc2626', 72],
  ['fatih-karagumruk', 'Fatih Karagümrük', 'Karagümrük', 'FKG', 'Atatürk Olympic Stadium', '#dc2626', '#111827', 71, { pattern: 'stripes' }],
  ['sivasspor', 'Sivasspor', 'Sivasspor', 'SIV', 'BG Grup 4 Eylül Stadyumu', '#dc2626', '#ffffff', 71],
  ['hatayspor', 'Hatayspor', 'Hatayspor', 'HAT', 'Mersin Stadium', '#7f1d1d', '#ffffff', 70],
  ['adana-demirspor', 'Adana Demirspor', 'Adana Demir', 'ADS', 'Yeni Adana Stadyumu', '#1e3a8a', '#38bdf8', 70, { pattern: 'stripes' }],
  ['bodrum-fk', 'Bodrum FK', 'Bodrum FK', 'BOD', 'Grey Beton Bodrum Stadyumu', '#15803d', '#ffffff', 70],
  ['pendikspor', 'Pendikspor', 'Pendikspor', 'PEN', 'Pendik Stadyumu', '#dc2626', '#ffffff', 69],
  ['bandirmaspor', 'Bandırmaspor', 'Bandırmaspor', 'BAN', 'Bandırma 17 Eylül Stadyumu', '#7f1d1d', '#ffffff', 69],
  ['sakaryaspor', 'Sakaryaspor', 'Sakaryaspor', 'SAK', 'Yeni Sakarya Atatürk Stadyumu', '#15803d', '#111827', 69],
  ['bursaspor', 'Bursaspor', 'Bursaspor', 'BUR', 'Yüzüncü Yıl Atatürk Stadyumu', '#15803d', '#ffffff', 69],
  ['boluspor', 'Boluspor', 'Boluspor', 'BOL', 'Bolu Atatürk Stadyumu', '#dc2626', '#ffffff', 68],
  ['manisa-fk', 'Manisa FK', 'Manisa FK', 'MAN', 'Manisa 19 Mayıs Stadyumu', '#111827', '#ffffff', 68],
  ['igdir-fk', 'Iğdır FK', 'Iğdır FK', 'IGD', 'Iğdır Şehir Stadyumu', '#15803d', '#ffffff', 68],
  ['sariyer', 'Sarıyer SK', 'Sarıyer', 'SAR', 'Yusuf Ziya Öniş Stadyumu', '#1e3a8a', '#ffffff', 67],
  ['vanspor-fk', 'Vanspor FK', 'Vanspor', 'VAN', 'Van Atatürk Şehir Stadyumu', '#dc2626', '#111827', 67],
  ['serik-belediyespor', 'Serik Belediyespor', 'Serik Bld', 'SER', 'Serik İsmail Oğan Stadyumu', '#15803d', '#ffffff', 66],
  ['batman-petrolspor', 'Batman Petrolspor', 'Batman Petrol', 'BAT', 'Batman Yeni Şehir Stadyumu', '#dc2626', '#ffffff', 66],
  ['muglaspor', 'Muğlaspor', 'Muğlaspor', 'MUG', 'Muğla Atatürk Stadyumu', '#15803d', '#ffffff', 65],
  ['mardin-1969', 'Mardin 1969 Spor', 'Mardin 1969', 'MAR', '21 Kasım Şehir Stadyumu', '#dc2626', '#1e3a8a', 65],
];

// ============================================================================
// GREECE — SUPER LEAGUE GREECE 2 (16)
// ============================================================================

const SUPER_LEAGUE_2_GREECE_SEEDS: readonly PyramidSeedTuple[] = [
  ['panserraikos', 'Panserraikos FC', 'Panserraikos', 'PNS', 'Serres Municipal Stadium', '#dc2626', '#ffffff', 69],
  ['ael-larissa', 'AEL Larissa', 'AEL Larissa', 'AEL', 'AEL FC Arena', '#7f1d1d', '#ffffff', 69],
  ['athens-kallithea', 'Athens Kallithea FC', 'Kallithea', 'KAL', 'Grigoris Lambrakis Stadium', '#1e3a8a', '#ffffff', 68],
  ['panionios', 'Panionios GSS', 'Panionios', 'PAN', 'Nea Smyrni Stadium', '#dc2626', '#1d4ed8', 68, { pattern: 'stripes' }],
  ['niki-volos', 'Niki Volos FC', 'Niki Volos', 'NIK', 'Panthessaliko Stadium', '#1d4ed8', '#ffffff', 66],
  ['anagennisi-karditsas', 'Anagennisi Karditsas', 'Karditsa', 'KAR', 'Municipal Stadium of Karditsa', '#facc15', '#111827', 66],
  ['apollon-kalamarias', 'Apollon Kalamarias', 'Apollon Kal.', 'APO', 'Kalamaria Stadium', '#dc2626', '#111827', 65],
  ['panthrakikos', 'Panthrakikos FC', 'Panthrakikos', 'PTH', 'Komotini Municipal Stadium', '#15803d', '#ffffff', 65],
  ['olympiacos-b', 'Olympiacos B', 'Olympiacos B', 'OLYB', 'Rentis Training Centre', '#dc2626', '#ffffff', 66, { pattern: 'stripes', isReserveTeam: true, parentClubId: 'olympiacos' }],
  ['paok-b', 'PAOK B', 'PAOK B', 'PAOKB', 'Makedonikos Stadium', '#111827', '#ffffff', 66, { pattern: 'stripes', isReserveTeam: true, parentClubId: 'paok' }],
  ['asteras-tripolis-b', 'Asteras Tripolis B', 'Asteras B', 'ASTB', 'Theodoros Kolokotronis Stadium', '#facc15', '#1d4ed8', 64, { isReserveTeam: true, parentClubId: 'asteras-tripolis' }],
  ['hellas-syros', 'Hellas Syros', 'Hellas Syros', 'SYR', 'Ermoupoli Municipal Stadium', '#0284c7', '#ffffff', 64],
  ['gs-marko', 'GS Marko', 'Marko', 'MRK', 'Markopoulo Municipal Stadium', '#15803d', '#ffffff', 64],
  ['nestos-chrysoupoli', 'Nestos Chrysoupoli', 'Nestos', 'NES', 'Chrysoupoli Municipal Stadium', '#1d4ed8', '#ffffff', 63],
  ['pas-pyrgos', 'PAS Pyrgos', 'PAS Pyrgos', 'PYR', 'Pyrgos Municipal Stadium', '#dc2626', '#ffffff', 63],
  ['aps-zakynthos', 'APS Zakynthos', 'Zakynthos', 'ZAK', 'Zakynthos Municipal Stadium', '#facc15', '#1d4ed8', 63],
];

// ============================================================================
// SAUDI ARABIA — SAUDI FIRST DIVISION LEAGUE (18)
// ============================================================================

const SAUDI_FIRST_DIVISION_SEEDS: readonly PyramidSeedTuple[] = [
  ['damac-fc', 'Damac FC', 'Damac', 'DAM', 'Prince Sultan bin Abdul Aziz Stadium', '#facc15', '#dc2626', 71],
  ['al-akhdood', 'Al-Akhdood Club', 'Al-Akhdood', 'AKH', 'Prince Hathloul bin Abdulaziz Sports City', '#1d4ed8', '#ffffff', 70],
  ['al-raed', 'Al-Raed SFC', 'Al-Raed', 'RAE', 'Al-Raed Club Stadium', '#dc2626', '#111827', 70],
  ['al-oroubah', 'Al-Oroubah FC', 'Al-Oroubah', 'ORO', 'Al-Jouf University Stadium', '#facc15', '#1e3a8a', 69],
  ['al-wahda-mecca', 'Al-Wahda Club', 'Al-Wahda', 'WAH', 'King Abdul Aziz Stadium', '#dc2626', '#ffffff', 69],
  ['al-tai', 'Al-Tai FC', 'Al-Tai', 'TAI', 'Prince Abdul Aziz bin Musa’ed Stadium', '#64748b', '#ffffff', 69],
  ['al-adalah', 'Al-Adalah FC', 'Al-Adalah', 'ADA', 'Prince Abdullah bin Jalawi Stadium', '#dc2626', '#111827', 68],
  ['al-jabalain', 'Al-Jabalain FC', 'Al-Jabalain', 'JAB', 'Prince Abdul Aziz bin Musa’ed Stadium', '#7f1d1d', '#ffffff', 68],
  ['al-ula', 'Al-Ula FC', 'Al-Ula', 'ULA', 'Prince Mohammed bin Abdulaziz Stadium', '#f59e0b', '#0f172a', 69],
  ['al-najma-ksa', 'Al-Najma SC', 'Al-Najma', 'NAJ', 'Department of Education Stadium', '#15803d', '#ffffff', 67],
  ['al-bukiryah', 'Al-Bukiryah FC', 'Al-Bukiryah', 'BUK', 'Al-Bukiryah Club Stadium', '#7f1d1d', '#ffffff', 67],
  ['al-jandal', 'Al-Jandal SC', 'Al-Jandal', 'JAN', 'Al-Oroubah Club Stadium', '#1d4ed8', '#ffffff', 66],
  ['jeddah-club', 'Jeddah Club', 'Jeddah Club', 'JED', 'King Abdullah Sports City Reserve', '#dc2626', '#1e3a8a', 66],
  ['hajer-fc', 'Hajer FC', 'Hajer', 'HAJ', 'Hajer Club Stadium', '#111827', '#ffffff', 66],
  ['al-zulfi', 'Al-Zulfi FC', 'Al-Zulfi', 'ZUL', 'Al-Zulfi Club Stadium', '#15803d', '#f97316', 65],
  ['al-anwar', 'Al-Anwar Club', 'Al-Anwar', 'ANW', 'Al-Anwar Club Stadium', '#1d4ed8', '#facc15', 65],
  ['al-jeel', 'Al-Jeel Club', 'Al-Jeel', 'JEE', 'Prince Abdullah bin Jalawi Stadium', '#dc2626', '#ffffff', 65],
  ['al-saqer', 'Al-Saqer FC', 'Al-Saqer', 'SAQ', 'King Abdullah Sport City Stadium', '#15803d', '#ffffff', 65],
];

export const PYRAMID_CLUBS: readonly ClubMeta[] = [
  ...buildDivisionClubs('efl-championship', 'England', 2, '2026/27 EFL Championship', EFL_CHAMPIONSHIP_SEEDS),
  ...buildDivisionClubs('efl-league-one', 'England', 3, '2026/27 EFL League One', EFL_LEAGUE_ONE_SEEDS),
  ...buildDivisionClubs('efl-league-two', 'England', 4, '2026/27 EFL League Two', EFL_LEAGUE_TWO_SEEDS),
  ...buildDivisionClubs('segunda-division', 'Spain', 2, '2026/27 Segunda División', SEGUNDA_DIVISION_SEEDS),
  ...buildDivisionClubs('primera-federacion-g1', 'Spain', 3, '2026/27 Primera Federación Group 1', PRIMERA_FED_G1_SEEDS, 'G1'),
  ...buildDivisionClubs('primera-federacion-g2', 'Spain', 3, '2026/27 Primera Federación Group 2', PRIMERA_FED_G2_SEEDS, 'G2'),
  ...buildDivisionClubs('2-bundesliga', 'Germany', 2, '2026/27 2. Bundesliga', BUNDESLIGA_2_SEEDS),
  ...buildDivisionClubs('3-liga', 'Germany', 3, '2026/27 3. Liga', LIGA_3_SEEDS),
  ...buildDivisionClubs('serie-b', 'Italy', 2, '2026/27 Serie B', SERIE_B_SEEDS),
  ...buildDivisionClubs('serie-c-a', 'Italy', 3, '2026/27 Serie C Girone A', SERIE_C_A_SEEDS, 'A'),
  ...buildDivisionClubs('serie-c-b', 'Italy', 3, '2026/27 Serie C Girone B', SERIE_C_B_SEEDS, 'B'),
  ...buildDivisionClubs('serie-c-c', 'Italy', 3, '2026/27 Serie C Girone C', SERIE_C_C_SEEDS, 'C'),
  ...buildDivisionClubs('ligue-2', 'France', 2, '2026/27 Ligue 2', LIGUE_2_SEEDS),
  ...buildDivisionClubs('championnat-national', 'France', 3, '2026/27 Championnat National / Ligue 3', CHAMPIONNAT_NATIONAL_SEEDS),
  ...buildDivisionClubs('liga-portugal-2', 'Portugal', 2, '2026/27 Liga Portugal 2', LIGA_PORTUGAL_2_SEEDS),
  ...buildDivisionClubs('liga-3-a', 'Portugal', 3, '2026/27 Liga 3 Série A', LIGA_3_A_SEEDS, 'A'),
  ...buildDivisionClubs('liga-3-b', 'Portugal', 3, '2026/27 Liga 3 Série B', LIGA_3_B_SEEDS, 'B'),
  ...buildDivisionClubs('challenger-pro-league', 'Belgium', 2, '2026/27 Challenger Pro League', CHALLENGER_PRO_SEEDS),
  ...buildDivisionClubs('eerste-divisie', 'Netherlands', 2, '2026/27 Eerste Divisie', EERSTE_DIVISIE_SEEDS),
  ...buildDivisionClubs('tff-1-lig', 'Türkiye', 2, '2026/27 TFF 1. Lig', TFF_1_LIG_SEEDS),
  ...buildDivisionClubs('super-league-2-greece', 'Greece', 2, '2026/27 Super League Greece 2', SUPER_LEAGUE_2_GREECE_SEEDS),
  ...buildDivisionClubs('saudi-first-division', 'Saudi Arabia', 2, '2026/27 Saudi First Division League', SAUDI_FIRST_DIVISION_SEEDS),
];
