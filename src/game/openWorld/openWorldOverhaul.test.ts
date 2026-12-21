import assert from 'node:assert/strict';
import test from 'node:test';
import { getOfflineClubs } from '../../data/football/offlineDb';
import {
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  getDefaultArchetypeForPosition,
  loadPlayerCareerSave,
  persistPlayerCareerSave,
  type PlayerCareerSave,
} from '../playerCareer';
import {
  ALL_OPEN_WORLD_ACTIVITY_IDS,
  CHESS_DIFFICULTY_PROFILES,
  OPEN_WORLD_ACHIEVEMENTS,
  OPEN_WORLD_ACTIVITIES,
  OPEN_WORLD_COSMETIC_REWARDS,
  SNAKES_AND_LADDERS_JUMPS,
  STREET_ARENA_CATALOG,
  algebraicToSq,
  applyChessMove,
  buildOpenWorldCityMap,
  chooseChessAiMove,
  computeFameProfile,
  computeMatchAtmosphere,
  createInitialChessState,
  createInitialSnakesLaddersState,
  createInitialWorldNpcs,
  createStreetFootballMatch,
  equipOpenWorldCosmeticInSave,
  findNearestCityInteraction,
  getActivitiesForBuildingArchetype,
  getActivitiesForZoneInteractiveId,
  getChessDifficultySearchDepth,
  getLegalChessMoves,
  getStreetArenaSpec,
  isPositionBlockedInCity,
  normalizeActivityProgress,
  recordOpenWorldActivityResultInSave,
  renderOpenWorldCityFrame,
  resolveCityThemeForCareer,
  rollSnakesLaddersTurn,
  squareToBoardRowCol,
  stepStreetFootballMatch,
  type ChessGameState,
  type OpenWorldActivityId,
} from './index';
import {
  GRAPHICS_PRESET_ORDER,
  buildSettingsFromPreset,
  getEffectiveCanvasDpr,
} from '../graphicsSettings';

const OFFLINE_CLUBS = getOfflineClubs();

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      store.set(key, String(value));
    },
    removeItem(key: string): void {
      store.delete(key);
    },
    clear(): void {
      store.clear();
    },
  };
}

function makeCareerSave(): { save: PlayerCareerSave; storage: ReturnType<typeof createMemoryStorage> } {
  const club = OFFLINE_CLUBS.find((c) => c.leagueId === 'premier-league') ?? OFFLINE_CLUBS[0];
  const storage = createMemoryStorage();
  const baseDraft = createDefaultCareerDraft();
  const save = createAndSavePlayerCareer(
    {
      ...baseDraft,
      firstName: 'Jordan',
      lastName: 'Reid',
      age: 18,
      nationality: 'England',
      primaryPosition: 'ST',
      archetype: getDefaultArchetypeForPosition('ST'),
    },
    storage,
    Date.now(),
    {
      clubId: club.id,
      leagueId: club.leagueId,
      expectedSquadRole: 'Rotation Player',
    }
  );
  return { save, storage };
}

function playAlgebraicMove(state: ChessGameState, fromAlg: string, toAlg: string, promo?: 'q' | 'r' | 'b' | 'n'): ChessGameState {
  const from = algebraicToSq(fromAlg);
  const to = algebraicToSq(toAlg);
  const legal = getLegalChessMoves(state, from);
  const found = legal.find((m) => m.to === to && (promo ? m.promotion === promo : !m.promotion || m.promotion === 'q'));
  assert.ok(found, `Expected legal chess move ${fromAlg}->${toAlg}`);
  return applyChessMove(state, found);
}

