export type PhoneAppId =
  | 'social'
  | 'messages'
  | 'news'
  | 'calendar'
  | 'map'
  | 'camera'
  | 'gallery'
  | 'finance'
  | 'contacts'
  | 'shopping'
  | 'weather'
  | 'music'
  | 'settings'
  | 'orders'
  | 'calls';

export type SmartphoneHardwareTier = 'basic' | 'midrange' | 'premium' | 'flagship';

export interface SmartphoneHardwareModel {
  id: string;
  brand: string;
  modelName: string;
  tier: SmartphoneHardwareTier;
  priceEur: number;
  tradeInValueEur: number;
  storageGb: number;
  cameraSpec: string;
  displaySpec: string;
  chipset: string;
  batteryMah: number;
  colors: readonly string[];
  accentHex: string;
  frameHex: string;
  tagline: string;
  /** Purely cosmetic & phone-internal quality (NEVER gives match/football gameplay buffs). */
  cameraResolutionLabel: string;
}

export interface OwnedSmartphoneRecord {
  modelId: string;
  selectedColor: string;
  acquiredDate: string;
  acquiredVia: 'starter' | 'electronics_store' | 'online_order';
  activeCaseId: string;
}

export type PhoneWallpaperId =
  | 'pitch_emerald'
  | 'midnight_carbon'
  | 'stadium_floodlight'
  | 'sunset_gold'
  | 'nordic_frost'
  | 'crimson_derby';

export interface PhoneWallpaperOption {
  id: PhoneWallpaperId;
  name: string;
  gradientCss: string;
  accentColor: string;
}

export interface PhoneCaseOption {
  id: string;
  name: string;
  priceEur: number;
  bezelClass: string;
  ringColor: string;
  finishLabel: string;
}

export type PhoneRingtoneId =
  | 'stadium_chime'
  | 'clean_pulse'
  | 'champion_brass'
  | 'minimal_tick';

export type PlayerCareerWorldLocationId =
  | 'apartment'
  | 'training_ground'
  | 'stadium'
  | 'mall_electronics'
  | 'downtown_dining'
  | 'club_hq';

export interface CityMapLocationInfo {
  id: PlayerCareerWorldLocationId;
  name: string;
  district: string;
  category: string;
  description: string;
  walkMinutes: number;
  linkedDashboardTab:
    | 'overview'
    | 'calendar'
    | 'life'
    | 'lifestyle'
    | 'club'
    | 'finance';
  suggestedPhotoLabel: string;
}

export type PhoneContactCategory =
  | 'manager'
  | 'agent'
  | 'teammate'
  | 'friend'
  | 'family'
  | 'partner'
  | 'club_staff'
  | 'sponsor'
  | 'footballer';

export interface PhoneContactRecord {
  id: string;
  name: string;
  handle: string;
  category: PhoneContactCategory;
  roleLabel: string;
  clubName?: string;
  personality: string;
  relationshipScore: number; // Mirror / bridge to life state (kept distinct from OVR/Trust)
  linkedLifeType?: 'manager' | 'agent' | 'teammate' | 'friend' | 'family' | 'partner';
  linkedLifeId?: string;
  muted: boolean;
  blocked: boolean;
  verified?: boolean;
  avatarBg: string;
  avatarInitials: string;
  lastStatusText: string;
}

export type VibePostCategory =
  | 'match_celebration'
  | 'goals_hattrick'
  | 'trophy_win'
  | 'training'
  | 'match_prep'
  | 'personal_pic'
  | 'outfit_fashion'
  | 'car_lifestyle'
  | 'holiday'
  | 'team_celebration'
  | 'milestone'
  | 'sponsorship_promo';

export type VibeCommenterPersonality =
  | 'loyal_supporter'
  | 'rival_supporter'
  | 'teammate'
  | 'friend'
  | 'journalist'
  | 'former_footballer'
  | 'neutral_supporter'
  | 'provocative_commenter';

export interface VibeCommentRecord {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorBadge?: string;
  personality: VibeCommenterPersonality;
  text: string;
  likes: number;
  createdAtLabel: string;
  userReply?: string;
  userLiked?: boolean;
}

export interface VibePostMatchContext {
  clubName: string;
  opponentName: string;
  scoreline: string;
  result: 'W' | 'D' | 'L';
  goals: number;
  assists: number;
  rating: number;
  isDerby?: boolean;
  isTrophyFinal?: boolean;
  isInternational?: boolean;
}

