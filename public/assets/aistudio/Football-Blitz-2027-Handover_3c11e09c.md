# Football Blitz 2027 · Player Career lifecycle

## A. Project analysis

The uploaded game is a React 19 and TypeScript application built with Vite, Tailwind and a PWA service worker. It has a custom football simulation and a separate career layer. Player Career lives in a single saved PlayerCareerSave. Exhibition and career share an offline player database with lazily loaded league squads, pyramid movement and external UEFA clubs. Changing the shared database would leak career changes into Exhibition.

PlayerRecord in src/data/football/types.ts carries the ID, club, name, nationality, age, primary and secondary positions, preferred foot, height, shirt number, overall, optional potential, physical appearance, role, six summary attributes and optional detailed outfield or goalkeeper attributes. The existing profile builder in src/data/football/attributes.ts provides position-specific profiles. Career statistics belong to season competition maps. Player-only career history is separate.

The previous AI market kept movedPlayer records and club assignments under worldNews.squadOverrides. League and UEFA selectors duplicated parts of the merge. The pre-match screen applied overrides only after a transfer. Reset and normalization reconstructed the object from two fields, so new state would silently disappear. The new lifecycle is an optional versioned field of the same object. A short journal records in-season moves and awards until the next rollover.

The existing dashboard calls completeCareerSeasonAndStartNext. It finishes continental and domestic play, settles league movement, evaluates awards, archives the user's season, builds the new season and persists it. Season completion also serves the voluntary retirement path. The update preloads squads for the 34 divisions in batches before user-triggered completion. The closing season uses old rosters through the finals. After honours are known, an ID-based pass calculates AI ages and retirements, archives records, handles loan returns, measures positional gaps, admits graduates, develops survivors, and supplies the resulting overrides to the new season. The user's ID is excluded. The existing user age progression and voluntary retirement remain in charge.

Creation already used shared min/max values for slider and buttons. The old maximum was 30 and the default was 18. Both creation entry points now reject invalid integers, fractional and non-finite values. Existing adult saves bypass creation validation.

## B. Implementation guide

Football-Blitz-2027.patch is the complete Part B code. Each diff header identifies the exact path, each @@ locates a hunk, minus lines show old code, plus lines supply the replacement and space-prefixed lines are anchors. All new files are included in full. The source ZIP already contains these edits. Apply the patch only to an unmodified baseline.

| File or group | Responsibility |
|---|---|
| package.json and bun.lock | Bundle fflate 0.8.2 for offline compression. |
| src/data/football/squads/pyramidSquads.ts | Export existing nationality and name pools without editing player records. |
| src/game/aiLifecycle.ts | New seeded simulation, roster resolver, national pool, balancing, academy intake, development and permanent history. |
| src/game/playerCareer.ts | Draft rules, season ordering, save guards, offer and call-up context, rollback of pyramid assignments on write failure. |
| src/game/worldFootballNews.ts | Preserve the lifecycle through normalization and deals, record awards and moves, filter rumours, merge rosters and publish retirement news. |
| src/game/playerCareerStorage.ts | Versioned compressed payload, cached between season transitions, legacy reads, tighter fallback on quota pressure. |
| src/game/playerCareerSeason.ts, footballPyramid.ts and uefaCompetitions.ts | Route domestic, catch-up and continental selection through the same current squads. |
| src/game/playerCareerInternational.ts and playerCareerAwards.ts | Update country pools and award nominees, suppress stale superstar fallbacks after rollover. |
| src/game/playerCareerTransfers.ts, playerCareerFinance.ts, playerCareerEvents.ts and playerCareerLife.ts | Use career depth, competition for places and teammates in existing user-facing decisions. |
| src/components/menu/PlayerCareerCreate.tsx, PlayerCareerDashboard.tsx, PlayerCareerPreMatch.tsx and PlayerCareerWorldNewsView.tsx | Integer age control, rollover lock and progress, live lineups and searchable retirement archive. |
| src/game/aiLifecycle.test.ts and scripts/checkCareerWorld.ts | New numbered tests and 25-season save/reload runner. |
| Existing test files listed below | Move outdated draft ages into the accepted range. Simulate adult ages after creation where required, including an adult partner fixture in the family eligibility test. |

### Balancing and data limits

The base retirement rates are 0%, 2%, 8%, 22%, 45%, 70% and 90% for the requested brackets, evaluated after ageing. Overall, minutes, games and average rating adjust them. The random stream is derived from career ID, season, player and decision. A repeatable roll and the persisted season marker protect completed years. The dashboard locks repeat taps. A newly entered season with an untouched opening calendar blocks immediate re-completion. Advance the calendar before another intentional skip.

