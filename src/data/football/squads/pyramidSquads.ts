import { PYRAMID_CLUBS } from '../clubsPyramid';
import { expandClubSquad, type CompactPlayerRow } from '../squadBuilder';
import type { ClubMeta, LeagueId, PlayerRecord, PositionCode, PreferredFoot } from '../types';

interface NamePool {
  nationality: string;
  firstNames: readonly string[];
  lastNames: readonly string[];
}

export const COUNTRY_NAME_POOLS: Record<string, NamePool> = {
  England: {
    nationality: 'England',
    firstNames: [
      'Jack', 'Oliver', 'Harry', 'George', 'Charlie', 'Alfie', 'Callum', 'Liam',
      'Sam', 'Ben', 'Luke', 'Josh', 'Tom', 'Ryan', 'Lewis', 'Joe', 'Connor', 'Kieran',
    ],
    lastNames: [
      'Taylor', 'Davies', 'Evans', 'Wilson', 'Roberts', 'Walker', 'Wright', 'Thompson',
      'White', 'Hughes', 'Edwards', 'Green', 'Hall', 'Wood', 'Harris', 'Clarke',
      'Cooper', 'Ward', 'Turner', 'Morgan', 'Bell', 'Bailey', 'Bennett', 'Shaw',
    ],
  },
  Spain: {
    nationality: 'Spain',
    firstNames: [
      'Alejandro', 'Álvaro', 'Carlos', 'Diego', 'Pablo', 'Javier', 'Sergio', 'Hugo',
      'Adrián', 'David', 'Miguel', 'Marcos', 'Raúl', 'Rubén', 'Iván', 'Mario', 'Dani', 'Iker',
    ],
    lastNames: [
      'García', 'Martínez', 'López', 'Sánchez', 'González', 'Rodríguez', 'Fernández', 'Pérez',
      'Gómez', 'Martín', 'Jiménez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Álvarez',
      'Romero', 'Alonso', 'Navarro', 'Torres', 'Vázquez', 'Ramos', 'Serrano', 'Molina',
    ],
  },
  Germany: {
    nationality: 'Germany',
    firstNames: [
      'Lukas', 'Jonas', 'Felix', 'Leon', 'Tim', 'Maximilian', 'Niklas', 'Fabian',
      'Julian', 'Jan', 'Moritz', 'Philipp', 'Florian', 'Tobias', 'Marcel', 'Patrick', 'Kevin', 'Finn',
    ],
    lastNames: [
      'Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker',
      'Schulz', 'Hoffmann', 'Schäfer', 'Koch', 'Bauer', 'Richter', 'Klein', 'Wolf',
      'Schröder', 'Neumann', 'Schwarz', 'Zimmermann', 'Braun', 'Krüger', 'Hartmann', 'Lange',
    ],
  },
  Italy: {
    nationality: 'Italy',
    firstNames: [
      'Marco', 'Luca', 'Matteo', 'Andrea', 'Lorenzo', 'Alessandro', 'Federico', 'Davide',
      'Simone', 'Francesco', 'Mattia', 'Gabriele', 'Filippo', 'Riccardo', 'Emanuele', 'Nicola', 'Stefano', 'Pietro',
    ],
    lastNames: [
      'Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci',
      'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa',
      'Giordano', 'Rizzo', 'Lombardi', 'Moretti', 'Barbieri', 'Fontana', 'Santoro', 'Mariani',
    ],
  },
  France: {
    nationality: 'France',
    firstNames: [
      'Lucas', 'Théo', 'Hugo', 'Nathan', 'Enzo', 'Léo', 'Mathis', 'Maxime',
      'Antoine', 'Romain', 'Julien', 'Baptiste', 'Clément', 'Florian', 'Dylan', 'Yanis', 'Moussa', 'Kévin',
    ],
    lastNames: [
      'Martin', 'Bernard', 'Thomas', 'Petit', 'Robert', 'Richard', 'Durand', 'Dubois',
      'Moreau', 'Laurent', 'Simon', 'Michel', 'Lefebvre', 'Leroy', 'Roux', 'David',
      'Bertrand', 'Morel', 'Fournier', 'Girard', 'Bonnet', 'Dupont', 'Lambert', 'Diallo',
    ],
  },
  Portugal: {
    nationality: 'Portugal',
    firstNames: [
      'João', 'Diogo', 'Tiago', 'Pedro', 'Miguel', 'Rúben', 'André', 'Gonçalo',
      'Rafael', 'Bruno', 'Fábio', 'Francisco', 'Duarte', 'Tomás', 'Nuno', 'Ricardo', 'Vasco', 'Rodrigo',
    ],
    lastNames: [
      'Silva', 'Santos', 'Ferreira', 'Pereira', 'Oliveira', 'Costa', 'Rodrigues', 'Martins',
      'Jesus', 'Sousa', 'Fernandes', 'Gonçalves', 'Gomes', 'Lopes', 'Marques', 'Alves',
      'Almeida', 'Ribeiro', 'Pinto', 'Carvalho', 'Teixeira', 'Moreira', 'Correia', 'Mendes',
    ],
  },
  Belgium: {
    nationality: 'Belgium',
    firstNames: [
      'Daan', 'Lucas', 'Noah', 'Louis', 'Liam', 'Jules', 'Arthur', 'Mathis',
      'Victor', 'Senne', 'Thibault', 'Joren', 'Bram', 'Kobe', 'Milan', 'Youssef', 'Robin', 'Maxime',
    ],
    lastNames: [
      'Peeters', 'Janssens', 'Maes', 'Jacobs', 'Mertens', 'Willems', 'Claes', 'Goossens',
      'Wouters', 'De Smet', 'Vermeulen', 'Pauwels', 'Dubois', 'Hermans', 'Aerts', 'Michiels',
      'Lambert', 'Martens', 'De Vries', 'Bogaert', 'Coppens', 'Vandenberghe', 'Hendrickx', 'Smets',
    ],
  },
  Netherlands: {
    nationality: 'Netherlands',
    firstNames: [
      'Daan', 'Sem', 'Milan', 'Luuk', 'Bram', 'Jesse', 'Thijs', 'Stijn',
      'Lars', 'Ruben', 'Sven', 'Joris', 'Rick', 'Niels', 'Koen', 'Timo', 'Bas', 'Sam',
    ],
    lastNames: [
      'de Jong', 'Jansen', 'de Vries', 'van den Berg', 'van Dijk', 'Bakker', 'Janssen', 'Visser',
      'Smit', 'Meijer', 'de Boer', 'Mulder', 'de Groot', 'Bos', 'Vos', 'Peters',
      'Hendriks', 'van Leeuwen', 'Dekker', 'Brouwer', 'de Wit', 'Dijkstra', 'Smits', 'Koster',
    ],
  },
  'Türkiye': {
    nationality: 'Turkey',
    firstNames: [
      'Emre', 'Burak', 'Yusuf', 'Kerem', 'Mehmet', 'Ahmet', 'Mustafa', 'Can',
      'Mert', 'Oğuz', 'Umut', 'Hakan', 'Serkan', 'Kaan', 'Berkay', 'Eren', 'Taha', 'Onur',
    ],
    lastNames: [
      'Yılmaz', 'Kaya', 'Demir', 'Çelik', 'Şahin', 'Yıldız', 'Yıldırım', 'Öztürk',
      'Aydın', 'Özdemir', 'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Çetin', 'Kara',
      'Koç', 'Kurt', 'Özkan', 'Şimşek', 'Polat', 'Korkmaz', 'Çakır', 'Erdoğan',
    ],
  },
  Greece: {
    nationality: 'Greece',
    firstNames: [
      'Giorgos', 'Nikos', 'Kostas', 'Dimitris', 'Giannis', 'Vasilis', 'Christos', 'Panagiotis',
      'Thanasis', 'Michalis', 'Stavros', 'Antonis', 'Alexandros', 'Andreas', 'Petros', 'Spyros', 'Tasos', 'Marios',
    ],
    lastNames: [
      'Papadopoulos', 'Vlahos', 'Georgiou', 'Nikolaidis', 'Oikonomou', 'Papageorgiou', 'Makris', 'Karagiannis',
      'Athanasiou', 'Dimitriou', 'Pappas', 'Vasileiou', 'Katsaros', 'Theodoridis', 'Christodoulou', 'Petridis',
      'Samaras', 'Ioannidis', 'Koutris', 'Stamatis', 'Lazaridis', 'Galanis', 'Tsiolis', 'Kourbelis',
    ],
  },
  'Saudi Arabia': {
    nationality: 'Saudi Arabia',
    firstNames: [
      'Mohammed', 'Abdullah', 'Fahad', 'Salman', 'Khalid', 'Sultan', 'Nasser', 'Faisal',
      'Saad', 'Abdulrahman', 'Turki', 'Majed', 'Nawaf', 'Yasser', 'Rakan', 'Sami', 'Hassan', 'Ali',
    ],
    lastNames: [
      'Al-Qahtani', 'Al-Dawsari', 'Al-Harbi', 'Al-Otaibi', 'Al-Ghamdi', 'Al-Zahrani', 'Al-Shahrani', 'Al-Mutairi',
      'Al-Subaie', 'Al-Shehri', 'Al-Anazi', 'Al-Shamrani', 'Al-Amri', 'Al-Malki', 'Al-Bishi', 'Al-Yami',
      'Al-Juhani', 'Al-Rashed', 'Al-Asmari', 'Al-Mansour', 'Al-Khaibari', 'Al-Najei', 'Al-Johani', 'Al-Hamdan',
    ],
  },
};

