import type {
  CareerMatchHistoryEntry,
  PlayerCareerSave,
} from './playerCareer';

const CAREER_FREE_AGENT_CLUB_ID = 'free-agent-career';

function getCareerAbsoluteDay(save: PlayerCareerSave): number {
  const weekNum = Math.max(1, save.calendar?.currentWeekNumber ?? 1);
  const dayIdx = Math.max(0, Math.min(6, save.calendar?.activeDayIndex ?? 0));
  return (weekNum - 1) * 7 + dayIdx + 1;
}
import {
  adjustAgentRelationship,
  adjustManagerRelationship,
  adjustTeammateRelationship,
  updateReputationProfile,
  type PlayerCareerLifeState,
} from './playerCareerLife';
import { getLifestyleCatalogItem } from './playerCareerLifestyle';
import { computeCareerFullDateLabel } from './playerCareerTransfers';
import { findOfflineClubById, getOfflineLeagueById } from '../data/football/offlineDb';
import {
  CITY_MAP_LOCATIONS,
  PHONE_CASES,
  PHONE_MUSIC_TRACKS,
  PHONE_WALLPAPERS,
  SMARTPHONE_HARDWARE_CATALOG,
  VIBE_POST_CATEGORIES,
  buildExploreFeedBatch,
  generateContextualVibeComments,
  getCityLocationInfo,
  getInitialRecommendedAccounts,
  getSmartphoneModelById,
} from './playerCareerPhoneCatalog';
import type {
  OwnedSmartphoneRecord,
  PhoneAppId,
  PhoneCalendarAppointment,
  PhoneCallMode,
  PhoneCallRecord,
  PhoneCaseOption,
  PhoneContactCategory,
  PhoneContactRecord,
  PhoneInvitationKind,
  PhoneInvitationRecord,
  PhoneMessageItem,
  PhoneMessageThread,
  PhoneNotificationCategory,
  PhoneNotificationItem,
  PhoneOrderRecord,
  PhonePhotoCategory,
  PhonePhotoRecord,
  PhoneSettingsState,
  PhoneSuggestedReply,
  PhoneTimeSlot,
  PlayerCareerWorldLocationId,
  PlayerSmartphoneState,
  VibeCommentRecord,
  VibeExploreItem,
  VibePostCategory,
  VibePostMatchContext,
  VibePostRecord,
  VibeSocialState,
  VibeSuggestedOpportunity,
} from './playerCareerPhoneTypes';

export const PLAYER_PHONE_SCHEMA_VERSION = 1;

const AVATAR_COLORS = [
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#6366f1',
  '#ec4899',
  '#14b8a6',
  '#8b5cf6',
] as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function toHandle(name: string): string {
  const clean = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  return `@${clean.slice(0, 14) || 'player27'}`;
}

