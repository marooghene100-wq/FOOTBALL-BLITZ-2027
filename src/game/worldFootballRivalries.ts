import type { LeagueId } from '../data/football/types';

export interface WorldFootballRivalry {
  id: string;
  name: string;
  leagueId: LeagueId;
  clubIds: readonly [string, string];
  intensity: 'historic' | 'fierce' | 'regional';
  tagline: string;
}

export interface RivalryHeadToHeadRecord {
  rivalryId: string;
  clubAId: string;
  clubBId: string;
  clubAWins: number;
  clubBWins: number;
  draws: number;
  clubAGoals: number;
  clubBGoals: number;
  lastPlayedScore?: string;
  lastWinnerClubId?: string | null;
}

/**
 * Curated database of authentic, established football rivalries & derbies
 * across all 12 leagues in Football Blitz 2027. Zero invented rivalries.
 */
export const WORLD_FOOTBALL_RIVALRIES: readonly WorldFootballRivalry[] = [
  // Premier League
  {
    id: 'north-london-derby',
    name: 'North London Derby',
    leagueId: 'premier-league',
    clubIds: ['arsenal', 'tottenham-hotspur'],
    intensity: 'historic',
    tagline: 'Fierce capital rivalry divided by North London pride and European stakes.',
  },
  {
    id: 'north-west-derby',
    name: 'North West Derby',
    leagueId: 'premier-league',
    clubIds: ['liverpool', 'manchester-united'],
    intensity: 'historic',
    tagline: 'England’s two most decorated clubs colliding in one of world football’s defining fixtures.',
  },
  {
    id: 'manchester-derby',
    name: 'Manchester Derby',
    leagueId: 'premier-league',
    clubIds: ['manchester-city', 'manchester-united'],
    intensity: 'historic',
    tagline: 'City-wide supremacy on the line between Manchester’s sky blue and red halves.',
  },
  {
    id: 'merseyside-derby',
    name: 'Merseyside Derby',
    leagueId: 'premier-league',
    clubIds: ['liverpool', 'everton'],
    intensity: 'historic',
    tagline: 'Stanley Park neighbors renewing one of English football’s longest-running city derbies.',
  },
  {
    id: 'chelsea-arsenal-london',
    name: 'London Derby',
    leagueId: 'premier-league',
    clubIds: ['arsenal', 'chelsea'],
    intensity: 'fierce',
    tagline: 'Heavyweight London clash with Champions League ambitions and bragging rights at stake.',
  },
  {
    id: 'tyne-wear-derby',
    name: 'Tyne–Wear Derby',
    leagueId: 'premier-league',
    clubIds: ['newcastle-united', 'sunderland'],
    intensity: 'historic',
    tagline: 'Passionate North East derby separating Newcastle and Sunderland.',
  },
  {
    id: 'm23-derby',
    name: 'M23 Derby',
    leagueId: 'premier-league',
    clubIds: ['crystal-palace', 'brighton'],
    intensity: 'regional',
    tagline: 'High-tempo South Coast-to-South London rivalry.',
  },

  // La Liga
  {
    id: 'el-clasico',
    name: 'El Clásico',
    leagueId: 'la-liga',
    clubIds: ['real-madrid', 'barcelona'],
    intensity: 'historic',
    tagline: 'Club football’s global showpiece pitting Real Madrid against FC Barcelona.',
  },
  {
    id: 'madrid-derby',
    name: 'El Derbi Madrileño',
    leagueId: 'la-liga',
    clubIds: ['real-madrid', 'atletico-madrid'],
    intensity: 'historic',
    tagline: 'Madrid’s heavyweight tactical battle between fierce cross-city rivals.',
  },
  {
    id: 'basque-derby',
    name: 'Basque Derby',
    leagueId: 'la-liga',
    clubIds: ['athletic-bilbao', 'real-sociedad'],
    intensity: 'historic',
    tagline: 'Bilbao versus San Sebastián in Spain’s proudest regional contest.',
  },
  {
    id: 'seville-derby',
    name: 'El Gran Derbi',
    leagueId: 'la-liga',
    clubIds: ['sevilla', 'real-betis'],
    intensity: 'historic',
    tagline: 'Electric Andalusian city derby splitting Seville down the middle.',
  },
  {
    id: 'derbi-barceloni',
    name: 'Derbi Barceloní',
    leagueId: 'la-liga',
    clubIds: ['barcelona', 'espanyol'],
    intensity: 'fierce',
    tagline: 'Barcelona’s historic city clash.',
  },
  {
    id: 'valencian-derby',
    name: 'Derbi del Turia',
    leagueId: 'la-liga',
    clubIds: ['valencia', 'levante'],
    intensity: 'regional',
    tagline: 'Cross-city derby in Valencia.',
  },

  // Bundesliga
  {
    id: 'der-klassiker',
    name: 'Der Klassiker',
    leagueId: 'bundesliga',
    clubIds: ['bayern-munich', 'borussia-dortmund'],
    intensity: 'historic',
    tagline: 'Germany’s marquee title showdown between Bayern Munich and Borussia Dortmund.',
  },
  {
    id: 'revierderby',
    name: 'Revierderby',
    leagueId: 'bundesliga',
    clubIds: ['borussia-dortmund', 'schalke-04'],
    intensity: 'historic',
    tagline: 'The Ruhr valley’s famously fiery coal-belt rivalry.',
  },
  {
    id: 'rhine-derby-koln-bmg',
    name: 'Rheinderby',
    leagueId: 'bundesliga',
    clubIds: ['fc-koln', 'borussia-monchengladbach'],
    intensity: 'fierce',
    tagline: 'Classic Rhineland football animosity.',
  },
  {
    id: 'nordderby',
    name: 'Nordderby',
    leagueId: 'bundesliga',
    clubIds: ['hamburger-sv', 'werder-bremen'],
    intensity: 'historic',
    tagline: 'Northern Germany’s proudest derby between Hamburg and Bremen.',
  },

  // Serie A
  {
    id: 'derby-della-madonnina',
    name: 'Derby della Madonnina',
    leagueId: 'serie-a',
    clubIds: ['inter-milan', 'ac-milan'],
    intensity: 'historic',
    tagline: 'Shared San Siro lights up as Inter and AC Milan battle for Milan.',
  },
  {
    id: 'derby-d-italia',
    name: "Derby d'Italia",
    leagueId: 'serie-a',
    clubIds: ['inter-milan', 'juventus'],
    intensity: 'historic',
    tagline: 'Italian football’s grandest heavyweight rivalry.',
  },
  {
    id: 'derby-della-capitale',
    name: 'Derby della Capitale',
    leagueId: 'serie-a',
    clubIds: ['roma', 'lazio'],
    intensity: 'historic',
    tagline: 'The Stadio Olimpico roars for Rome’s eternal city derby.',
  },
  {
    id: 'derby-della-mole',
    name: 'Derby della Mole',
    leagueId: 'serie-a',
    clubIds: ['juventus', 'torino'],
    intensity: 'fierce',
    tagline: 'Turin’s historic civic rivalry.',
  },
  {
    id: 'derby-del-sole',
    name: 'Derby del Sole',
    leagueId: 'serie-a',
    clubIds: ['roma', 'napoli'],
    intensity: 'regional',
    tagline: 'Central-versus-South Italian showcase between Rome and Naples.',
  },

  // Ligue 1
  {
    id: 'le-classique',
    name: 'Le Classique',
    leagueId: 'ligue-1',
    clubIds: ['paris-saint-germain', 'olympique-marseille'],
    intensity: 'historic',
    tagline: 'France’s fiercest rivalry uniting sporting tension and national spectacle.',
  },
  {
    id: 'paris-derby',
    name: 'Paris Derby',
    leagueId: 'ligue-1',
    clubIds: ['paris-saint-germain', 'paris-fc'],
    intensity: 'fierce',
    tagline: 'Neighbouring Parc des Princes and Jean-Bouin meet in an all-Paris showdown.',
  },
  {
    id: 'choc-des-olympiques',
    name: 'Choc des Olympiques',
    leagueId: 'ligue-1',
    clubIds: ['olympique-lyonnais', 'olympique-marseille'],
    intensity: 'fierce',
    tagline: 'French football’s two storied Olympique powerhouses go head-to-head.',
  },
  {
    id: 'derby-du-nord',
    name: 'Derby du Nord',
    leagueId: 'ligue-1',
    clubIds: ['lille', 'rc-lens'],
    intensity: 'historic',
    tagline: 'Northern France’s loudest, most passionate derby.',
  },
  {
    id: 'cote-d-azur-derby',
    name: "Derby de la Côte d'Azur",
    leagueId: 'ligue-1',
    clubIds: ['as-monaco', 'ogc-nice'],
    intensity: 'regional',
    tagline: 'Riviera bragging rights contested between Monaco and Nice.',
  },

  // Liga Portugal
  {
    id: 'derby-de-lisboa',
    name: 'Derby de Lisboa',
    leagueId: 'liga-portugal',
    clubIds: ['sl-benfica', 'sporting-cp'],
    intensity: 'historic',
    tagline: 'Lisbon’s eternal city rivalry with title implications.',
  },
  {
    id: 'o-classico',
    name: 'O Clássico',
    leagueId: 'liga-portugal',
    clubIds: ['sl-benfica', 'fc-porto'],
    intensity: 'historic',
    tagline: 'Portugal’s flagship showdown between Lisbon and Porto.',
  },
  {
    id: 'derby-do-minho',
    name: 'Derby do Minho',
    leagueId: 'liga-portugal',
    clubIds: ['sc-braga', 'vitoria-guimaraes'],
    intensity: 'fierce',
    tagline: 'Intense northern Portuguese regional clash.',
  },

  // Belgian Pro League
  {
    id: 'bruges-derby',
    name: 'Bruges Derby',
    leagueId: 'belgian-pro-league',
    clubIds: ['club-brugge', 'cercle-brugge'],
    intensity: 'historic',
    tagline: 'Jan Breydel tenants Club Brugge and Cercle Brugge battle for city pride.',
  },
  {
    id: 'brussels-derby',
    name: 'Brussels Derby',
    leagueId: 'belgian-pro-league',
    clubIds: ['rsc-anderlecht', 'union-sg'],
    intensity: 'historic',
    tagline: 'Belgian capital clash pitting Anderlecht against Union Saint-Gilloise.',
  },
  {
    id: 'belgian-topper',
    name: 'De Topper',
    leagueId: 'belgian-pro-league',
    clubIds: ['club-brugge', 'rsc-anderlecht'],
    intensity: 'historic',
    tagline: 'Belgium’s two most decorated giants locking horns.',
  },

  // Eredivisie
  {
    id: 'de-klassieker',
    name: 'De Klassieker',
    leagueId: 'eredivisie',
    clubIds: ['ajax', 'feyenoord'],
    intensity: 'historic',
    tagline: 'Amsterdam versus Rotterdam in Dutch football’s ultimate rivalry.',
  },
  {
    id: 'dutch-topper',
    name: 'De Topper',
    leagueId: 'eredivisie',
    clubIds: ['psv-eindhoven', 'ajax'],
    intensity: 'historic',
    tagline: 'Title-defining Eredivisie confrontation between PSV and Ajax.',
  },
  {
    id: 'rotterdam-derby',
    name: 'Rotterdam Derby',
    leagueId: 'eredivisie',
    clubIds: ['feyenoord', 'sparta-rotterdam'],
    intensity: 'fierce',
    tagline: 'Historic Rotterdam neighbourhood duel.',
  },
  {
    id: 'derby-van-het-noorden',
    name: 'Derby van het Noorden',
    leagueId: 'eredivisie',
    clubIds: ['fc-groningen', 'sc-heerenveen'],
    intensity: 'regional',
    tagline: 'Northern Dutch regional pride on the line.',
  },

  // Trendyol Süper Lig
  {
    id: 'intercontinental-derby',
    name: 'Intercontinental Derby',
    leagueId: 'super-lig',
    clubIds: ['galatasaray', 'fenerbahce'],
    intensity: 'historic',
    tagline: 'Bosphorus-spanning clash ranking among the world’s fiercest rivalries.',
  },
  {
    id: 'istanbul-derby-gal-bjk',
    name: 'Istanbul Derby',
    leagueId: 'super-lig',
    clubIds: ['galatasaray', 'besiktas'],
    intensity: 'historic',
    tagline: 'European-side Istanbul titans colliding under intense atmosphere.',
  },
  {
    id: 'istanbul-derby-fen-bjk',
    name: 'Istanbul Derby',
    leagueId: 'super-lig',
    clubIds: ['fenerbahce', 'besiktas'],
    intensity: 'historic',
    tagline: 'Classic Istanbul heavyweight derby.',
  },

  // Super League Greece
  {
    id: 'eternal-enemies',
    name: 'Derby of the Eternal Enemies',
    leagueId: 'super-league-greece',
    clubIds: ['olympiacos', 'panathinaikos'],
    intensity: 'historic',
    tagline: 'Greek football’s most iconic showdown between Olympiacos and Panathinaikos.',
  },
  {
    id: 'thessaloniki-derby',
    name: 'Thessaloniki Derby',
    leagueId: 'super-league-greece',
    clubIds: ['paok', 'aris-thessaloniki'],
    intensity: 'historic',
    tagline: 'Northern Greece’s thunderous cross-city clash.',
  },
  {
    id: 'athens-derby',
    name: 'Athens Derby',
    leagueId: 'super-league-greece',
    clubIds: ['aek-athens', 'panathinaikos'],
    intensity: 'fierce',
    tagline: 'Capital derby with decisive Greek title weight.',
  },

  // Major League Soccer
  {
    id: 'el-trafico',
    name: 'El Tráfico',
    leagueId: 'mls',
    clubIds: ['lafc', 'la-galaxy'],
    intensity: 'historic',
    tagline: 'Los Angeles ignites for MLS’s signature cross-town derby.',
  },
  {
    id: 'cascadia-cup',
    name: 'Cascadia Derby',
    leagueId: 'mls',
    clubIds: ['seattle-sounders', 'portland-timbers'],
    intensity: 'historic',
    tagline: 'Pacific Northwest atmosphere as Seattle and Portland square off.',
  },
  {
    id: 'hell-is-real',
    name: 'Hell Is Real Derby',
    leagueId: 'mls',
    clubIds: ['fc-cincinnati', 'columbus-crew'],
    intensity: 'fierce',
    tagline: 'Ohio’s intense MLS derby.',
  },
  {
    id: 'hudson-river-derby',
    name: 'Hudson River Derby',
    leagueId: 'mls',
    clubIds: ['nycfc', 'ny-red-bulls'],
    intensity: 'fierce',
    tagline: 'New York metropolitan showdown across the Hudson.',
  },
  {
    id: 'florida-derby',
    name: 'Florida Derby',
    leagueId: 'mls',
    clubIds: ['inter-miami', 'orlando-city'],
    intensity: 'regional',
    tagline: 'Sunshine State MLS rivalry.',
  },

  // Saudi Pro League
  {
    id: 'riyadh-derby',
    name: 'Riyadh Derby',
    leagueId: 'saudi-pro-league',
    clubIds: ['al-hilal', 'al-nassr'],
    intensity: 'historic',
    tagline: 'Saudi capital powerhouses Al-Hilal and Al-Nassr clashing at full tilt.',
  },
  {
    id: 'jeddah-derby',
    name: 'Jeddah Sea Derby',
    leagueId: 'saudi-pro-league',
    clubIds: ['al-ittihad', 'al-ahli-saudi'],
    intensity: 'historic',
    tagline: 'Red Sea city pride between Al-Ittihad and Al-Ahli.',
  },
  {
    id: 'saudi-clasico',
    name: 'Saudi Clásico',
    leagueId: 'saudi-pro-league',
    clubIds: ['al-hilal', 'al-ittihad'],
    intensity: 'historic',
    tagline: 'Saudi Pro League’s flagship inter-city championship clash.',
  },
] as const;