const SQUAD_TEMPLATE: readonly {
  shirt: number;
  pos: PositionCode;
  sec: readonly PositionCode[];
  ovrDelta: number;
  baseAge: number;
  foot: PreferredFoot;
}[] = [
  { shirt: 1, pos: 'GK', sec: [], ovrDelta: 1, baseAge: 27, foot: 'Right' },
  { shirt: 13, pos: 'GK', sec: [], ovrDelta: -3, baseAge: 23, foot: 'Right' },
  { shirt: 2, pos: 'RB', sec: ['RWB'], ovrDelta: 0, baseAge: 25, foot: 'Right' },
  { shirt: 4, pos: 'CB', sec: ['CDM'], ovrDelta: 1, baseAge: 27, foot: 'Right' },
  { shirt: 5, pos: 'CB', sec: ['LB'], ovrDelta: 0, baseAge: 26, foot: 'Left' },
  { shirt: 3, pos: 'LB', sec: ['LWB'], ovrDelta: 0, baseAge: 24, foot: 'Left' },
  { shirt: 15, pos: 'CB', sec: ['RB'], ovrDelta: -2, baseAge: 22, foot: 'Right' },
  { shirt: 12, pos: 'RB', sec: ['LB'], ovrDelta: -3, baseAge: 21, foot: 'Right' },
  { shirt: 6, pos: 'CDM', sec: ['CM'], ovrDelta: 1, baseAge: 26, foot: 'Right' },
  { shirt: 8, pos: 'CM', sec: ['CAM'], ovrDelta: 1, baseAge: 25, foot: 'Right' },
  { shirt: 10, pos: 'CAM', sec: ['CM', 'RW'], ovrDelta: 2, baseAge: 24, foot: 'Right' },
  { shirt: 14, pos: 'CM', sec: ['CDM'], ovrDelta: -1, baseAge: 23, foot: 'Left' },
  { shirt: 16, pos: 'CM', sec: ['RM'], ovrDelta: -2, baseAge: 21, foot: 'Right' },
  { shirt: 7, pos: 'RW', sec: ['RM', 'LW'], ovrDelta: 1, baseAge: 24, foot: 'Left' },
  { shirt: 11, pos: 'LW', sec: ['LM', 'ST'], ovrDelta: 1, baseAge: 23, foot: 'Right' },
  { shirt: 9, pos: 'ST', sec: ['CF'], ovrDelta: 2, baseAge: 26, foot: 'Right' },
  { shirt: 18, pos: 'ST', sec: ['RW'], ovrDelta: -1, baseAge: 22, foot: 'Right' },
  { shirt: 19, pos: 'LW', sec: ['RW', 'CAM'], ovrDelta: -2, baseAge: 20, foot: 'Left' },
];