function getTimeLabelForAction(seedOffset: number): string {
  const hour = 9 + (Math.abs(seedOffset) % 12);
  const minute = (Math.abs(seedOffset * 7) % 12) * 5;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function getDateLabelFromSave(save: Pick<PlayerCareerSave, 'calendar'>): {
  weekNumber: number;
  dayIndex: number;
  absoluteDay: number;
  dateLabel: string;
} {
  const weekNumber = Math.max(1, save.calendar?.currentWeekNumber ?? 1);
  const dayIndex = Math.max(0, Math.min(6, save.calendar?.activeDayIndex ?? 0));
  const absoluteDay = (weekNumber - 1) * 7 + dayIndex + 1;
  return {
    weekNumber,
    dayIndex,
    absoluteDay,
    dateLabel: computeCareerFullDateLabel(weekNumber, dayIndex),
  };
}

function resolveClubAndLeagueNames(save: Pick<PlayerCareerSave, 'clubId' | 'leagueId'>): {
  clubName: string;
  leagueName: string;
  headlineClubs: string[];
} {
  const club =
    save.clubId && save.clubId !== CAREER_FREE_AGENT_CLUB_ID
      ? findOfflineClubById(save.clubId)
      : null;
  const league = save.leagueId ? getOfflineLeagueById(save.leagueId) : null;
  return {
    clubName: club?.name ?? 'Free Agent XI',
    leagueName: league?.name ?? 'Premier League',
    headlineClubs: [club?.name ?? 'Arsenal', 'Real Madrid', 'Inter Milan'],
  };
}

export function buildContactsFromLife(
  life: PlayerCareerLifeState | undefined,
  saveMeta: { clubName: string },
  existingContacts: PhoneContactRecord[] = []
): PhoneContactRecord[] {
  const existingById = new Map(existingContacts.map((c) => [c.id, c]));
  const result: PhoneContactRecord[] = [];
  const pushOrMerge = (contact: Omit<PhoneContactRecord, 'muted' | 'blocked'>) => {
    const prev = existingById.get(contact.id);
    result.push({
      ...contact,
      muted: prev?.muted ?? false,
      blocked: prev?.blocked ?? false,
      lastStatusText: prev?.lastStatusText || contact.lastStatusText,
    });
  };

  if (life?.manager) {
    pushOrMerge({
      id: `cnt-mgr-${life.manager.id}`,
      name: life.manager.name,
      handle: toHandle(life.manager.name),
      category: 'manager',
      roleLabel: `First-Team Manager · ${saveMeta.clubName}`,
      clubName: saveMeta.clubName,
      personality: life.manager.personality,
      relationshipScore: life.manager.score,
      linkedLifeType: 'manager',
      linkedLifeId: life.manager.id,
      verified: true,
      avatarBg: '#1d4ed8',
      avatarInitials: getInitials(life.manager.name),
      lastStatusText: 'Preparation starts on the grass.',
    });
  }

  if (life?.agent) {
    pushOrMerge({
      id: `cnt-agt-${life.agent.id}`,
      name: life.agent.name,
      handle: toHandle(life.agent.name),
      category: 'agent',
      roleLabel: 'Licensed Football Agent',
      personality: life.agent.personality,
      relationshipScore: life.agent.score,
      linkedLifeType: 'agent',
      linkedLifeId: life.agent.id,
      verified: true,
      avatarBg: '#d97706',
      avatarInitials: getInitials(life.agent.name),
      lastStatusText: 'Always open to transfer & brand calls.',
    });
  }

  const teammates = Object.values(life?.teammates ?? {}).slice(0, 8);
  teammates.forEach((tm, idx) => {
    pushOrMerge({
      id: `cnt-tm-${tm.playerId || tm.id}`,
      name: tm.name,
      handle: toHandle(tm.name),
      category: 'teammate',
      roleLabel: `${tm.position} #${tm.shirtNumber} · ${saveMeta.clubName}`,
      clubName: saveMeta.clubName,
      personality: tm.personality,
      relationshipScore: tm.score,
      linkedLifeType: 'teammate',
      linkedLifeId: tm.playerId || tm.id,
      verified: true,
      avatarBg: AVATAR_COLORS[idx % AVATAR_COLORS.length],
      avatarInitials: getInitials(tm.name),
      lastStatusText: `${tm.position} | Focus on matchday`,
    });
  });

  (life?.family ?? [])
    .filter((f) => f.alive)
    .slice(0, 4)
    .forEach((fam, idx) => {
      pushOrMerge({
        id: `cnt-fam-${fam.id}`,
        name: fam.name,
        handle: toHandle(fam.name),
        category: 'family',
        roleLabel: `${fam.relation} · Family`,
        personality: fam.personality,
        relationshipScore: fam.score,
        linkedLifeType: 'family',
        linkedLifeId: fam.id,
        avatarBg: idx % 2 === 0 ? '#10b981' : '#0d9488',
        avatarInitials: getInitials(fam.name),
        lastStatusText: 'Always cheering for you from home ❤️',
      });
    });

  (life?.friends ?? []).slice(0, 4).forEach((fr, idx) => {
    pushOrMerge({
      id: `cnt-fr-${fr.id}`,
      name: fr.name,
      handle: toHandle(fr.name),
      category: 'friend',
      roleLabel: 'Close Friend',
      personality: fr.personality,
      relationshipScore: fr.score,
      linkedLifeType: 'friend',
      linkedLifeId: fr.id,
      avatarBg: AVATAR_COLORS[(idx + 2) % AVATAR_COLORS.length],
      avatarInitials: getInitials(fr.name),
      lastStatusText: 'Up for coffee or hangout anytime.',
    });
  });

  if (life?.romance?.partner) {
    const p = life.romance.partner;
    pushOrMerge({
      id: `cnt-partner-${p.id}`,
      name: p.name,
      handle: toHandle(p.name),
      category: 'partner',
      roleLabel: `Partner (${p.profession})`,
      personality: p.personality,
      relationshipScore: p.score,
      linkedLifeType: 'partner',
      linkedLifeId: p.id,
      avatarBg: '#ec4899',
      avatarInitials: getInitials(p.name),
      lastStatusText: 'Proud of you always 💙',
    });
  }

  // Always include Club Physio, Commercial Sponsor Exec, and a Friendly Rival Pro
  pushOrMerge({
    id: 'cnt-staff-physio',
    name: 'Dr. Martin Klein',
    handle: '@martinklein_med',
    category: 'club_staff',
    roleLabel: `Head of Performance · ${saveMeta.clubName}`,
    clubName: saveMeta.clubName,
    personality: 'Calm',
    relationshipScore: 68,
    avatarBg: '#0284c7',
    avatarInitials: 'MK',
    lastStatusText: 'Keep tracking recovery & sleep hours.',
  });

  pushOrMerge({
    id: 'cnt-sponsor-stride',
    name: 'Clara Beaumont',
    handle: '@clara_stridebrand',
    category: 'sponsor',
    roleLabel: 'Brand Partnerships · Stride Apparel',
    personality: 'Ambitious',
    relationshipScore: 60,
    verified: true,
    avatarBg: '#7c3aed',
    avatarInitials: 'CB',
    lastStatusText: 'Planning commercial campaigns this season.',
  });

  pushOrMerge({
    id: 'cnt-pro-rival',
    name: 'Mateo Silva',
    handle: '@mateosilva9',
    category: 'footballer',
    roleLabel: 'International Striker · League Pro',
    personality: 'Competitive',
    relationshipScore: 54,
    verified: true,
    avatarBg: '#e11d48',
    avatarInitials: 'MS',
    lastStatusText: 'See you on the pitch next round.',
  });

  return result;
}

function defaultMutedCategories(): Record<PhoneNotificationCategory, boolean> {
  return {
    messages: false,
    calls: false,
    vibe: false,
    matches: false,
    transfers: false,
    invitations: false,
    deliveries: false,
    system: false,
  };
}

function computeStarterFollowers(save: PlayerCareerSave): number {
  const ovr = save.player.overall;
  const rep = save.life?.reputationProfile.reputation ?? save.economy?.reputation ?? 30;
  const pop = save.life?.reputationProfile.publicPopularity ?? 35;
  const apps = save.careerStats.appearances;
  return Math.max(
    450,
    Math.round(450 + Math.max(0, ovr - 60) * 140 + rep * 65 + pop * 80 + apps * 240)
  );
}

export function createInitialPhoneState(
  save: PlayerCareerSave,
  nowMs: number = Date.now()
): PlayerSmartphoneState {
  const { weekNumber, dayIndex, absoluteDay, dateLabel } = getDateLabelFromSave(save);
  const { clubName, leagueName, headlineClubs } = resolveClubAndLeagueNames(save);
  const starterPhone = SMARTPHONE_HARDWARE_CATALOG[0];
  const contacts = buildContactsFromLife(save.life, { clubName });
  const mgr = contacts.find((c) => c.category === 'manager');
  const agt = contacts.find((c) => c.category === 'agent');
  const firstTm = contacts.find((c) => c.category === 'teammate');
  const secondTm = contacts.filter((c) => c.category === 'teammate')[1];
  const firstFr = contacts.find((c) => c.category === 'friend');
  const firstFam = contacts.find((c) => c.category === 'family');
  const tmNames = contacts.filter((c) => c.category === 'teammate').map((c) => c.name);
  const frNames = contacts.filter((c) => c.category === 'friend').map((c) => c.name);

  const starterPhotos: PhonePhotoRecord[] = [
    {
      id: 'ph-starter-1',
      title: 'Matchday Kit Unveiling',
      caption: `New jersey hanging in the ${clubName} locker room.`,
      category: 'team',
      locationLabel: 'Matchday Stadium',
      dateLabel,
      absoluteDay,
      paletteCss: 'linear-gradient(135deg, #1d4ed8 0%, #0f172a 100%)',
      emblemEmoji: '👕',
      qualityTag: starterPhone.cameraResolutionLabel,
    },
    {
      id: 'ph-starter-2',
      title: 'Morning Pitch Session',
      caption: `Early touches under crisp floodlights with ${clubName}.`,
      category: 'training',
      locationLabel: 'Training Complex',
      dateLabel,
      absoluteDay,
      paletteCss: 'linear-gradient(135deg, #047857 0%, #064e3b 100%)',
      emblemEmoji: '⚽',
      qualityTag: starterPhone.cameraResolutionLabel,
    },
    {
      id: 'ph-starter-3',
      title: 'Harbourside Residence View',
      caption: 'Fresh apartment setup ahead of the new season.',
      category: 'city',
      locationLabel: 'Harbourside Quarter',
      dateLabel,
      absoluteDay,
      paletteCss: 'linear-gradient(135deg, #0369a1 0%, #1e1b4b 100%)',
      emblemEmoji: '🏙️',
      qualityTag: starterPhone.cameraResolutionLabel,
    },
  ];

  const basePostId = `vp-seed-${nowMs.toString(36)}`;
  const initialClubPost: VibePostRecord = {
    id: `${basePostId}-1`,
    authorId: 'acc_club_official',
    authorName: `${clubName} Official`,
    authorHandle: toHandle(clubName),
    authorRole: 'Official Club Account',
    authorVerified: true,
    isUserPost: false,
    category: 'training',
    caption: `Pre-season sharpness building well ahead of upcoming ${leagueName} fixtures. Squad spirits are high! 💪⚽`,
    emojis: ['⚽', '💪'],
    locationTag: 'First-Team Training Complex',
    taggedContactIds: [],
    audience: 'public',
    createdAtLabel: dateLabel,
    absoluteDay,
    likes: 1840,
    userLiked: false,
    shares: 142,
    comments: generateContextualVibeComments({
      postId: `${basePostId}-1`,
      category: 'training',
      caption: `Pre-season sharpness building well ahead of upcoming ${leagueName} fixtures.`,
      locationTag: 'Training Complex',
      playerName: save.player.shortName,
      clubName,
      teammateNames: tmNames,
      friendNames: frNames,
      reputation: save.life?.reputationProfile.reputation ?? 35,
      publicPopularity: save.life?.reputationProfile.publicPopularity ?? 35,
      dateLabel,
      count: 3,
    }),
    trendingScore: 48,
  };

  const initialTeammatePost: VibePostRecord | null = firstTm
    ? {
        id: `${basePostId}-2`,
        authorId: firstTm.id,
        authorName: firstTm.name,
        authorHandle: firstTm.handle,
        authorRole: firstTm.roleLabel,
        authorVerified: true,
        isUserPost: false,
        category: 'team_celebration',
        caption: `Welcome to the squad @${save.player.shortName.toLowerCase().replace(/[^a-z0-9]/g, '')} — let's make this season unforgettable 🙌🔥`,
        emojis: ['🙌', '🔥'],
        locationTag: 'Dressing Room',
        taggedContactIds: [],
        audience: 'public',
        createdAtLabel: dateLabel,
        absoluteDay,
        likes: 620,
        userLiked: false,
        shares: 45,
        comments: generateContextualVibeComments({
          postId: `${basePostId}-2`,
          category: 'team_celebration',
          caption: `Welcome to the squad let's make this season unforgettable`,
          locationTag: 'Dressing Room',
          playerName: save.player.shortName,
          clubName,
          teammateNames: tmNames,
          friendNames: frNames,
          reputation: save.life?.reputationProfile.reputation ?? 35,
          publicPopularity: save.life?.reputationProfile.publicPopularity ?? 35,
          dateLabel,
          count: 3,
        }),
        trendingScore: 34,
      }
    : null;

  const threads: PhoneMessageThread[] = [];
  if (agt) {
    threads.push({
      id: `thr-${agt.id}`,
      kind: 'dm',
      title: agt.name,
      subtitle: agt.roleLabel,
      participantIds: [agt.id],
      primaryContactId: agt.id,
      unreadCount: 1,
      muted: false,
      blocked: false,
      lastActivityLabel: dateLabel,
      lastAbsoluteDay: absoluteDay,
      messages: [
        {
          id: `msg-init-agt-${nowMs.toString(36)}`,
          senderId: agt.id,
          senderName: agt.name,
          isFromUser: false,
          text: `Hey ${save.player.shortName}, you're all set on your new phone! Stay sharp on the pitch at ${clubName} — big performances will open doors to endorsements and top clubs.`,
          dateLabel,
          timeLabel: '09:15',
          absoluteDay,
          read: false,
        },
      ],
      suggestedReplies: [
        {
          id: 'rep-agt-1',
          label: 'Focused on the pitch',
          text: `Appreciate it ${agt.name.split(' ')[0]}! Keeping my head down and delivering on matchday first.`,
          tone: 'focused',
        },
        {
          id: 'rep-agt-2',
          label: 'Keep me posted on sponsors',
          text: `Sounds good! Let me know whenever brand or transfer interest heats up.`,
          tone: 'confident',
        },
      ],
    });
  }

  if (mgr) {
    threads.push({
      id: `thr-${mgr.id}`,
      kind: 'dm',
      title: mgr.name,
      subtitle: mgr.roleLabel,
      participantIds: [mgr.id],
      primaryContactId: mgr.id,
      unreadCount: 1,
      muted: false,
      blocked: false,
      lastActivityLabel: dateLabel,
      lastAbsoluteDay: absoluteDay,
      messages: [
        {
          id: `msg-init-mgr-${nowMs.toString(36)}`,
          senderId: mgr.id,
          senderName: mgr.name,
          isFromUser: false,
          text: `${save.player.shortName}, good attitude so far. Respect the training schedule, manage your fatigue carefully, and show hunger every matchday.`,
          dateLabel,
          timeLabel: '09:40',
          absoluteDay,
          read: false,
        },
      ],
      suggestedReplies: [
        {
          id: 'rep-mgr-1',
          label: 'Ready to work hard',
          text: 'Understood gaffer. I will give 100% in every training session and match.',
          tone: 'focused',
        },
        {
          id: 'rep-mgr-2',
          label: 'Thank you, coach',
          text: 'Thank you boss — excited to earn my spot in the starting XI.',
          tone: 'warm',
        },
      ],
    });
  }

  // Group chats: Dressing Room, Friends Group, Family Group
  const tmParticipants = contacts.filter((c) => c.category === 'teammate').map((c) => c.id);
  threads.push({
    id: 'thr-grp-dressing-room',
    kind: 'dressing_room',
    title: `${clubName} Dressing Room`,
    subtitle: `${Math.max(2, tmParticipants.length + 1)} players in squad chat`,
    participantIds: tmParticipants,
    unreadCount: firstTm ? 1 : 0,
    muted: false,
    blocked: false,
    lastActivityLabel: dateLabel,
    lastAbsoluteDay: absoluteDay,
    messages: [
      {
        id: `msg-grp-dr-1-${nowMs.toString(36)}`,
        senderId: firstTm?.id ?? 'cnt-staff-physio',
        senderName: firstTm?.name ?? 'Squad Captain',
        isFromUser: false,
        text: `Welcome to the ${clubName} locker room chat ${save.player.shortName}! Who's bringing snacks on the team bus this week? 😂⚽`,
        dateLabel,
        timeLabel: '10:05',
        absoluteDay,
        read: !firstTm,
      },
      ...(secondTm
        ? [
            {
              id: `msg-grp-dr-2-${nowMs.toString(36)}`,
              senderId: secondTm.id,
              senderName: secondTm.name,
              isFromUser: false,
              text: `Rule #1: ${save.player.shortName} picks the pre-match playlist if he scores on the weekend 🔥`,
              dateLabel,
              timeLabel: '10:08',
              absoluteDay,
              read: false,
            },
          ]
        : []),
    ],
    suggestedReplies: [
      {
        id: 'rep-dr-1',
        label: 'Deal! Watch me score',
        text: 'Deal! Get those playlist requests ready because I am hungry for goals 🔥',
        tone: 'confident',
      },
      {
        id: 'rep-dr-2',
        label: 'Great to be here lads',
        text: 'Buzzing to be part of this dressing room — big season ahead together!',
        tone: 'warm',
      },
    ],
  });

  if (firstFr) {
    const frIds = contacts.filter((c) => c.category === 'friend').map((c) => c.id);
    threads.push({
      id: 'thr-grp-friends',
      kind: 'friends_group',
      title: 'The Inner Circle',
      subtitle: `${frIds.length + 1} members · Close friends`,
      participantIds: frIds,
      unreadCount: 0,
      muted: false,
      blocked: false,
      lastActivityLabel: dateLabel,
      lastAbsoluteDay: absoluteDay,
      messages: [
        {
          id: `msg-grp-fr-1-${nowMs.toString(36)}`,
          senderId: firstFr.id,
          senderName: firstFr.name,
          isFromUser: false,
          text: `Still wild seeing your name on the ${clubName} squad list man! Let us know when you have a free evening downtown.`,
          dateLabel,
          timeLabel: '11:20',
          absoluteDay,
          read: true,
        },
      ],
      suggestedReplies: [
        {
          id: 'rep-fr-1',
          label: 'Dinner soon!',
          text: '100%, once training settles down this week let’s grab food in Old Town!',
          tone: 'warm',
        },
        {
          id: 'rep-fr-2',
          label: 'Keeping focused first',
          text: 'Appreciated! Focusing on match fitness this week then we catch up properly.',
          tone: 'focused',
        },
      ],
    });
  }

  if (firstFam) {
    const famIds = contacts.filter((c) => c.category === 'family').map((c) => c.id);
    threads.push({
      id: 'thr-grp-family',
      kind: 'family_group',
      title: 'Family Chat ❤️',
      subtitle: `${famIds.length + 1} members · Home`,
      participantIds: famIds,
      unreadCount: 0,
      muted: false,
      blocked: false,
      lastActivityLabel: dateLabel,
      lastAbsoluteDay: absoluteDay,
      messages: [
        {
          id: `msg-grp-fam-1-${nowMs.toString(36)}`,
          senderId: firstFam.id,
          senderName: firstFam.name,
          isFromUser: false,
          text: `So proud of you ${save.player.shortName}. Don't forget to eat properly and call us when you settle into the apartment! ❤️`,
          dateLabel,
          timeLabel: '12:00',
          absoluteDay,
          read: true,
        },
      ],
      suggestedReplies: [
        {
          id: 'rep-fam-1',
          label: 'Love you all',
          text: 'Will do! Settling in well and missing everyone back home ❤️',
          tone: 'warm',
        },
      ],
    });
  }

  // Initial starter invitation on an evening free slot
  const freeDayIdx = findFreeInvitationDayIndex(save, weekNumber, Math.min(5, dayIndex + 1));
  const initialInvitations: PhoneInvitationRecord[] = firstFr
    ? [
        {
          id: `inv-init-coffee-${nowMs.toString(36)}`,
          kind: 'restaurant',
          senderContactId: firstFr.id,
          senderName: firstFr.name,
          title: 'Welcome Dinner at Old Town Bistro',
          description: `${firstFr.name} invited you for a relaxed welcome meal downtown after training.`,
          locationId: 'downtown_dining',
          locationLabel: 'Old Town Bistro & Lounge',
          weekNumber,
          dayIndex: freeDayIdx,
          timeSlot: 'evening',
          dateLabel: computeCareerFullDateLabel(weekNumber, freeDayIdx),
          costEur: 65,
          fatigueImpact: 2,
          relationshipDeltaAccept: 3,
          status: 'pending',
          linkedThreadId: 'thr-grp-friends',
          conflictWarning: null,
        },
      ]
    : [];

  const starterNotifications: PhoneNotificationItem[] = [
    {
      id: `notif-init-agt-${nowMs.toString(36)}`,
      dedupeKey: `init-agt-${save.careerId}`,
      category: 'messages',
      title: agt ? `New message from ${agt.name}` : 'New Agent Message',
      body: 'Stay sharp on the pitch — big performances open commercial doors.',
      timeLabel: '09:15',
      dateLabel,
      absoluteDay,
      deepLinkApp: 'messages',
      deepLinkTargetId: agt ? `thr-${agt.id}` : undefined,
      read: false,
      dismissed: false,
      critical: false,
    },
    {
      id: `notif-init-inv-${nowMs.toString(36)}`,
      dedupeKey: `init-inv-${save.careerId}`,
      category: 'invitations',
      title: firstFr ? `${firstFr.name} sent a Dinner Invite` : 'Welcome Phone Ready',
      body: firstFr
        ? `Welcome Dinner on ${computeCareerFullDateLabel(weekNumber, freeDayIdx)} (Evening).`
        : 'All 15 apps ready for matchdays, social VIBE & career management.',
      timeLabel: '11:25',
      dateLabel,
      absoluteDay,
      deepLinkApp: firstFr ? 'calendar' : 'social',
      read: false,
      dismissed: false,
      critical: false,
    },
  ];

  const handleClean = `@${save.player.shortName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'player'}${save.player.age}`;
  const social: VibeSocialState = {
    username: handleClean,
    displayName: save.player.fullName,
    bio: `${save.player.primaryPosition} · ${clubName} | Chasing silverware & matchday excellence ⚽🔥`,
    avatarPhotoId: starterPhotos[0].id,
    accountPrivacy: 'public',
    followersCount: computeStarterFollowers(save),
    followingIds: ['acc_club_official', 'acc_pitchwire'],
    posts: initialTeammatePost ? [initialTeammatePost, initialClubPost] : [initialClubPost],
    exploreItems: buildExploreFeedBatch({
      batchIndex: 0,
      clubName,
      leagueName,
      playerName: save.player.shortName,
      playerOverall: save.player.overall,
      reputation: save.life?.reputationProfile.reputation ?? 30,
      headlineClubNames: headlineClubs,
    }),
    recommendedAccounts: getInitialRecommendedAccounts(clubName, leagueName),
    suggestedOpportunities: [
      {
        id: `opp-first-camp-${nowMs.toString(36)}`,
        eventKey: `first-camp-${save.careerId}`,
        category: 'match_prep',
        title: `Share your first ${clubName} camp arrival`,
        suggestedCaption: `Arrived at ${clubName} for pre-season prep. Ready to work for my place! 💪⚽`,
        suggestedLocation: 'Club Complex',
        defaultPhotoCategory: 'selfie',
        expiresAbsoluteDay: absoluteDay + 14,
        dismissed: false,
      },
    ],
    doomscrollBatchesLoaded: 1,
    browseMinutesToday: 0,
    totalPostsPublished: 0,
    viralPostsCount: 0,
  };

  return {
    schemaVersion: PLAYER_PHONE_SCHEMA_VERSION,
    isLocked: false,
    activeApp: null,
    currentLocation: 'apartment',
    batteryPct: 92,
    currentTimeLabel: '12:30',
    ownedPhones: [
      {
        modelId: starterPhone.id,
        selectedColor: starterPhone.colors[0],
        acquiredDate: dateLabel,
        acquiredVia: 'starter',
        activeCaseId: 'case_none',
      },
    ],
    activePhoneModelId: starterPhone.id,
    ownedCaseIds: ['case_none'],
    contacts,
    social,
    threads,
    calls: [],
    activeIncomingCallId: null,
    invitations: initialInvitations,
    appointments: [],
    photos: starterPhotos,
    orders: [],
    notifications: starterNotifications,
    settings: {
      wallpaperId: 'pitch_emerald',
      ringtoneId: 'stadium_chime',
      doNotDisturb: false,
      soundCuesEnabled: true,
      mutedCategories: defaultMutedCategories(),
      showMatchPrepReminder: true,
    },
    musicActiveTrackId: PHONE_MUSIC_TRACKS[0].id,
    musicIsPlaying: false,
    triggeredEventKeys: [`init-${save.careerId}`],
    lastSyncedAbsoluteDay: absoluteDay,
  };
}

export function normalizePhoneState(
  raw: PlayerSmartphoneState | undefined,
  save: PlayerCareerSave
): PlayerSmartphoneState {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.ownedPhones) || raw.ownedPhones.length === 0) {
    return createInitialPhoneState(save);
  }
  const { clubName, leagueName, headlineClubs } = resolveClubAndLeagueNames(save);
  const contacts = buildContactsFromLife(save.life, { clubName }, raw.contacts ?? []);
  const activeModelExists = raw.ownedPhones.some((p) => p.modelId === raw.activePhoneModelId);
  const activePhoneModelId = activeModelExists
    ? raw.activePhoneModelId
    : raw.ownedPhones[0].modelId;

  const baseSocial = raw.social ?? createInitialPhoneState(save).social;
  const exploreItems =
    Array.isArray(baseSocial.exploreItems) && baseSocial.exploreItems.length > 0
      ? baseSocial.exploreItems
      : buildExploreFeedBatch({
          batchIndex: 0,
          clubName,
          leagueName,
          playerName: save.player.shortName,
          playerOverall: save.player.overall,
          reputation: save.life?.reputationProfile.reputation ?? 30,
          headlineClubNames: headlineClubs,
        });

  return {
    schemaVersion: PLAYER_PHONE_SCHEMA_VERSION,
    isLocked: Boolean(raw.isLocked),
    activeApp: raw.activeApp ?? null,
    currentLocation: raw.currentLocation ?? 'apartment',
    batteryPct:
      typeof raw.batteryPct === 'number' && Number.isFinite(raw.batteryPct)
        ? Math.max(8, Math.min(100, Math.round(raw.batteryPct)))
        : 88,
    currentTimeLabel: raw.currentTimeLabel || '12:30',
    ownedPhones: raw.ownedPhones,
    activePhoneModelId,
    ownedCaseIds:
      Array.isArray(raw.ownedCaseIds) && raw.ownedCaseIds.length > 0
        ? raw.ownedCaseIds
        : ['case_none'],
    contacts,
    social: {
      ...baseSocial,
      exploreItems,
      recommendedAccounts:
        Array.isArray(baseSocial.recommendedAccounts) && baseSocial.recommendedAccounts.length > 0
          ? baseSocial.recommendedAccounts
          : getInitialRecommendedAccounts(clubName, leagueName),
      suggestedOpportunities: Array.isArray(baseSocial.suggestedOpportunities)
        ? baseSocial.suggestedOpportunities
        : [],
      posts: Array.isArray(baseSocial.posts) ? baseSocial.posts : [],
      followingIds: Array.isArray(baseSocial.followingIds) ? baseSocial.followingIds : [],
    },
    threads: Array.isArray(raw.threads) ? raw.threads : [],
    calls: Array.isArray(raw.calls) ? raw.calls : [],
    activeIncomingCallId: raw.activeIncomingCallId ?? null,
    invitations: Array.isArray(raw.invitations) ? raw.invitations : [],
    appointments: Array.isArray(raw.appointments) ? raw.appointments : [],
    photos: Array.isArray(raw.photos) ? raw.photos : [],
    orders: Array.isArray(raw.orders) ? raw.orders : [],
    notifications: Array.isArray(raw.notifications) ? raw.notifications : [],
    settings: {
      wallpaperId: raw.settings?.wallpaperId ?? 'pitch_emerald',
      ringtoneId: raw.settings?.ringtoneId ?? 'stadium_chime',
      doNotDisturb: Boolean(raw.settings?.doNotDisturb),
      soundCuesEnabled: raw.settings?.soundCuesEnabled ?? true,
      mutedCategories: {
        ...defaultMutedCategories(),
        ...(raw.settings?.mutedCategories ?? {}),
      },
      showMatchPrepReminder: raw.settings?.showMatchPrepReminder ?? true,
    },
    musicActiveTrackId:
      raw.musicActiveTrackId &&
      (PHONE_MUSIC_TRACKS.some((t) => t.id === raw.musicActiveTrackId) ||
        raw.musicActiveTrackId.startsWith('custom_'))
        ? raw.musicActiveTrackId
        : PHONE_MUSIC_TRACKS[0].id,
    musicIsPlaying: Boolean(raw.musicIsPlaying),
    triggeredEventKeys: Array.isArray(raw.triggeredEventKeys)
      ? raw.triggeredEventKeys.slice(-120)
      : [],
    lastSyncedAbsoluteDay:
      typeof raw.lastSyncedAbsoluteDay === 'number' ? raw.lastSyncedAbsoluteDay : 1,
  };
}

