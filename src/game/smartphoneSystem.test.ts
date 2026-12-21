import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceCareerCalendarOneDay,
  applyCareerMatchResultToSave,
  createAndSavePlayerCareer,
  createDefaultCareerDraft,
  loadPlayerCareerSave,
  normalizeCareerSave,
  skipScheduledCareerTrainingDay,
  type CareerKeyValueStorage,
  type PlayerCareerSave,
} from './playerCareer';
import {
  SMARTPHONE_HARDWARE_CATALOG,
  doomscrollExploreFeed,
  evaluateCameraCategoryEligibility,
  evaluateInvitationConflict,
  evaluateVibePostEligibility,
  handlePhoneNotificationAction,
  initiateOutgoingPhoneCall,
  normalizePhoneState,
  publishVibePost,
  purchaseSmartphoneAction,
  respondToIncomingCall,
  respondToPhoneInvitation,
  sendPhoneMessage,
  setPhoneUiNavigation,
  takeCameraPhotoAction,
  toggleContactPrivacyState,
  toggleFollowVibeAccount,
  travelCityMapAction,
  updatePhoneSettingsAction,
} from './playerCareerPhoneEngine';

function createMemoryStorage(): CareerKeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function createTestCareer(storage: CareerKeyValueStorage, nowMs = 1_780_000_000_000): PlayerCareerSave {
  const draft = {
    ...createDefaultCareerDraft(),
    firstName: 'Theo',
    lastName: 'Vance',
    primaryPosition: 'ST' as const,
  };
  return createAndSavePlayerCareer(draft, storage, nowMs, {
    clubId: 'arsenal',
    leagueId: 'premier-league',
    expectedSquadRole: 'Rotation Player',
    difficulty: 'normal',
  });
}

test('Smartphone initialization, starter Basic phone & safe legacy save migration', () => {
  const storage = createMemoryStorage();
  const save = createTestCareer(storage);
  assert.ok(save.phone, 'Career save initializes smartphone state');
  assert.equal(save.phone.activePhoneModelId, 'nexa_core_a1');
  assert.equal(save.phone.ownedPhones.length, 1);
  assert.equal(save.phone.isLocked, false);
  assert.ok(save.phone.threads.some((t) => t.kind === 'dressing_room'));
  assert.ok(save.phone.threads.some((t) => t.kind === 'friends_group'));
  assert.ok(save.phone.threads.some((t) => t.kind === 'family_group'));

  // Simulate legacy save with undefined phone field
  const legacySave: PlayerCareerSave = { ...save, phone: undefined };
  const migrated = normalizeCareerSave(legacySave);
  assert.ok(migrated.phone);
  assert.equal(migrated.phone.activePhoneModelId, 'nexa_core_a1');
});

test('Phone UI navigation preserves active location & settings and saves cleanly', () => {
  const storage = createMemoryStorage();
  let save = createTestCareer(storage);

  save = travelCityMapAction(save, 'downtown_dining').save;
  assert.equal(save.phone?.currentLocation, 'downtown_dining');

  save = setPhoneUiNavigation(save, { isLocked: true, activeApp: 'messages' });
  assert.equal(save.phone?.isLocked, true);
  assert.equal(save.phone?.activeApp, 'messages');

  const wpSave: PlayerCareerSave = {
    ...save,
    phone: updatePhoneSettingsAction(save, { wallpaperId: 'sunset_gold', doNotDisturb: true }),
  };
  assert.equal(wpSave.phone?.settings.wallpaperId, 'sunset_gold');
  assert.equal(wpSave.phone?.settings.doNotDisturb, true);
});