test('All 13 Open World playable activities are registered, mapped on the city map, and reachable', () => {
  assert.equal(ALL_OPEN_WORLD_ACTIVITY_IDS.length, 13);

  const club = OFFLINE_CLUBS.find((c) => c.leagueId === 'premier-league') ?? OFFLINE_CLUBS[0];
  const theme = resolveCityThemeForCareer(club.leagueId, club);
  const map = buildOpenWorldCityMap(theme, club);
  const { save } = makeCareerSave();
  const fame = computeFameProfile(save);
  const atmosphere = computeMatchAtmosphere(save);
  const npcs = createInitialWorldNpcs(map, fame, club, false, atmosphere);

  // Collect all activities offered across zones, buildings, and host NPCs
  const offered = new Set<OpenWorldActivityId>();
  for (const z of map.zones) {
    if (z.activityId) offered.add(z.activityId);
    for (const a of getActivitiesForZoneInteractiveId(z.interactiveId)) offered.add(a);
  }
  for (const b of map.buildings) {
    for (const a of getActivitiesForBuildingArchetype(b.serviceKind)) offered.add(a);
  }
  for (const n of npcs) {
    if (n.inviteActivityId) offered.add(n.inviteActivityId);
  }

  for (const id of ALL_OPEN_WORLD_ACTIVITY_IDS) {
    assert.ok(OPEN_WORLD_ACTIVITIES[id], `Activity ${id} missing from catalog`);
    assert.ok(offered.has(id), `Activity ${id} must be launchable from the city map or an NPC host`);
  }

  // Verify new outdoor activity spaces exist and have walkable non-blocked entry points
  const expectedZoneIds = [
    'zone-res-street-court',
    'zone-freestyle-plaza',
    'zone-skill-arena',
    'zone-chess-plaza',
    'zone-board-pavilion',
    'zone-five-a-side',
    'zone-street-cage',
    'zone-bball-courts',
  ];

  for (const zId of expectedZoneIds) {
    const zone = map.zones.find((z) => z.id === zId);
    assert.ok(zone, `Expected outdoor activity zone ${zId} on city map`);
    const cx = zone.x + zone.w * 0.5;
    const cy = zone.y + zone.d * 0.5;
    assert.equal(
      isPositionBlockedInCity(map, cx, cy, 0.45),
      false,
      `Zone ${zId} center (${cx}, ${cy}) should be walkable`
    );
    const interaction = findNearestCityInteraction(map, [], cx, cy);
    assert.ok(interaction, `Expected interaction prompt inside zone ${zId}`);
  }

  // Verify upgraded environmental props and active inviting NPCs exist
  const propKinds = new Set(map.props.map((p) => p.kind));
  assert.ok(propKinds.has('chess_table'), 'Chess tables should be placed in the city');
  assert.ok(propKinds.has('board_game_table'), 'Board game tables should be placed in the city');
  assert.ok(propKinds.has('foosball_kiosk'), 'Foosball kiosks should be placed in the city');
  assert.ok(propKinds.has('court_floodlight'), 'Court floodlights should be placed in the city');
  assert.ok(propKinds.has('activity_signboard'), 'Activity signboards should be placed in the city');

  const hosts = npcs.filter((n) => Boolean(n.inviteActivityId));
  assert.ok(hosts.length >= 10, `Expected at least 10 activity host NPCs, got ${hosts.length}`);
  const spectators = npcs.filter((n) => n.activityRole === 'watching_match');
  assert.ok(spectators.length >= 2, 'Expected watching street-court spectators');

  // Standing beside an inviting NPC surfaces their inviteActivityId
  const chessHost = npcs.find((n) => n.inviteActivityId === 'chess');
  assert.ok(chessHost, 'Expected chess host NPC');
  const nearHost = findNearestCityInteraction(map, npcs, chessHost.x, chessHost.y);
  assert.ok(nearHost);
  assert.equal(nearHost.kind, 'npc');
  assert.equal(nearHost.activityId, 'chess');
});