// ============================================================================
// NOTIFICATION & INVITATION HELPERS
// ============================================================================

function findFreeInvitationDayIndex(
  save: Pick<PlayerCareerSave, 'calendar'>,
  weekNumber: number,
  preferredStartDay: number
): number {
  const week = save.calendar?.weeks.find((w) => w.weekNumber === weekNumber);
  if (!week) return Math.min(6, Math.max(0, preferredStartDay));
  for (let offset = 0; offset < 7; offset++) {
    const candidateIdx = (preferredStartDay + offset) % 7;
    const d = week.days.find((x) => x.dayIndex === candidateIdx);
    if (d && d.activityType !== 'match' && d.status !== 'completed') {
      return candidateIdx;
    }
  }
  return Math.min(6, Math.max(0, preferredStartDay));
}

export function pushPhoneNotification(
  phone: PlayerSmartphoneState,
  item: Omit<PhoneNotificationItem, 'id' | 'read' | 'dismissed'>
): PlayerSmartphoneState {
  // Deduplicate strictly using dedupeKey
  if (phone.notifications.some((n) => n.dedupeKey === item.dedupeKey && !n.dismissed)) {
    return phone;
  }
  // Respect per-category mute unless critical career alert
  if (!item.critical && phone.settings.mutedCategories[item.category]) {
    return phone;
  }
  const newNotif: PhoneNotificationItem = {
    ...item,
    id: `pn-${item.dedupeKey}-${phone.notifications.length}`,
    read: false,
    dismissed: false,
  };
  return {
    ...phone,
    notifications: [newNotif, ...phone.notifications].slice(0, 60),
  };
}

export function getUnreadPhoneBadgeCount(phone: PlayerSmartphoneState | undefined): number {
  if (!phone) return 0;
  const unreadNotifs = phone.notifications.filter((n) => !n.read && !n.dismissed).length;
  const unreadDms = phone.threads.reduce((acc, t) => acc + (t.muted ? 0 : t.unreadCount), 0);
  const pendingInvs = phone.invitations.filter((i) => i.status === 'pending').length;
  return Math.max(unreadNotifs, unreadDms + pendingInvs);
}

function appendMessageToThread(
  threads: PhoneMessageThread[],
  params: {
    threadId: string;
    senderId: string;
    senderName: string;
    text: string;
    dateLabel: string;
    timeLabel: string;
    absoluteDay: number;
    suggestedReplies?: PhoneSuggestedReply[];
    relatedEventKey?: string;
    urgentDeadlineDay?: number;
  }
): PhoneMessageThread[] {
  let found = false;
  const next = threads.map((t) => {
    if (t.id !== params.threadId) return t;
    found = true;
    const newMsg: PhoneMessageItem = {
      id: `pm-${params.threadId}-${params.absoluteDay}-${t.messages.length}`,
      senderId: params.senderId,
      senderName: params.senderName,
      isFromUser: false,
      text: params.text,
      dateLabel: params.dateLabel,
      timeLabel: params.timeLabel,
      absoluteDay: params.absoluteDay,
      read: t.blocked,
      relatedEventKey: params.relatedEventKey,
    };
    return {
      ...t,
      unreadCount: t.blocked ? t.unreadCount : t.unreadCount + 1,
      lastActivityLabel: params.dateLabel,
      lastAbsoluteDay: params.absoluteDay,
      messages: [...t.messages, newMsg].slice(-50),
      suggestedReplies: params.suggestedReplies ?? t.suggestedReplies,
      pendingResponseDeadlineDay: params.urgentDeadlineDay ?? t.pendingResponseDeadlineDay,
      ignoredPenalized: params.urgentDeadlineDay ? false : t.ignoredPenalized,
    };
  });
  return found ? next : threads;
}

// ============================================================================
// SYNC WITH REAL CAREER EVENTS (MATCHES, TRAINING, TRANSFERS, TROPHIES, DAYS)
// ============================================================================

export type PhoneCareerSyncTrigger =
  | 'post_match'
  | 'post_training'
  | 'missed_training'
  | 'day_advance'
  | 'transfer_event'
  | 'trophy_or_award';