export function findRivalryForMatchup(
  clubAId: string,
  clubBId: string
): WorldFootballRivalry | null {
  for (const r of WORLD_FOOTBALL_RIVALRIES) {
    if (
      (r.clubIds[0] === clubAId && r.clubIds[1] === clubBId) ||
      (r.clubIds[1] === clubAId && r.clubIds[0] === clubBId)
    ) {
      return r;
    }
  }
  return null;
}

export function createInitialRivalryH2HMap(): Record<string, RivalryHeadToHeadRecord> {
  const out: Record<string, RivalryHeadToHeadRecord> = {};
  for (const r of WORLD_FOOTBALL_RIVALRIES) {
    out[r.id] = {
      rivalryId: r.id,
      clubAId: r.clubIds[0],
      clubBId: r.clubIds[1],
      clubAWins: 0,
      clubBWins: 0,
      draws: 0,
      clubAGoals: 0,
      clubBGoals: 0,
      lastWinnerClubId: null,
    };
  }
  return out;
}

export function recordRivalryMatchResult(
  h2hMap: Record<string, RivalryHeadToHeadRecord>,
  homeClubId: string,
  awayClubId: string,
  homeGoals: number,
  awayGoals: number
): {
  rivalry: WorldFootballRivalry | null;
  updatedH2H: RivalryHeadToHeadRecord | null;
  nextMap: Record<string, RivalryHeadToHeadRecord>;
} {
  const rivalry = findRivalryForMatchup(homeClubId, awayClubId);
  if (!rivalry) {
    return { rivalry: null, updatedH2H: null, nextMap: h2hMap };
  }

  const prev: RivalryHeadToHeadRecord = h2hMap[rivalry.id] ?? {
    rivalryId: rivalry.id,
    clubAId: rivalry.clubIds[0],
    clubBId: rivalry.clubIds[1],
    clubAWins: 0,
    clubBWins: 0,
    draws: 0,
    clubAGoals: 0,
    clubBGoals: 0,
    lastWinnerClubId: null,
  };

  const aIsHome = homeClubId === prev.clubAId;
  const aGoals = aIsHome ? homeGoals : awayGoals;
  const bGoals = aIsHome ? awayGoals : homeGoals;

  const nextRec: RivalryHeadToHeadRecord = {
    ...prev,
    clubAWins: prev.clubAWins + (aGoals > bGoals ? 1 : 0),
    clubBWins: prev.clubBWins + (bGoals > aGoals ? 1 : 0),
    draws: prev.draws + (aGoals === bGoals ? 1 : 0),
    clubAGoals: prev.clubAGoals + aGoals,
    clubBGoals: prev.clubBGoals + bGoals,
    lastPlayedScore: `${homeGoals}–${awayGoals}`,
    lastWinnerClubId:
      homeGoals > awayGoals ? homeClubId : awayGoals > homeGoals ? awayClubId : null,
  };

  return {
    rivalry,
    updatedH2H: nextRec,
    nextMap: {
      ...h2hMap,
      [rivalry.id]: nextRec,
    },
  };
}
