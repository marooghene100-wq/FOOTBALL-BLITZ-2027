import test from 'node:test';
import assert from 'node:assert/strict';
import {
  InMemoryDatabaseStorage,
  setOfflineDatabaseStorage,
  getOfflineClubs,
  getOfflineSquadForClub,
  findOfflineClubById,
} from '../data/football/offlineDb';
import { UEFA_ASSOCIATION_CLUBS } from '../data/football/uefaClubs';
import {
  createDefaultCareerDraft,
  createAndSavePlayerCareer,
  completeCareerSeasonAndStartNext,
  loadPlayerCareerSave,
  validateCareerDraft,
  buildCreatedPlayerRecord,
  persistPlayerCareerSave,
} from './playerCareer';
import {
  careerRoster,
  prepareLifecycle,
  development,
  retirementChance,
  wonderChance,
  nationalPool,
} from './aiLifecycle';
import { commitAiTransfer, retirementNews } from './worldFootballNews';
import { serializeCareerSaveForStorage, deserializeCareerSaveFromStorage } from './playerCareerStorage';

const draft = { ...createDefaultCareerDraft(), firstName: 'Maro', lastName: 'Vance' };
const usage = { apps: 32, minutes: 2560, rating: 7.6, observed: true };
test('13. Only integer ages 16–18 at creation, default 18', () => {
  assert.equal(draft.age, 18);
  for (const age of [15, 16, 16.5, 17, 18, 19, 39, NaN, Infinity]) {
    const d = { ...draft, age };
    if ([16, 17, 18].includes(age)) {
      assert.deepEqual(validateCareerDraft(d), {});
      assert.equal(buildCreatedPlayerRecord(d).age, age);
    } else {
      assert.ok(validateCareerDraft(d).age);
      assert.throws(() => buildCreatedPlayerRecord(d));
      assert.throws(() => createAndSavePlayerCareer(d, null));
    }
  }
});
test('2. Under 32 cannot retire', () => {
  for (let a = 16; a < 32; a++) assert.equal(retirementChance(a, 51, { ...usage, minutes: 0 }), 0);
});
test('3. Exceptional 41-year-olds can keep playing', () => {
  const p = retirementChance(41, 91, usage);
  assert.ok(p > 0 && p < 0.5 && p < retirementChance(41, 70, usage));
});
test('11. Development varies, stalls, declines and respects potential', () => {
  const series = (age: number) =>
    Array.from({ length: 400 }, (_, i) => development([age, 66, 70], usage, 0.8, String(i))[1]);
  const youth = series(18);
  assert.ok(youth.includes(66) && youth.includes(70) && Math.max(...youth) <= 70);
  assert.ok(series(37).some((x) => x < 66));
  assert.ok(series(37).every((x) => x <= 66));
});