export function syncPhoneWithCareerState(
  save: PlayerCareerSave,
  trigger: PhoneCareerSyncTrigger,
  extra?: {
    lastMatch?: CareerMatchHistoryEntry;
    wasDerby?: boolean;
    derbyName?: string | null;
    wonTrophyName?: string | null;
    isCallUp?: boolean;
    trainingName?: string;
    trainingQuality?: number;
    absenceReason?: string;
    transferOfferClubName?: string;
    nowMs?: number;
  }
): PlayerSmartphoneState {
  let phone = normalizePhoneState(save.phone, save);
  const { weekNumber, dayIndex, absoluteDay, dateLabel } = getDateLabelFromSave(save);
  const { clubName } = resolveClubAndLeagueNames(save);
  const timeLabel = getTimeLabelForAction(absoluteDay + phone.notifications.length);
  const triggered = new Set(phone.triggeredEventKeys);

  const mgr = phone.contacts.find((c) => c.category === 'manager');
  const agt = phone.contacts.find((c) => c.category === 'agent');
  const tm = phone.contacts.find((c) => c.category === 'teammate');
  const fam = phone.contacts.find((c) => c.category === 'family');
  const fr = phone.contacts.find((c) => c.category === 'friend');
  const sponsor = phone.contacts.find((c) => c.category === 'sponsor');

  if (trigger === 'post_match' && extra?.lastMatch) {
    const m = extra.lastMatch;
    const evtKey = `pm-${m.id}`;
    if (!triggered.has(evtKey)) {
      triggered.add(evtKey);
      const scoreline = `${m.homeScore}–${m.awayScore}`;
      const matchCtx: VibePostMatchContext = {
        clubName: m.clubName,
        opponentName: m.opponentName,
        scoreline,
        result: m.result,
        goals: m.goals,
        assists: m.assists,
        rating: m.rating,
        isDerby: extra.wasDerby,
        isTrophyFinal: Boolean(extra.wonTrophyName),
        isInternational: Boolean(m.isInternational),
      };

      // Add VIBE suggested post opportunity (NEVER auto-posted)
      const oppCategory: VibePostCategory = extra.wonTrophyName
        ? 'trophy_win'
        : m.goals >= 2
          ? 'goals_hattrick'
          : m.result === 'W'
            ? 'match_celebration'
            : 'match_prep';

      const oppCaption = extra.wonTrophyName
        ? `${extra.wonTrophyName} winners! ${scoreline} vs ${m.opponentName} — what a night! 🏆⚽`
        : m.goals >= 3
          ? `Hat-trick night (${m.goals} goals) in our ${scoreline} clash against ${m.opponentName}! 🔥⚽`
          : m.result === 'W'
            ? `${m.clubName} ${scoreline} ${m.opponentName}!${m.goals > 0 ? ` Delighted to get on the scoresheet.` : ''} Massive shift from the lads! 🙌`
            : `Not the result we wanted (${scoreline} vs ${m.opponentName}), but we dust off and go again.`;

      const opp: VibeSuggestedOpportunity = {
        id: `opp-${m.id}`,
        eventKey: evtKey,
        category: oppCategory,
        title: extra.wonTrophyName
          ? `Celebrate ${extra.wonTrophyName}`
          : m.goals >= 2
            ? `Post about your ${m.goals}-goal display vs ${m.opponentName}`
            : `React to ${m.clubCode} ${scoreline} ${m.opponentCode}`,
        suggestedCaption: oppCaption,
        suggestedLocation: m.isInternational ? 'National Stadium' : 'Matchday Stadium',
        defaultPhotoCategory: extra.wonTrophyName ? 'trophy' : 'match_memory',
        matchContext: matchCtx,
        expiresAbsoluteDay: absoluteDay + 3,
        dismissed: false,
      };

      phone = {
        ...phone,
        photos: [
          {
            id: `ph-m-${m.id}`,
            title: `${m.clubCode} ${scoreline} ${m.opponentCode}`,
            caption: `${m.competitionName ?? 'League Fixture'} · ${m.rating.toFixed(1)} rating`,
            category: (extra.wonTrophyName ? 'trophy' : 'match_memory') as 'trophy' | 'match_memory',
            locationLabel: 'Matchday Stadium',
            dateLabel,
            absoluteDay,
            paletteCss:
              m.result === 'W'
                ? 'linear-gradient(135deg, #059669 0%, #0f172a 100%)'
                : 'linear-gradient(135deg, #1d4ed8 0%, #0f172a 100%)',
            emblemEmoji: extra.wonTrophyName ? '🏆' : '⚽',
            qualityTag: getSmartphoneModelById(phone.activePhoneModelId).cameraResolutionLabel,
          },
          ...phone.photos,
        ].slice(0, 40),
        social: {
          ...phone.social,
          followersCount: Math.max(
            phone.social.followersCount,
            phone.social.followersCount +
              Math.round(
                (m.goals * 260 + m.assists * 120 + (m.rating >= 8.0 ? 320 : 85)) *
                  (extra.wonTrophyName ? 3 : extra.wasDerby ? 1.8 : 1)
              )
          ),
          suggestedOpportunities: [opp, ...phone.social.suggestedOpportunities].slice(0, 6),
        },
      };

      // Dressing Room / Manager / Agent reactive message
      if (extra.wasDerby && m.result === 'W' && tm) {
        phone = {
          ...phone,
          threads: appendMessageToThread(phone.threads, {
            threadId: 'thr-grp-dressing-room',
            senderId: tm.id,
            senderName: tm.name,
            text: `${extra.derbyName ?? 'Derby'} belongs to us!! ${scoreline} against ${m.opponentName} — dressing room is bouncing! 🎉🔥`,
            dateLabel,
            timeLabel,
            absoluteDay,
            relatedEventKey: evtKey,
          }),
        };
      } else if (m.rating < 5.9 && mgr) {
        phone = {
          ...phone,
          threads: appendMessageToThread(phone.threads, {
            threadId: `thr-${mgr.id}`,
            senderId: mgr.id,
            senderName: mgr.name,
            text: `${save.player.shortName}, we need a reaction after that ${scoreline} game vs ${m.opponentName}. Analyze your positioning and bounce back in training.`,
            dateLabel,
            timeLabel,
            absoluteDay,
            relatedEventKey: evtKey,
            urgentDeadlineDay: absoluteDay + 2,
            suggestedReplies: [
              {
                id: 'rep-poor-1',
                label: 'I take responsibility',
                text: 'You are right gaffer. Below my standard today — I will put it right tomorrow.',
                tone: 'focused',
              },
              {
                id: 'rep-poor-2',
                label: 'Working hard to bounce back',
                text: 'Understood coach. Watch how I respond on the training pitch.',
                tone: 'confident',
              },
            ],
          }),
        };
      } else if ((m.goals >= 2 || m.rating >= 8.4) && fam) {
        const famThreadId = 'thr-grp-family';
        phone = {
          ...phone,
          threads: appendMessageToThread(phone.threads, {
            threadId: famThreadId,
            senderId: fam.id,
            senderName: fam.name,
            text: `What a performance vs ${m.opponentName}! ${m.goals > 0 ? `Watching you score ${m.goals > 1 ? `${m.goals} goals` : 'today'}` : 'Watching you dominate out there'} made our whole week! ❤️`,
            dateLabel,
            timeLabel,
            absoluteDay,
            relatedEventKey: evtKey,
          }),
        };
      }

      // Trigger occasional team celebration invite after big derby/trophy win
      if ((extra.wasDerby && m.result === 'W') || extra.wonTrophyName) {
        if (tm && !phone.invitations.some((i) => i.status === 'pending' && i.kind === 'team_celebration')) {
          const inviteDayIdx = findFreeInvitationDayIndex(save, weekNumber, (dayIndex + 1) % 7);
          const invId = `inv-celeb-${m.id}`;
          phone = {
            ...phone,
            invitations: [
              {
                id: invId,
                kind: 'team_celebration',
                senderContactId: tm.id,
                senderName: tm.name,
                title: extra.wonTrophyName ? `${extra.wonTrophyName} Squad Banquet` : 'Post-Derby Squad Dinner',
                description: `${tm.name} invited the squad to celebrate the ${scoreline} victory over ${m.opponentName}.`,
                locationId: 'downtown_dining',
                locationLabel: 'Old Town Bistro & Lounge',
                weekNumber,
                dayIndex: inviteDayIdx,
                timeSlot: 'evening',
                dateLabel: computeCareerFullDateLabel(weekNumber, inviteDayIdx),
                costEur: 120,
                fatigueImpact: 3,
                relationshipDeltaAccept: 3,
                status: 'pending',
                linkedThreadId: 'thr-grp-dressing-room',
                conflictWarning: null,
              },
              ...phone.invitations,
            ],
          };
          phone = pushPhoneNotification(phone, {
            dedupeKey: `notif-celeb-${m.id}`,
            category: 'invitations',
            title: 'Squad Celebration Invitation',
            body: `${tm.name}: Celebrate ${m.clubCode} ${scoreline} ${m.opponentCode} with the lads.`,
            timeLabel,
            dateLabel,
            absoluteDay,
            deepLinkApp: 'calendar',
            deepLinkTargetId: invId,
            critical: false,
          });
        }
      }

      // Trigger incoming agent/family call on major match feat
      if ((m.goals >= 3 || extra.wonTrophyName) && agt && !phone.activeIncomingCallId) {
        const callId = `call-in-${m.id}`;
        const callRecord: PhoneCallRecord = {
          id: callId,
          contactId: agt.id,
          contactName: agt.name,
          contactRole: agt.roleLabel,
          mode: extra.wonTrophyName ? 'video' : 'voice',
          direction: 'incoming',
          status: 'ringing',
          dateLabel,
          timeLabel,
          durationSec: 0,
          topicTitle: extra.wonTrophyName
            ? `Champion Celebrations & Media Demand`
            : `${m.goals}-Goal Performance Buzz`,
          dialogueLines: [
            `"${save.player.shortName}! My phone hasn't stopped ringing since full-time against ${m.opponentName}!"`,
            `"Your commercial stock and club standing just surged. Keep your feet on the ground — big offers and sponsors are watching!"`,
          ],
          read: false,
        };
        phone = {
          ...phone,
          calls: [callRecord, ...phone.calls].slice(0, 30),
          activeIncomingCallId: callId,
        };
        phone = pushPhoneNotification(phone, {
          dedupeKey: `notif-call-${m.id}`,
          category: 'calls',
          title: `Incoming Call: ${agt.name}`,
          body: callRecord.topicTitle,
          timeLabel,
          dateLabel,
          absoluteDay,
          deepLinkApp: 'calls',
          deepLinkTargetId: callId,
          critical: false,
        });
      }

      phone = pushPhoneNotification(phone, {
        dedupeKey: `notif-pm-opp-${m.id}`,
        category: 'vibe',
        title: 'Post-Match VIBE Highlight Ready',
        body: `Share ${m.clubCode} ${scoreline} ${m.opponentCode} with your followers.`,
        timeLabel,
        dateLabel,
        absoluteDay,
        deepLinkApp: 'social',
        critical: false,
      });
    }
  }

  if (trigger === 'missed_training' && mgr) {
    const missKey = `miss-tr-${absoluteDay}-${extra?.absenceReason ?? 'unexplained'}`;
    if (!triggered.has(missKey) && extra?.absenceReason === 'unexplained') {
      triggered.add(missKey);
      phone = {
        ...phone,
        threads: appendMessageToThread(phone.threads, {
          threadId: `thr-${mgr.id}`,
          senderId: mgr.id,
          senderName: mgr.name,
          text: `${save.player.shortName}, you didn't report for today's training session. Unexcused absences hurt squad standards — make sure you're in early tomorrow.`,
          dateLabel,
          timeLabel,
          absoluteDay,
          relatedEventKey: missKey,
          urgentDeadlineDay: absoluteDay + 1,
          suggestedReplies: [
            {
              id: 'rep-miss-1',
              label: 'Apologies gaffer',
              text: 'Apologies boss, won’t happen again. I will be first out on the pitch tomorrow.',
              tone: 'focused',
            },
            {
              id: 'rep-miss-2',
              label: 'Had personal errands',
              text: 'Sorry coach, I let personal errands run late today. Fully locked back in now.',
              tone: 'warm',
            },
          ],
        }),
      };
      phone = pushPhoneNotification(phone, {
        dedupeKey: `notif-${missKey}`,
        category: 'messages',
        title: `Urgent Message: ${mgr.name}`,
        body: 'Missed scheduled training session — reply promptly.',
        timeLabel,
        dateLabel,
        absoluteDay,
        deepLinkApp: 'messages',
        deepLinkTargetId: `thr-${mgr.id}`,
        critical: true,
      });
    }
  }

  if (trigger === 'post_training') {
    const trKey = `tr-opp-${absoluteDay}`;
    if (!triggered.has(trKey) && (extra?.trainingQuality ?? 0) >= 85) {
      triggered.add(trKey);
      phone = {
        ...phone,
        social: {
          ...phone.social,
          suggestedOpportunities: [
            {
              id: `opp-${trKey}`,
              eventKey: trKey,
              category: 'training' as const,
              title: `Post sharp ${extra?.trainingName ?? 'training'} clip`,
              suggestedCaption: `Dialed in at ${clubName} training (${extra?.trainingName ?? 'Pitch Work'}). Extra reps never lie! 💪⚽`,
              suggestedLocation: 'First-Team Training Complex',
              defaultPhotoCategory: 'training' as const,
              expiresAbsoluteDay: absoluteDay + 2,
              dismissed: false,
            },
            ...phone.social.suggestedOpportunities,
          ].slice(0, 6),
        },
      };
    }
  }

  if (trigger === 'transfer_event' && agt && extra?.transferOfferClubName) {
    const trKey = `trf-${extra.transferOfferClubName}-${weekNumber}`;
    if (!triggered.has(trKey)) {
      triggered.add(trKey);
      phone = {
        ...phone,
        threads: appendMessageToThread(phone.threads, {
          threadId: `thr-${agt.id}`,
          senderId: agt.id,
          senderName: agt.name,
          text: `${extra.transferOfferClubName} just checked in regarding your availability! Open Transfers in your dashboard or reply here so we plan our next move.`,
          dateLabel,
          timeLabel,
          absoluteDay,
          relatedEventKey: trKey,
        }),
      };
      phone = pushPhoneNotification(phone, {
        dedupeKey: `notif-${trKey}`,
        category: 'transfers',
        title: `Transfer Interest: ${extra.transferOfferClubName}`,
        body: `${agt.name} sent contract intelligence regarding ${extra.transferOfferClubName}.`,
        timeLabel,
        dateLabel,
        absoluteDay,
        deepLinkApp: 'messages',
        deepLinkTargetId: `thr-${agt.id}`,
        critical: true,
      });
    }
  }

  if (trigger === 'day_advance') {
    // Periodic lifestyle/sponsor/friend invitations (max 1 pending non-blocking invitation added smoothly)
    const pendingCount = phone.invitations.filter((i) => i.status === 'pending').length;
    if (pendingCount === 0 && weekNumber >= 1 && dayIndex % 3 === 1 && !triggered.has(`inv-day-${absoluteDay}`)) {
      triggered.add(`inv-day-${absoluteDay}`);
      const freeIdx = findFreeInvitationDayIndex(save, weekNumber, (dayIndex + 1) % 7);
      const freeDate = computeCareerFullDateLabel(weekNumber, freeIdx);
      if (fr && absoluteDay % 2 === 1) {
        const invId = `inv-rec-${absoluteDay}`;
        phone = {
          ...phone,
          invitations: [
            {
              id: invId,
              kind: 'recreational_football',
              senderContactId: fr.id,
              senderName: fr.name,
              title: '5-a-Side Cage Kickabout',
              description: `${fr.name} wants a quick 5-a-side kickabout with mates. Fun bonding, mild extra fatigue (+6).`,
              locationId: 'downtown_dining',
              locationLabel: 'Midtown Street Pitches',
              weekNumber,
              dayIndex: freeIdx,
              timeSlot: 'evening',
              dateLabel: freeDate,
              costEur: 25,
              fatigueImpact: 6,
              relationshipDeltaAccept: 3,
              status: 'pending',
              linkedThreadId: 'thr-grp-friends',
              conflictWarning: null,
            },
            ...phone.invitations,
          ],
        };
        phone = pushPhoneNotification(phone, {
          dedupeKey: `notif-${invId}`,
          category: 'invitations',
          title: `Invite from ${fr.name}`,
          body: `5-a-Side Cage Kickabout on ${freeDate} (Evening).`,
          timeLabel,
          dateLabel,
          absoluteDay,
          deepLinkApp: 'calendar',
          deepLinkTargetId: invId,
          critical: false,
        });
      } else if (sponsor) {
        const invId = `inv-spn-${absoluteDay}`;
        phone = {
          ...phone,
          invitations: [
            {
              id: invId,
              kind: 'sponsor_event',
              senderContactId: sponsor.id,
              senderName: sponsor.name,
              title: 'Stride Apparel Footwear Fitting',
              description: `Evening brand appearance at Grand Galleria showroom. Builds commercial visibility.`,
              locationId: 'mall_electronics',
              locationLabel: 'Grand Galleria Atrium',
              weekNumber,
              dayIndex: freeIdx,
              timeSlot: 'evening',
              dateLabel: freeDate,
              costEur: 0,
              fatigueImpact: 2,
              relationshipDeltaAccept: 3,
              status: 'pending',
              conflictWarning: null,
            },
            ...phone.invitations,
          ],
        };
        phone = pushPhoneNotification(phone, {
          dedupeKey: `notif-${invId}`,
          category: 'invitations',
          title: `Sponsor Event: ${sponsor.name}`,
          body: `Footwear Fitting on ${freeDate} (Evening).`,
          timeLabel,
          dateLabel,
          absoluteDay,
          deepLinkApp: 'calendar',
          deepLinkTargetId: invId,
          critical: false,
        });
      }
    }

    // Add National Team Group chat dynamically once player is called up or capped
    if (
      save.international?.supported &&
      (save.international.currentEvaluation.calledUp || save.international.stats.caps > 0) &&
      !phone.threads.some((t) => t.kind === 'national_team_group')
    ) {
      const ntName = save.international.nationalTeamName ?? 'National Team';
      phone = {
        ...phone,
        threads: [
          {
            id: 'thr-grp-national-team',
            kind: 'national_team_group',
            title: `${ntName} Squad`,
            subtitle: 'International Call-Up Group',
            participantIds: ['cnt-pro-rival'],
            unreadCount: 1,
            muted: false,
            blocked: false,
            lastActivityLabel: dateLabel,
            lastAbsoluteDay: absoluteDay,
            messages: [
              {
                id: `msg-nt-init-${absoluteDay}`,
                senderId: 'cnt-pro-rival',
                senderName: 'National Skipper',
                isFromUser: false,
                text: `Great seeing you on the ${ntName} radar ${save.player.shortName}! Pride of the nation every camp 🇺🇳⚽`,
                dateLabel,
                timeLabel,
                absoluteDay,
                read: false,
              },
            ],
            suggestedReplies: [
              {
                id: 'rep-nt-1',
                label: 'Honoured to represent',
                text: `Massive honour wearing the ${ntName} crest. Can't wait for camp!`,
                tone: 'confident',
              },
            ],
          },
          ...phone.threads,
        ],
      };
    }

    // Add Match Day Prep notification when landing on a scheduled match day
    const activeWeek = save.calendar?.weeks.find((w) => w.weekNumber === weekNumber);
    const today = activeWeek?.days.find((d) => d.dayIndex === dayIndex);
    if (today?.activityType === 'match' && today.status === 'scheduled' && phone.settings.showMatchPrepReminder) {
      phone = pushPhoneNotification(phone, {
        dedupeKey: `notif-md-w${weekNumber}-d${dayIndex}`,
        category: 'matches',
        title: 'Matchday Schedule Reminder',
        body: `${today.fixture ? `${today.fixture.clubName} vs ${today.fixture.opponentName}` : today.title} today!`,
        timeLabel: '08:30',
        dateLabel,
        absoluteDay,
        deepLinkApp: 'calendar',
        critical: true,
      });
    }
  }

  return {
    ...phone,
    triggeredEventKeys: Array.from(triggered).slice(-120),
    lastSyncedAbsoluteDay: absoluteDay,
  };
}

// ============================================================================
// ADVANCE PHONE DAY TICK (DELIVERIES, EXPIRED INVITES, UNANSWERED URGENT DMS)
// ============================================================================

export function advancePhoneDayTick(
  save: PlayerCareerSave,
  nowMs: number = Date.now()
): {
  save: PlayerCareerSave;
  phoneNotifications: string[];
} {
  let phone = normalizePhoneState(save.phone, save);
  const { absoluteDay, dateLabel } = getDateLabelFromSave(save);
  const phoneNotifications: string[] = [];

  // 1. Progress & Deliver Online Orders
  let activePhoneModelId = phone.activePhoneModelId;
  let ownedPhones = [...phone.ownedPhones];
  let ownedCaseIds = [...phone.ownedCaseIds];

  const updatedOrders: PhoneOrderRecord[] = phone.orders.map((ord) => {
    if (ord.status === 'delivered') return ord;
    if (absoluteDay >= ord.expectedDeliveryAbsoluteDay) {
      if (ord.itemType === 'smartphone') {
        const model = getSmartphoneModelById(ord.modelId);
        if (!ownedPhones.some((p) => p.modelId === ord.modelId)) {
          ownedPhones = [
            {
              modelId: ord.modelId,
              selectedColor: ord.colorName,
              acquiredDate: dateLabel,
              acquiredVia: 'online_order',
              activeCaseId: ownedPhones[0]?.activeCaseId ?? 'case_none',
            },
            ...ownedPhones,
          ];
        }
        activePhoneModelId = ord.modelId;
        const msg = `Courier Delivered: Your new ${model.modelName} (${ord.colorName}) has arrived and transferred all chats & VIBE data!`;
        phoneNotifications.push(msg);
      } else if (ord.itemType === 'case' && !ownedCaseIds.includes(ord.modelId)) {
        ownedCaseIds = [...ownedCaseIds, ord.modelId];
        phoneNotifications.push(`Courier Delivered: ${ord.itemName} is now unlocked in Phone Settings.`);
      }
      return { ...ord, status: 'delivered' as const };
    }
    if (absoluteDay === ord.expectedDeliveryAbsoluteDay - 1 && ord.status === 'pending') {
      return { ...ord, status: 'out_for_delivery' as const };
    }
    return ord;
  });

  phone = {
    ...phone,
    activePhoneModelId,
    ownedPhones,
    ownedCaseIds,
    orders: updatedOrders,
    batteryPct: Math.max(45, Math.min(100, phone.batteryPct + 35)),
    social: {
      ...phone.social,
      browseMinutesToday: 0,
      suggestedOpportunities: phone.social.suggestedOpportunities.filter(
        (o) => !o.dismissed && o.expiresAbsoluteDay >= absoluteDay
      ),
    },
  };

  for (const ord of updatedOrders) {
    if (ord.status === 'delivered') {
      phone = pushPhoneNotification(phone, {
        dedupeKey: `notif-delivered-${ord.id}`,
        category: 'deliveries',
        title: `Delivered: ${ord.itemName}`,
        body: 'Your online order has arrived and been activated seamlessly.',
        timeLabel: '10:30',
        dateLabel,
        absoluteDay,
        deepLinkApp: 'orders',
        deepLinkTargetId: ord.id,
        critical: false,
      });
    }
  }

  // 2. Expire old unanswered invitations gently
  phone = {
    ...phone,
    invitations: phone.invitations.map((inv) => {
      const invAbsDay = (inv.weekNumber - 1) * 7 + inv.dayIndex + 1;
      if (inv.status === 'pending' && absoluteDay > invAbsDay) {
        return { ...inv, status: 'expired' as const };
      }
      return inv;
    }),
  };

  // 3. Mild relationship penalty (-1 or -2) ONLY if urgent message left ignored past deadline
  let nextLife = save.life;
  const updatedThreads = phone.threads.map((thr) => {
    if (
      thr.unreadCount > 0 &&
      !thr.muted &&
      !thr.ignoredPenalized &&
      thr.pendingResponseDeadlineDay &&
      absoluteDay > thr.pendingResponseDeadlineDay &&
      nextLife &&
      thr.primaryContactId
    ) {
      const contact = phone.contacts.find((c) => c.id === thr.primaryContactId);
      if (contact?.linkedLifeType === 'manager') {
        nextLife = adjustManagerRelationship(nextLife, -2, {
          dateLabel,
          absoluteDay,
          memoryTag: 'ignored_urgent_message',
          memorySummary: 'Left manager message unanswered on phone',
          nowMs,
        });
      } else if (contact?.linkedLifeType === 'teammate' && contact.linkedLifeId) {
        nextLife = adjustTeammateRelationship(nextLife, contact.linkedLifeId, -1, {
          dateLabel,
          absoluteDay,
          nowMs,
        });
      }
      return { ...thr, ignoredPenalized: true };
    }
    return thr;
  });

  phone = { ...phone, threads: updatedThreads };
  phone = syncPhoneWithCareerState({ ...save, life: nextLife, phone }, 'day_advance', { nowMs });

  return {
    save: {
      ...save,
      life: nextLife,
      phone,
    },
    phoneNotifications,
  };
}