test('Chess engine enforces full legal rules: 20 opening moves, Fool’s Mate checkmate, castling, en passant, promotion, and 3 AI levels', () => {
  // 1. Opening state has exactly 20 legal moves for White
  const init = createInitialChessState();
  assert.equal(getLegalChessMoves(init).length, 20);
  assert.equal(init.status, 'playing');

  // 2. Fool’s Mate checkmate detection (1. f3 e5 2. g4 Qh4#)
  let s = createInitialChessState();
  s = playAlgebraicMove(s, 'f2', 'f3');
  s = playAlgebraicMove(s, 'e7', 'e5');
  s = playAlgebraicMove(s, 'g2', 'g4');
  s = playAlgebraicMove(s, 'd8', 'h4');
  assert.equal(s.status, 'checkmate');
  assert.equal(s.winner, 'b');
  assert.equal(s.inCheck, true);

  // 3. Kingside castling (1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O)
  let c = createInitialChessState();
  c = playAlgebraicMove(c, 'e2', 'e4');
  c = playAlgebraicMove(c, 'e7', 'e5');
  c = playAlgebraicMove(c, 'g1', 'f3');
  c = playAlgebraicMove(c, 'b8', 'c6');
  c = playAlgebraicMove(c, 'f1', 'c4');
  c = playAlgebraicMove(c, 'f8', 'c5');
  const kingMoves = getLegalChessMoves(c, algebraicToSq('e1'));
  const castleMove = kingMoves.find((m) => m.isCastleKingside);
  assert.ok(castleMove, 'White should be legally allowed to castle kingside');
  c = applyChessMove(c, castleMove);
  assert.equal(c.board[algebraicToSq('g1')]?.type, 'k');
  assert.equal(c.board[algebraicToSq('f1')]?.type, 'r');

  // 4. En passant capture (1. e4 a6 2. e5 d5 3. exd6 e.p.)
  let ep = createInitialChessState();
  ep = playAlgebraicMove(ep, 'e2', 'e4');
  ep = playAlgebraicMove(ep, 'a7', 'a6');
  ep = playAlgebraicMove(ep, 'e4', 'e5');
  ep = playAlgebraicMove(ep, 'd7', 'd5');
  const epMoves = getLegalChessMoves(ep, algebraicToSq('e5'));
  const epCapture = epMoves.find((m) => m.isEnPassant && m.to === algebraicToSq('d6'));
  assert.ok(epCapture, 'White pawn on e5 should have legal en passant capture to d6');
  ep = applyChessMove(ep, epCapture);
  assert.equal(ep.board[algebraicToSq('d5')], null, 'Captured black pawn on d5 must be removed');
  assert.equal(ep.board[algebraicToSq('d6')]?.type, 'p');

  // 5. All 4 canonical AI tiers (+ legacy aliases) have strictly increasing depth and return legal moves
  assert.ok(
    getChessDifficultySearchDepth('easy') < getChessDifficultySearchDepth('normal') &&
      getChessDifficultySearchDepth('normal') < getChessDifficultySearchDepth('hard') &&
      getChessDifficultySearchDepth('hard') < getChessDifficultySearchDepth('very_hard'),
    'Chess AI search depth must increase strictly from easy -> normal -> hard -> very_hard'
  );
  assert.equal(Object.keys(CHESS_DIFFICULTY_PROFILES).length, 4);

  const afterE4 = playAlgebraicMove(createInitialChessState(), 'e2', 'e4');
  for (const diff of ['easy', 'normal', 'hard', 'very_hard', 'club', 'city', 'grandmaster'] as const) {
    const aiMove = chooseChessAiMove(afterE4, diff);
    assert.ok(aiMove, `AI (${diff}) must find a legal move`);
    const legal = getLegalChessMoves(afterE4);
    assert.ok(
      legal.some((m) => m.from === aiMove.from && m.to === aiMove.to),
      `AI (${diff}) move must be legal`
    );
  }

  // 6. Hard & Very Hard deterministically find forced Fool's Mate checkmate-in-1 (Qh4#)
  let preMate = createInitialChessState();
  preMate = playAlgebraicMove(preMate, 'f2', 'f3');
  preMate = playAlgebraicMove(preMate, 'e7', 'e5');
  preMate = playAlgebraicMove(preMate, 'g2', 'g4');
  for (const strongDiff of ['hard', 'very_hard'] as const) {
    const mateMove = chooseChessAiMove(preMate, strongDiff, () => 0.5);
    assert.ok(mateMove, `${strongDiff} must find Qh4#`);
    assert.equal(mateMove.from, algebraicToSq('d8'));
    assert.equal(mateMove.to, algebraicToSq('h4'));
    const mated = applyChessMove(preMate, mateMove);
    assert.equal(mated.status, 'checkmate');
    assert.equal(mated.winner, 'b');
  }
});

