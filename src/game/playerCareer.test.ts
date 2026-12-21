import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateGoalkeeperDetailedOverall,
  calculatePositionOverall,
  deriveSummaryAttributes,
} from '../data/football/attributes';
import {
  InMemoryDatabaseStorage,
  findOfflinePlayerByIdSync,
  getOfflineCustomPlayerById,
  setOfflineDatabaseStorage,
} from '../data/football/offlineDb';
import {
  CAREER_POSITIONS,
  CAREER_POSITION_CODES,
  PLAYER_ARCHETYPES,
  PLAYER_CAREER_STORAGE_KEY,
  buildCreatedPlayerRecord,
  clearPlayerCareerSave,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  formatHeightImperial,
  generateCareerPlayerAttributes,
  getDefaultArchetypeForPosition,
  hasPlayerCareerSave,
  loadPlayerCareerSave,
  validateCareerDraft,
  type CareerKeyValueStorage,
} from './playerCareer';
import type { PlayerArchetypeId } from '../data/football/types';

function createMemoryStorage(): CareerKeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, val) => {
      map.set(key, val);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('CAREER_POSITIONS includes all 11 required positions and PLAYER_ARCHETYPES includes all 9 required archetypes', () => {
  assert.deepEqual(CAREER_POSITION_CODES, [
    'GK',
    'CB',
    'LB',
    'RB',
    'CDM',
    'CM',
    'CAM',
    'LW',
    'RW',
    'ST',
    'CF',
  ]);
  assert.equal(CAREER_POSITIONS.length, 11);

  assert.deepEqual(
    PLAYER_ARCHETYPES.map((a) => a.name),
    [
      'Playmaker',
      'Speedster',
      'Finisher',
      'Winger',
      'Target Forward',
      'Box-to-Box',
      'Defensive Anchor',
      'Ball-Playing Defender',
      'Goalkeeper Specialist',
    ]
  );
  assert.equal(PLAYER_ARCHETYPES.length, 9);
});

test('validateCareerDraft rejects empty identity fields and invalid position/archetype combinations', () => {
  const blank = createDefaultCareerDraft();
  const blankErrors = validateCareerDraft(blank);
  assert.ok(blankErrors.firstName);
  assert.ok(blankErrors.lastName);

  const samePos = {
    ...blank,
    firstName: 'Alex',
    lastName: 'Morgan',
    primaryPosition: 'CM' as const,
    secondaryPosition: 'CM' as const,
    archetype: 'box_to_box' as const,
  };
  assert.ok(validateCareerDraft(samePos).secondaryPosition);

  const gkWithOutfieldArch = {
    ...blank,
    firstName: 'Sam',
    lastName: 'Keeper',
    primaryPosition: 'GK' as const,
    secondaryPosition: null,
    archetype: 'finisher' as const,
  };
  assert.ok(validateCareerDraft(gkWithOutfieldArch).archetype);

  const valid = {
    ...blank,
    firstName: 'Leo',
    lastName: 'Vance',
    nationality: 'England',
    age: 18,
    primaryPosition: 'CAM' as const,
    secondaryPosition: 'RW' as const,
    preferredFoot: 'Left' as const,
    heightCm: 178,
    archetype: 'playmaker' as const,
  };
  assert.deepEqual(validateCareerDraft(valid), {});
  assert.ok(validateCareerDraft({ ...valid, age: 19 }).age);
});

test('all 11 positions generate valid bounded Football Blitz 2027 attributes and exact position-weighted overalls', () => {
  for (const pos of CAREER_POSITION_CODES) {
    const archetype = getDefaultArchetypeForPosition(pos);
    const res = generateCareerPlayerAttributes({
      primaryPosition: pos,
      secondaryPosition: pos === 'GK' ? null : pos === 'ST' ? 'CF' : 'ST',
      archetype,
      heightCm: 180,
    });

    if (pos === 'GK') {
      assert.equal(res.detailedAttributes.kind, 'goalkeeper');
      assert.equal(res.attributes.kind, 'goalkeeper');
      assert.equal(
        res.overall,
        calculateGoalkeeperDetailedOverall(res.detailedAttributes)
      );
      for (const [k, v] of Object.entries(res.detailedAttributes)) {
        if (k === 'kind') continue;
        assert.ok(v >= 1 && v <= 99, `GK stat ${k} out of bounds: ${v}`);
      }
    } else {
      assert.equal(res.detailedAttributes.kind, 'outfield');
      assert.equal(res.attributes.kind, 'outfield');
      assert.equal(
        res.overall,
        calculatePositionOverall(pos, res.detailedAttributes)
      );
      assert.deepEqual(res.attributes, deriveSummaryAttributes(res.detailedAttributes));
      for (const [k, v] of Object.entries(res.detailedAttributes)) {
        if (k === 'kind') continue;
        assert.ok(v >= 1 && v <= 99, `Outfield stat ${k} for ${pos} out of bounds: ${v}`);
      }
    }
  }
});

test('archetypes shape distinct starting attribute profiles without granting arbitrary overall bonuses', () => {
  const stFinisher = generateCareerPlayerAttributes({
    primaryPosition: 'ST',
    secondaryPosition: null,
    archetype: 'finisher',
    heightCm: 181,
  });
  const stSpeedster = generateCareerPlayerAttributes({
    primaryPosition: 'ST',
    secondaryPosition: null,
    archetype: 'speedster',
    heightCm: 181,
  });
  const stTarget = generateCareerPlayerAttributes({
    primaryPosition: 'ST',
    secondaryPosition: null,
    archetype: 'target_forward',
    heightCm: 181,
  });

  assert.equal(stFinisher.detailedAttributes.kind, 'outfield');
  assert.equal(stSpeedster.detailedAttributes.kind, 'outfield');
  assert.equal(stTarget.detailedAttributes.kind, 'outfield');

  if (
    stFinisher.detailedAttributes.kind === 'outfield' &&
    stSpeedster.detailedAttributes.kind === 'outfield' &&
    stTarget.detailedAttributes.kind === 'outfield'
  ) {
    // Distinct playstyle signatures
    assert.ok(stSpeedster.detailedAttributes.sprintSpeed > stFinisher.detailedAttributes.sprintSpeed + 5);
    assert.ok(stFinisher.detailedAttributes.finishing > stSpeedster.detailedAttributes.finishing + 5);
    assert.ok(stTarget.detailedAttributes.strength > stSpeedster.detailedAttributes.strength + 10);
    assert.ok(stTarget.detailedAttributes.heading > stFinisher.detailedAttributes.heading + 5);
    assert.ok(stTarget.detailedAttributes.sprintSpeed < stSpeedster.detailedAttributes.sprintSpeed - 10);
  }

  // Comparable fair starting prospect OVR across natural ST archetypes (no arbitrary flat bonus)
  const stOvrs = [stFinisher.overall, stSpeedster.overall, stTarget.overall];
  assert.ok(
    Math.max(...stOvrs) - Math.min(...stOvrs) <= 4,
    `Natural ST archetypes should stay within fair prospect spread, got ${stOvrs.join(', ')}`
  );

  // Midfield archetypes: Playmaker vs Defensive Anchor vs Box-to-Box at CM
  const cmPlaymaker = generateCareerPlayerAttributes({
    primaryPosition: 'CM',
    secondaryPosition: null,
    archetype: 'playmaker',
    heightCm: 179,
  });
  const cmAnchor = generateCareerPlayerAttributes({
    primaryPosition: 'CM',
    secondaryPosition: null,
    archetype: 'defensive_anchor',
    heightCm: 179,
  });
  const cmB2b = generateCareerPlayerAttributes({
    primaryPosition: 'CM',
    secondaryPosition: null,
    archetype: 'box_to_box',
    heightCm: 179,
  });

  if (
    cmPlaymaker.detailedAttributes.kind === 'outfield' &&
    cmAnchor.detailedAttributes.kind === 'outfield' &&
    cmB2b.detailedAttributes.kind === 'outfield'
  ) {
    assert.ok(cmPlaymaker.detailedAttributes.vision > cmAnchor.detailedAttributes.vision + 4);
    assert.ok(cmAnchor.detailedAttributes.tackling > cmPlaymaker.detailedAttributes.tackling + 8);
    assert.ok(cmB2b.detailedAttributes.stamina > cmPlaymaker.detailedAttributes.stamina + 4);
  }

  // Defender archetypes: Ball-Playing Defender vs Defensive Anchor at CB
  const cbBpd = generateCareerPlayerAttributes({
    primaryPosition: 'CB',
    secondaryPosition: null,
    archetype: 'ball_playing_defender',
    heightCm: 186,
  });
  const cbAnchor = generateCareerPlayerAttributes({
    primaryPosition: 'CB',
    secondaryPosition: null,
    archetype: 'defensive_anchor',
    heightCm: 186,
  });
  if (
    cbBpd.detailedAttributes.kind === 'outfield' &&
    cbAnchor.detailedAttributes.kind === 'outfield'
  ) {
    assert.ok(cbBpd.detailedAttributes.longPassing > cbAnchor.detailedAttributes.longPassing + 5);
    assert.ok(cbAnchor.detailedAttributes.tackling > cbBpd.detailedAttributes.tackling + 4);
  }

  // Ensure every single outfield archetype has both strengths and weaknesses (no pure +all cheat)
  const outfieldArchetypes: Exclude<PlayerArchetypeId, 'goalkeeper_specialist'>[] = [
    'playmaker',
    'speedster',
    'finisher',
    'winger',
    'target_forward',
    'box_to_box',
    'defensive_anchor',
    'ball_playing_defender',
  ];
  for (const arch of outfieldArchetypes) {
    const out = generateCareerPlayerAttributes({
      primaryPosition: 'CM',
      secondaryPosition: null,
      archetype: arch,
      heightCm: 180,
    });
    assert.ok(out.overall >= 58 && out.overall <= 74, `${arch} CM OVR should stay in starting prospect band, got ${out.overall}`);
  }

  // Verify GK Specialist starts at fair prospect parity with natural outfield archetypes (no GK penalty or boost)
  const gkSpecialist = generateCareerPlayerAttributes({
    primaryPosition: 'GK',
    secondaryPosition: null,
    archetype: 'goalkeeper_specialist',
    heightCm: 189,
  });
  assert.ok(
    Math.abs(gkSpecialist.overall - stFinisher.overall) <= 3,
    `GK Specialist (${gkSpecialist.overall}) should start within 3 OVR of natural ST Finisher (${stFinisher.overall})`
  );
});

test('created player is saved offline as a real PlayerRecord entity with a unique ID and survives reload', () => {
  setOfflineDatabaseStorage(new InMemoryDatabaseStorage());
  const storage = createMemoryStorage();

  assert.equal(hasPlayerCareerSave(storage), false);
  assert.equal(loadPlayerCareerSave(storage), null);

  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Marcus',
    lastName: 'Silva',
    nationality: 'Portugal',
    age: 18,
    primaryPosition: 'RW' as const,
    secondaryPosition: 'CAM' as const,
    preferredFoot: 'Left' as const,
    heightCm: 175,
    archetype: 'winger' as const,
  };

  const saved = createAndSavePlayerCareer(draft, storage, 1730000000000);
  assert.equal(hasPlayerCareerSave(storage), true);
  assert.ok(saved.player.id.startsWith('pc-player-marcus-silva-'));
  assert.equal(saved.player.fullName, 'Marcus Silva');
  assert.equal(saved.player.shortName, 'M. Silva');
  assert.equal(saved.player.isCreatedPlayer, true);
  assert.equal(saved.player.heightCm, 175);
  assert.equal(saved.player.archetype, 'winger');
  assert.deepEqual(saved.player.secondaryPositions, ['CAM']);
  assert.ok(typeof saved.player.secondaryRatings?.CAM === 'number');

  // Verify entity is registered and queryable in the local offline database
  const fromCustomDb = getOfflineCustomPlayerById(saved.player.id);
  const fromUnifiedDb = findOfflinePlayerByIdSync(saved.player.id);
  assert.ok(fromCustomDb);
  assert.equal(fromCustomDb?.fullName, 'Marcus Silva');
  assert.equal(fromUnifiedDb?.id, saved.player.id);

  // Simulate game restart / offline reload: wipe in-memory DB, reload purely from local storage
  setOfflineDatabaseStorage(new InMemoryDatabaseStorage());
  assert.equal(getOfflineCustomPlayerById(saved.player.id), undefined);

  const reloaded = loadPlayerCareerSave(storage);
  assert.ok(reloaded);
  assert.equal(reloaded?.player.id, saved.player.id);
  assert.equal(reloaded?.player.fullName, 'Marcus Silva');
  assert.equal(reloaded?.player.overall, saved.player.overall);
  // Reload also re-hydrates the custom player entity into the local offline database
  assert.equal(getOfflineCustomPlayerById(saved.player.id)?.fullName, 'Marcus Silva');

  // Creating a second career produces a distinct unique ID and replaces the old DB entity
  const second = createAndSavePlayerCareer(
    {
      ...draft,
      firstName: 'Marcus',
      lastName: 'Silva',
    },
    storage,
    1730000005000
  );
  assert.notEqual(second.player.id, saved.player.id);
  assert.equal(getOfflineCustomPlayerById(saved.player.id), undefined);
  assert.equal(getOfflineCustomPlayerById(second.player.id)?.id, second.player.id);

  // Corrupt storage fails safely without throwing
  storage.setItem(PLAYER_CAREER_STORAGE_KEY, '{corrupt json');
  assert.equal(loadPlayerCareerSave(storage), null);
  assert.equal(hasPlayerCareerSave(storage), false);

  clearPlayerCareerSave(storage);
  assert.equal(hasPlayerCareerSave(storage), false);
});

test('buildCreatedPlayerRecord & formatHeightImperial handle goalkeeper specialist cleanly', () => {
  const gkDraft = {
    ...createDefaultCareerDraft(),
    firstName: 'Tomas',
    lastName: 'Kovac',
    nationality: 'Croatia',
    age: 18,
    primaryPosition: 'GK' as const,
    secondaryPosition: 'CB' as const, // should be stripped cleanly for GK
    preferredFoot: 'Right' as const,
    heightCm: 193,
    archetype: 'goalkeeper_specialist' as const,
  };
  const gk = buildCreatedPlayerRecord(gkDraft, { nowMs: 1730000001000 });
  assert.equal(gk.primaryPosition, 'GK');
  assert.deepEqual(gk.secondaryPositions, []);
  assert.equal(gk.attributes.kind, 'goalkeeper');
  assert.equal(gk.detailedAttributes?.kind, 'goalkeeper');
  assert.equal(gk.shirtNumber, 1);
  assert.equal(formatHeightImperial(180), `5'11"`);
  assert.equal(formatHeightImperial(193), `6'4"`);
});