// ============================================================================
// VIBE SOCIAL MEDIA ACTIONS
// ============================================================================

export interface VibeCategoryEligibility {
  allowed: boolean;
  reason?: string;
  badgeHint?: string;
  suggestedCaptions?: string[];
}

function hasScheduledCareerFixture(save: PlayerCareerSave): boolean {
  return Boolean(
    save.calendar?.weeks?.some((w) =>
      w.days.some((d) => d.activityType === 'match' && d.status === 'scheduled')
    )
  );
}

export function evaluateVibePostEligibility(
  save: PlayerCareerSave
): Record<VibePostCategory, VibeCategoryEligibility> {
  const latestMatch = save.recentMatches[0] ?? null;
  const hasAnyWin = save.recentMatches.some((m) => m.result === 'W');
  const trophiesCount =
    (save.legacy?.trophyCabinet.length ?? 0) + (save.international?.stats.trophiesWon ?? 0);
  const awardsCount = save.legacy?.individualAwards.length ?? 0;
  const sessionsCompleted = save.development?.sessionsCompleted ?? 0;
  const atClub = Boolean(save.clubId && save.clubId !== CAREER_FREE_AGENT_CLUB_ID);
  const ownsVehicle = Boolean(
    save.life?.lifestyle.ownedItems.some(
      (owned) => getLifestyleCatalogItem(owned.itemId)?.category === 'vehicles'
    )
  );
  const activeSponsor = save.economy?.sponsorships.find((s) => s.status === 'active') ?? null;

  const latestMatchWin = Boolean(latestMatch && latestMatch.result === 'W');
  const latestMatchGoals = latestMatch?.goals ?? 0;
  const milestoneReached =
    save.careerStats.appearances >= 5 ||
    save.careerStats.goals >= 5 ||
    save.careerStats.assists >= 5 ||
    trophiesCount >= 1 ||
    awardsCount >= 1;

  const goalCaptions =
    latestMatch && latestMatchGoals >= 3
      ? [
          `Hat-trick night (${latestMatchGoals} goals) in our ${latestMatch.homeScore}–${latestMatch.awayScore} clash against ${latestMatch.opponentName}! 🔥⚽`,
          `Three goals tonight — taking the match ball home with ${latestMatch.clubName}!`,
        ]
      : latestMatch && latestMatchGoals === 2
        ? [
            `Brace night against ${latestMatch.opponentName}! Two big goals in a ${latestMatch.homeScore}–${latestMatch.awayScore} display 🔥⚽`,
            `Two goals on the night — hungry for more!`,
          ]
        : latestMatch && latestMatchGoals === 1
          ? [
              `Delighted to hit the back of the net vs ${latestMatch.opponentName} today! ⚽🔥`,
              `One goal on the board — sharp finish and pushing for more!`,
            ]
          : undefined;

  const winCaptions = latestMatchWin && latestMatch
    ? [
        `${latestMatch.clubName} ${latestMatch.homeScore}–${latestMatch.awayScore} ${latestMatch.opponentName}! Massive win in front of our supporters! 🙌`,
        `Three points secured against ${latestMatch.opponentName}. Onto the next one!`,
      ]
    : undefined;

  const trophyName = save.legacy?.trophyCabinet[0]?.competitionName;
  const trophyCaptions =
    trophiesCount > 0
      ? [
          trophyName
            ? `CHAMPIONS!! Lifting the ${trophyName} with this unreal squad! 🏆🙌`
            : `CHAMPIONS!! Silverware secured after every ounce of work this season! 🏆`,
        ]
      : undefined;

  return {
    match_celebration: latestMatchWin
      ? {
          allowed: true,
          badgeHint: latestMatch
            ? `${latestMatch.clubCode} ${latestMatch.homeScore}–${latestMatch.awayScore} ${latestMatch.opponentCode}`
            : undefined,
          suggestedCaptions: winCaptions,
        }
      : {
          allowed: false,
          reason:
            save.recentMatches.length === 0
              ? 'Play and win a match first before posting a match victory celebration.'
              : 'You can only post a match victory celebration after winning your latest match.',
        },
    goals_hattrick:
      latestMatchGoals >= 1
        ? {
            allowed: true,
            badgeHint:
              latestMatchGoals >= 3
                ? `Hat-Trick (${latestMatchGoals}G)`
                : latestMatchGoals === 2
                  ? 'Brace (2G)'
                  : '1 Goal Scored',
            suggestedCaptions: goalCaptions,
          }
        : {
            allowed: false,
            reason:
              save.recentMatches.length === 0
                ? 'Play a match and score a goal first before posting a goal celebration.'
                : 'You did not score in your latest match — score a goal first to post this.',
          },
    trophy_win:
      trophiesCount > 0
        ? {
            allowed: true,
            badgeHint: trophyName ?? `${trophiesCount} Trophy Won`,
            suggestedCaptions: trophyCaptions,
          }
        : {
            allowed: false,
            reason: 'You have not won a trophy yet — win a league, cup, or international title first.',
          },
    training:
      sessionsCompleted > 0
        ? {
            allowed: true,
            badgeHint: `${sessionsCompleted} session${sessionsCompleted === 1 ? '' : 's'} logged`,
          }
        : {
            allowed: false,
            reason: 'Complete at least one training session before posting a training update.',
          },
    match_prep:
      atClub && hasScheduledCareerFixture(save)
        ? {
            allowed: true,
            badgeHint: 'Upcoming fixture scheduled',
          }
        : {
            allowed: false,
            reason: 'Requires an upcoming match scheduled on your club calendar.',
          },
    personal_pic: { allowed: true },
    outfit_fashion: { allowed: true },
    car_lifestyle: ownsVehicle
      ? { allowed: true, badgeHint: 'Owned vehicle' }
      : {
          allowed: false,
          reason: 'Purchase a vehicle in Lifestyle before posting a car update.',
        },
    holiday: { allowed: true },
    team_celebration:
      atClub && (hasAnyWin || trophiesCount > 0)
        ? { allowed: true, badgeHint: 'Squad victory unlocked' }
        : {
            allowed: false,
            reason: 'Win a match or trophy with your club before posting a team celebration.',
          },
    milestone: milestoneReached
      ? { allowed: true, badgeHint: `${save.careerStats.appearances} apps · ${save.careerStats.goals}G` }
      : {
          allowed: false,
          reason:
            'Reach a career milestone first (5 appearances, 5 goals, 5 assists, an individual award, or a trophy).',
        },
    sponsorship_promo: activeSponsor
      ? { allowed: true, badgeHint: activeSponsor.sponsorName }
      : {
          allowed: false,
          reason: 'Sign an active sponsorship deal before posting a sponsor promo.',
        },
  };
}

export function evaluateCameraCategoryEligibility(
  save: PlayerCareerSave
): Record<PhonePhotoCategory, { allowed: boolean; reason?: string }> {
  const trophiesCount =
    (save.legacy?.trophyCabinet.length ?? 0) + (save.international?.stats.trophiesWon ?? 0);
  const matchesPlayed = save.recentMatches.length;
  const sessionsCompleted = save.development?.sessionsCompleted ?? 0;
  const hasAnyWin = save.recentMatches.some((m) => m.result === 'W');
  return {
    city: { allowed: true },
    lifestyle: { allowed: true },
    selfie: { allowed: true },
    training:
      sessionsCompleted > 0
        ? { allowed: true }
        : { allowed: false, reason: 'Complete a training session first.' },
    match_memory:
      matchesPlayed > 0
        ? { allowed: true }
        : { allowed: false, reason: 'Play a match first.' },
    trophy:
      trophiesCount > 0
        ? { allowed: true }
        : { allowed: false, reason: 'Win a real trophy first.' },
    team:
      hasAnyWin || trophiesCount > 0
        ? { allowed: true }
        : { allowed: false, reason: 'Win a match or trophy with your team first.' },
  };
}

function validateVibePostContentAgainstReality(
  save: PlayerCareerSave,
  category: VibePostCategory,
  caption: string,
  photoCategory?: PhonePhotoCategory
): string | null {
  const latestMatch = save.recentMatches[0] ?? null;
  const latestGoals = latestMatch?.goals ?? 0;
  const trophiesCount =
    (save.legacy?.trophyCabinet.length ?? 0) + (save.international?.stats.trophiesWon ?? 0);

  if (photoCategory === 'trophy' && trophiesCount <= 0) {
    return 'You cannot attach a trophy celebration photo when you have not won any trophies.';
  }
  if (photoCategory === 'match_memory' && save.recentMatches.length === 0) {
    return 'You cannot attach a matchday memory photo before playing a match.';
  }

  const normalized = caption.trim();
  if (
    trophiesCount <= 0 &&
    /\b(won (the |a |our )?(trophy|cup|league|title|championship|silverware|medal)|lifting (the |a )?(trophy|cup|title)|champions!+|winner podium|golden boot|ballon d'or)\b/i.test(
      normalized
    )
  ) {
    return 'You cannot post about winning a trophy or title you have not won.';
  }

  if (
    latestGoals < 3 &&
    /\bhat[\s-]?trick\b/i.test(normalized)
  ) {
    return 'You cannot post about a hat-trick when you did not score 3+ goals in your latest match.';
  }

  if (
    latestGoals <= 0 &&
    (category === 'goals_hattrick' ||
      /\b((scored|netted|bagged|buried) (a |an |my |our |two |three |four |\d+ )?(goal|goals|brace|winner|screamer|header|penalty)|brace today|goal celebration|hit the back of the net)\b/i.test(
        normalized
      ))
  ) {
    return 'You cannot post about scoring a goal when you did not score.';
  }

  if (
    (!latestMatch || latestMatch.result !== 'W') &&
    category === 'match_celebration'
  ) {
    return 'You cannot post a match win celebration without winning your latest match.';
  }

  return null;
}

export function publishVibePost(
  save: PlayerCareerSave,
  input: {
    category: VibePostCategory;
    caption: string;
    emojis?: string[];
    locationTag?: string;
    taggedContactIds?: string[];
    photoId?: string;
    audience?: 'public' | 'private';
    suggestedOpportunityId?: string;
    matchContext?: VibePostMatchContext;
  },
  nowMs: number = Date.now()
): {
  ok: boolean;
  error?: string;
  save: PlayerCareerSave;
  post: VibePostRecord | null;
  followerGain: number;
} {
  const phone = normalizePhoneState(save.phone, save);
  const { absoluteDay, dateLabel } = getDateLabelFromSave(save);
  const { clubName } = resolveClubAndLeagueNames(save);
  const catMeta = VIBE_POST_CATEGORIES.find((c) => c.id === input.category) ?? VIBE_POST_CATEGORIES[0];
  const eligibilityMap = evaluateVibePostEligibility(save);
  const catElig = eligibilityMap[input.category];
  if (!catElig.allowed) {
    return {
      ok: false,
      error: catElig.reason ?? `Cannot post ${catMeta.label} right now.`,
      save,
      post: null,
      followerGain: 0,
    };
  }

  const photo = input.photoId ? phone.photos.find((p) => p.id === input.photoId) : undefined;
  const audience = input.audience ?? (phone.social.accountPrivacy === 'private' ? 'private' : 'public');
  const opp = input.suggestedOpportunityId
    ? phone.social.suggestedOpportunities.find((o) => o.id === input.suggestedOpportunityId)
    : undefined;
  const latestMatch = save.recentMatches[0] ?? null;
  const fallbackMatchCtx: VibePostMatchContext | undefined =
    (input.category === 'match_celebration' || input.category === 'goals_hattrick') && latestMatch
      ? {
          clubName: latestMatch.clubName,
          opponentName: latestMatch.opponentName,
          scoreline: `${latestMatch.homeScore}–${latestMatch.awayScore}`,
          result: latestMatch.result,
          goals: latestMatch.goals,
          assists: latestMatch.assists,
          rating: latestMatch.rating,
          isTrophyFinal: Boolean(
            latestMatch.stageLabel && /final/i.test(latestMatch.stageLabel) && latestMatch.result === 'W'
          ),
        }
      : undefined;
  const resolvedMatchCtx = input.matchContext ?? opp?.matchContext ?? fallbackMatchCtx;

  const tmNames = phone.contacts.filter((c) => c.category === 'teammate').map((c) => c.name);
  const frNames = phone.contacts.filter((c) => c.category === 'friend').map((c) => c.name);
  const rep = save.life?.reputationProfile.reputation ?? save.economy?.reputation ?? 35;
  const pop = save.life?.reputationProfile.publicPopularity ?? 35;

  const postId = `vp-u-${nowMs.toString(36)}-${phone.social.totalPostsPublished + 1}`;
  const cleanCaption =
    input.caption.trim() ||
    opp?.suggestedCaption ||
    catElig.suggestedCaptions?.[0] ||
    catMeta.suggestedCaptions[0];

  const contentError = validateVibePostContentAgainstReality(
    save,
    input.category,
    cleanCaption,
    photo?.category
  );
  if (contentError) {
    return {
      ok: false,
      error: contentError,
      save,
      post: null,
      followerGain: 0,
    };
  }

  const comments: VibeCommentRecord[] = generateContextualVibeComments({
    postId,
    category: input.category,
    caption: cleanCaption,
    locationTag: input.locationTag ?? photo?.locationLabel ?? catMeta.defaultLocation,
    playerName: save.player.shortName,
    clubName,
    teammateNames: tmNames,
    friendNames: frNames,
    reputation: rep,
    publicPopularity: pop,
    matchContext: resolvedMatchCtx,
    dateLabel,
    count: audience === 'private' ? 3 : 5,
  });

  // Compute realistic follower growth & likes strictly distinct from OVR & Trust
  const viralRoll = (phone.social.totalPostsPublished + save.player.overall + rep) % 7 === 0;
  const isViral = audience === 'public' && (viralRoll || Boolean(resolvedMatchCtx?.isTrophyFinal || (resolvedMatchCtx?.goals ?? 0) >= 3));
  const baseLikes = Math.max(
    18,
    Math.round(
      (phone.social.followersCount * 0.045 + pop * 3.5 + rep * 2.2) *
        catMeta.followerWeight *
        (audience === 'private' ? 0.25 : 1.0) *
        (isViral ? 1.85 : 1.0)
    )
  );
  const followerGain =
    audience === 'private'
      ? Math.max(2, Math.round(6 + pop * 0.15))
      : Math.max(
          25,
          Math.round(
            (40 + pop * 2.5 + rep * 1.9 + (resolvedMatchCtx?.goals ?? 0) * 140) *
              catMeta.followerWeight *
              (isViral ? 2.1 : 1.0)
          )
        );

  const newPost: VibePostRecord = {
    id: postId,
    authorId: 'user-self',
    authorName: phone.social.displayName,
    authorHandle: phone.social.username,
    authorRole: `${save.player.primaryPosition} · ${clubName}`,
    authorVerified: rep >= 60 || phone.social.followersCount >= 50000,
    isUserPost: true,
    category: input.category,
    caption: cleanCaption,
    emojis: input.emojis ?? [],
    locationTag: input.locationTag || photo?.locationLabel || catMeta.defaultLocation,
    taggedContactIds: input.taggedContactIds ?? [],
    photoId: photo?.id,
    photoTitle: photo?.title,
    photoPalette: photo?.paletteCss,
    photoEmoji: photo?.emblemEmoji ?? catMeta.emoji,
    audience,
    createdAtLabel: dateLabel,
    absoluteDay,
    likes: baseLikes,
    userLiked: false,
    shares: audience === 'private' ? 0 : Math.round(baseLikes * 0.08),
    comments,
    matchContext: resolvedMatchCtx,
    trendingScore: isViral ? 92 : Math.round(40 * catMeta.followerWeight),
  };

  let nextLife = save.life;
  if (nextLife) {
    nextLife = updateReputationProfile(nextLife, {
      popularityDelta: audience === 'public' ? (isViral ? 3 : 1) : 0,
      commercialDelta: input.category === 'sponsorship_promo' ? 2 : 0,
      dateLabel,
      reason: `Shared ${catMeta.label} post on VIBE`,
      nowMs,
    });
    // Tagging a teammate nudges friendship by +1 smoothly
    for (const cid of (input.taggedContactIds ?? []).slice(0, 2)) {
      const c = phone.contacts.find((x) => x.id === cid);
      if (c?.linkedLifeType === 'teammate' && c.linkedLifeId) {
        nextLife = adjustTeammateRelationship(nextLife, c.linkedLifeId, 1, {
          dateLabel,
          absoluteDay,
          nowMs,
        });
      }
    }
  }

  let nextPhone: PlayerSmartphoneState = {
    ...phone,
    social: {
      ...phone.social,
      followersCount: phone.social.followersCount + followerGain,
      posts: [newPost, ...phone.social.posts].slice(0, 50),
      suggestedOpportunities: phone.social.suggestedOpportunities.map((o) =>
        o.id === input.suggestedOpportunityId ? { ...o, dismissed: true } : o
      ),
      totalPostsPublished: phone.social.totalPostsPublished + 1,
      viralPostsCount: phone.social.viralPostsCount + (isViral ? 1 : 0),
    },
  };

  nextPhone = pushPhoneNotification(nextPhone, {
    dedupeKey: `notif-post-${postId}`,
    category: 'vibe',
    title: isViral ? 'Your VIBE Post Is Trending!' : 'Post Live on VIBE',
    body: `+${followerGain.toLocaleString()} followers & ${comments.length} new comments on "${cleanCaption.slice(0, 42)}..."`,
    timeLabel: phone.currentTimeLabel,
    dateLabel,
    absoluteDay,
    deepLinkApp: 'social',
    deepLinkTargetId: postId,
    critical: false,
  });

  return {
    ok: true,
    save: {
      ...save,
      life: nextLife,
      phone: nextPhone,
    },
    post: newPost,
    followerGain,
  };
}

