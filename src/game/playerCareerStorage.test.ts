import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYER_CAREER_STORAGE_KEY,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  loadPlayerCareerSave,
  persistPlayerCareerSave,
  resolveUnplayedCareerMatchDay,
  type CareerKeyValueStorage,
} from './playerCareer';
import { serializeCareerSaveForStorage } from './playerCareerStorage';

function createQuotaStorage(maxChars: number): CareerKeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      let total = value.length;
      for (const [k, v] of data.entries()) {
        if (k !== key) total += v.length;
      }
      if (total > maxChars) {
        const err = new Error('The quota has been exceeded.');
        err.name = 'QuotaExceededError';
        throw err;
      }
      data.set(key, value);
    },
    removeItem(key: string) {
      data.delete(key);
    },
  };
}

const SAMPLE_UNPLAYED_MATCH = {
  clubId: 'arsenal',
  clubCode: 'ARS',
  clubName: 'Arsenal',
  opponentClubId: 'brighton',
  opponentCode: 'BHA',
  opponentName: 'Brighton',
  homeScore: 2,
  awayScore: 1,
  selectionStatus: 'not_selected' as const,
};

test('compact career serialization shrinks post-match save by >3x and round-trips losslessly', () => {
  const storage = createQuotaStorage(2_500_000);
  const draft = { ...createDefaultCareerDraft(), firstName: 'Alex', lastName: 'Striker' };
  let save = createAndSavePlayerCareer(draft, storage, Date.now(), {
    clubId: 'arsenal',
    leagueId: 'premier-league',
    expectedSquadRole: 'Development Prospect',
  });

  // Resolve a matchday (the exact path that previously exceeded Safari 2.5M-char localStorage quota)
  save = resolveUnplayedCareerMatchDay(save, SAMPLE_UNPLAYED_MATCH, storage).save;

  const rawJsonBytes = JSON.stringify(save).length;
  const storedBytes = storage.getItem(PLAYER_CAREER_STORAGE_KEY)?.length ?? 0;

  assert.ok(storedBytes > 0, 'save should be persisted in storage');
  assert.ok(
    storedBytes < rawJsonBytes * 0.35,
    `expected compact save (${storedBytes}) to be <35% of raw JSON (${rawJsonBytes})`
  );
  assert.ok(
    storedBytes < 1_200_000,
    `expected compact save (${storedBytes}) to fit comfortably under Safari localStorage limit`
  );

  const reloaded = loadPlayerCareerSave(storage);
  assert.ok(reloaded, 'compact save should reload cleanly');
  assert.equal(reloaded.player.fullName, save.player.fullName);
  assert.equal(reloaded.clubId, 'arsenal');

  const origLeagues = save.seasonWorld?.leagues ?? {};
  const loadedLeagues = reloaded.seasonWorld?.leagues ?? {};
  assert.deepEqual(Object.keys(loadedLeagues).sort(), Object.keys(origLeagues).sort());
  for (const lid of Object.keys(origLeagues) as Array<keyof typeof origLeagues>) {
    const a = origLeagues[lid]!;
    const b = loadedLeagues[lid]!;
    assert.equal(b.currentRound, a.currentRound);
    assert.equal(b.totalRounds, a.totalRounds);
    assert.equal(b.fixtures.length, a.fixtures.length);
    assert.deepEqual([...b.completedFixtureIds].sort(), [...a.completedFixtureIds].sort());
    assert.equal(Object.keys(b.playerStats).length, Object.keys(a.playerStats).length);
    for (let i = 0; i < a.fixtures.length; i++) {
      assert.equal(b.fixtures[i].fixtureId, a.fixtures[i].fixtureId);
      assert.equal(b.fixtures[i].status, a.fixtures[i].status);
      assert.equal(b.fixtures[i].homeGoals ?? null, a.fixtures[i].homeGoals ?? null);
      assert.equal(b.fixtures[i].awayGoals ?? null, a.fixtures[i].awayGoals ?? null);
      assert.equal(b.fixtures[i].events.length, a.fixtures[i].events.length);
    }
    for (const pid of Object.keys(a.playerStats)) {
      assert.equal(
        JSON.stringify(b.playerStats[pid]),
        JSON.stringify(a.playerStats[pid]),
        `playerStat mismatch for ${lid}/${pid}`
      );
    }
  }
  assert.equal(
    JSON.stringify(reloaded.worldNews?.monthStartSnapshots),
    JSON.stringify(save.worldNews?.monthStartSnapshots)
  );
});

test('persistPlayerCareerSave falls back gracefully on tight QuotaExceededError without crashing', () => {
  const draft = { ...createDefaultCareerDraft(), firstName: 'Maya', lastName: 'Vance' };
  let save = createAndSavePlayerCareer(draft, null, Date.now(), {
    clubId: 'arsenal',
    leagueId: 'premier-league',
    expectedSquadRole: 'Development Prospect',
  });
  save = resolveUnplayedCareerMatchDay(save, SAMPLE_UNPLAYED_MATCH, null).save;

  const level0Len = serializeCareerSaveForStorage(save, 0).length;
  const level2Len = serializeCareerSaveForStorage(save, 2).length;
  assert.ok(level2Len < level0Len, 'emergency fallback level 2 should be smaller than level 0');

  // Tight quota smaller than level 0 but large enough for level 2 fallback
  const tightStorage = createQuotaStorage(level2Len + 5000);
  const persisted = persistPlayerCareerSave(save, tightStorage);
  assert.equal(persisted.clubId, 'arsenal');
  const reloaded = loadPlayerCareerSave(tightStorage);
  assert.ok(reloaded, 'fallback save should still reload cleanly');
  assert.ok(
    reloaded.seasonWorld?.leagues['premier-league'],
    'primary league should be preserved in fallback save'
  );

  // Zero-byte quota (e.g. Safari Private Browsing): must never throw uncaught QuotaExceededError
  const zeroStorage = createQuotaStorage(0);
  assert.doesNotThrow(() => {
    const res = resolveUnplayedCareerMatchDay(save, SAMPLE_UNPLAYED_MATCH, zeroStorage);
    assert.ok(res.save);
  });
});

test('loadPlayerCareerSave remains 100% backwards-compatible with legacy uncompressed saves', () => {
  const storage = createQuotaStorage(10_000_000);
  const draft = { ...createDefaultCareerDraft(), firstName: 'Leo', lastName: 'Costa' };
  const save = createAndSavePlayerCareer(draft, null, Date.now(), {
    clubId: 'arsenal',
    leagueId: 'premier-league',
    expectedSquadRole: 'Development Prospect',
  });
  // Write legacy raw JSON directly
  storage.setItem(PLAYER_CAREER_STORAGE_KEY, JSON.stringify(save));
  const loaded = loadPlayerCareerSave(storage);
  assert.ok(loaded);
  assert.equal(loaded.player.fullName, 'Leo Costa');
  assert.equal(loaded.clubId, 'arsenal');
});