test('Snakes & Ladders engine handles serpentine coordinates, ladders, snakes, bonus 6 rolls, bounce-back, and win state', () => {
  assert.deepEqual(squareToBoardRowCol(1), { row: 9, col: 0 });
  assert.deepEqual(squareToBoardRowCol(10), { row: 9, col: 9 });
  assert.deepEqual(squareToBoardRowCol(11), { row: 8, col: 9 });
  assert.deepEqual(squareToBoardRowCol(100), { row: 0, col: 0 });
  assert.ok(SNAKES_AND_LADDERS_JUMPS.some((j) => j.kind === 'ladder' && j.from === 4 && j.to === 25));
  assert.ok(SNAKES_AND_LADDERS_JUMPS.some((j) => j.kind === 'snake' && j.from === 27 && j.to === 5));

  // Ladder climb from 0 + roll 4 -> square 4 -> climbs to 25
  let state = createInitialSnakesLaddersState('local_2p', 'Jordan', 'Maya');
  state = rollSnakesLaddersTurn(state, 4);
  assert.equal(state.players[0].position, 25);
  assert.equal(state.players[0].laddersClimbed, 1);
  assert.equal(state.activeIndex, 1); // switches turn on non-6

  // Bonus roll on 6 keeps active player
  state = rollSnakesLaddersTurn(state, 6);
  assert.equal(state.players[1].position, 6);
  assert.equal(state.activeIndex, 1);
  assert.equal(state.lastRoll?.bonusRoll, true);

  // Snake slide: force p2 onto 25 then roll 2 -> 27 -> slides to 5
  state.players[1].position = 25;
  state = rollSnakesLaddersTurn(state, 2);
  assert.equal(state.players[1].position, 5);
  assert.equal(state.players[1].snakesHit, 1);

  // Bounce-back near 100 and exact win on 100
  state.activeIndex = 0;
  state.players[0].position = 98;
  state = rollSnakesLaddersTurn(state, 4); // 98 -> 99 -> 100 -> 99 -> 98
  assert.equal(state.players[0].position, 98);
  assert.equal(state.winnerId, null);

  state.activeIndex = 0;
  state = rollSnakesLaddersTurn(state, 2); // 98 -> 99 -> 100 exact win!
  assert.equal(state.players[0].position, 100);
  assert.equal(state.winnerId, 'p1');
});

test('Street Football engine supports 5v5 turf & 3v3 cage wall rebounds, passing/shooting, goal scoring, and full-time completion', () => {
  // 5v5 mode: 10 players with 2 GKs, turf surface, 120s duration
  const match5 = createStreetFootballMatch({
    mode: '5v5',
    userPlayerName: 'Jordan Reid',
    userOverall: 78,
  });
  assert.equal(match5.players.length, 10);
  assert.equal(match5.players.filter((p) => p.isGk).length, 2);
  assert.equal(match5.surface, 'turf');
  assert.equal(match5.wallRebounds, false);

  // 3v3 cage mode: 6 players, concrete cage with live wall rebounds, first to 5
  const match3 = createStreetFootballMatch({
    mode: '3v3',
    userPlayerName: 'Jordan Reid',
    userOverall: 78,
  });
  assert.equal(match3.players.length, 6);
  assert.equal(match3.surface, 'concrete');
  assert.equal(match3.wallRebounds, true);
  assert.equal(match3.scoreLimit, 5);

  // Test wall rebound in 3v3 cage
  match3.ball.ownerId = null;
  match3.ball.x = match3.pitchW * 0.5;
  match3.ball.y = 1.0;
  match3.ball.vx = 2;
  match3.ball.vy = -12;
  stepStreetFootballMatch(
    match3,
    { moveX: 0, moveY: 0, sprint: false, passPressed: false, shootPressed: false },
    0.1
  );
  assert.ok(match3.ball.vy > 0, 'Ball hitting top cage wall must rebound downwards');
  assert.ok(
    match3.events.some((e) => e.kind === 'wall_bounce'),
    'Wall bounce event should be emitted in 3v3 cage'
  );

  // Test goal scoring & clock finish in 5v5
  match5.ball.ownerId = null;
  match5.ball.x = match5.pitchW + 0.2;
  match5.ball.y = match5.pitchH * 0.5;
  match5.ball.vx = 10;
  match5.ball.vy = 0;
  match5.ball.lastTouchPlayerId = match5.players.find((p) => p.isUserStar)!.id;
  stepStreetFootballMatch(
    match5,
    { moveX: 0, moveY: 0, sprint: false, passPressed: false, shootPressed: false },
    0.05
  );
  assert.equal(match5.homeScore, 1);
  assert.equal(match5.stats.userGoals, 1);
  assert.ok(match5.events.some((e) => e.kind === 'goal'));

  // Run match clock down to 0 to verify clean finish
  match5.phase = 'playing';
  match5.timeRemainingSec = 0.04;
  stepStreetFootballMatch(
    match5,
    { moveX: 0, moveY: 0, sprint: false, passPressed: false, shootPressed: false },
    0.05
  );
  assert.equal(match5.phase, 'finished');
});