export function toggleLikeVibePost(
  save: PlayerCareerSave,
  postId: string
): PlayerCareerSave {
  const phone = normalizePhoneState(save.phone, save);
  return {
    ...save,
    phone: {
      ...phone,
      social: {
        ...phone.social,
        posts: phone.social.posts.map((p) => {
          if (p.id !== postId) return p;
          const nextLiked = !p.userLiked;
          return {
            ...p,
            userLiked: nextLiked,
            likes: Math.max(0, p.likes + (nextLiked ? 1 : -1)),
          };
        }),
      },
    },
  };
}

export function replyToVibeComment(
  save: PlayerCareerSave,
  postId: string,
  commentId: string,
  replyText: string
): PlayerCareerSave {
  const clean = replyText.trim();
  if (!clean) return save;
  const phone = normalizePhoneState(save.phone, save);
  return {
    ...save,
    phone: {
      ...phone,
      social: {
        ...phone.social,
        posts: phone.social.posts.map((p) =>
          p.id !== postId
            ? p
            : {
                ...p,
                comments: p.comments.map((c) =>
                  c.id === commentId ? { ...c, userReply: clean } : c
                ),
              }
        ),
      },
    },
  };
}

export function toggleFollowVibeAccount(
  save: PlayerCareerSave,
  accountId: string
): PlayerCareerSave {
  const phone = normalizePhoneState(save.phone, save);
  const exists = phone.social.followingIds.includes(accountId);
  const nextFollowing = exists
    ? phone.social.followingIds.filter((id) => id !== accountId)
    : [...phone.social.followingIds, accountId];
  return {
    ...save,
    phone: {
      ...phone,
      social: {
        ...phone.social,
        followingIds: nextFollowing,
        recommendedAccounts: phone.social.recommendedAccounts.map((acc) =>
          acc.id === accountId ? { ...acc, following: !exists } : acc
        ),
      },
    },
  };
}

export function updateVibeProfile(
  save: PlayerCareerSave,
  patch: {
    username?: string;
    bio?: string;
    accountPrivacy?: 'public' | 'private';
    avatarPhotoId?: string | null;
  }
): PlayerCareerSave {
  const phone = normalizePhoneState(save.phone, save);
  const cleanUser = patch.username
    ? `@${patch.username.replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '').slice(0, 20) || 'player27'}`
    : phone.social.username;
  return {
    ...save,
    phone: {
      ...phone,
      social: {
        ...phone.social,
        username: cleanUser,
        bio: patch.bio !== undefined ? patch.bio.slice(0, 140) : phone.social.bio,
        accountPrivacy: patch.accountPrivacy ?? phone.social.accountPrivacy,
        avatarPhotoId:
          patch.avatarPhotoId !== undefined ? patch.avatarPhotoId : phone.social.avatarPhotoId,
      },
    },
  };
}

export function doomscrollExploreFeed(save: PlayerCareerSave): {
  save: PlayerCareerSave;
  newItems: VibeExploreItem[];
} {
  const phone = normalizePhoneState(save.phone, save);
  const { clubName, leagueName, headlineClubs } = resolveClubAndLeagueNames(save);
  const nextBatch = phone.social.doomscrollBatchesLoaded;
  const newItems = buildExploreFeedBatch({
    batchIndex: nextBatch,
    clubName,
    leagueName,
    playerName: save.player.shortName,
    playerOverall: save.player.overall,
    reputation: save.life?.reputationProfile.reputation ?? 30,
    headlineClubNames: headlineClubs,
  });
  return {
    newItems,
    save: {
      ...save,
      phone: {
        ...phone,
        batteryPct: Math.max(5, phone.batteryPct - 2),
        social: {
          ...phone.social,
          doomscrollBatchesLoaded: nextBatch + 1,
          browseMinutesToday: phone.social.browseMinutesToday + 12,
          exploreItems: [...phone.social.exploreItems, ...newItems].slice(-48),
        },
      },
    },
  };
}

// ============================================================================
// MESSAGING & GROUP CHAT ACTIONS
// ============================================================================

function generateNpcFollowUpReply(params: {
  thread: PhoneMessageThread;
  senderContact: PhoneContactRecord | undefined;
  userText: string;
  playerName: string;
}): { senderId: string; senderName: string; text: string; relDelta: number } {
  const lower = params.userText.toLowerCase();
  const isRudeOrDismissive =
    lower.includes('leave me') ||
    lower.includes('whatever') ||
    lower.includes('stop texting') ||
    lower.includes('busy');

  const contact = params.senderContact;
  const firstName = params.playerName.split(' ')[0];

  if (params.thread.kind === 'dressing_room') {
    const responder = contact?.name ?? 'Teammate';
    return {
      senderId: contact?.id ?? 'tm-auto',
      senderName: responder,
      text: isRudeOrDismissive
        ? `Easy ${firstName}, just keeping squad spirits up before matchday!`
        : `Love that energy ${firstName}! See you on the training pitch tomorrow morning 🙌⚽`,
      relDelta: isRudeOrDismissive ? -1 : 1,
    };
  }

  if (params.thread.kind === 'friends_group') {
    const responder = contact?.name ?? 'Friend';
    return {
      senderId: contact?.id ?? 'fr-auto',
      senderName: responder,
      text: isRudeOrDismissive
        ? `All good bro, hit us up when the schedule clears!`
        : `Bet! Just check your Calendar invites when you're free Downtown 🔥`,
      relDelta: isRudeOrDismissive ? 0 : 1,
    };
  }

  if (params.thread.kind === 'family_group' || contact?.category === 'family') {
    return {
      senderId: contact?.id ?? 'fam-auto',
      senderName: contact?.name ?? 'Family',
      text: `Always take care of yourself ${firstName}, eat well and rest tonight ❤️`,
      relDelta: 2,
    };
  }

  if (contact?.category === 'manager') {
    return {
      senderId: contact.id,
      senderName: contact.name,
      text: isRudeOrDismissive
        ? `Mind your tone, ${firstName}. Discipline starts off the pitch as well as on it.`
        : `Good response, ${firstName}. Back it up with high intensity at training.`,
      relDelta: isRudeOrDismissive ? -2 : 2,
    };
  }

  if (contact?.category === 'agent') {
    return {
      senderId: contact.id,
      senderName: contact.name,
      text: `Loud and clear ${firstName}. I'll keep monitoring club interest and brand deals for you.`,
      relDelta: 1,
    };
  }

  return {
    senderId: contact?.id ?? 'npc-reply',
    senderName: contact?.name ?? params.thread.title,
    text: isRudeOrDismissive
      ? `Okay, I'll give you some space.`
      : `Got it ${firstName} — appreciate you getting back to me! 👍`,
    relDelta: isRudeOrDismissive ? -1 : 1,
  };
}

export function sendPhoneMessage(
  save: PlayerCareerSave,
  threadId: string,
  text: string,
  nowMs: number = Date.now()
): { save: PlayerCareerSave; sent: boolean } {
  const clean = text.trim();
  if (!clean) return { save, sent: false };
  let phone = normalizePhoneState(save.phone, save);
  const thr = phone.threads.find((t) => t.id === threadId);
  if (!thr || thr.blocked) return { save, sent: false };

  const { absoluteDay, dateLabel } = getDateLabelFromSave(save);
  const timeLabel = getTimeLabelForAction(absoluteDay + thr.messages.length + 1);
  const primaryContact = thr.primaryContactId
    ? phone.contacts.find((c) => c.id === thr.primaryContactId)
    : phone.contacts.find((c) => thr.participantIds.includes(c.id));

  const userMsg: PhoneMessageItem = {
    id: `pm-u-${nowMs.toString(36)}-${thr.messages.length}`,
    senderId: 'user-self',
    senderName: save.player.shortName,
    isFromUser: true,
    text: clean,
    dateLabel,
    timeLabel,
    absoluteDay,
    read: true,
  };

  const reply = generateNpcFollowUpReply({
    thread: thr,
    senderContact: primaryContact,
    userText: clean,
    playerName: save.player.shortName,
  });

  const npcMsg: PhoneMessageItem = {
    id: `pm-r-${nowMs.toString(36)}-${thr.messages.length + 1}`,
    senderId: reply.senderId,
    senderName: reply.senderName,
    isFromUser: false,
    text: reply.text,
    dateLabel,
    timeLabel: getTimeLabelForAction(absoluteDay + thr.messages.length + 2),
    absoluteDay,
    read: true,
  };

  // Update relationship gently (+/- 1..2, NEVER inflated)
  let nextLife = save.life;
  if (nextLife && primaryContact && reply.relDelta !== 0) {
    if (primaryContact.linkedLifeType === 'manager') {
      nextLife = adjustManagerRelationship(nextLife, reply.relDelta, {
        dateLabel,
        absoluteDay,
        nowMs,
      });
    } else if (primaryContact.linkedLifeType === 'agent') {
      nextLife = adjustAgentRelationship(nextLife, reply.relDelta, {
        dateLabel,
        absoluteDay,
        nowMs,
      });
    } else if (primaryContact.linkedLifeType === 'teammate' && primaryContact.linkedLifeId) {
      nextLife = adjustTeammateRelationship(nextLife, primaryContact.linkedLifeId, reply.relDelta, {
        dateLabel,
        absoluteDay,
        nowMs,
      });
    }
  }

  phone = {
    ...phone,
    threads: phone.threads.map((t) =>
      t.id !== threadId
        ? t
        : {
            ...t,
            unreadCount: 0,
            pendingResponseDeadlineDay: undefined,
            ignoredPenalized: false,
            lastActivityLabel: dateLabel,
            lastAbsoluteDay: absoluteDay,
            messages: [...t.messages, userMsg, npcMsg].slice(-60),
          }
    ),
  };

  return {
    sent: true,
    save: {
      ...save,
      life: nextLife,
      phone,
    },
  };
}

export function openOrStartContactThread(
  save: PlayerCareerSave,
  contactId: string
): { save: PlayerCareerSave; threadId: string } {
  const phone = normalizePhoneState(save.phone, save);
  const existing = phone.threads.find(
    (t) => t.kind === 'dm' && t.primaryContactId === contactId
  );
  if (existing) {
    return {
      threadId: existing.id,
      save: markPhoneThreadRead(save, existing.id),
    };
  }
  const contact = phone.contacts.find((c) => c.id === contactId);
  const { absoluteDay, dateLabel } = getDateLabelFromSave(save);
  const newThreadId = `thr-${contactId}`;
  if (!contact) return { save, threadId: newThreadId };

  const newThread: PhoneMessageThread = {
    id: newThreadId,
    kind: 'dm',
    title: contact.name,
    subtitle: contact.roleLabel,
    participantIds: [contact.id],
    primaryContactId: contact.id,
    unreadCount: 0,
    muted: contact.muted,
    blocked: contact.blocked,
    lastActivityLabel: dateLabel,
    lastAbsoluteDay: absoluteDay,
    messages: [],
    suggestedReplies: [
      {
        id: 'rep-open-1',
        label: 'Say hello',
        text: `Hey ${contact.name.split(' ')[0]}, how's everything going this week?`,
        tone: 'warm',
      },
      {
        id: 'rep-open-2',
        label: 'Check in on club/work',
        text: `Checking in ahead of the weekend schedule — hope all is good!`,
        tone: 'focused',
      },
    ],
  };

  return {
    threadId: newThreadId,
    save: {
      ...save,
      phone: {
        ...phone,
        threads: [newThread, ...phone.threads],
      },
    },
  };
}

export function markPhoneThreadRead(
  save: PlayerCareerSave,
  threadId: string
): PlayerCareerSave {
  const phone = normalizePhoneState(save.phone, save);
  return {
    ...save,
    phone: {
      ...phone,
      threads: phone.threads.map((t) =>
        t.id !== threadId
          ? t
          : {
              ...t,
              unreadCount: 0,
              messages: t.messages.map((m) => ({ ...m, read: true })),
            }
      ),
    },
  };
}