Set balance.academy by club ID on a 0–1 scale. Otherwise club overall estimates resources. The target depth is 20, optional extra intake is limited to thin youth groups below 23 total players and the intake ceiling is 30. Youth quality and chances of a rare prospect rise with resources. Wonderkid probability varies from 0.48% to 1.12%, centred on 0.8%. The game's 11 existing name pools supply nationality-consistent recruits. Clubs outside those pools recruit from the available countries. The first intake includes depth repair across all leagues. Most later replacements fill actual departures. No fixed intake happens on load.

Training is a seeded seasonal estimate. The source lacks persistent per-AI-player training, injury history and academy facilities. No injury events are invented. Missing competition data, including lightweight simulation, is treated as unknown usage. Real individual stats are retained where recorded. Titles are credited by closing squad membership. The archive includes league and UEFA stat lines, club changes, available awards and retirement details. Data absent from old saves cannot be reconstructed. AI transfers retain the game's own rumours, negotiations, fee, wage, loan and renewal model. Detailed user contract negotiations remain exclusive to the controlled player.

Open World News and expand Retirement archive to search by name, last club or season. Every retirement has a permanent announcement there. The main news feed features up to 20 individual reports and a summary for larger groups, prioritising the user's club and higher ratings. This leaves space for promotion and competition stories.

### Save migration

Keep fb2027_player_career_save_v1 and the existing schema. The save adapter accepts prior raw or compact careers. Missing lifecycle data starts at the next completion, without backdating. A compressed AI payload stores real-player growth, generated identities, compact stat lines and archives. The remaining career body can be compressed separately. The existing tighter storage tiers remain available. Back up the old save before installation. Older game builds cannot reliably read the new compressed format. A failed write can surface an error. Never clear storage as a migration step.

## C. Google AI Studio

Open Football-Blitz-2027-AI-Studio.txt and paste the complete contents into the original project. It embeds the verified patch and includes conflict handling and tests. If the editor limits message size, attach the same text file as the instruction document. The updated ZIP is an alternative starting point. Do not reapply the prompt to an already patched copy.

## D. Verification

The exact patch was applied with git apply --check and git apply to a fresh extraction of football-blitz-1.zip. The source and scripts were compared byte for byte, as were package.json and bun.lock. The project ZIP passed CRC and changed-file comparison checks. The fresh copy used the locally installed npm dependencies. Node 24.24.0 was used.