test('Integrated offline world', async (t) => {
  setOfflineDatabaseStorage(new InMemoryDatabaseStorage());
  let data = '';
  const storage = {
    getItem: () => data,
    setItem: (_k: string, v: string) => {
      data = v;
    },
    removeItem: () => {
      data = '';
    },
  };
  const initial = createAndSavePlayerCareer(draft, storage, 1760000000000, {
    clubId: 'arsenal',
    leagueId: 'premier-league',
    expectedSquadRole: 'Rotation Player',
  });
  initial.player.age = 43;
  persistPlayerCareerSave(initial, storage);
  const legacy = loadPlayerCareerSave(storage)!;
  await t.test('17. Legacy career with adult user and no lifecycle is valid', () => {
    assert.equal(legacy.player.age, 43);
    assert.equal(legacy.worldNews!.squadOverrides.lifecycle, undefined);
    assert.equal(legacy.careerId, initial.careerId);
  });
  await prepareLifecycle();
  const clubs = [...getOfflineClubs(), ...UEFA_ASSOCIATION_CLUBS];
  const before = clubs.flatMap((c) => getOfflineSquadForClub(c.id));
  const original = new Map(before.map((p) => [p.id, p]));
  const s = completeCareerSeasonAndStartNext(legacy, storage).save;
  const state = s.worldNews!,
    ov = state.squadOverrides,
    w = ov.lifecycle!;
  const active = clubs.flatMap((c) => careerRoster(c.id, ov));
  const ids = new Set(active.map((p) => p.id));
  const retired = Object.values(w.retired);
  const youth = active.filter((p) => p.id.startsWith('y:'));
  await t.test('1. AI retire after ageing', () => {
    assert.ok(retired.length > 0);
    for (const r of retired) {
      assert.equal(r.age, original.get(r.id)!.age + 1);
      assert.ok(r.age >= 32 && r.club && r.season === legacy.seasonLabel);
    }
    for (const p of before.filter((p) => p.age < 31)) assert.ok(ids.has(p.id));
  });
  await t.test('4. Club and national selection exclude retirees, base database unchanged', () => {
    for (const r of retired) {
      assert.ok(!ids.has(r.id) && !ov.playerClubOverrides[r.id]);
      assert.ok(getOfflineSquadForClub(r.clubId).some((p) => p.id === r.id));
      assert.ok(!nationalPool([original.get(r.id)!], r.nationality, ov).some((p) => p.id === r.id));
    }
  });
  await t.test('5. History and season stats preserved', () => {
    assert.ok(retired.every((r) => r.history.clubs.length > 0));
    assert.ok(retired.some((r) => r.history.lines.some((line) => line[3] > 0)));
    assert.ok(Object.values(w.history).some((h) => h.honours.length > 0));
  });
  await t.test('6. Retirement wire is unique on repeat', () => {
    const news = retirementNews(state, s.clubId);
    const keys = news.articles
      .filter((a) => a.storyKey.startsWith('retirement:'))
      .map((a) => a.storyKey);
    assert.ok(keys.length > 0);
    assert.equal(keys.length, new Set(keys).size);
    assert.equal(news.articles.length, state.articles.length);
  });
  await t.test('7. Fictional intakes with identity, attributes and zero stats', () => {
    const names = new Set(before.map((p) => p.fullName.toLowerCase()));
    assert.ok(youth.length > 0);
    for (const p of youth) {
      assert.ok(!names.has(p.fullName.toLowerCase()));
      names.add(p.fullName.toLowerCase());
      assert.ok(
        p.heightCm &&
          p.preferredFoot &&
          p.nationality &&
          p.detailedAttributes &&
          p.age >= 16 &&
          p.age <= 18,
      );
      assert.equal(w.history[p.id].lines.length, 0);
    }
  });
  await t.test('8. No duplicate IDs or overwritten originals', () => {
    assert.equal(active.length, ids.size);
    assert.ok(youth.every((p) => !original.has(p.id)));
  });
  await t.test('9. Ratings and ceilings in range', () => {
    for (const p of youth)
      assert.ok(
        p.potential! >= p.overall &&
          ((p.overall >= 48 && p.overall <= 68 && p.potential! >= 65 && p.potential! <= 85) ||
            (p.overall >= 74 && p.overall <= 82 && p.potential! >= 90 && p.potential! <= 96)),
      );
  });
  await t.test('10. Wonderkids rare across a full intake', () => {
    const n = youth.filter((p) => p.potential! >= 90).length;
    console.log(
      'Intake',
      youth.length,
      'wonderkids',
      n,
      'retired',
      retired.length,
      'save characters',
      data.length,
    );
    assert.ok(n > 0 && n / youth.length < 0.025);
    assert.equal(wonderChance(0.5), 0.008);
    assert.ok(wonderChance(0) > 0 && wonderChance(1) > wonderChance(0));
  });
  await t.test('12. User at 43 remains controlled and active', () => {
    assert.equal(s.player.id, legacy.player.id);
    assert.equal(s.player.age, 44);
    assert.ok(!w.retired[s.player.id] && !w.growth[s.player.id]);
  });
  await t.test('14. Actual AI transfer, salary, club move and stale target rejection', () => {
    const p = youth.find(
      (p) =>
        p.primaryPosition !== 'GK' &&
        findOfflineClubById(p.clubId)?.leagueId === 'premier-league' &&
        careerRoster(p.clubId, ov).length > 16,
    )!;
    assert.ok(p);
    const from = findOfflineClubById(p.clubId)!;
    const to = clubs.find(
      (c) => c.id !== from.id && c.leagueId === 'premier-league' && careerRoster(c.id, ov).length < 30,
    )!;
    const transfer = (playerId: string) =>
      commitAiTransfer({
        state,
        weekNumber: 1,
        dayIndex: 1,
        seasonLabel: s.seasonLabel,
        userClubId: s.clubId,
        userPosition: 'ST',
        rumour: {
          id: 'test',
          playerId,
          playerName: p.fullName,
          position: p.primaryPosition,
          overall: p.overall,
          age: p.age,
          fromClubId: from.id,
          fromClubName: from.name,
          toClubId: to.id,
          toClubName: to.name,
          toLeagueId: to.leagueId,
          stage: 'Medical Completed',
          dealKind: 'permanent',
          estimatedFeeEur: 2000000,
          estimatedWeeklySalaryEur: 7000,
          createdWeek: 1,
          createdDay: 0,
          lastUpdatedWeek: 1,
          lastUpdatedDay: 1,
          willCompleteInWindow: true,
          rationale: 'Prospect',
        },
      });
    const result = transfer(p.id);
    assert.equal(result.completedDeal?.weeklySalaryEur, 7000);
    assert.equal(transfer(retired[0].id).completedDeal, null);
    assert.ok(!careerRoster(from.id, result.state.squadOverrides).some((a) => a.id === p.id));
    assert.ok(
      careerRoster(to.id, result.state.squadOverrides).some((a) => a.id === p.id && a.clubId === to.id),
    );
  });
  await t.test('15. Reload and compact tiers preserve lifecycle exactly', () => {
    for (const level of [0, 1, 2] as const) {
      const restored = deserializeCareerSaveFromStorage(
        serializeCareerSaveForStorage(s, level),
      ) as typeof s;
      assert.deepEqual(restored.worldNews!.squadOverrides.lifecycle, w);
    }
    const saved = data;
    for (let i = 0; i < 2; i++)
      assert.deepEqual(loadPlayerCareerSave(storage)!.worldNews!.squadOverrides.lifecycle, w);
    assert.equal(data, saved);
  });
  await t.test('16. Repeated rollover and stale save cannot age twice', () => {
    const saved = data;
    assert.throws(() => completeCareerSeasonAndStartNext(legacy, storage), /already/);
    assert.throws(
      () => completeCareerSeasonAndStartNext(loadPlayerCareerSave(storage)!, storage),
      /already/,
    );
    assert.equal(data, saved);
  });
});