export interface VibePostRecord {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorRole: string;
  authorVerified?: boolean;
  isUserPost: boolean;
  category: VibePostCategory;
  caption: string;
  emojis: string[];
  locationTag?: string;
  taggedContactIds: string[];
  photoId?: string;
  photoTitle?: string;
  photoPalette?: string;
  photoEmoji?: string;
  audience: 'public' | 'private';
  createdAtLabel: string;
  absoluteDay: number;
  likes: number;
  userLiked: boolean;
  shares: number;
  comments: VibeCommentRecord[];
  matchContext?: VibePostMatchContext;
  trendingScore: number;
}

export interface VibeSuggestedOpportunity {
  id: string;
  eventKey: string;
  category: VibePostCategory;
  title: string;
  suggestedCaption: string;
  suggestedLocation: string;
  defaultPhotoCategory: PhonePhotoCategory;
  matchContext?: VibePostMatchContext;
  expiresAbsoluteDay: number;
  dismissed: boolean;
}

export type VibeExploreKind =
  | 'trending'
  | 'highlight'
  | 'debate'
  | 'transfer_rumor'
  | 'meme'
  | 'ranking'
  | 'celebrity'
  | 'city_event';

export interface VibeExploreItem {
  id: string;
  kind: VibeExploreKind;
  topicTag: string;
  authorName: string;
  authorHandle: string;
  verified: boolean;
  headline: string;
  body: string;
  likesLabel: string;
  repliesLabel: string;
  batchIndex: number;
}

export interface VibeFollowAccount {
  id: string;
  name: string;
  handle: string;
  role: string;
  clubOrBeat: string;
  verified: boolean;
  followersDisplay: string;
  following: boolean;
  bio: string;
}

export interface VibeSocialState {
  username: string;
  displayName: string;
  bio: string;
  avatarPhotoId: string | null;
  accountPrivacy: 'public' | 'private';
  followersCount: number;
  followingIds: string[];
  posts: VibePostRecord[];
  exploreItems: VibeExploreItem[];
  recommendedAccounts: VibeFollowAccount[];
  suggestedOpportunities: VibeSuggestedOpportunity[];
  doomscrollBatchesLoaded: number;
  browseMinutesToday: number;
  totalPostsPublished: number;
  viralPostsCount: number;
}

export type PhoneMessageThreadKind =
  | 'dm'
  | 'dressing_room'
  | 'friends_group'
  | 'family_group'
  | 'national_team_group';

export interface PhoneSuggestedReply {
  id: string;
  label: string;
  text: string;
  tone: 'warm' | 'confident' | 'focused' | 'humorous' | 'decline';
}

export interface PhoneMessageItem {
  id: string;
  senderId: string;
  senderName: string;
  isFromUser: boolean;
  text: string;
  dateLabel: string;
  timeLabel: string;
  absoluteDay: number;
  read: boolean;
  relatedEventKey?: string;
}

export interface PhoneMessageThread {
  id: string;
  kind: PhoneMessageThreadKind;
  title: string;
  subtitle: string;
  participantIds: string[];
  primaryContactId?: string;
  unreadCount: number;
  muted: boolean;
  blocked: boolean;
  lastActivityLabel: string;
  lastAbsoluteDay: number;
  messages: PhoneMessageItem[];
  suggestedReplies: PhoneSuggestedReply[];
  /** Tracks pending urgency/disappointment if user leaves important message unanswered across days */
  pendingResponseDeadlineDay?: number;
  ignoredPenalized?: boolean;
}

export type PhoneCallMode = 'voice' | 'video';
export type PhoneCallStatus = 'ringing' | 'answered' | 'declined' | 'missed' | 'completed';

export interface PhoneCallRecord {
  id: string;
  contactId: string;
  contactName: string;
  contactRole: string;
  mode: PhoneCallMode;
  direction: 'incoming' | 'outgoing';
  status: PhoneCallStatus;
  dateLabel: string;
  timeLabel: string;
  durationSec: number;
  topicTitle: string;
  dialogueLines: string[];
  userResponseText?: string;
  read: boolean;
}