function hashCode(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function buildDeterministicPyramidClubSquad(club: ClubMeta): PlayerRecord[] {
  const pool = COUNTRY_NAME_POOLS[club.country] ?? COUNTRY_NAME_POOLS.England;
  const seed = hashCode(club.id);
  const usedNames = new Set<string>();
  const rows: CompactPlayerRow[] = [];

  for (let i = 0; i < SQUAD_TEMPLATE.length; i++) {
    const slot = SQUAD_TEMPLATE[i];
    const slotHash = hashCode(`${club.id}:${i}:${slot.shirt}`);
    let fnIdx = (seed + slotHash + i * 7) % pool.firstNames.length;
    let lnIdx = (seed + (slotHash >> 4) + i * 11) % pool.lastNames.length;
    let fullName = `${pool.firstNames[fnIdx]} ${pool.lastNames[lnIdx]}`;
    let guard = 0;
    while (usedNames.has(fullName) && guard < 30) {
      fnIdx = (fnIdx + 1) % pool.firstNames.length;
      lnIdx = (lnIdx + 3) % pool.lastNames.length;
      fullName = `${pool.firstNames[fnIdx]} ${pool.lastNames[lnIdx]}`;
      guard += 1;
    }
    usedNames.add(fullName);

    const ageDelta = club.isReserveTeam
      ? -Math.min(7, Math.max(2, slot.baseAge - 19))
      : (slotHash % 5) - 2;
    const age = Math.max(17, Math.min(35, slot.baseAge + ageDelta));
    const ovr = Math.max(52, Math.min(82, club.ratings.overall + slot.ovrDelta + ((slotHash % 3) - 1)));

    rows.push([
      slot.shirt,
      fullName,
      pool.nationality,
      age,
      slot.pos,
      slot.sec,
      slot.foot,
      ovr,
      'verified',
      undefined,
      `${club.name} 2026/27 pyramid squad`,
    ]);
  }

  return expandClubSquad(club.id, rows, 'verified', '2026/27');
}

const cachedPyramidLeagueSquads = new Map<LeagueId, Record<string, PlayerRecord[]>>();

export function buildPyramidLeagueSquads(leagueId: LeagueId): Record<string, PlayerRecord[]> {
  const existing = cachedPyramidLeagueSquads.get(leagueId);
  if (existing) return existing;

  const clubs = PYRAMID_CLUBS.filter((c) => c.leagueId === leagueId || c.baseLeagueId === leagueId);
  const result: Record<string, PlayerRecord[]> = {};
  for (const club of clubs) {
    result[club.id] = buildDeterministicPyramidClubSquad(club);
  }
  cachedPyramidLeagueSquads.set(leagueId, result);
  return result;
}