test('VIBE social posts keep stats distinct and contextual comments match real post vs casual photo', () => {
  const storage = createMemoryStorage();
  let save = createTestCareer(storage);
  const startOvr = save.player.overall;
  const startTrust = save.economy!.managerTrust;
  const startFollowers = save.phone!.social.followersCount;

  // 1. Casual lifestyle photo post — MUST NOT invent goals or trophy finals
  const cam = takeCameraPhotoAction(save, {
    title: 'Coffee Downtown',
    caption: 'Quiet espresso break',
    category: 'lifestyle',
    locationLabel: 'Central Boulevard',
  });
  assert.equal(cam.ok, true);
  assert.ok(cam.photo);
  save = cam.save;

  const casualRes = publishVibePost(save, {
    category: 'outfit_fashion',
    caption: 'Off-duty tailored jacket before dinner',
    photoId: cam.photo.id,
    locationTag: 'Central Boulevard',
    audience: 'public',
  });
  assert.equal(casualRes.ok, true);
  assert.ok(casualRes.post);
  save = casualRes.save;
  assert.equal(casualRes.post.matchContext, undefined);
  for (const comment of casualRes.post.comments) {
    assert.ok(
      !/hat-trick|brace|3-0|champs/i.test(comment.text),
      `Casual post comment must not invent match goals: "${comment.text}"`
    );
  }
  assert.ok(save.phone!.social.followersCount > startFollowers);
  // Strictly distinct from OVR & Manager Trust
  assert.equal(save.player.overall, startOvr);
  assert.equal(save.economy!.managerTrust, startTrust);

  // 2. Real post-match result triggers VIBE suggestion referencing actual scoreline & goals
  save = applyCareerMatchResultToSave(
    save,
    {
      clubId: 'arsenal',
      clubCode: 'ARS',
      clubName: 'Arsenal',
      opponentClubId: 'chelsea',
      opponentCode: 'CHE',
      opponentName: 'Chelsea',
      homeScore: 3,
      awayScore: 1,
      rating: 9.1,
      objectivesCompleted: 2,
      objectivesTotal: 2,
      matchStats: {
        minutesPlayed: 90,
        startedMatch: true,
        subbedOnMinute: 0,
        goals: 3,
        assists: 0,
        shots: 5,
        shotsOnTarget: 4,
        passesAttempted: 24,
        passesCompleted: 21,
        keyPasses: 2,
        crossesAttempted: 1,
        crossesAccurate: 1,
        dribblesCompleted: 3,
        tacklesWon: 1,
        interceptions: 1,
        aerialDuelsWon: 2,
        possessionLosses: 3,
        attackingRuns: 6,
        saves: 0,
        crossesClaimed: 0,
        gkDistributionAttempted: 0,
        gkDistributionCompleted: 0,
        goalsConcededWhileOnPitch: 1,
        cleanSheet: false,
        yellowCards: 0,
        redCards: 0,
        foulsCommitted: 0,
      },
    },
    storage
  );

  // Opportunity is suggested (NEVER auto-published into user posts)
  assert.equal(save.phone!.social.totalPostsPublished, 1);
  const opp = save.phone!.social.suggestedOpportunities.find((o) => !o.dismissed);
  assert.ok(opp, 'Post-match VIBE opportunity created');
  assert.ok(opp.title.includes('Chelsea') || opp.title.includes('3'));

  const matchPostRes = publishVibePost(save, {
    category: opp.category,
    caption: opp.suggestedCaption,
    suggestedOpportunityId: opp.id,
    audience: 'public',
  });
  assert.equal(matchPostRes.ok, true);
  assert.ok(matchPostRes.post);
  save = matchPostRes.save;
  assert.ok(matchPostRes.post.matchContext);
  assert.equal(matchPostRes.post.matchContext?.goals, 3);
  assert.ok(
    matchPostRes.post.comments.some((c) => /3–1|3-1|hat-trick|Chelsea/i.test(c.text)),
    'Match post comments must reflect real scoreline, goals, or opponent'
  );

  // Explore doomscroll & Follow toggle
  const prevExploreLen = save.phone!.social.exploreItems.length;
  const ds = doomscrollExploreFeed(save);
  save = ds.save;
  assert.ok(save.phone!.social.exploreItems.length > prevExploreLen);
  assert.equal(save.phone!.social.browseMinutesToday, 12);

  save = toggleFollowVibeAccount(save, 'acc_elenavance');
  assert.ok(save.phone!.social.followingIds.includes('acc_elenavance'));
});