| Check | Observed result |
|---|---|
| npm run lint | Passed TypeScript validation |
| npm run build | Passed Vite production build and service worker generation. Chunk size and import warnings remain. |
| node --import tsx --test src/game/aiLifecycle.test.ts | All 17 numbered checks plus the integration parent passed. |
| node --import tsx scripts/checkCareerWorld.ts | All 25 rollovers and reloads completed under a simulated 5 MiB storage cap. |
| node --import tsx --test --test-concurrency=3 src/game/*.test.ts src/data/football/*.test.ts | 360 passed and 4 failed out of 364. |

The same four failing cases reproduced on the original source. The Championship rating spread assertion in src/data/football/attributes.test.ts found 14 points (65–79). The three src/game/engine.test.ts failures involve sprint stamina, the kickoff/full-time transition and normal sprint behaviour after directional skills. These systems were left unchanged.

### Focused run on the clean patched copy

~~~text
Intake 1525 wonderkids 14 retired 99 save characters 272432
✔ 13. Only integer ages 16–18 at creation, default 17 (3.460474ms)
✔ 2. Under 32 cannot retire (0.212116ms)
✔ 3. Exceptional 41-year-olds can keep playing (0.144685ms)
✔ 11. Development varies, stalls, declines and respects potential (1.876325ms)
▶ Integrated offline world
  ✔ 17. Legacy career with adult user and no lifecycle is valid (0.162873ms)
  ✔ 1. AI retire after ageing (3.532401ms)
  ✔ 4. Club and national selection exclude retirees, base database unchanged (34.540572ms)
  ✔ 5. History and season stats preserved (4.504289ms)
  ✔ 6. Retirement wire is unique on repeat (0.254769ms)
  ✔ 7. Fictional intakes with identity, attributes and zero stats (4.307255ms)
  ✔ 8. No duplicate IDs or overwritten originals (0.618561ms)
  ✔ 9. Ratings and ceilings in range (0.225085ms)
  ✔ 10. Wonderkids rare across a full intake (0.864888ms)
  ✔ 12. User at 43 remains controlled and active (0.109333ms)
  ✔ 14. Actual AI transfer, salary, club move and stale target rejection (1.8531ms)
  ✔ 15. Reload and compact tiers preserve lifecycle exactly (427.430629ms)
  ✔ 16. Repeated rollover and stale save cannot age twice (44.296392ms)
✔ Integrated offline world (2488.630399ms)
ℹ tests 18
ℹ suites 0
ℹ pass 18
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 3104.9955
~~~

The exceptional-player assertion tests the continuation probability. The transfer test exercises an actual completed AI deal and stale-target rejection. It does not drive a live scouting UI or simulate every rumour stage. The legacy test uses a generated pre-lifecycle adult save. No personal saved career was supplied.

### Long run

The harness sets week 15 before each skip and exercises the game's own season completion and reload. It checks unique active IDs, age increments, archive membership for departures, new recruit ages, minimum squad size, controlled-player ageing and the storage threshold. Timings use the host CPU. They exclude reload and are not Android benchmarks. The 5 MiB check counts two bytes per character for this save alone. Browser quotas and other saved data vary. Memory and blocking rollover time on low-end phones remain device-test risks.

~~~csv
season,active,retiredTotal,academyActive,saveChars,rolloverMs
2027/28,14909,99,1525,272478,1975
2028/29,15313,199,2029,341153,2295
2029/30,15586,319,2422,401839,2433
2030/31,15736,485,2738,463013,2527
2031/32,15869,686,3072,522978,2329
2032/33,15998,933,3448,586536,2480
2033/34,16107,1246,3870,651178,2757
2034/35,16195,1676,4388,723881,2697
2035/36,16263,2274,5054,801611,2696
2036/37,16305,3019,5841,885065,3195
2037/38,16328,4032,6877,978148,3090
2038/39,16343,5246,8106,1081795,2918
2039/40,16352,6564,9433,1186411,2658
2040/41,16356,7882,10755,1291864,2886
2041/42,16359,9223,12089,1395963,2901
2042/43,16368,10385,13231,1496713,3042
2043/44,16379,11396,14215,1589728,3019
2044/45,16393,12314,15077,1678313,3046
2045/46,16420,12948,15636,1754108,3287
2046/47,16443,13600,16081,1829386,3125
2047/48,16479,14107,16324,1897801,2971
2048/49,16518,14670,16476,1967196,3190
2049/50,16571,15162,16559,2032195,3549
2050/51,16608,15643,16607,2097621,3281
2051/52,16666,16128,16666,2162124,2952
~~~

### Manual release checks still needed

1. In an offline-capable installed build, load a backup of a real adult career. Confirm existing age, trophies, history and transfers. Test 16, 17 and 18 on both slider and buttons.
2. Double tap Complete Season and immediately reload. Inspect the archived season, final club, one age increase, the searchable retirement notice and the retained user.
3. Compare a domestic lineup, a UEFA fixture and national selection. Verify graduate participation, a loan return and an unchanged Exhibition squad.
4. On a low-memory Android phone, measure frame stalls, peak memory, available origin quota, archive scrolling and an offline cold restart. Use a disposable save for a storage-full test. Confirm the prior save survives a failed write.

### Exact file manifest

- bun.lock
- package.json
- scripts/checkCareerWorld.ts
- src/components/menu/PlayerCareerCreate.tsx
- src/components/menu/PlayerCareerDashboard.tsx
- src/components/menu/PlayerCareerPreMatch.tsx
- src/components/menu/PlayerCareerWorldNewsView.tsx
- src/data/football/squads/pyramidSquads.ts
- src/game/aiLifecycle.test.ts
- src/game/aiLifecycle.ts
- src/game/careerDifficultyAndInternational.test.ts
- src/game/careerOverhaul2027.test.ts
- src/game/difficultyRebalance.test.ts
- src/game/footballPyramid.test.ts
- src/game/footballPyramid.ts
- src/game/injuryFitnessSubstitution.test.ts
- src/game/playerCareer.test.ts
- src/game/playerCareer.ts
- src/game/playerCareerAwards.ts
- src/game/playerCareerCorrection.test.ts
- src/game/playerCareerEvents.ts
- src/game/playerCareerEventsAndOffers.test.ts
- src/game/playerCareerFinance.test.ts
- src/game/playerCareerFinance.ts
- src/game/playerCareerFixUpdate.test.ts
- src/game/playerCareerInternational.ts
- src/game/playerCareerLife.ts
- src/game/playerCareerLifeExpansion.test.ts
- src/game/playerCareerPhase23.test.ts
- src/game/playerCareerPhase4.test.ts
- src/game/playerCareerPhase5.test.ts
- src/game/playerCareerPhase6.test.ts
- src/game/playerCareerPhase7.test.ts
- src/game/playerCareerSeason.test.ts
- src/game/playerCareerSeason.ts
- src/game/playerCareerStorage.ts
- src/game/playerCareerTransfers.ts
- src/game/staminaFatigueAttendance.test.ts
- src/game/uefaCompetitions.test.ts
- src/game/uefaCompetitions.ts
- src/game/worldFootballNews.ts