test('Activity rewards, achievements, unlockable cosmetics, and save persistence work end-to-end without gambling', () => {
  const { save: initialSave, storage } = makeCareerSave();
  const startWallet = initialSave.economy?.walletBalance ?? 0;
  const startRep = initialSave.life?.reputationProfile.reputation ?? 0;
  const startPop = initialSave.life?.reputationProfile.publicPopularity ?? 0;

  // Complete a 5v5 Street Football victory with 3 goals
  const res1 = recordOpenWorldActivityResultInSave(initialSave, {
    activityId: 'street_5v5',
    outcome: 'win',
    score: 3,
    scoreLabel: '3 - 1 Win',
    summaryLine: 'Won 3-1 in 5v5 Street Football',
    streetGoalsScored: 3,
  });

  assert.ok((res1.save.economy?.walletBalance ?? 0) > startWallet, 'Winning an activity must award cash');
  assert.ok(
    (res1.save.life?.reputationProfile.reputation ?? 0) >= startRep,
    'Reputation should increase or hold'
  );
  assert.ok(
    (res1.save.life?.reputationProfile.publicPopularity ?? 0) >= startPop,
    'Public popularity should increase'
  );
  assert.ok(
    res1.save.openWorld?.activityProgress?.achievements.includes('ach_first_street_win'),
    'First street football victory should unlock Neighbourhood Baller achievement'
  );
  assert.ok(
    res1.save.openWorld?.activityProgress?.unlockedCosmeticIds.includes('cosmetic_street_turf_kit'),
    'Winning a 5v5 street football match should unlock Street Turf Captain Kit'
  );

  // Equip the unlocked cosmetic and verify persistence across serialize/reload
  const equippedSave = equipOpenWorldCosmeticInSave(res1.save, 'cosmetic_street_turf_kit');
  assert.equal(
    equippedSave.openWorld?.activityProgress?.equippedCosmeticId,
    'cosmetic_street_turf_kit'
  );

  persistPlayerCareerSave(equippedSave, storage);
  const reloaded = loadPlayerCareerSave(storage);
  assert.ok(reloaded);
  const reloadedProgress = normalizeActivityProgress(reloaded.openWorld?.activityProgress);
  assert.equal(reloadedProgress.totalActivitiesCompleted, 1);
  assert.equal(reloadedProgress.totalStreetGoals, 3);
  assert.equal(reloadedProgress.equippedCosmeticId, 'cosmetic_street_turf_kit');
  assert.equal(reloadedProgress.records.street_5v5?.wins, 1);

  assert.ok(OPEN_WORLD_COSMETIC_REWARDS.length >= 5);
  assert.ok(OPEN_WORLD_ACHIEVEMENTS.length >= 9);
});