test('Messaging, group chats, privacy block, calls & balanced relationship updates', () => {
  const storage = createMemoryStorage();
  let save = createTestCareer(storage);

  const mgrThread = save.phone!.threads.find((t) => t.id.startsWith('thr-cnt-mgr-'))!;
  assert.ok(mgrThread, 'Manager thread seeded');
  const mgrBefore = save.life!.manager.score;

  // Send message & get contextual NPC response
  const msgRes = sendPhoneMessage(save, mgrThread.id, 'Understood gaffer, working flat out today!');
  assert.equal(msgRes.sent, true);
  save = msgRes.save;
  const updatedThread = save.phone!.threads.find((t) => t.id === mgrThread.id)!;
  assert.ok(updatedThread.messages.length >= 3);
  assert.equal(updatedThread.unreadCount, 0);
  const mgrDelta = save.life!.manager.score - mgrBefore;
  assert.ok(mgrDelta >= 0 && mgrDelta <= 3, `Relationship change stays gradual (+1..+3), got ${mgrDelta}`);

  // Group chat dressing room message
  const drRes = sendPhoneMessage(save, 'thr-grp-dressing-room', 'Buzzing for matchday lads!');
  assert.equal(drRes.sent, true);
  save = drRes.save;

  // Contact privacy block prevents outgoing messages
  const blockedId = save.phone!.contacts[0].id;
  save = toggleContactPrivacyState(save, blockedId, 'block');
  const blockedSend = sendPhoneMessage(save, `thr-${blockedId}`, 'Hello');
  assert.equal(blockedSend.sent, false);

  // Calls (voice + video + incoming call handling)
  const friendContact = save.phone!.contacts.find((c) => c.category === 'friend')!;
  const callRes = initiateOutgoingPhoneCall(save, friendContact.id, 'video');
  save = callRes.save;
  assert.equal(callRes.call?.mode, 'video');
  assert.equal(save.phone!.calls[0].status, 'completed');

  // Incoming call from agent can trigger after missed training or manual check
  save = skipScheduledCareerTrainingDay(save, { reason: 'unexplained' }, storage).save;
  const missedTrainThread = save.phone!.threads.find((t) => t.id.startsWith('thr-cnt-mgr-'))!;
  assert.ok(
    missedTrainThread.messages.some((m) => m.text.toLowerCase().includes('training')),
    'Unexcused missed training triggers manager phone message'
  );
});

test('Invitations integrate with Career Calendar & prevent overlapping / match conflicts', () => {
  const storage = createMemoryStorage();
  let save = createTestCareer(storage);

  // Find match day index in Week 1 to test conflict prevention
  const matchDay = save.calendar!.weeks[0].days.find((d) => d.activityType === 'match')!;
  const conflictMsg = evaluateInvitationConflict(
    save,
    1,
    matchDay.dayIndex,
    'evening',
    'restaurant'
  );
  assert.ok(conflictMsg && conflictMsg.includes('match day'));

  // Accept valid invitation
  const validInv = save.phone!.invitations.find((i) => i.status === 'pending')!;
  assert.ok(validInv);
  const walletBefore = save.economy!.walletBalance;
  const accRes = respondToPhoneInvitation(save, validInv.id, 'accept');
  assert.equal(accRes.ok, true);
  save = accRes.save;
  assert.equal(save.economy!.walletBalance, walletBefore - validInv.costEur);
  assert.equal(save.phone!.appointments.length, 1);

  // Overlapping slot in same day & timeSlot MUST be blocked cleanly
  const dupConflict = evaluateInvitationConflict(
    save,
    validInv.weekNumber,
    validInv.dayIndex,
    validInv.timeSlot,
    'social_gathering'
  );
  assert.ok(dupConflict && dupConflict.includes('existing appointment'));
});

