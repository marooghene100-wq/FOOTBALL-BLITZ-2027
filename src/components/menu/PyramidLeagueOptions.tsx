import React from 'react';
import { LEAGUES } from '../../data/football/leagues';
import type { LeagueId, LeagueMeta } from '../../data/football/types';

interface PyramidLeagueOptionsProps {
  userLeagueId?: LeagueId | null;
  optionClassName?: string;
}

const COUNTRY_ORDER: readonly string[] = [
  'England',
  'Spain',
  'Germany',
  'Italy',
  'France',
  'Portugal',
  'Belgium',
  'Netherlands',
  'Turkey',
  'Greece',
  'Saudi Arabia',
  'United States',
];

function groupLeaguesByCountry(): Array<{ country: string; leagues: LeagueMeta[] }> {
  const map = new Map<string, LeagueMeta[]>();
  for (const lg of LEAGUES) {
    const arr = map.get(lg.country) ?? [];
    arr.push(lg);
    map.set(lg.country, arr);
  }
  const ordered: Array<{ country: string; leagues: LeagueMeta[] }> = [];
  for (const country of COUNTRY_ORDER) {
    const list = map.get(country);
    if (list && list.length > 0) {
      ordered.push({
        country,
        leagues: [...list].sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name)),
      });
      map.delete(country);
    }
  }
  for (const [country, list] of map.entries()) {
    ordered.push({
      country,
      leagues: [...list].sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name)),
    });
  }
  return ordered;
}

const GROUPED_PYRAMID_LEAGUES = groupLeaguesByCountry();

export const PyramidLeagueOptions: React.FC<PyramidLeagueOptionsProps> = ({
  userLeagueId = null,
  optionClassName,
}) => {
  return (
    <>
      {GROUPED_PYRAMID_LEAGUES.map((group) => (
        <optgroup
          key={group.country}
          label={`${group.country} (${group.leagues.length} ${group.leagues.length === 1 ? 'Division' : 'Divisions'})`}
          className={optionClassName}
        >
          {group.leagues.map((lg) => (
            <option key={lg.id} value={lg.id} className={optionClassName}>
              {`T${lg.tier} · ${lg.name}${lg.isClosed ? ' [Closed]' : ''}${
                lg.id === userLeagueId ? ' · YOUR LEAGUE' : ''
              }`}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  );
};