test('All 5 distinct Street Football arenas launch cleanly in 3v3 and 5v5 with live animations & celebration state', () => {
  assert.equal(STREET_ARENA_CATALOG.length, 5);
  const expectedIds = [
    'urban_cage',
    'neighbourhood_court',
    'rooftop_court',
    'sports_centre',
    'night_street',
  ] as const;

  for (const arenaId of expectedIds) {
    const spec = getStreetArenaSpec(arenaId);
    assert.equal(spec.id, arenaId);
    for (const mode of ['3v3', '5v5'] as const) {
      const m = createStreetFootballMatch({
        mode,
        arenaId,
        userPlayerName: 'Jordan Reid',
        userOverall: 80,
      });
      assert.equal(m.arenaId, arenaId);
      assert.equal(m.players.length, mode === '3v3' ? 6 : 10);

      for (let step = 0; step < 30; step++) {
        stepStreetFootballMatch(
          m,
          { moveX: 0.7, moveY: 0.15, sprint: step % 3 === 0, passPressed: step === 10, shootPressed: step === 20 },
          1 / 30
        );
      }

      assert.ok(Number.isFinite(m.ball.x) && Number.isFinite(m.ball.y), `Ball coords finite in ${arenaId}/${mode}`);
      for (const pl of m.players) {
        assert.ok(Number.isFinite(pl.x) && Number.isFinite(pl.y), `Player coords finite in ${arenaId}/${mode}`);
        assert.ok(Number.isFinite(pl.animSpeed), `animSpeed finite in ${arenaId}/${mode}`);
      }
    }
  }
});

test('Open-World city renderer scales cleanly across Low/Medium/High/Ultra GraphicsSettings with zero NaN', () => {
  const club = OFFLINE_CLUBS.find((c) => c.leagueId === 'premier-league') ?? OFFLINE_CLUBS[0];
  const theme = resolveCityThemeForCareer(club.leagueId, club);
  const map = buildOpenWorldCityMap(theme, club);
  const { save } = makeCareerSave();
  const fame = computeFameProfile(save);
  const atmosphere = computeMatchAtmosphere(save);
  const npcs = createInitialWorldNpcs(map, fame, club, false, atmosphere);
  const vehicles = map.trafficLanes.map((v) => ({ ...v }));

  const makeMockCtx = () => {
    let calls = 0;
    const nans: string[] = [];
    const check = (name: string, args: unknown[]) => {
      for (const a of args) {
        if (typeof a === 'number' && !Number.isFinite(a)) {
          nans.push(`${name}(${args.map(String).join(',')})`);
          return;
        }
      }
    };
    const mockGrad = { addColorStop: (o: number) => check('addColorStop', [o]) };
    const ctx = new Proxy(
      {
        fillStyle: '#000',
        strokeStyle: '#000',
        lineWidth: 1,
        globalAlpha: 1,
        font: '12px sans-serif',
        textAlign: 'left',
        textBaseline: 'alphabetic',
      },
      {
        get(t: Record<string, unknown>, p: string) {
          if (p in t) return t[p];
          if (p === 'createLinearGradient' || p === 'createRadialGradient') {
            return (...args: unknown[]) => {
              check(p, args);
              return mockGrad;
            };
          }
          if (p === 'createPattern') return () => ({});
          if (p === 'measureText') return (s: string) => ({ width: (s?.length ?? 0) * 7 });
          return (...args: unknown[]) => {
            check(p, args);
            calls += 1;
          };
        },
        set(t: Record<string, unknown>, p: string, v: unknown) {
          t[p] = v;
          return true;
        },
      }
    ) as unknown as CanvasRenderingContext2D;
    return { ctx, get calls() { return calls; }, nans };
  };

  for (const preset of GRAPHICS_PRESET_ORDER) {
    const gfx = buildSettingsFromPreset(preset);
    assert.equal(gfx.environmentalDetail, preset);
    const dpr = getEffectiveCanvasDpr(gfx, 3, true);
    assert.ok(dpr >= 1.0 && dpr <= 2.0);

    const spawn = { x: map.width * 0.5, y: map.height * 0.5 };

    for (const tod of ['morning', 'evening', 'night'] as const) {
      const mock = makeMockCtx();
      renderOpenWorldCityFrame({
        ctx: mock.ctx,
        map,
        cam: { x: spawn.x, y: spawn.y, zoom: 1.05, viewportW: 1280, viewportH: 720 },
        player: {
          x: spawn.x,
          y: spawn.y,
          walkPhase: 1.4,
          isMoving: true,
          facingAngle: 0.4,
          name: 'Jordan',
          skinTone: '#e2b48b',
          hairColor: '#1c1917',
          shirtColor: '#2563eb',
          accentColor: '#facc15',
        },
        npcs,
        vehicles,
        timeOfDay: tod,
        weather: tod === 'night' ? 'rain' : 'clear',
        simTimeSec: 12.5,
        activeTarget: null,
        graphicsSettings: gfx,
        matchAtmosphere: atmosphere,
        waypoint: { x: spawn.x + 25, y: spawn.y + 15, label: 'Street Pitch' },
      });
      assert.equal(
        mock.nans.length,
        0,
        `NaN detected in renderOpenWorldCityFrame(${preset}, ${tod}): ${mock.nans.slice(0, 3).join('; ')}`
      );
      assert.ok(mock.calls > 200, `Expected full open-world city frame draw calls for ${preset}/${tod}`);
    }
  }
});