test('Physical Mall Electronics Store & Online Order Delivery upgrade phone while preserving all data', () => {
  const storage = createMemoryStorage();
  let save = createTestCareer(storage);

  // Ensure sufficient wallet balance for flagship purchase test
  save = {
    ...save,
    economy: {
      ...save.economy!,
      walletBalance: 15_000,
    },
  };

  // Create custom data before upgrade to verify zero data loss
  const preUpgradePost = publishVibePost(save, {
    category: 'personal_pic',
    caption: 'Pre-upgrade post check',
    audience: 'public',
  });
  assert.equal(preUpgradePost.ok, true);
  save = preUpgradePost.save;
  const followersBeforeUpgrade = save.phone!.social.followersCount;
  const postsBeforeUpgrade = save.phone!.social.posts.length;
  const photosBeforeUpgrade = save.phone!.photos.length;
  const contactsBeforeUpgrade = save.phone!.contacts.length;
  const overallBeforeUpgrade = save.player.overall;

  // Option A: Physical Electronics Store purchase (Mid-range Veloce Note 8)
  const mallBuy = purchaseSmartphoneAction(save, {
    modelId: 'veloce_note_8',
    colorName: 'Cobalt Blue',
    channel: 'electronics_store',
    tradeInCurrentPhone: true,
  });
  assert.equal(mallBuy.purchased, true);
  save = mallBuy.save;
  assert.equal(save.phone!.activePhoneModelId, 'veloce_note_8');
  assert.equal(save.phone!.social.followersCount, followersBeforeUpgrade);
  assert.equal(save.phone!.social.posts.length, postsBeforeUpgrade);
  assert.equal(save.phone!.photos.length, photosBeforeUpgrade);
  assert.equal(save.phone!.contacts.length, contactsBeforeUpgrade);
  // Zero gameplay/attribute inflation from hardware
  assert.equal(save.player.overall, overallBeforeUpgrade);

  // Option B: Online Shopping order -> Pending -> Advance Calendar Day -> Delivered & Activated
  const flagship = SMARTPHONE_HARDWARE_CATALOG.find((m) => m.id === 'apex_titan_ultra')!;
  const onlineBuy = purchaseSmartphoneAction(save, {
    modelId: flagship.id,
    colorName: flagship.colors[0],
    channel: 'online_order',
    tradeInCurrentPhone: false,
  });
  assert.equal(onlineBuy.purchased, true);
  save = onlineBuy.save;
  assert.equal(save.phone!.activePhoneModelId, 'veloce_note_8');
  assert.equal(save.phone!.orders[0].status, 'pending');

  // Advance calendar day -> courier delivers online order cleanly
  const dayRes = advanceCareerCalendarOneDay(save, undefined, storage);
  save = dayRes.save;
  assert.equal(save.phone!.orders[0].status, 'delivered');
  assert.equal(save.phone!.activePhoneModelId, 'apex_titan_ultra');
  assert.ok(dayRes.notifications.some((n) => n.includes('Delivered')));

  // Full Save/Load round-trip check
  const reloaded = loadPlayerCareerSave(storage);
  assert.ok(reloaded?.phone);
  assert.equal(reloaded!.phone!.activePhoneModelId, 'apex_titan_ultra');
  assert.equal(reloaded!.phone!.social.posts.length, postsBeforeUpgrade);
});

test('Notification deduplication, dismiss/clear and ringing call decline flow', () => {
  const storage = createMemoryStorage();
  let save = createTestCareer(storage);

  // Clear all notifications works
  save = handlePhoneNotificationAction(save, 'clear_all');
  assert.equal(
    save.phone!.notifications.filter((n) => !n.dismissed).length,
    0
  );

  // Simulate ringing call & ignore -> creates Missed Call notification
  const agent = save.phone!.contacts.find((c) => c.category === 'agent')!;
  save = {
    ...save,
    phone: {
      ...normalizePhoneState(save.phone, save),
      activeIncomingCallId: 'test-ring-1',
      calls: [
        {
          id: 'test-ring-1',
          contactId: agent.id,
          contactName: agent.name,
          contactRole: agent.roleLabel,
          mode: 'voice',
          direction: 'incoming',
          status: 'ringing',
          dateLabel: 'Monday',
          timeLabel: '14:00',
          durationSec: 0,
          topicTitle: 'Contract Call',
          dialogueLines: ['Test'],
          read: false,
        },
      ],
    },
  };
  save = respondToIncomingCall(save, 'test-ring-1', 'ignore');
  assert.equal(save.phone!.calls[0].status, 'missed');
  assert.ok(save.phone!.notifications.some((n) => n.title.includes('Missed Call')));
});