export function deliverContextualCareerMessageToPhone(
  save: PlayerCareerSave,
  spec: {
    id: string;
    senderKind: 'manager' | 'medical';
    senderName: string;
    title: string;
    body: string;
  }
): PlayerSmartphoneState {
  const phone = normalizePhoneState(save.phone, save);
  const { absoluteDay, dateLabel } = getDateLabelFromSave(save);
  const timeLabel = getTimeLabelForAction(absoluteDay + phone.notifications.length + 3);
  const { clubName } = resolveClubAndLeagueNames(save);

  const mgr = phone.contacts.find((c) => c.category === 'manager');
  const isMedical = spec.senderKind === 'medical';
  const contactId = isMedical ? 'cnt-club-medical' : mgr?.id ?? 'cnt-mgr-fallback';
  const threadId = `thr-${contactId}`;

  // Ensure contact exists in phonebook (especially Club Medical Staff)
  let nextContacts = phone.contacts;
  if (!nextContacts.some((c) => c.id === contactId)) {
    nextContacts = [
      ...nextContacts,
      {
        id: contactId,
        name: spec.senderName,
        handle: toHandle(spec.senderName),
        category: isMedical ? 'club_staff' : 'manager',
        roleLabel: isMedical
          ? `Head Physiotherapist · ${clubName}`
          : `First-Team Manager · ${clubName}`,
        clubName,
        personality: isMedical ? 'supportive' : 'demanding',
        relationshipScore: 70,
        verified: true,
        avatarBg: isMedical ? '#059669' : '#1d4ed8',
        avatarInitials: isMedical ? 'MD' : getInitials(spec.senderName),
        lastStatusText: isMedical
          ? 'Club Medical Centre · Sports Science & Rehab'
          : 'Preparation starts on the grass.',
        muted: false,
        blocked: false,
      },
    ];
  }

  let nextThreads = phone.threads;
  if (!nextThreads.some((t) => t.id === threadId)) {
    nextThreads = [
      {
        id: threadId,
        kind: 'dm',
        title: isMedical ? spec.senderName : mgr?.name ?? spec.senderName,
        subtitle: isMedical
          ? `Club Medical Centre · ${clubName}`
          : `First-Team Manager · ${clubName}`,
        participantIds: [contactId],
        primaryContactId: contactId,
        unreadCount: 0,
        muted: false,
        blocked: false,
        lastActivityLabel: dateLabel,
        lastAbsoluteDay: absoluteDay,
        messages: [],
        suggestedReplies: isMedical
          ? [
              {
                id: 'rep-med-1',
                label: 'Confirm rehab plan',
                text: 'Understood doc — I will follow the recovery programme strictly.',
                tone: 'focused',
              },
              {
                id: 'rep-med-2',
                label: 'Ask about timeline',
                text: 'Thanks for the update. I am feeling positive about getting back sharp.',
                tone: 'warm',
              },
            ]
          : [
              {
                id: 'rep-mgr-1',
                label: 'Accept professionally',
                text: 'Understood boss. I will put the work in on the training pitch and stay ready.',
                tone: 'focused',
              },
              {
                id: 'rep-mgr-2',
                label: 'Show determination',
                text: 'Appreciate the honesty gaffer — I am hungry to earn every minute.',
                tone: 'warm',
              },
            ],
      },
      ...nextThreads,
    ];
  }

  const msg: PhoneMessageItem = {
    id: `msg-${spec.id}`,
    senderId: contactId,
    senderName: isMedical ? spec.senderName : mgr?.name ?? spec.senderName,
    isFromUser: false,
    text: `${spec.title}: ${spec.body}`,
    dateLabel,
    timeLabel,
    absoluteDay,
    read: false,
    relatedEventKey: spec.id,
  };

  nextThreads = nextThreads.map((t) =>
    t.id !== threadId
      ? t
      : {
          ...t,
          unreadCount: t.unreadCount + 1,
          lastActivityLabel: dateLabel,
          lastAbsoluteDay: absoluteDay,
          messages: [...t.messages, msg].slice(-60),
        }
  );

  const notif: PhoneNotificationItem = {
    id: `notif-${spec.id}`,
    dedupeKey: `ctx-${spec.id}`,
    category: 'messages',
    title: isMedical ? spec.senderName : mgr?.name ?? spec.senderName,
    body: spec.title,
    dateLabel,
    timeLabel,
    absoluteDay,
    deepLinkApp: 'messages',
    read: false,
    dismissed: false,
    critical: isMedical,
  };

  return {
    ...phone,
    contacts: nextContacts,
    threads: nextThreads,
    notifications: [notif, ...phone.notifications].slice(0, 45),
  };
}

export function toggleContactPrivacyState(
  save: PlayerCareerSave,
  contactId: string,
  action: 'mute' | 'block'
): PlayerCareerSave {
  const phone = normalizePhoneState(save.phone, save);
  const contacts = phone.contacts.map((c) => {
    if (c.id !== contactId) return c;
    return action === 'mute' ? { ...c, muted: !c.muted } : { ...c, blocked: !c.blocked };
  });
  const target = contacts.find((c) => c.id === contactId);
  const threads = phone.threads.map((t) =>
    t.primaryContactId === contactId && target
      ? { ...t, muted: target.muted, blocked: target.blocked }
      : t
  );
  return {
    ...save,
    phone: {
      ...phone,
      contacts,
      threads,
    },
  };
}

// ============================================================================
// CALLS & VIDEO CALLS
// ============================================================================

export function initiateOutgoingPhoneCall(
  save: PlayerCareerSave,
  contactId: string,
  mode: PhoneCallMode,
  nowMs: number = Date.now()
): { save: PlayerCareerSave; call: PhoneCallRecord | null } {
  const phone = normalizePhoneState(save.phone, save);
  const contact = phone.contacts.find((c) => c.id === contactId);
  if (!contact || contact.blocked) return { save, call: null };
  const { absoluteDay, dateLabel } = getDateLabelFromSave(save);
  const timeLabel = getTimeLabelForAction(absoluteDay + phone.calls.length);

  const lines =
    contact.category === 'manager'
      ? [
          `"${save.player.shortName}, good to hear from you. Keep your tactical discipline crisp for the weekend."`,
          `"Rest well tonight and keep those fatigue levels managed."`,
        ]
      : contact.category === 'agent'
        ? [
            `"${save.player.shortName}, your market profile is moving in the right direction. Keep stacking strong match ratings!"`,
            `"I will call immediately whenever a major contract or sponsor bid arrives."`,
          ]
        : contact.category === 'family'
          ? [
              `"Lovely seeing your ${mode === 'video' ? 'face' : 'name pop up'}! Look after your body and enjoy your football ❤️"`,
            ]
          : [
              `"Yo ${save.player.shortName}! Great catching up — see you around soon!"`,
            ];

  const record: PhoneCallRecord = {
    id: `call-out-${nowMs.toString(36)}-${phone.calls.length}`,
    contactId: contact.id,
    contactName: contact.name,
    contactRole: contact.roleLabel,
    mode,
    direction: 'outgoing',
    status: 'completed',
    dateLabel,
    timeLabel,
    durationSec: 42 + ((phone.calls.length * 19) % 140),
    topicTitle: mode === 'video' ? 'Video Catch-Up' : 'Voice Call',
    dialogueLines: lines,
    read: true,
  };

  let nextLife = save.life;
  if (nextLife) {
    if (contact.linkedLifeType === 'manager') {
      nextLife = adjustManagerRelationship(nextLife, 1, { dateLabel, absoluteDay, nowMs });
    } else if (contact.linkedLifeType === 'agent') {
      nextLife = adjustAgentRelationship(nextLife, 1, { dateLabel, absoluteDay, nowMs });
    } else if (contact.linkedLifeType === 'teammate' && contact.linkedLifeId) {
      nextLife = adjustTeammateRelationship(nextLife, contact.linkedLifeId, 1, {
        dateLabel,
        absoluteDay,
        nowMs,
      });
    }
  }

  return {
    call: record,
    save: {
      ...save,
      life: nextLife,
      phone: {
        ...phone,
        calls: [record, ...phone.calls].slice(0, 30),
      },
    },
  };
}

export function respondToIncomingCall(
  save: PlayerCareerSave,
  callId: string,
  action: 'accept' | 'decline' | 'ignore',
  nowMs: number = Date.now()
): PlayerCareerSave {
  let phone = normalizePhoneState(save.phone, save);
  const target = phone.calls.find((c) => c.id === callId);
  if (!target) return save;
  const { absoluteDay, dateLabel } = getDateLabelFromSave(save);
  const contact = phone.contacts.find((c) => c.id === target.contactId);

  const nextStatus =
    action === 'accept' ? 'completed' : action === 'decline' ? 'declined' : 'missed';
  const durationSec = action === 'accept' ? 68 : 0;

  let nextLife = save.life;
  if (nextLife && contact) {
    const delta = action === 'accept' ? 2 : action === 'ignore' ? -1 : 0;
    if (delta !== 0) {
      if (contact.linkedLifeType === 'manager') {
        nextLife = adjustManagerRelationship(nextLife, delta, { dateLabel, absoluteDay, nowMs });
      } else if (contact.linkedLifeType === 'agent') {
        nextLife = adjustAgentRelationship(nextLife, delta, { dateLabel, absoluteDay, nowMs });
      } else if (contact.linkedLifeType === 'teammate' && contact.linkedLifeId) {
        nextLife = adjustTeammateRelationship(nextLife, contact.linkedLifeId, delta, {
          dateLabel,
          absoluteDay,
          nowMs,
        });
      }
    }
  }

  phone = {
    ...phone,
    activeIncomingCallId:
      phone.activeIncomingCallId === callId ? null : phone.activeIncomingCallId,
    calls: phone.calls.map((c) =>
      c.id === callId ? { ...c, status: nextStatus, durationSec, read: action !== 'ignore' } : c
    ),
  };

  if (action === 'ignore') {
    phone = pushPhoneNotification(phone, {
      dedupeKey: `missed-${callId}`,
      category: 'calls',
      title: `Missed Call: ${target.contactName}`,
      body: target.topicTitle,
      timeLabel: target.timeLabel,
      dateLabel: target.dateLabel,
      absoluteDay,
      deepLinkApp: 'calls',
      deepLinkTargetId: callId,
      critical: false,
    });
  }

  return {
    ...save,
    life: nextLife,
    phone,
  };
}

// ============================================================================
// INVITATIONS & CALENDAR CONFLICT INTEGRATION
// ============================================================================

export function evaluateInvitationConflict(
  save: PlayerCareerSave,
  weekNumber: number,
  dayIndex: number,
  timeSlot: PhoneTimeSlot,
  kind: PhoneInvitationKind
): string | null {
  const phone = normalizePhoneState(save.phone, save);
  // 1. Overlapping appointment
  const existing = phone.appointments.find(
    (a) => a.weekNumber === weekNumber && a.dayIndex === dayIndex && a.timeSlot === timeSlot
  );
  if (existing) {
    return `Conflicts with existing appointment "${existing.title}" (${existing.dateLabel}, ${timeSlot}).`;
  }
  // 2. Real match day or scheduled training overlap
  const week = save.calendar?.weeks.find((w) => w.weekNumber === weekNumber);
  const calDay = week?.days.find((d) => d.dayIndex === dayIndex);
  if (calDay?.activityType === 'match' && calDay.status === 'scheduled') {
    return `Conflicts with scheduled match day (${calDay.title}).`;
  }
  if (calDay?.activityType === 'training' && calDay.status === 'scheduled' && timeSlot === 'morning') {
    return `Morning slot conflicts with team training (${calDay.title}). Reschedule to evening!`;
  }
  // 3. Fatigue guard for high-exertion invitations
  if (kind === 'recreational_football' && save.development.fatigue >= 78) {
    return `Fatigue is critically high (${save.development.fatigue}%). Recovery recommended before extra football.`;
  }
  return null;
}

export function respondToPhoneInvitation(
  save: PlayerCareerSave,
  invitationId: string,
  action: 'accept' | 'decline' | 'reschedule',
  nowMs: number = Date.now()
): { save: PlayerCareerSave; ok: boolean; message: string } {
  const phone = normalizePhoneState(save.phone, save);
  const inv = phone.invitations.find((i) => i.id === invitationId);
  if (!inv) return { save, ok: false, message: 'Invitation not found.' };

  if (action === 'decline') {
    const nextPhone: PlayerSmartphoneState = {
      ...phone,
      invitations: phone.invitations.map((i) =>
        i.id === invitationId ? { ...i, status: 'declined' as const } : i
      ),
    };
    return {
      ok: true,
      message: `Politely declined "${inv.title}".`,
      save: { ...save, phone: nextPhone },
    };
  }

  if (action === 'reschedule') {
    // Move to next free evening slot in same or next week
    const nextIdx = findFreeInvitationDayIndex(save, inv.weekNumber, (inv.dayIndex + 1) % 7);
    const wrappedNextWeek = nextIdx <= inv.dayIndex;
    const newWeek = wrappedNextWeek ? inv.weekNumber + 1 : inv.weekNumber;
    const newDate = computeCareerFullDateLabel(newWeek, nextIdx);
    const conflict = evaluateInvitationConflict(save, newWeek, nextIdx, 'evening', inv.kind);
    const nextPhone: PlayerSmartphoneState = {
      ...phone,
      invitations: phone.invitations.map((i) =>
        i.id === invitationId
          ? {
              ...i,
              weekNumber: newWeek,
              dayIndex: nextIdx,
              timeSlot: 'evening',
              dateLabel: newDate,
              status: 'pending',
              conflictWarning: conflict,
            }
          : i
      ),
    };
    return {
      ok: true,
      message: `Rescheduled "${inv.title}" to ${newDate} (Evening).`,
      save: { ...save, phone: nextPhone },
    };
  }

  // ACCEPT flow with full conflict & budget checking
  const conflict = evaluateInvitationConflict(
    save,
    inv.weekNumber,
    inv.dayIndex,
    inv.timeSlot,
    inv.kind
  );
  if (conflict) {
    return {
      ok: false,
      message: conflict,
      save: {
        ...save,
        phone: {
          ...phone,
          invitations: phone.invitations.map((i) =>
            i.id === invitationId ? { ...i, conflictWarning: conflict } : i
          ),
        },
      },
    };
  }

  let nextEconomy = save.economy;
  if (inv.costEur > 0 && nextEconomy) {
    if (nextEconomy.walletBalance < inv.costEur) {
      return {
        ok: false,
        message: `Insufficient wallet funds (€${inv.costEur} required).`,
        save,
      };
    }
    nextEconomy = {
      ...nextEconomy,
      walletBalance: nextEconomy.walletBalance - inv.costEur,
      financialLedger: [
        {
          id: `led-inv-${inv.id}`,
          weekKey: `s${save.seasonLabel}-w${inv.weekNumber}`,
          dateLabel: inv.dateLabel,
          type: 'lifestyle_purchase' as const,
          category: 'expense' as const,
          amount: -inv.costEur,
          title: inv.title,
          detail: `Social invitation at ${inv.locationLabel}.`,
        },
        ...nextEconomy.financialLedger,
      ].slice(0, 80),
    };
  }

  const nextFatigue = Math.max(0, Math.min(100, save.development.fatigue + inv.fatigueImpact));
  const nextDev = {
    ...save.development,
    fatigue: nextFatigue,
  };

  let nextLife = save.life;
  const sender = phone.contacts.find((c) => c.id === inv.senderContactId);
  const { absoluteDay } = getDateLabelFromSave(save);
  if (nextLife && sender) {
    if (sender.linkedLifeType === 'teammate' && sender.linkedLifeId) {
      nextLife = adjustTeammateRelationship(
        nextLife,
        sender.linkedLifeId,
        inv.relationshipDeltaAccept,
        { dateLabel: inv.dateLabel, absoluteDay, nowMs }
      );
    } else if (sender.linkedLifeType === 'manager') {
      nextLife = adjustManagerRelationship(nextLife, inv.relationshipDeltaAccept, {
        dateLabel: inv.dateLabel,
        absoluteDay,
        nowMs,
      });
    } else if (sender.category === 'sponsor') {
      nextLife = updateReputationProfile(nextLife, {
        commercialDelta: 2,
        dateLabel: inv.dateLabel,
        reason: `Accepted ${inv.title}`,
        nowMs,
      });
    }
  }

  const appointment: PhoneCalendarAppointment = {
    id: `appt-${inv.id}`,
    invitationId: inv.id,
    kind: inv.kind,
    title: inv.title,
    locationLabel: inv.locationLabel,
    withName: inv.senderName,
    weekNumber: inv.weekNumber,
    dayIndex: inv.dayIndex,
    timeSlot: inv.timeSlot,
    dateLabel: inv.dateLabel,
  };

  return {
    ok: true,
    message: `Added "${inv.title}" to Career Calendar (${inv.dateLabel}, ${inv.timeSlot}).`,
    save: {
      ...save,
      development: nextDev,
      economy: nextEconomy,
      life: nextLife,
      phone: {
        ...phone,
        appointments: [...phone.appointments, appointment],
        invitations: phone.invitations.map((i) =>
          i.id === invitationId ? { ...i, status: 'accepted' as const, conflictWarning: null } : i
        ),
      },
    },
  };
}

