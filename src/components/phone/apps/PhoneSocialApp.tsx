import React, { useMemo, useState } from 'react';
import {
  Bell,
  Compass,
  Heart,
  Home,
  Image as ImageIcon,
  Lock,
  MapPin,
  MessageCircle,
  PlusSquare,
  Send,
  Sparkles,
  Tag,
  User,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type { PlayerCareerSave } from '../../../game/playerCareer';
import {
  VIBE_EMOJI_PALETTE,
  VIBE_POST_CATEGORIES,
} from '../../../game/playerCareerPhoneCatalog';
import {
  doomscrollExploreFeed,
  evaluateVibePostEligibility,
  normalizePhoneState,
  publishVibePost,
  replyToVibeComment,
  toggleFollowVibeAccount,
  toggleLikeVibePost,
  updateVibeProfile,
} from '../../../game/playerCareerPhoneEngine';
import type {
  VibeCommenterPersonality,
  VibePostCategory,
  VibeSuggestedOpportunity,
} from '../../../game/playerCareerPhoneTypes';

type VibeTab = 'home' | 'explore' | 'create' | 'activity' | 'profile';

interface PhoneSocialAppProps {
  save: PlayerCareerSave;
  onUpdateSave: (nextSave: PlayerCareerSave) => void;
  initialPhotoId?: string | null;
}

const PERSONALITY_BADGE_MAP: Record<
  VibeCommenterPersonality,
  { label: string; cls: string }
> = {
  loyal_supporter: { label: 'Fan', cls: 'bg-emerald-500/20 text-emerald-300' },
  rival_supporter: { label: 'Rival', cls: 'bg-rose-500/20 text-rose-300' },
  teammate: { label: 'Teammate', cls: 'bg-sky-500/20 text-sky-300' },
  friend: { label: 'Friend', cls: 'bg-teal-500/20 text-teal-300' },
  journalist: { label: 'Press', cls: 'bg-amber-500/20 text-amber-300' },
  former_footballer: { label: 'Ex-Pro', cls: 'bg-purple-500/20 text-purple-300' },
  neutral_supporter: { label: 'Neutral', cls: 'bg-slate-500/20 text-slate-300' },
  provocative_commenter: { label: 'Hot Take', cls: 'bg-orange-500/20 text-orange-300' },
};

export const PhoneSocialApp: React.FC<PhoneSocialAppProps> = ({
  save,
  onUpdateSave,
  initialPhotoId,
}) => {
  const phone = useMemo(() => normalizePhoneState(save.phone, save), [save]);
  const social = phone.social;

  const [tab, setTab] = useState<VibeTab>(initialPhotoId ? 'create' : 'home');
  const [expandedPostIds, setExpandedPostIds] = useState<Record<string, boolean>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [postBanner, setPostBanner] = useState<string | null>(null);
  const [postError, setPostError] = useState<string | null>(null);

  const eligibility = useMemo(() => evaluateVibePostEligibility(save), [save]);
  const defaultAllowedCategory = useMemo<VibePostCategory>(() => {
    const preferred: VibePostCategory[] = [
      'match_celebration',
      'goals_hattrick',
      'trophy_win',
      'match_prep',
      'training',
      'personal_pic',
    ];
    return preferred.find((id) => eligibility[id]?.allowed) ?? 'personal_pic';
  }, [eligibility]);

  // Create Post form state
  const [selectedOpp, setSelectedOpp] = useState<VibeSuggestedOpportunity | null>(null);
  const [category, setCategory] = useState<VibePostCategory>(defaultAllowedCategory);
  const [caption, setCaption] = useState('');
  const [emojis, setEmojis] = useState<string[]>(['⚽']);
  const [locationTag, setLocationTag] = useState(
    () =>
      (VIBE_POST_CATEGORIES.find((c) => c.id === defaultAllowedCategory) ?? VIBE_POST_CATEGORIES[0])
        .defaultLocation
  );
  const [selectedPhotoId, setSelectedPhotoId] = useState<string>(
    initialPhotoId || phone.photos[0]?.id || ''
  );
  const [taggedContactIds, setTaggedContactIds] = useState<string[]>([]);
  const [audience, setAudience] = useState<'public' | 'private'>(
    social.accountPrivacy
  );

  // Profile edit state
  const [editUsername, setEditUsername] = useState(social.username);
  const [editBio, setEditBio] = useState(social.bio);

  const activeOpp = social.suggestedOpportunities.find((o) => !o.dismissed) ?? null;
  const activeCatMeta =
    VIBE_POST_CATEGORIES.find((c) => c.id === category) ?? VIBE_POST_CATEGORIES[0];
  const activeCatEligibility = eligibility[category];
  const activeSuggestedCaption =
    activeCatEligibility?.suggestedCaptions?.[0] ?? activeCatMeta.suggestedCaptions[0];

  const handleOpenSuggested = (opp: VibeSuggestedOpportunity) => {
    setPostError(null);
    setSelectedOpp(opp);
    setCategory(eligibility[opp.category]?.allowed ? opp.category : defaultAllowedCategory);
    setCaption(opp.suggestedCaption);
    setLocationTag(opp.suggestedLocation);
    const matchingPhoto = phone.photos.find((p) => p.category === opp.defaultPhotoCategory);
    if (matchingPhoto) setSelectedPhotoId(matchingPhoto.id);
    setTab('create');
  };

  const handlePublish = () => {
    setPostError(null);
    const effectiveCategory = eligibility[category]?.allowed ? category : defaultAllowedCategory;
    const res = publishVibePost(save, {
      category: effectiveCategory,
      caption: caption.trim() || activeSuggestedCaption,
      emojis,
      locationTag,
      taggedContactIds,
      photoId: selectedPhotoId || undefined,
      audience,
      suggestedOpportunityId: selectedOpp?.id,
      matchContext: selectedOpp?.matchContext,
    });
    if (!res.ok || !res.post) {
      setPostError(res.error ?? 'Cannot publish this post without achieving that moment first.');
      return;
    }
    onUpdateSave(res.save);
    setCaption('');
    setSelectedOpp(null);
    setTaggedContactIds([]);
    setPostBanner(
      `Posted to VIBE! +${res.followerGain.toLocaleString()} followers, ${res.post.comments.length} comments.`
    );
    setTab('home');
  };

  const handleSaveProfile = () => {
    const nextSave = updateVibeProfile(save, {
      username: editUsername,
      bio: editBio,
      accountPrivacy: social.accountPrivacy,
    });
    onUpdateSave(nextSave);
    setPostBanner('VIBE profile updated.');
  };

  const handleDoomscroll = () => {
    const res = doomscrollExploreFeed(save);
    onUpdateSave(res.save);
  };

  const vibeNotifications = phone.notifications.filter((n) => n.category === 'vibe');
  const taggableContacts = phone.contacts.filter(
    (c) => c.category === 'teammate' || c.category === 'friend' || c.category === 'partner'
  );
  const userAvatarPhoto = social.avatarPhotoId
    ? phone.photos.find((p) => p.id === social.avatarPhotoId)
    : phone.photos[0];

  return (
    <div className="flex flex-col h-full bg-[#090d16] text-slate-100" data-testid="phone-app-social">
      {/* VIBE Top Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/10 bg-[#0d1424]">
        <div className="flex items-center gap-1.5">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-tr from-fuchsia-500 via-rose-500 to-amber-400 text-[11px] font-black text-white">
            V
          </span>
          <span className="font-display text-sm font-extrabold tracking-wider text-white">
            VIBE
          </span>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-bold text-slate-300">
          <span className="rounded-full bg-white/10 px-2 py-0.5 tabular-nums">
            {social.followersCount.toLocaleString()} followers
          </span>
        </div>
      </div>

      {postBanner && (
        <div className="mx-2.5 mt-2 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 flex items-center justify-between gap-2">
          <span>{postBanner}</span>
          <button
            type="button"
            onClick={() => setPostBanner(null)}
            className="text-emerald-300 font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-3">
        {tab === 'home' && (
          <>
            {/* Post Opportunity Prompt (Optional — Never Auto-Published) */}
            {activeOpp && (
              <div
                className="rounded-xl border border-fuchsia-400/40 bg-gradient-to-br from-fuchsia-950/60 to-slate-900 p-2.5 space-y-1.5"
                data-testid="vibe-suggested-opportunity"
              >
                <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-fuchsia-300">
                  <span className="flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> Post Opportunity
                  </span>
                  <span>Optional</span>
                </div>
                <div className="text-xs font-bold text-white">{activeOpp.title}</div>
                <p className="text-[11px] text-slate-300 line-clamp-2">
                  "{activeOpp.suggestedCaption}"
                </p>
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    data-testid="vibe-use-suggestion-btn"
                    onClick={() => handleOpenSuggested(activeOpp)}
                    className="rounded-lg bg-gradient-to-r from-fuchsia-500 to-rose-500 px-2.5 py-1 text-[11px] font-bold text-white"
                  >
                    Review &amp; Post
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextPhone = {
                        ...phone,
                        social: {
                          ...social,
                          suggestedOpportunities: social.suggestedOpportunities.map((o) =>
                            o.id === activeOpp.id ? { ...o, dismissed: true } : o
                          ),
                        },
                      };
                      onUpdateSave({ ...save, phone: nextPhone });
                    }}
                    className="rounded-lg border border-white/15 px-2 py-1 text-[11px] text-slate-300"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* Feed Posts */}
            {social.posts.map((post) => {
              const showComments = Boolean(expandedPostIds[post.id]);
              return (
                <article
                  key={post.id}
                  data-testid={`vibe-post-${post.id}`}
                  className="rounded-xl border border-white/10 bg-[#101829] overflow-hidden"
                >
                  <div className="px-2.5 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-xs font-extrabold text-white truncate">
                        <span>{post.authorName}</span>
                        {post.authorVerified && (
                          <span className="text-sky-400 text-[10px]">✓</span>
                        )}
                        {post.audience === 'private' && (
                          <Lock className="h-3 w-3 text-amber-300" />
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {post.authorHandle} · {post.createdAtLabel}
                        {post.locationTag ? ` · ${post.locationTag}` : ''}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-white/8 px-1.5 py-0.5 text-[9px] font-bold uppercase text-sky-300">
                      {VIBE_POST_CATEGORIES.find((c) => c.id === post.category)?.label ?? post.category}
                    </span>
                  </div>

                  {/* Visual Photo Frame */}
                  {post.photoPalette && (
                    <div
                      className="mx-2.5 rounded-lg p-3 flex flex-col justify-between min-h-[78px] border border-white/10"
                      style={{ background: post.photoPalette }}
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-white/90">
                        <span>{post.photoEmoji ?? '📸'}</span>
                        {post.locationTag && (
                          <span className="text-[10px] bg-black/35 px-1.5 py-0.5 rounded">
                            {post.locationTag}
                          </span>
                        )}
                      </div>
                      {post.photoTitle && (
                        <div className="text-xs font-extrabold text-white drop-shadow">
                          {post.photoTitle}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Grounded Match Pill (only if real matchContext exists) */}
                  {post.matchContext && (
                    <div className="mx-2.5 mt-2 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2 py-1 text-[10px] font-bold text-emerald-200 flex items-center justify-between">
                      <span>
                        {post.matchContext.clubName} {post.matchContext.scoreline}{' '}
                        {post.matchContext.opponentName}
                      </span>
                      <span>
                        {post.matchContext.goals}G · {post.matchContext.assists}A ·{' '}
                        {post.matchContext.rating.toFixed(1)}
                      </span>
                    </div>
                  )}

                  <div className="px-2.5 py-2 text-xs text-slate-200 leading-relaxed">
                    {post.caption}{' '}
                    {post.emojis.length > 0 && <span>{post.emojis.join(' ')}</span>}
                  </div>

                  <div className="px-2.5 pb-2 flex items-center justify-between border-t border-white/8 pt-1.5 text-[11px]">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        data-testid={`vibe-like-${post.id}`}
                        onClick={() => onUpdateSave(toggleLikeVibePost(save, post.id))}
                        className={`flex items-center gap-1 font-bold ${
                          post.userLiked ? 'text-rose-400' : 'text-slate-300'
                        }`}
                      >
                        <Heart
                          className={`h-3.5 w-3.5 ${post.userLiked ? 'fill-rose-400' : ''}`}
                        />
                        <span className="tabular-nums">{post.likes.toLocaleString()}</span>
                      </button>
                      <button
                        type="button"
                        data-testid={`vibe-comments-toggle-${post.id}`}
                        onClick={() =>
                          setExpandedPostIds((prev) => ({
                            ...prev,
                            [post.id]: !prev[post.id],
                          }))
                        }
                        className="flex items-center gap-1 font-bold text-slate-300"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>{post.comments.length}</span>
                      </button>
                    </div>
                    <span className="text-[10px] text-slate-400">
                      {post.shares} shares
                    </span>
                  </div>

                  {/* Comments Drawer */}
                  {showComments && (
                    <div className="border-t border-white/10 bg-black/25 px-2.5 py-2 space-y-2">
                      {post.comments.map((c) => {
                        const badge = PERSONALITY_BADGE_MAP[c.personality];
                        return (
                          <div key={c.id} className="space-y-1">
                            <div className="flex items-center justify-between gap-1 text-[10px]">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-bold text-white truncate">
                                  {c.authorName}
                                </span>
                                <span className={`rounded px-1 py-0.2 text-[9px] font-bold ${badge.cls}`}>
                                  {badge.label}
                                </span>
                              </div>
                              <span className="text-slate-500 shrink-0">{c.likes}♥</span>
                            </div>
                            <p className="text-[11px] text-slate-300 leading-snug">{c.text}</p>
                            {c.userReply ? (
                              <div className="ml-2 rounded bg-sky-500/15 border border-sky-400/25 px-2 py-1 text-[10px] text-sky-200">
                                <strong>You:</strong> {c.userReply}
                              </div>
                            ) : (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={replyDrafts[c.id] ?? ''}
                                  onChange={(e) =>
                                    setReplyDrafts((p) => ({ ...p, [c.id]: e.target.value }))
                                  }
                                  placeholder="Reply..."
                                  className="flex-1 rounded bg-white/8 px-2 py-1 text-[10px] text-white placeholder:text-slate-500 border border-white/10"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const txt = replyDrafts[c.id] ?? '';
                                    if (!txt.trim()) return;
                                    onUpdateSave(replyToVibeComment(save, post.id, c.id, txt));
                                    setReplyDrafts((p) => ({ ...p, [c.id]: '' }));
                                  }}
                                  className="rounded bg-sky-500 px-2 py-1 text-[10px] font-bold text-white"
                                >
                                  Send
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </>
        )}

        {tab === 'explore' && (
          <div className="space-y-3" data-testid="vibe-explore-tab">
            {/* Recommended Accounts to Follow */}
            <div className="rounded-xl border border-white/10 bg-[#101829] p-2.5 space-y-2">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                Suggested Accounts
              </div>
              <div className="space-y-1.5">
                {social.recommendedAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-black/25 px-2 py-1.5"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {acc.name}{' '}
                        {acc.verified && <span className="text-sky-400">✓</span>}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {acc.handle} · {acc.followersDisplay}
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid={`vibe-follow-${acc.id}`}
                      onClick={() => onUpdateSave(toggleFollowVibeAccount(save, acc.id))}
                      className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold flex items-center gap-1 ${
                        acc.following
                          ? 'border border-white/20 bg-white/10 text-slate-200'
                          : 'bg-sky-500 text-white'
                      }`}
                    >
                      {acc.following ? (
                        <>
                          <UserCheck className="h-3 w-3" /> Following
                        </>
                      ) : (
                        <>
                          <UserPlus className="h-3 w-3" /> Follow
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Explore & Doomscroll Feed Cards */}
            <div className="flex items-center justify-between text-[10px] text-slate-400 px-0.5">
              <span className="font-bold uppercase tracking-wider text-amber-300">
                Trending &amp; World Debates
              </span>
              <span>Browsed today: {social.browseMinutesToday}m</span>
            </div>

            <div className="space-y-2">
              {social.exploreItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-white/10 bg-[#101829] p-2.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="font-bold text-fuchsia-300">{item.topicTag}</span>
                    <span className="text-slate-400">{item.authorHandle}</span>
                  </div>
                  <div className="text-xs font-extrabold text-white">{item.headline}</div>
                  <p className="text-[11px] text-slate-300 leading-snug">{item.body}</p>
                  <div className="flex items-center gap-3 pt-1 text-[10px] text-slate-400">
                    <span>♥ {item.likesLabel}</span>
                    <span>💬 {item.repliesLabel}</span>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              data-testid="vibe-doomscroll-btn"
              onClick={handleDoomscroll}
              className="w-full rounded-xl border border-sky-400/35 bg-sky-500/15 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
            >
              Keep Browsing (+12 min feed refresh)
            </button>
          </div>
        )}

        {tab === 'create' && (
          <div className="space-y-2.5" data-testid="vibe-create-tab">
            <div className="text-xs font-extrabold text-white uppercase tracking-wider">
              Create VIBE Post
            </div>

            {/* Event-Grounded Post Categories */}
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Category (Earned Moments Only)
              </label>
              <select
                data-testid="vibe-post-category-select"
                value={eligibility[category]?.allowed ? category : defaultAllowedCategory}
                onChange={(e) => {
                  const nextCat = e.target.value as VibePostCategory;
                  setPostError(null);
                  setCategory(nextCat);
                  const meta = VIBE_POST_CATEGORIES.find((c) => c.id === nextCat);
                  if (meta) setLocationTag(meta.defaultLocation);
                }}
                className="w-full rounded-lg border border-white/15 bg-[#101829] px-2.5 py-2 text-xs text-white"
              >
                {VIBE_POST_CATEGORIES.map((c) => {
                  const elig = eligibility[c.id];
                  return (
                    <option key={c.id} value={c.id} disabled={!elig.allowed}>
                      {c.emoji} {c.label}
                      {elig.allowed
                        ? elig.badgeHint
                          ? ` (${elig.badgeHint})`
                          : ''
                        : ' — Locked (Not Yet Earned)'}
                    </option>
                  );
                })}
              </select>
              {(!eligibility.goals_hattrick.allowed || !eligibility.trophy_win.allowed) && (
                <p
                  data-testid="vibe-category-eligibility-note"
                  className="mt-1 text-[10px] text-amber-300/90 leading-snug"
                >
                  Goal, match win &amp; trophy posts unlock only after you genuinely earn them on the pitch.
                </p>
              )}
            </div>

            {/* Gallery Photo Picker */}
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                <ImageIcon className="inline h-3 w-3 mr-1" />
                Attach Gallery Photo
              </label>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {phone.photos.slice(0, 8).map((ph) => (
                  <button
                    key={ph.id}
                    type="button"
                    onClick={() => setSelectedPhotoId(ph.id)}
                    className={`shrink-0 rounded-lg p-2 text-left w-24 border ${
                      selectedPhotoId === ph.id
                        ? 'border-fuchsia-400 ring-1 ring-fuchsia-400'
                        : 'border-white/15'
                    }`}
                    style={{ background: ph.paletteCss }}
                  >
                    <div className="text-sm">{ph.emblemEmoji}</div>
                    <div className="text-[10px] font-bold text-white truncate mt-0.5">
                      {ph.title}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Suggested Captions + Custom Input */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold uppercase text-slate-400">
                  Caption
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setPostError(null);
                    setCaption(activeSuggestedCaption);
                  }}
                  className="text-[10px] font-bold text-sky-300"
                >
                  Use Suggested
                </button>
              </div>
              <textarea
                data-testid="vibe-post-caption-input"
                rows={3}
                inputMode="text"
                enterKeyHint="done"
                value={caption}
                onChange={(e) => {
                  setPostError(null);
                  setCaption(e.target.value);
                }}
                placeholder="Write your update or tap Use Suggested..."
                className="w-full rounded-lg border border-white/15 bg-[#101829] p-2 text-xs text-white placeholder:text-slate-500"
              />
              <div className="flex flex-wrap gap-1 mt-1">
                {VIBE_EMOJI_PALETTE.map((em) => {
                  const active = emojis.includes(em);
                  return (
                    <button
                      key={em}
                      type="button"
                      onClick={() =>
                        setEmojis((prev) =>
                          active ? prev.filter((x) => x !== em) : [...prev, em].slice(0, 4)
                        )
                      }
                      className={`rounded px-1.5 py-0.5 text-xs ${
                        active ? 'bg-fuchsia-500/35 border border-fuchsia-400' : 'bg-white/8'
                      }`}
                    >
                      {em}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Location & Audience */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  <MapPin className="inline h-3 w-3 mr-0.5" /> Location
                </label>
                <input
                  type="text"
                  inputMode="text"
                  enterKeyHint="done"
                  value={locationTag}
                  onChange={(e) => setLocationTag(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#101829] px-2 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  Audience
                </label>
                <select
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as 'public' | 'private')}
                  className="w-full rounded-lg border border-white/15 bg-[#101829] px-2 py-1.5 text-xs text-white"
                >
                  <option value="public">Public (Max Reach)</option>
                  <option value="private">Private (Friends/Squad)</option>
                </select>
              </div>
            </div>

            {/* Tag Teammates / Friends */}
            {taggableContacts.length > 0 && (
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  <Tag className="inline h-3 w-3 mr-1" /> Tag Contacts
                </label>
                <div className="flex flex-wrap gap-1">
                  {taggableContacts.slice(0, 5).map((c) => {
                    const tagged = taggedContactIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setTaggedContactIds((prev) =>
                            tagged ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                          )
                        }
                        className={`rounded-md px-2 py-1 text-[10px] font-bold ${
                          tagged
                            ? 'bg-sky-500 text-white'
                            : 'bg-white/8 text-slate-300 border border-white/10'
                        }`}
                      >
                        {c.name.split(' ')[0]}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {postError && (
              <div
                role="alert"
                data-testid="vibe-post-error"
                className="rounded-lg border border-rose-400/60 bg-rose-950/65 px-2.5 py-2 text-[11px] font-bold text-rose-200"
              >
                {postError}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                data-testid="vibe-publish-btn"
                onClick={handlePublish}
                className="flex-1 rounded-xl bg-gradient-to-r from-fuchsia-500 to-rose-500 py-2 text-xs font-extrabold uppercase tracking-wider text-white flex items-center justify-center gap-1.5"
              >
                <Send className="h-3.5 w-3.5" /> Publish Post
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedOpp(null);
                  setTab('home');
                }}
                className="rounded-xl border border-white/15 bg-white/8 px-3 py-2 text-xs font-bold text-slate-300"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {tab === 'activity' && (
          <div className="space-y-2" data-testid="vibe-activity-tab">
            <div className="text-xs font-extrabold text-white uppercase tracking-wider">
              VIBE Activity
            </div>
            {vibeNotifications.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#101829] p-4 text-center text-xs text-slate-400">
                Publish posts and interact with fans to see follower &amp; comment activity here.
              </div>
            ) : (
              vibeNotifications.map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-white/10 bg-[#101829] p-2.5 space-y-0.5"
                >
                  <div className="text-xs font-bold text-white">{n.title}</div>
                  <div className="text-[11px] text-slate-300">{n.body}</div>
                  <div className="text-[10px] text-slate-500">{n.dateLabel}</div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'profile' && (
          <div className="space-y-3" data-testid="vibe-profile-tab">
            <div className="rounded-xl border border-white/10 bg-[#101829] p-3 space-y-2.5">
              <div className="flex items-center gap-3">
                <div
                  className="h-12 w-12 rounded-full flex items-center justify-center text-xl border-2 border-fuchsia-400 shrink-0"
                  style={{
                    background:
                      userAvatarPhoto?.paletteCss ??
                      'linear-gradient(135deg, #2563eb 0%, #0f172a 100%)',
                  }}
                >
                  {userAvatarPhoto?.emblemEmoji ?? '⚽'}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-white truncate">
                    {social.displayName}
                  </div>
                  <div className="text-[11px] text-sky-300 font-bold">{social.username}</div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-lg bg-black/30 p-2 text-center">
                <div>
                  <div className="text-xs font-black text-white tabular-nums">
                    {social.followersCount.toLocaleString()}
                  </div>
                  <div className="text-[9px] uppercase text-slate-400">Followers</div>
                </div>
                <div>
                  <div className="text-xs font-black text-white tabular-nums">
                    {social.followingIds.length}
                  </div>
                  <div className="text-[9px] uppercase text-slate-400">Following</div>
                </div>
                <div>
                  <div className="text-xs font-black text-white tabular-nums">
                    {social.totalPostsPublished}
                  </div>
                  <div className="text-[9px] uppercase text-slate-400">Posts</div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold uppercase text-slate-400">
                  Username
                </label>
                <input
                  type="text"
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-black/30 px-2 py-1.5 text-xs text-white"
                />
                <label className="block text-[10px] font-bold uppercase text-slate-400">
                  Bio
                </label>
                <textarea
                  rows={2}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-black/30 px-2 py-1.5 text-xs text-white"
                />
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    data-testid="vibe-privacy-toggle-btn"
                    onClick={() =>
                      onUpdateSave(
                        updateVibeProfile(save, {
                          accountPrivacy:
                            social.accountPrivacy === 'public' ? 'private' : 'public',
                        })
                      )
                    }
                    className="rounded-lg border border-white/15 bg-white/8 px-2.5 py-1.5 text-[10px] font-bold text-slate-200 flex items-center gap-1"
                  >
                    {social.accountPrivacy === 'public' ? (
                      <>
                        <Users className="h-3 w-3 text-emerald-400" /> Public Account
                      </>
                    ) : (
                      <>
                        <Lock className="h-3 w-3 text-amber-300" /> Private Account
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveProfile}
                    className="rounded-lg bg-sky-500 px-3 py-1.5 text-[11px] font-bold text-white"
                  >
                    Save Profile
                  </button>
                </div>
              </div>
            </div>

            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Your Published Posts ({social.posts.filter((p) => p.isUserPost).length})
            </div>
            {social.posts
              .filter((p) => p.isUserPost)
              .map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-white/10 bg-[#101829] p-2.5 text-xs text-slate-200 space-y-1"
                >
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>{p.createdAtLabel}</span>
                    <span>
                      ♥ {p.likes} · 💬 {p.comments.length}
                    </span>
                  </div>
                  <p>{p.caption}</p>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* VIBE Bottom Nav */}
      <nav className="grid grid-cols-5 border-t border-white/10 bg-[#0d1424] py-1.5">
        {(
          [
            { id: 'home', label: 'Feed', icon: Home },
            { id: 'explore', label: 'Explore', icon: Compass },
            { id: 'create', label: 'Post', icon: PlusSquare },
            { id: 'activity', label: 'Activity', icon: Bell },
            { id: 'profile', label: 'Profile', icon: User },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`vibe-nav-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center gap-0.5 text-[9px] font-bold ${
                active ? 'text-fuchsia-400' : 'text-slate-400'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