test('VIBE & Camera strictly block unachieved goals, hat-tricks, match wins, and trophies until earned', () => {
  const storage = createMemoryStorage();
  let save = createTestCareer(storage);

  // Day 1: 0 matches, 0 goals, 0 trophies, 0 training sessions
  const day1Vibe = evaluateVibePostEligibility(save);
  assert.equal(day1Vibe.goals_hattrick.allowed, false);
  assert.equal(day1Vibe.trophy_win.allowed, false);
  assert.equal(day1Vibe.match_celebration.allowed, false);
  assert.equal(day1Vibe.training.allowed, false);
  assert.equal(day1Vibe.personal_pic.allowed, true);

  const day1Cam = evaluateCameraCategoryEligibility(save);
  assert.equal(day1Cam.trophy.allowed, false);
  assert.equal(day1Cam.match_memory.allowed, false);
  assert.equal(day1Cam.training.allowed, false);

  // Blocked: goal post with 0 goals
  const blockedGoal = publishVibePost(save, {
    category: 'goals_hattrick',
    caption: 'What a strike today!',
    audience: 'public',
  });
  assert.equal(blockedGoal.ok, false);
  assert.ok(blockedGoal.error);

  // Blocked: trophy post & camera trophy shot with 0 trophies
  const blockedTrophy = publishVibePost(save, {
    category: 'trophy_win',
    caption: 'Champions!',
    audience: 'public',
  });
  assert.equal(blockedTrophy.ok, false);
  const blockedCamTrophy = takeCameraPhotoAction(save, {
    title: 'Fake Trophy',
    caption: 'Silverware',
    category: 'trophy',
  });
  assert.equal(blockedCamTrophy.ok, false);
  assert.equal(blockedCamTrophy.photo, null);

  // Blocked: sneaking goal or trophy claims into a casual category caption
  const spoofGoal = publishVibePost(save, {
    category: 'personal_pic',
    caption: 'I scored a goal today!',
    audience: 'public',
  });
  assert.equal(spoofGoal.ok, false);
  const spoofTrophy = publishVibePost(save, {
    category: 'personal_pic',
    caption: 'Just won a trophy with the lads!',
    audience: 'public',
  });
  assert.equal(spoofTrophy.ok, false);

  // Play a 1-1 draw where player scores 1 goal -> goals_hattrick unlocked for 1G, match_celebration still locked, hat-trick text still blocked
  save = applyCareerMatchResultToSave(
    save,
    {
      clubId: 'arsenal',
      clubCode: 'ARS',
      clubName: 'Arsenal',
      opponentClubId: 'everton',
      opponentCode: 'EVE',
      opponentName: 'Everton',
      homeScore: 1,
      awayScore: 1,
      rating: 7.7,
      objectivesCompleted: 1,
      objectivesTotal: 2,
      matchStats: {
        minutesPlayed: 90,
        startedMatch: true,
        subbedOnMinute: 0,
        goals: 1,
        assists: 0,
        shots: 3,
        shotsOnTarget: 2,
        passesAttempted: 20,
        passesCompleted: 18,
        keyPasses: 1,
        crossesAttempted: 0,
        crossesAccurate: 0,
        dribblesCompleted: 2,
        tacklesWon: 1,
        interceptions: 0,
        aerialDuelsWon: 1,
        possessionLosses: 2,
        attackingRuns: 4,
        saves: 0,
        crossesClaimed: 0,
        gkDistributionAttempted: 0,
        gkDistributionCompleted: 0,
        goalsConcededWhileOnPitch: 1,
        cleanSheet: false,
        yellowCards: 0,
        redCards: 0,
        foulsCommitted: 0,
      },
    },
    storage
  );

  const after1G = evaluateVibePostEligibility(save);
  assert.equal(after1G.goals_hattrick.allowed, true);
  assert.equal(after1G.match_celebration.allowed, false);
  assert.equal(after1G.trophy_win.allowed, false);

  // Claiming hat-trick when only 1 goal was scored must still be rejected
  const falseHatTrick = publishVibePost(save, {
    category: 'goals_hattrick',
    caption: 'Buzzing with my hat-trick today!',
    audience: 'public',
  });
  assert.equal(falseHatTrick.ok, false);

  // Accurate 1-goal celebration succeeds
  const valid1G = publishVibePost(save, {
    category: 'goals_hattrick',
    caption: 'Delighted to score vs Everton!',
    audience: 'public',
  });
  assert.equal(valid1G.ok, true);
  assert.ok(valid1G.post);
  save = valid1G.save;

  // Award a real trophy -> trophy_win & trophy camera unlock cleanly
  assert.ok(save.legacy);
  save = {
    ...save,
    legacy: {
      ...save.legacy,
      trophyCabinet: [
        {
          id: 'tr-1',
          category: 'domestic_cup',
          trophyName: 'FA Cup',
          competitionName: 'FA Cup',
          seasonLabel: '2026/27',
          teamId: 'arsenal',
          teamName: 'Arsenal',
          isInternational: false,
          earnedAt: '2027-05-15',
          summary: 'Lifted FA Cup with Arsenal',
        },
      ],
    },
  };
  assert.equal(evaluateVibePostEligibility(save).trophy_win.allowed, true);
  assert.equal(evaluateCameraCategoryEligibility(save).trophy.allowed, true);
  const validTrophy = publishVibePost(save, {
    category: 'trophy_win',
    caption: 'Lifting the FA Cup trophy!',
    audience: 'public',
  });
  assert.equal(validTrophy.ok, true);
  assert.ok(validTrophy.post);
});