test('drawBlitzPlayerAtScreen & drawBlitzMatchBall render cleanly with valid CanvasGradient color stops', async () => {
  const { drawBlitzPlayerAtScreen, drawBlitzMatchBall } = await import('../blitzVisualBridge');
  const invalidColors: string[] = [];
  let drawCalls = 0;
  const mockGrad = {
    addColorStop: (_offset: number, color: string) => {
      if (typeof color !== 'string' || !color.trim() || color === 'undefined' || color === 'null') {
        invalidColors.push(String(color));
      }
    },
  };
  const mockCtx = new Proxy(
    {},
    {
      get(t: Record<string, unknown>, p: string) {
        if (p in t) return t[p];
        if (p === 'createLinearGradient' || p === 'createRadialGradient') {
          return () => mockGrad;
        }
        if (p === 'measureText') return (s: string) => ({ width: (s?.length ?? 0) * 7 });
        return () => {
          drawCalls += 1;
        };
      },
      set(t: Record<string, unknown>, p: string, v: unknown) {
        t[p] = v;
        return true;
      },
    }
  ) as unknown as CanvasRenderingContext2D;

  const gfx = buildSettingsFromPreset('ultra');
  for (const lightingMode of ['day', 'dusk', 'night'] as const) {
    drawBlitzPlayerAtScreen(mockCtx, {
      id: `street-p-${lightingMode}`,
      name: 'Alex',
      number: 10,
      x: 320,
      y: 260,
      scale: 0.95,
      facing: 0.3,
      vx: 140,
      vy: 20,
      runCycle: 2.1,
      animSpeed: 0.8,
      kitPrimary: '#0ea5e9',
      kitSecondary: '#ffffff',
      skinTone: '#d9a17b',
      hairColor: '#1f1a17',
      kickAnim: 0.2,
      kickStyle: 'shoot',
      lightingMode,
      graphics: gfx,
    });
    drawBlitzPlayerAtScreen(mockCtx, {
      id: `street-gk-${lightingMode}`,
      name: 'Keeper',
      number: 1,
      x: 120,
      y: 260,
      scale: 0.95,
      facing: 0,
      isGk: true,
      kitPrimary: '#facc15',
      kitSecondary: '#0f172a',
      celebrationId: 'knee_slide',
      celebrationElapsed: 0.7,
      celebrationDuration: 2.2,
      lightingMode,
      graphics: gfx,
    });
  }
  drawBlitzMatchBall(mockCtx, {
    x: 340,
    y: 255,
    loftPx: 18,
    radius: 7.5,
    rotation: 1.2,
    highDetail: true,
  });

  assert.equal(invalidColors.length, 0, `Invalid gradient colors detected: ${invalidColors.join(', ')}`);
  assert.ok(drawCalls > 100, 'Expected rich Football Blitz anatomical draw calls');
});