// ============================================================================
// SMARTPHONE STORE (PHYSICAL MALL STORE + ONLINE DELIVERY + UPGRADES)
// ============================================================================

export function purchaseSmartphoneAction(
  save: PlayerCareerSave,
  params: {
    modelId: string;
    colorName?: string;
    channel: 'electronics_store' | 'online_order';
    tradeInCurrentPhone?: boolean;
  },
  nowMs: number = Date.now()
): { save: PlayerCareerSave; purchased: boolean; message: string } {
  let phone = normalizePhoneState(save.phone, save);
  const model = SMARTPHONE_HARDWARE_CATALOG.find((m) => m.id === params.modelId);
  if (!model) {
    return { save, purchased: false, message: 'Smartphone model not found.' };
  }
  const color = params.colorName && model.colors.includes(params.colorName)
    ? params.colorName
    : model.colors[0];

  const currentModel = getSmartphoneModelById(phone.activePhoneModelId);
  const alreadyOwned = phone.ownedPhones.some((p) => p.modelId === model.id);
  if (alreadyOwned) {
    return {
      purchased: true,
      message: `Switched active device to your owned ${model.modelName}.`,
      save: {
        ...save,
        phone: {
          ...phone,
          activePhoneModelId: model.id,
        },
      },
    };
  }

  const hasPendingSameOrder = phone.orders.some(
    (o) => o.itemType === 'smartphone' && o.modelId === model.id && o.status !== 'delivered'
  );
  if (hasPendingSameOrder) {
    return { save, purchased: false, message: `${model.modelName} is already out for delivery!` };
  }

  const wallet = save.economy?.walletBalance ?? 0;
  const tradeCredit =
    params.tradeInCurrentPhone && currentModel.id !== model.id ? currentModel.tradeInValueEur : 0;
  const netCost = Math.max(0, model.priceEur - tradeCredit);
  if (wallet < netCost) {
    return {
      save,
      purchased: false,
      message: `Need €${(netCost - wallet).toLocaleString()} more in Career Wallet.`,
    };
  }

  const { weekNumber, dayIndex, absoluteDay, dateLabel } = getDateLabelFromSave(save);
  const ledgerEntry = {
    id: `led-phone-${model.id}-${nowMs.toString(36)}`,
    weekKey: `s${save.seasonLabel}-w${weekNumber}`,
    dateLabel,
    type: 'lifestyle_purchase' as const,
    category: 'expense' as const,
    amount: -netCost,
    title:
      params.channel === 'electronics_store'
        ? `${model.modelName} (Grand Galleria Store)`
        : `${model.modelName} (Online Order)`,
    detail:
      tradeCredit > 0
        ? `Retail €${model.priceEur.toLocaleString()} less €${tradeCredit} trade-in of ${currentModel.modelName}.`
        : `${model.storageGb}GB ${color}`,
  };

  const nextEconomy = save.economy
    ? {
        ...save.economy,
        walletBalance: save.economy.walletBalance - netCost,
        financialLedger: [ledgerEntry, ...save.economy.financialLedger].slice(0, 80),
      }
    : save.economy;

  if (params.channel === 'electronics_store') {
    const filteredPrev = params.tradeInCurrentPhone
      ? phone.ownedPhones.filter((p) => p.modelId !== currentModel.id)
      : phone.ownedPhones;
    const newOwned: OwnedSmartphoneRecord = {
      modelId: model.id,
      selectedColor: color,
      acquiredDate: dateLabel,
      acquiredVia: 'electronics_store',
      activeCaseId: phone.ownedPhones[0]?.activeCaseId ?? 'case_none',
    };
    phone = {
      ...phone,
      activePhoneModelId: model.id,
      ownedPhones: [newOwned, ...filteredPrev],
    };
    phone = pushPhoneNotification(phone, {
      dedupeKey: `notif-buy-${model.id}-${nowMs}`,
      category: 'deliveries',
      title: `Activated ${model.modelName}`,
      body: 'All contacts, VIBE followers, chats & photos transferred instantly!',
      timeLabel: phone.currentTimeLabel,
      dateLabel,
      absoluteDay,
      deepLinkApp: 'settings',
      critical: false,
    });
    return {
      purchased: true,
      message: `Picked up ${model.modelName} (${color}) in-store! Data seamlessly preserved.`,
      save: { ...save, economy: nextEconomy, phone },
    };
  }

  // Online order -> pending courier delivery (+1 or +2 days)
  const deliverAbsDay = absoluteDay + 1;
  const deliverWeek = weekNumber + Math.floor((dayIndex + 1) / 7);
  const deliverDayIdx = (dayIndex + 1) % 7;
  const deliverLabel = computeCareerFullDateLabel(deliverWeek, deliverDayIdx);

  const order: PhoneOrderRecord = {
    id: `ord-${model.id}-${nowMs.toString(36)}`,
    itemType: 'smartphone',
    modelId: model.id,
    itemName: model.modelName,
    colorName: color,
    priceEur: netCost,
    status: 'pending',
    orderedDateLabel: dateLabel,
    orderedAbsoluteDay: absoluteDay,
    expectedDeliveryAbsoluteDay: deliverAbsDay,
    expectedDeliveryLabel: deliverLabel,
    tradeInOldPhone: Boolean(params.tradeInCurrentPhone),
    tradeInCreditEur: tradeCredit,
  };

  if (params.tradeInCurrentPhone) {
    phone = {
      ...phone,
      ownedPhones: phone.ownedPhones.filter((p) => p.modelId !== currentModel.id),
    };
  }

  phone = {
    ...phone,
    orders: [order, ...phone.orders],
  };
  phone = pushPhoneNotification(phone, {
    dedupeKey: `notif-ord-${order.id}`,
    category: 'deliveries',
    title: `Order Confirmed: ${model.modelName}`,
    body: `Scheduled for delivery on ${deliverLabel}. Track inside Orders.`,
    timeLabel: phone.currentTimeLabel,
    dateLabel,
    absoluteDay,
    deepLinkApp: 'orders',
    deepLinkTargetId: order.id,
    critical: false,
  });

  return {
    purchased: true,
    message: `Ordered ${model.modelName} online! Arrives ${deliverLabel} — track inside Orders app.`,
    save: { ...save, economy: nextEconomy, phone },
  };
}

export function switchOwnedSmartphone(
  save: PlayerCareerSave,
  modelId: string
): PlayerCareerSave {
  const phone = normalizePhoneState(save.phone, save);
  if (!phone.ownedPhones.some((p) => p.modelId === modelId)) return save;
  return {
    ...save,
    phone: {
      ...phone,
      activePhoneModelId: modelId,
    },
  };
}

export function purchaseOrEquipPhoneCase(
  save: PlayerCareerSave,
  caseId: string,
  nowMs: number = Date.now()
): { save: PlayerCareerSave; ok: boolean; message: string } {
  const phone = normalizePhoneState(save.phone, save);
  const caseDef: PhoneCaseOption | undefined = PHONE_CASES.find((c) => c.id === caseId);
  if (!caseDef) return { save, ok: false, message: 'Case not found.' };

  const owned = phone.ownedCaseIds.includes(caseId);
  let nextEconomy = save.economy;
  if (!owned && caseDef.priceEur > 0 && nextEconomy) {
    if (nextEconomy.walletBalance < caseDef.priceEur) {
      return { save, ok: false, message: `Need €${caseDef.priceEur} in Career Wallet.` };
    }
    const { weekNumber, dateLabel } = getDateLabelFromSave(save);
    nextEconomy = {
      ...nextEconomy,
      walletBalance: nextEconomy.walletBalance - caseDef.priceEur,
      financialLedger: [
        {
          id: `led-case-${caseId}-${nowMs.toString(36)}`,
          weekKey: `s${save.seasonLabel}-w${weekNumber}`,
          dateLabel,
          type: 'lifestyle_purchase' as const,
          category: 'expense' as const,
          amount: -caseDef.priceEur,
          title: `Phone Case: ${caseDef.name}`,
          detail: caseDef.finishLabel,
        },
        ...nextEconomy.financialLedger,
      ].slice(0, 80),
    };
  }

  return {
    ok: true,
    message: `Equipped ${caseDef.name}.`,
    save: {
      ...save,
      economy: nextEconomy,
      phone: {
        ...phone,
        ownedCaseIds: owned ? phone.ownedCaseIds : [...phone.ownedCaseIds, caseId],
        ownedPhones: phone.ownedPhones.map((p) =>
          p.modelId === phone.activePhoneModelId ? { ...p, activeCaseId: caseId } : p
        ),
      },
    },
  };
}

// ============================================================================
// CAMERA, GALLERY, CITY MAP, NOTIFICATIONS & SETTINGS ACTIONS
// ============================================================================

export function takeCameraPhotoAction(
  save: PlayerCareerSave,
  params: {
    title: string;
    caption: string;
    category: PhonePhotoCategory;
    locationLabel?: string;
    emblemEmoji?: string;
  },
  nowMs: number = Date.now()
): { ok: boolean; error?: string; save: PlayerCareerSave; photo: PhonePhotoRecord | null } {
  const camElig = evaluateCameraCategoryEligibility(save)[params.category];
  if (!camElig.allowed) {
    return {
      ok: false,
      error: camElig.reason ?? 'This photo category requires achieving that moment first.',
      save,
      photo: null,
    };
  }
  const phone = normalizePhoneState(save.phone, save);
  const { absoluteDay, dateLabel } = getDateLabelFromSave(save);
  const loc = getCityLocationInfo(phone.currentLocation);
  const activeModel = getSmartphoneModelById(phone.activePhoneModelId);

  const paletteMap: Record<PhonePhotoCategory, string> = {
    match_memory: 'linear-gradient(135deg, #059669 0%, #0f172a 100%)',
    training: 'linear-gradient(135deg, #0284c7 0%, #064e3b 100%)',
    trophy: 'linear-gradient(135deg, #d97706 0%, #451a03 100%)',
    lifestyle: 'linear-gradient(135deg, #7c3aed 0%, #1e1b4b 100%)',
    city: 'linear-gradient(135deg, #0369a1 0%, #0f172a 100%)',
    selfie: 'linear-gradient(135deg, #db2777 0%, #31102f 100%)',
    team: 'linear-gradient(135deg, #2563eb 0%, #091529 100%)',
  };
  const emojiMap: Record<PhonePhotoCategory, string> = {
    match_memory: '⚽',
    training: '💪',
    trophy: '🏆',
    lifestyle: '✨',
    city: '🏙️',
    selfie: '📸',
    team: '🙌',
  };

  const photo: PhonePhotoRecord = {
    id: `ph-cam-${nowMs.toString(36)}-${phone.photos.length}`,
    title: params.title.trim() || loc.suggestedPhotoLabel,
    caption: params.caption.trim() || `Captured at ${loc.name}`,
    category: params.category,
    locationLabel: params.locationLabel || loc.name,
    dateLabel,
    absoluteDay,
    paletteCss: paletteMap[params.category],
    emblemEmoji: params.emblemEmoji || emojiMap[params.category],
    qualityTag: activeModel.cameraResolutionLabel,
  };

  return {
    ok: true,
    photo,
    save: {
      ...save,
      phone: {
        ...phone,
        photos: [photo, ...phone.photos].slice(0, 50),
      },
    },
  };
}

export function deleteGalleryPhotoAction(
  save: PlayerCareerSave,
  photoId: string
): PlayerCareerSave {
  const phone = normalizePhoneState(save.phone, save);
  return {
    ...save,
    phone: {
      ...phone,
      photos: phone.photos.filter((p) => p.id !== photoId),
      social: {
        ...phone.social,
        avatarPhotoId: phone.social.avatarPhotoId === photoId ? null : phone.social.avatarPhotoId,
      },
    },
  };
}

export function travelCityMapAction(
  save: PlayerCareerSave,
  locationId: PlayerCareerWorldLocationId
): { save: PlayerCareerSave; location: ReturnType<typeof getCityLocationInfo> } {
  const phone = normalizePhoneState(save.phone, save);
  const location = getCityLocationInfo(locationId);
  return {
    location,
    save: {
      ...save,
      phone: {
        ...phone,
        currentLocation: locationId,
      },
    },
  };
}

export function updatePhoneSettingsAction(
  save: PlayerCareerSave,
  patch: Partial<PhoneSettingsState>
): PlayerSmartphoneState {
  const phone = normalizePhoneState(save.phone, save);
  const validWallpaper = patch.wallpaperId
    ? PHONE_WALLPAPERS.some((w) => w.id === patch.wallpaperId)
      ? patch.wallpaperId
      : phone.settings.wallpaperId
    : phone.settings.wallpaperId;

  return {
    ...phone,
    settings: {
      ...phone.settings,
      ...patch,
      wallpaperId: validWallpaper,
      mutedCategories: patch.mutedCategories
        ? { ...phone.settings.mutedCategories, ...patch.mutedCategories }
        : phone.settings.mutedCategories,
    },
  };
}

export function handlePhoneNotificationAction(
  save: PlayerCareerSave,
  action: 'read' | 'dismiss' | 'clear_all',
  notificationId?: string
): PlayerCareerSave {
  const phone = normalizePhoneState(save.phone, save);
  const nextNotifs =
    action === 'clear_all'
      ? phone.notifications.map((n) => ({ ...n, read: true, dismissed: true }))
      : phone.notifications.map((n) => {
          if (n.id !== notificationId) return n;
          return action === 'read' ? { ...n, read: true } : { ...n, read: true, dismissed: true };
        });
  return {
    ...save,
    phone: {
      ...phone,
      notifications: nextNotifs,
    },
  };
}

export function setPhoneUiNavigation(
  save: PlayerCareerSave,
  patch: {
    isLocked?: boolean;
    activeApp?: PhoneAppId | null;
    musicActiveTrackId?: string;
    musicIsPlaying?: boolean;
  }
): PlayerCareerSave {
  const phone = normalizePhoneState(save.phone, save);
  return {
    ...save,
    phone: {
      ...phone,
      ...(patch.isLocked !== undefined ? { isLocked: patch.isLocked } : {}),
      ...(patch.activeApp !== undefined ? { activeApp: patch.activeApp } : {}),
      ...(patch.musicActiveTrackId !== undefined
        ? { musicActiveTrackId: patch.musicActiveTrackId }
        : {}),
      ...(patch.musicIsPlaying !== undefined ? { musicIsPlaying: patch.musicIsPlaying } : {}),
    },
  };
}

export {
  CITY_MAP_LOCATIONS,
  PHONE_CASES,
  PHONE_MUSIC_TRACKS,
  PHONE_WALLPAPERS,
  SMARTPHONE_HARDWARE_CATALOG,
  getCityLocationInfo,
  getSmartphoneModelById,
};