export type PhoneInvitationKind =
  | 'restaurant'
  | 'shopping'
  | 'recreational_football'
  | 'social_gathering'
  | 'team_celebration'
  | 'family_visit'
  | 'sponsor_event'
  | 'important_meeting';

export type PhoneTimeSlot = 'morning' | 'afternoon' | 'evening';

export interface PhoneInvitationRecord {
  id: string;
  kind: PhoneInvitationKind;
  senderContactId: string;
  senderName: string;
  title: string;
  description: string;
  locationId: PlayerCareerWorldLocationId;
  locationLabel: string;
  weekNumber: number;
  dayIndex: number;
  timeSlot: PhoneTimeSlot;
  dateLabel: string;
  costEur: number;
  fatigueImpact: number;
  relationshipDeltaAccept: number;
  status: 'pending' | 'accepted' | 'declined' | 'rescheduled' | 'expired';
  linkedThreadId?: string;
  conflictWarning?: string | null;
}

export interface PhoneCalendarAppointment {
  id: string;
  invitationId: string;
  kind: PhoneInvitationKind;
  title: string;
  locationLabel: string;
  withName: string;
  weekNumber: number;
  dayIndex: number;
  timeSlot: PhoneTimeSlot;
  dateLabel: string;
}

export type PhonePhotoCategory =
  | 'match_memory'
  | 'training'
  | 'trophy'
  | 'lifestyle'
  | 'city'
  | 'selfie'
  | 'team';

export interface PhonePhotoRecord {
  id: string;
  title: string;
  caption: string;
  category: PhonePhotoCategory;
  locationLabel: string;
  dateLabel: string;
  absoluteDay: number;
  paletteCss: string;
  emblemEmoji: string;
  qualityTag: string;
}

export interface PhoneOrderRecord {
  id: string;
  itemType: 'smartphone' | 'case';
  modelId: string;
  itemName: string;
  colorName: string;
  priceEur: number;
  status: 'pending' | 'out_for_delivery' | 'delivered';
  orderedDateLabel: string;
  orderedAbsoluteDay: number;
  expectedDeliveryAbsoluteDay: number;
  expectedDeliveryLabel: string;
  tradeInOldPhone: boolean;
  tradeInCreditEur: number;
}

export type PhoneNotificationCategory =
  | 'messages'
  | 'calls'
  | 'vibe'
  | 'matches'
  | 'transfers'
  | 'invitations'
  | 'deliveries'
  | 'system';

export interface PhoneNotificationItem {
  id: string;
  dedupeKey: string;
  category: PhoneNotificationCategory;
  title: string;
  body: string;
  timeLabel: string;
  dateLabel: string;
  absoluteDay: number;
  deepLinkApp: PhoneAppId;
  deepLinkTargetId?: string;
  read: boolean;
  dismissed: boolean;
  critical: boolean;
}

export interface PhoneSettingsState {
  wallpaperId: PhoneWallpaperId;
  ringtoneId: PhoneRingtoneId;
  doNotDisturb: boolean;
  soundCuesEnabled: boolean;
  mutedCategories: Record<PhoneNotificationCategory, boolean>;
  showMatchPrepReminder: boolean;
}

export interface PhoneMusicTrack {
  id: string;
  title: string;
  artist: string;
  genre: string;
  durationSec: number;
  assetUrl: string;
  coverGradient: string;
}

export interface PlayerSmartphoneState {
  schemaVersion: number;
  isLocked: boolean;
  activeApp: PhoneAppId | null;
  currentLocation: PlayerCareerWorldLocationId;
  batteryPct: number;
  currentTimeLabel: string;
  ownedPhones: OwnedSmartphoneRecord[];
  activePhoneModelId: string;
  ownedCaseIds: string[];
  contacts: PhoneContactRecord[];
  social: VibeSocialState;
  threads: PhoneMessageThread[];
  calls: PhoneCallRecord[];
  activeIncomingCallId: string | null;
  invitations: PhoneInvitationRecord[];
  appointments: PhoneCalendarAppointment[];
  photos: PhonePhotoRecord[];
  orders: PhoneOrderRecord[];
  notifications: PhoneNotificationItem[];
  settings: PhoneSettingsState;
  musicActiveTrackId: string;
  musicIsPlaying: boolean;
  /** Tracks fired event keys to guarantee zero notification/message duplication */
  triggeredEventKeys: string[];
  lastSyncedAbsoluteDay: number;
}
