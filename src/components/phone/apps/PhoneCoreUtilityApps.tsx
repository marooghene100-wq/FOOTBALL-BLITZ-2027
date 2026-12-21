import React, { useMemo, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  Camera,
  Check,
  CloudRain,
  CloudSnow,
  Compass,
  CreditCard,
  Heart,
  Image as ImageIcon,
  MapPin,
  Music,
  Newspaper,
  Package,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Settings,
  ShoppingBag,
  Shuffle,
  SkipBack,
  SkipForward,
  Smartphone,
  Sun,
  Trash2,
  Truck,
  Upload,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  formatEuroCurrency,
  normalizePlayerEconomyState,
  type PlayerCareerSave,
} from '../../../game/playerCareer';
import { findOfflineClubById } from '../../../data/football/offlineDb';
import {
  CITY_MAP_LOCATIONS,
  PHONE_CASES,
  PHONE_WALLPAPERS,
  SMARTPHONE_HARDWARE_CATALOG,
  getCityLocationInfo,
  getSmartphoneModelById,
} from '../../../game/playerCareerPhoneCatalog';
import {
  deleteGalleryPhotoAction,
  evaluateCameraCategoryEligibility,
  normalizePhoneState,
  purchaseOrEquipPhoneCase,
  purchaseSmartphoneAction,
  respondToPhoneInvitation,
  setPhoneUiNavigation,
  switchOwnedSmartphone,
  takeCameraPhotoAction,
  travelCityMapAction,
  updatePhoneSettingsAction,
  updateVibeProfile,
} from '../../../game/playerCareerPhoneEngine';
import type {
  PhoneAppId,
  PhoneNotificationCategory,
  PhonePhotoCategory,
  PhoneRingtoneId,
  PlayerCareerWorldLocationId,
} from '../../../game/playerCareerPhoneTypes';
import { computeCareerFullDateLabel } from '../../../game/playerCareerTransfers';
import { resolveCareerDayWeather, WEATHER_PRESETS } from '../../../game/weather';
import {
  AUDIO_FILE_INPUT_ACCEPT,
  VIDEO_FILE_INPUT_ACCEPT,
  formatMusicTime,
  isSupportedVideoFile,
  musicPlayer,
  useSharedMusicPlayer,
  type MusicLibrarySection,
} from '../../../game/musicPlayer';
import { MusicTrackArtwork } from '../../MusicPlayerOverlay';

// ============================================================================
// 1. FOOTBALL NEWS APP
// ============================================================================

export const PhoneNewsApp: React.FC<{ save: PlayerCareerSave }> = ({ save }) => {
  const [filter, setFilter] = useState<'all' | 'career' | 'transfers'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const articles = save.worldNews?.articles ?? [];
  const filtered = articles.filter((a) => {
    if (filter === 'career') return Boolean(a.isCareerPlayerRelated);
    if (filter === 'transfers') return a.category === 'Transfers';
    return true;
  });

  return (
    <div className="flex flex-col h-full bg-[#09111f] text-slate-100" data-testid="phone-app-news">
      <div className="px-3 py-2 border-b border-white/10 bg-[#0f1a2e] space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-display text-sm font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5">
            <Newspaper className="h-4 w-4 text-sky-400" /> World Football News
          </span>
          <span className="text-[10px] text-slate-400">{filtered.length} stories</span>
        </div>
        <div className="flex gap-1">
          {(['all', 'career', 'transfers'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                filter === f ? 'bg-sky-500 text-white' : 'bg-white/8 text-slate-300'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {filtered.slice(0, 20).map((art) => {
          const open = expandedId === art.id;
          return (
            <button
              key={art.id}
              type="button"
              onClick={() => setExpandedId(open ? null : art.id)}
              className="w-full text-left rounded-xl border border-white/10 bg-[#10192d] p-2.5 space-y-1"
            >
              <div className="flex items-center justify-between gap-2 text-[9px] font-bold uppercase">
                <span className={art.isCareerPlayerRelated ? 'text-amber-300' : 'text-sky-300'}>
                  {art.category} · {art.competitionName}
                </span>
                <span className="text-slate-500">{art.dateLabel}</span>
              </div>
              <div className="text-xs font-extrabold text-white leading-snug">
                {art.headline}
              </div>
              <p className="text-[11px] text-slate-300 leading-snug">
                {open ? art.body : art.summary}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// 2. CALENDAR & INVITATIONS APP
// ============================================================================

export const PhoneCalendarApp: React.FC<{
  save: PlayerCareerSave;
  onUpdateSave: (next: PlayerCareerSave) => void;
}> = ({ save, onUpdateSave }) => {
  const phone = useMemo(() => normalizePhoneState(save.phone, save), [save]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const currentWeek = save.calendar?.weeks.find(
    (w) => w.weekNumber === save.calendar?.currentWeekNumber
  );
  const pendingInvites = phone.invitations.filter((i) => i.status === 'pending');

  return (
    <div className="flex flex-col h-full bg-[#09111f] text-slate-100" data-testid="phone-app-calendar">
      <div className="px-3 py-2 border-b border-white/10 bg-[#0f1a2e] flex items-center justify-between">
        <span className="font-display text-sm font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5">
          <Calendar className="h-4 w-4 text-emerald-400" /> Schedule
        </span>
        <span className="text-[10px] font-bold text-amber-300">
          Week {save.calendar?.currentWeekNumber ?? 1}
        </span>
      </div>

      {feedback && (
        <div className="mx-2.5 mt-2 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 flex justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)}>✕</button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
        {/* Pending Invitations */}
        {pendingInvites.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
              Pending Invitations ({pendingInvites.length})
            </div>
            {pendingInvites.map((inv) => (
              <div
                key={inv.id}
                data-testid={`cal-invite-${inv.id}`}
                className="rounded-xl border border-amber-400/35 bg-amber-950/30 p-2.5 space-y-1.5"
              >
                <div className="flex justify-between text-[10px] text-amber-200 font-bold">
                  <span>{inv.senderName}</span>
                  <span>
                    {inv.dateLabel} · {inv.timeSlot}
                  </span>
                </div>
                <div className="text-xs font-extrabold text-white">{inv.title}</div>
                <p className="text-[11px] text-slate-300">{inv.description}</p>
                {inv.conflictWarning && (
                  <div className="text-[10px] font-bold text-rose-300">
                    {inv.conflictWarning}
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    data-testid={`cal-accept-${inv.id}`}
                    onClick={() => {
                      const res = respondToPhoneInvitation(save, inv.id, 'accept');
                      onUpdateSave(res.save);
                      setFeedback(res.message);
                    }}
                    className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white"
                  >
                    Accept{inv.costEur > 0 ? ` (€${inv.costEur})` : ''}
                  </button>
                  <button
                    type="button"
                    data-testid={`cal-reschedule-${inv.id}`}
                    onClick={() => {
                      const res = respondToPhoneInvitation(save, inv.id, 'reschedule');
                      onUpdateSave(res.save);
                      setFeedback(res.message);
                    }}
                    className="rounded-lg bg-sky-600/80 px-2.5 py-1 text-[10px] font-bold text-white"
                  >
                    Reschedule
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const res = respondToPhoneInvitation(save, inv.id, 'decline');
                      onUpdateSave(res.save);
                      setFeedback(res.message);
                    }}
                    className="rounded-lg border border-white/15 bg-white/8 px-2.5 py-1 text-[10px] font-bold text-slate-300"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Current Week Days + Accepted Appointments */}
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
            This Week's Schedule
          </div>
          {(currentWeek?.days ?? []).map((day) => {
            const isToday = day.dayIndex === save.calendar?.activeDayIndex;
            const dayAppts = phone.appointments.filter(
              (a) => a.weekNumber === currentWeek?.weekNumber && a.dayIndex === day.dayIndex
            );
            return (
              <div
                key={day.dayIndex}
                className={`rounded-xl border p-2.5 space-y-1 ${
                  isToday
                    ? 'border-sky-400/55 bg-sky-950/35'
                    : 'border-white/10 bg-[#10192d]'
                }`}
              >
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-extrabold text-white">
                    {day.dayName} · {day.dateLabel}
                    {isToday && ' (TODAY)'}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                      day.activityType === 'match'
                        ? 'bg-amber-500/25 text-amber-300'
                        : day.activityType === 'training'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-600/35 text-slate-300'
                    }`}
                  >
                    {day.activityType}
                  </span>
                </div>
                <div className="text-xs font-semibold text-slate-200">{day.title}</div>
                {dayAppts.map((ap) => (
                  <div
                    key={ap.id}
                    className="mt-1 rounded-lg bg-fuchsia-500/15 border border-fuchsia-400/30 px-2 py-1 text-[10px] text-fuchsia-200 font-semibold"
                  >
                    📅 {ap.timeSlot.toUpperCase()}: {ap.title} ({ap.locationLabel})
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 3. CITY MAP APP (OPEN-WORLD DISTRICTS & DESTINATIONS)
// ============================================================================

export const PhoneMapApp: React.FC<{
  save: PlayerCareerSave;
  onUpdateSave: (next: PlayerCareerSave) => void;
  onNavigateHubLocation?: (
    tab: 'overview' | 'calendar' | 'life' | 'lifestyle' | 'club' | 'finance',
    locationId: PlayerCareerWorldLocationId
  ) => void;
}> = ({ save, onUpdateSave, onNavigateHubLocation }) => {
  const phone = useMemo(() => normalizePhoneState(save.phone, save), [save]);
  const activeLoc = getCityLocationInfo(phone.currentLocation);

  return (
    <div className="flex flex-col h-full bg-[#09111f] text-slate-100" data-testid="phone-app-map">
      <div className="px-3 py-2 border-b border-white/10 bg-[#0f1a2e] flex items-center justify-between">
        <span className="font-display text-sm font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5">
          <Compass className="h-4 w-4 text-emerald-400" /> City Map
        </span>
        <span className="text-[10px] font-bold text-emerald-300 truncate max-w-[145px]">
          📍 {activeLoc.name}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        <div className="rounded-xl border border-emerald-400/30 bg-gradient-to-br from-emerald-950/60 to-[#0e1a2f] p-2.5">
          <div className="text-[10px] font-bold uppercase text-emerald-300">Current Location</div>
          <div className="text-sm font-extrabold text-white">{activeLoc.name}</div>
          <div className="text-[11px] text-slate-300">
            {activeLoc.district} · {activeLoc.description}
          </div>
        </div>

        {CITY_MAP_LOCATIONS.map((loc) => {
          const isHere = phone.currentLocation === loc.id;
          return (
            <div
              key={loc.id}
              data-testid={`city-map-loc-${loc.id}`}
              className={`rounded-xl border p-2.5 space-y-1.5 ${
                isHere
                  ? 'border-emerald-400/50 bg-emerald-950/25'
                  : 'border-white/10 bg-[#10192d]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-white">{loc.name}</div>
                  <div className="text-[10px] text-slate-400">
                    {loc.district} · {loc.category}
                  </div>
                </div>
                <span className="text-[10px] text-slate-400">{loc.walkMinutes} min</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-snug">{loc.description}</p>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  data-testid={`city-map-travel-${loc.id}`}
                  onClick={() => {
                    const res = travelCityMapAction(save, loc.id);
                    onUpdateSave(res.save);
                  }}
                  className={`flex-1 rounded-lg py-1.5 text-[10px] font-bold ${
                    isHere
                      ? 'bg-emerald-600/30 text-emerald-200 border border-emerald-400/40'
                      : 'bg-sky-600 text-white'
                  }`}
                >
                  {isHere ? 'You Are Here' : 'Travel Here'}
                </button>
                {onNavigateHubLocation && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = travelCityMapAction(save, loc.id);
                      onUpdateSave(res.save);
                      onNavigateHubLocation(loc.linkedDashboardTab, loc.id);
                    }}
                    className="rounded-lg border border-white/15 bg-white/8 px-2.5 py-1.5 text-[10px] font-bold text-slate-200"
                  >
                    Open Hub
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// 4. CAMERA APP
// ============================================================================

export const PhoneCameraApp: React.FC<{
  save: PlayerCareerSave;
  onUpdateSave: (next: PlayerCareerSave) => void;
  onOpenPhotoInVibe: (photoId: string) => void;
}> = ({ save, onUpdateSave, onOpenPhotoInVibe }) => {
  const phone = useMemo(() => normalizePhoneState(save.phone, save), [save]);
  const loc = getCityLocationInfo(phone.currentLocation);
  const activeModel = getSmartphoneModelById(phone.activePhoneModelId);
  const camElig = useMemo(() => evaluateCameraCategoryEligibility(save), [save]);
  const [category, setCategory] = useState<PhonePhotoCategory>('city');
  const [title, setTitle] = useState(loc.suggestedPhotoLabel);
  const [caption, setCaption] = useState('');
  const [lastCapturedId, setLastCapturedId] = useState<string | null>(null);
  const [camError, setCamError] = useState<string | null>(null);

  const handleCapture = () => {
    setCamError(null);
    const res = takeCameraPhotoAction(save, {
      title: title || loc.suggestedPhotoLabel,
      caption: caption || `Shot on ${activeModel.modelName} at ${loc.name}`,
      category,
      locationLabel: loc.name,
    });
    if (!res.ok || !res.photo) {
      setCamError(res.error ?? 'You must earn this moment before capturing this shot.');
      return;
    }
    onUpdateSave(res.save);
    setLastCapturedId(res.photo.id);
  };

  return (
    <div className="flex flex-col h-full bg-[#070b14] text-slate-100" data-testid="phone-app-camera">
      <div className="px-3 py-2 border-b border-white/10 bg-[#0d1424] flex items-center justify-between">
        <span className="font-display text-sm font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5">
          <Camera className="h-4 w-4 text-sky-400" /> Camera
        </span>
        <span className="text-[10px] font-bold text-amber-300">
          {activeModel.cameraSpec}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* Stylized Viewfinder */}
        <div className="relative rounded-2xl border border-white/20 bg-gradient-to-br from-[#0f294a] via-[#09182e] to-[#050a14] p-4 min-h-[140px] flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] font-bold text-sky-200">
            <span className="rounded bg-black/45 px-2 py-0.5">📍 {loc.name}</span>
            <span className="rounded bg-black/45 px-2 py-0.5">{activeModel.cameraResolutionLabel}</span>
          </div>
          <div className="text-center text-3xl my-2">
            {category === 'trophy'
              ? '🏆'
              : category === 'training'
                ? '💪'
                : category === 'match_memory'
                  ? '⚽'
                  : category === 'selfie'
                    ? '📸'
                    : '🏙️'}
          </div>
          <div className="text-center text-[11px] font-semibold text-slate-200">
            {title || loc.suggestedPhotoLabel}
          </div>
        </div>

        {camError && (
          <div className="rounded-lg border border-rose-400/45 bg-rose-500/15 px-2.5 py-2 text-[11px] font-bold text-rose-200">
            {camError}
          </div>
        )}

        <div className="space-y-2">
          <select
            value={category}
            onChange={(e) => {
              setCamError(null);
              setCategory(e.target.value as PhonePhotoCategory);
            }}
            className="w-full rounded-lg border border-white/15 bg-[#10192d] px-2.5 py-1.5 text-xs text-white"
          >
            <option value="city">City &amp; Landmark</option>
            <option value="training" disabled={!camElig.training.allowed}>
              Training Pitch{camElig.training.allowed ? '' : ' (Locked)'}
            </option>
            <option value="match_memory" disabled={!camElig.match_memory.allowed}>
              Matchday Memory{camElig.match_memory.allowed ? '' : ' (Locked)'}
            </option>
            <option value="trophy" disabled={!camElig.trophy.allowed}>
              Trophy Shot{camElig.trophy.allowed ? '' : ' (Locked)'}
            </option>
            <option value="lifestyle">Lifestyle / Outfit</option>
            <option value="selfie">Player Selfie</option>
          </select>

          <input
            type="text"
            inputMode="text"
            enterKeyHint="done"
            data-testid="camera-photo-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Photo title..."
            className="w-full rounded-lg border border-white/15 bg-[#10192d] px-2.5 py-1.5 text-xs text-white"
          />

          <input
            type="text"
            inputMode="text"
            enterKeyHint="done"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Optional photo note..."
            className="w-full rounded-lg border border-white/15 bg-[#10192d] px-2.5 py-1.5 text-xs text-white"
          />

          <button
            type="button"
            data-testid="camera-shutter-btn"
            onClick={handleCapture}
            className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white flex items-center justify-center gap-1.5"
          >
            <Camera className="h-4 w-4" /> Capture Photo to Gallery
          </button>
        </div>

        {lastCapturedId && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 p-2.5 space-y-2">
            <div className="text-xs font-bold text-emerald-200">Saved to Gallery!</div>
            <button
              type="button"
              data-testid="camera-share-vibe-btn"
              onClick={() => onOpenPhotoInVibe(lastCapturedId)}
              className="w-full rounded-lg bg-fuchsia-600 py-1.5 text-[11px] font-bold text-white"
            >
              Share Directly to VIBE
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 5. GALLERY APP
// ============================================================================

export const PhoneGalleryApp: React.FC<{
  save: PlayerCareerSave;
  onUpdateSave: (next: PlayerCareerSave) => void;
  onPostPhotoToVibe: (photoId: string) => void;
}> = ({ save, onUpdateSave, onPostPhotoToVibe }) => {
  const phone = useMemo(() => normalizePhoneState(save.phone, save), [save]);
  const [selectedId, setSelectedId] = useState<string | null>(phone.photos[0]?.id ?? null);
  const selected = phone.photos.find((p) => p.id === selectedId) ?? phone.photos[0] ?? null;

  return (
    <div className="flex flex-col h-full bg-[#09111f] text-slate-100" data-testid="phone-app-gallery">
      <div className="px-3 py-2 border-b border-white/10 bg-[#0f1a2e] flex items-center justify-between">
        <span className="font-display text-sm font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5">
          <ImageIcon className="h-4 w-4 text-fuchsia-400" /> Gallery
        </span>
        <span className="text-[10px] text-slate-400">{phone.photos.length} photos</span>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
        {selected && (
          <div className="rounded-xl border border-white/15 bg-[#10192d] overflow-hidden">
            <div
              className="p-4 min-h-[110px] flex flex-col justify-between"
              style={{ background: selected.paletteCss }}
            >
              <div className="flex justify-between text-[10px] font-bold text-white/90">
                <span>{selected.locationLabel}</span>
                <span>{selected.qualityTag}</span>
              </div>
              <div className="text-3xl text-center">{selected.emblemEmoji}</div>
              <div className="text-xs font-extrabold text-white">{selected.title}</div>
            </div>
            <div className="p-2.5 space-y-2">
              <div className="text-[11px] text-slate-300">{selected.caption}</div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  data-testid="gallery-post-vibe-btn"
                  onClick={() => onPostPhotoToVibe(selected.id)}
                  className="flex-1 rounded-lg bg-gradient-to-r from-fuchsia-500 to-rose-500 px-2 py-1.5 text-[10px] font-bold text-white"
                >
                  Post on VIBE
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSave(updateVibeProfile(save, { avatarPhotoId: selected.id }))
                  }
                  className="rounded-lg bg-sky-600/80 px-2 py-1.5 text-[10px] font-bold text-white"
                >
                  Set Avatar
                </button>
                {phone.photos.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onUpdateSave(deleteGalleryPhotoAction(save, selected.id))}
                    className="rounded-lg border border-white/15 p-1.5 text-rose-300"
                    title="Delete photo"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1.5">
          {phone.photos.map((ph) => (
            <button
              key={ph.id}
              type="button"
              onClick={() => setSelectedId(ph.id)}
              className={`rounded-lg p-2 text-left border h-16 flex flex-col justify-between ${
                selected?.id === ph.id ? 'border-sky-400 ring-1 ring-sky-400' : 'border-white/15'
              }`}
              style={{ background: ph.paletteCss }}
            >
              <span className="text-sm">{ph.emblemEmoji}</span>
              <span className="text-[9px] font-bold text-white truncate">{ph.title}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 6. FINANCE APP
// ============================================================================

export const PhoneFinanceApp: React.FC<{ save: PlayerCareerSave }> = ({ save }) => {
  const econ = useMemo(
    () =>
      normalizePlayerEconomyState(save.economy, {
        player: save.player,
        club: save.clubId ? findOfflineClubById(save.clubId) ?? null : null,
        contract: save.contract ?? null,
        squadRole: save.expectedSquadRole,
      }),
    [save]
  );

  return (
    <div className="flex flex-col h-full bg-[#09111f] text-slate-100" data-testid="phone-app-finance">
      <div className="px-3 py-2 border-b border-white/10 bg-[#0f1a2e] flex items-center justify-between">
        <span className="font-display text-sm font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5">
          <CreditCard className="h-4 w-4 text-emerald-400" /> Bank &amp; Finance
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
        <div className="rounded-xl border border-emerald-400/35 bg-gradient-to-br from-emerald-950/60 to-[#0d1c34] p-3">
          <div className="text-[10px] font-bold uppercase text-emerald-300">Career Wallet Balance</div>
          <div className="font-clock text-2xl font-black text-white tabular-nums">
            {formatEuroCurrency(econ.walletBalance)}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-slate-300">
            <span>Weekly Wage: {formatEuroCurrency(save.contract?.weeklySalary ?? 0)}/wk</span>
            <span>Career Total: {formatEuroCurrency(econ.careerEarnings)}</span>
          </div>
        </div>

        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Recent Transactions ({econ.financialLedger.length})
        </div>
        <div className="space-y-1.5">
          {econ.financialLedger.slice(0, 18).map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border border-white/10 bg-[#10192d] px-2.5 py-2 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">{entry.title}</div>
                <div className="text-[10px] text-slate-400 truncate">
                  {entry.dateLabel} · {entry.detail}
                </div>
              </div>
              <span
                className={`font-clock text-xs font-extrabold tabular-nums shrink-0 ${
                  entry.amount >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {entry.amount >= 0 ? '+' : ''}
                {formatEuroCurrency(entry.amount)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 7. ONLINE SHOPPING & SMARTPHONE STORE APP
// ============================================================================

export const PhoneShoppingApp: React.FC<{
  save: PlayerCareerSave;
  onUpdateSave: (next: PlayerCareerSave) => void;
  onOpenApp: (app: PhoneAppId) => void;
}> = ({ save, onUpdateSave, onOpenApp }) => {
  const phone = useMemo(() => normalizePhoneState(save.phone, save), [save]);
  const [tab, setTab] = useState<'phones' | 'cases'>('phones');
  const [tradeIn, setTradeIn] = useState(true);
  const [selectedColorMap, setSelectedColorMap] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const wallet = save.economy?.walletBalance ?? 0;
  const activeModel = getSmartphoneModelById(phone.activePhoneModelId);

  return (
    <div className="flex flex-col h-full bg-[#09111f] text-slate-100" data-testid="phone-app-shopping">
      <div className="px-3 py-2 border-b border-white/10 bg-[#0f1a2e] space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-display text-sm font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5">
            <ShoppingBag className="h-4 w-4 text-amber-400" /> Galleria Online
          </span>
          <span className="text-[10px] font-bold text-emerald-300 tabular-nums">
            {formatEuroCurrency(wallet)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setTab('phones')}
              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                tab === 'phones' ? 'bg-amber-500 text-slate-950' : 'bg-white/8 text-slate-300'
              }`}
            >
              Smartphones
            </button>
            <button
              type="button"
              onClick={() => setTab('cases')}
              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                tab === 'cases' ? 'bg-amber-500 text-slate-950' : 'bg-white/8 text-slate-300'
              }`}
            >
              Cases
            </button>
          </div>
          {tab === 'phones' && (
            <label className="flex items-center gap-1 text-[10px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={tradeIn}
                onChange={(e) => setTradeIn(e.target.checked)}
              />
              <span>Trade-in (-€{activeModel.tradeInValueEur})</span>
            </label>
          )}
        </div>
      </div>

      {feedback && (
        <div className="mx-2.5 mt-2 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 flex justify-between gap-2">
          <span>{feedback}</span>
          <button type="button" onClick={() => onOpenApp('orders')} className="underline shrink-0">
            Orders
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {tab === 'phones'
          ? SMARTPHONE_HARDWARE_CATALOG.map((model) => {
              const owned = phone.ownedPhones.some((p) => p.modelId === model.id);
              const isActive = phone.activePhoneModelId === model.id;
              const pending = phone.orders.some(
                (o) => o.modelId === model.id && o.status !== 'delivered'
              );
              const credit = tradeIn && activeModel.id !== model.id ? activeModel.tradeInValueEur : 0;
              const finalPrice = Math.max(0, model.priceEur - credit);
              const selectedColor = selectedColorMap[model.id] ?? model.colors[0];

              return (
                <div
                  key={model.id}
                  data-testid={`shop-phone-${model.id}`}
                  className="rounded-xl border border-white/10 bg-[#10192d] p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[9px] font-bold uppercase tracking-wider text-sky-300">
                        {model.tier} · {model.brand}
                      </span>
                      <div className="text-xs font-extrabold text-white">{model.modelName}</div>
                    </div>
                    <span className="font-clock text-xs font-black text-amber-300">
                      {formatEuroCurrency(finalPrice)}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-300">
                    {model.storageGb}GB · {model.cameraSpec} · {model.displaySpec}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {model.colors.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() =>
                          setSelectedColorMap((m) => ({ ...m, [model.id]: col }))
                        }
                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                          selectedColor === col
                            ? 'bg-sky-500 text-white'
                            : 'bg-white/8 text-slate-400'
                        }`}
                      >
                        {col}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    data-testid={`shop-order-${model.id}`}
                    disabled={isActive || pending}
                    onClick={() => {
                      if (owned) {
                        onUpdateSave(switchOwnedSmartphone(save, model.id));
                        setFeedback(`Switched active handset to ${model.modelName}.`);
                      } else {
                        const res = purchaseSmartphoneAction(save, {
                          modelId: model.id,
                          colorName: selectedColor,
                          channel: 'online_order',
                          tradeInCurrentPhone: tradeIn,
                        });
                        onUpdateSave(res.save);
                        setFeedback(res.message);
                      }
                    }}
                    className={`w-full rounded-lg py-1.5 text-[10px] font-extrabold uppercase tracking-wider ${
                      isActive
                        ? 'bg-emerald-600/30 text-emerald-200 border border-emerald-400/40'
                        : pending
                          ? 'bg-amber-600/30 text-amber-200'
                          : 'bg-sky-600 text-white hover:bg-sky-500'
                    }`}
                  >
                    {isActive
                      ? 'Active Phone'
                      : pending
                        ? 'Out For Delivery'
                        : owned
                          ? 'Equip Owned'
                          : `Order Online (${formatEuroCurrency(finalPrice)})`}
                  </button>
                </div>
              );
            })
          : PHONE_CASES.map((c) => {
              const owned = phone.ownedCaseIds.includes(c.id);
              const activeCaseId =
                phone.ownedPhones.find((p) => p.modelId === phone.activePhoneModelId)
                  ?.activeCaseId ?? 'case_none';
              const isEquipped = activeCaseId === c.id;
              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-white/10 bg-[#10192d] p-2.5 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-extrabold text-white">{c.name}</div>
                    <div className="text-[10px] text-slate-400">{c.finishLabel}</div>
                  </div>
                  <button
                    type="button"
                    disabled={isEquipped}
                    onClick={() => {
                      const res = purchaseOrEquipPhoneCase(save, c.id);
                      onUpdateSave(res.save);
                      setFeedback(res.message);
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-[10px] font-bold ${
                      isEquipped
                        ? 'bg-emerald-600/30 text-emerald-200'
                        : owned
                          ? 'bg-white/10 text-white'
                          : 'bg-amber-500 text-slate-950'
                    }`}
                  >
                    {isEquipped ? 'Equipped' : owned ? 'Equip' : `Buy €${c.priceEur}`}
                  </button>
                </div>
              );
            })}
      </div>
    </div>
  );
};

// ============================================================================
// 8. ORDERS & DELIVERY APP
// ============================================================================

export const PhoneOrdersApp: React.FC<{ save: PlayerCareerSave }> = ({ save }) => {
  const phone = useMemo(() => normalizePhoneState(save.phone, save), [save]);
  return (
    <div className="flex flex-col h-full bg-[#09111f] text-slate-100" data-testid="phone-app-orders">
      <div className="px-3 py-2 border-b border-white/10 bg-[#0f1a2e] flex items-center justify-between">
        <span className="font-display text-sm font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5">
          <Package className="h-4 w-4 text-amber-400" /> Orders &amp; Delivery
        </span>
        <span className="text-[10px] text-slate-400">{phone.orders.length} total</span>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {phone.orders.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#10192d] p-4 text-center text-xs text-slate-400">
            No online orders placed yet. Browse Galleria Online Shopping to order phones or cases.
          </div>
        ) : (
          phone.orders.map((ord) => (
            <div
              key={ord.id}
              data-testid={`order-row-${ord.id}`}
              className="rounded-xl border border-white/10 bg-[#10192d] p-2.5 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-white">{ord.itemName}</div>
                <span
                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                    ord.status === 'delivered'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {ord.status.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="text-[10px] text-slate-300">
                Color: {ord.colorName} · Paid {formatEuroCurrency(ord.priceEur)}
              </div>
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <Truck className="h-3 w-3 text-sky-400" />
                {ord.status === 'delivered'
                  ? `Delivered on ${ord.expectedDeliveryLabel}`
                  : `Est. Delivery: ${ord.expectedDeliveryLabel} (Advance day to receive)`}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 9. WEATHER APP (SYNCED WITH MATCH WEATHER SYSTEM)
// ============================================================================

export const PhoneWeatherApp: React.FC<{ save: PlayerCareerSave }> = ({ save }) => {
  const weekNum = save.calendar?.currentWeekNumber ?? 1;
  const activeDayIdx = save.calendar?.activeDayIndex ?? 0;
  const todayForecast = resolveCareerDayWeather(weekNum, activeDayIdx);
  const todayWeather = todayForecast.condition;
  const preset = WEATHER_PRESETS[todayWeather];

  return (
    <div className="flex flex-col h-full bg-[#09111f] text-slate-100" data-testid="phone-app-weather">
      <div className="px-3 py-2 border-b border-white/10 bg-[#0f1a2e] flex items-center justify-between">
        <span className="font-display text-sm font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5">
          <Sun className="h-4 w-4 text-amber-400" /> Weather
        </span>
        <span className="text-[10px] text-slate-400">
          {computeCareerFullDateLabel(weekNum, activeDayIdx)}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        <div className="rounded-xl border border-sky-400/35 bg-gradient-to-br from-sky-950/70 to-[#0c162b] p-3 text-center space-y-1">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
            {todayForecast.seasonLabel} · {todayForecast.monthName} · {todayForecast.temperatureC}°C
          </div>
          <div className="flex justify-center">
            {todayWeather === 'rainy' ? (
              <CloudRain className="h-9 w-9 text-sky-300" />
            ) : todayWeather === 'snowy' ? (
              <CloudSnow className="h-9 w-9 text-cyan-200" />
            ) : (
              <Sun className="h-9 w-9 text-amber-300" />
            )}
          </div>
          <div className="font-display text-lg font-extrabold uppercase text-white">
            {todayWeather === 'rainy' ? 'Wet Rain' : todayWeather === 'snowy' ? 'Snowy Turf' : 'Clear & Sunny'}
          </div>
          <div className="text-xs text-slate-300">
            Turf Traction: {Math.round(preset.playerAccelScale * 100)}% · Ball Speed:{' '}
            {todayWeather === 'rainy'
              ? 'Fast Wet Skid'
              : todayWeather === 'snowy'
                ? 'Heavy Snow Drag'
                : 'Optimal Dry Turf'}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase text-slate-400">4-Day Outlook</div>
          {[1, 2, 3, 4].map((offset) => {
            const targetWeek = weekNum + Math.floor((activeDayIdx + offset) / 7);
            const targetDayIdx = (activeDayIdx + offset) % 7;
            const dayForecast = resolveCareerDayWeather(targetWeek, targetDayIdx);
            return (
              <div
                key={offset}
                className="rounded-xl border border-white/10 bg-[#10192d] px-3 py-2 flex items-center justify-between text-xs"
              >
                <span className="font-bold text-slate-200">
                  {computeCareerFullDateLabel(targetWeek, targetDayIdx)}
                </span>
                <span
                  className={`uppercase font-extrabold text-[10px] ${
                    dayForecast.condition === 'snowy'
                      ? 'text-cyan-200'
                      : dayForecast.condition === 'rainy'
                        ? 'text-sky-300'
                        : 'text-amber-300'
                  }`}
                >
                  {dayForecast.condition} · {dayForecast.temperatureC}°C
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 10. MUSIC APP (UNIFIED SHARED SOUNDTRACKS + CUSTOM MUSIC IMPORT + FAVOURITES)
// ============================================================================

export const PhoneMusicApp: React.FC<{
  save: PlayerCareerSave;
  onUpdateSave: (next: PlayerCareerSave) => void;
}> = ({ save, onUpdateSave }) => {
  const player = useSharedMusicPlayer();
  const [activeSection, setActiveSection] = useState<MusicLibrarySection>('soundtracks');
  const [pendingVideos, setPendingVideos] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const track = player.currentTrack;
  const isCurrentFav = player.settings.favouriteTrackIds.includes(track.id);
  const duration = Math.max(1, player.durationSec || track.durationSec || 1);
  const currentTime = Math.min(duration, Math.max(0, player.currentTimeSec));

  const sectionTracks = useMemo(() => {
    if (activeSection === 'soundtracks') return player.officialTracks;
    if (activeSection === 'my-music') return player.importedTracks;
    return player.favouriteTracks;
  }, [activeSection, player.officialTracks, player.importedTracks, player.favouriteTracks]);

  const syncPhoneMeta = (trackId: string, playing: boolean) => {
    onUpdateSave(
      setPhoneUiNavigation(save, {
        musicActiveTrackId: trackId,
        musicIsPlaying: playing,
      })
    );
  };

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const videos = files.filter((f) => isSupportedVideoFile(f));
    const audioOnly = files.filter((f) => !isSupportedVideoFile(f));

    if (audioOnly.length > 0) {
      const result = await musicPlayer.importAudioFiles(audioOnly);
      if (result.imported.length > 0) {
        setActiveSection('my-music');
      }
    }
    if (videos.length > 0) {
      setPendingVideos(videos);
    }
  };

  const handleConfirmPendingVideos = async (playImmediately: boolean) => {
    if (pendingVideos.length === 0) return;
    const filesToImport = pendingVideos;
    setPendingVideos([]);
    const result = await musicPlayer.importAudioFiles(filesToImport, {
      autoPlayFirst: playImmediately,
    });
    if (result.imported.length > 0) {
      setActiveSection('my-music');
      if (playImmediately) {
        syncPhoneMeta(result.imported[0].id, true);
      }
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#09111f] text-slate-100" data-testid="phone-app-music">
      {/* Hidden native device audio/media file picker (Android SAF / multi-select offline) */}
      <input
        ref={fileInputRef}
        data-testid="phone-music-file-input"
        type="file"
        accept={AUDIO_FILE_INPUT_ACCEPT}
        multiple
        className="hidden"
        onChange={(e) => {
          void handleImportFiles(e);
        }}
      />
      {/* Hidden native device video picker for playing audio from a video file */}
      <input
        ref={videoInputRef}
        data-testid="phone-music-video-input"
        type="file"
        accept={VIDEO_FILE_INPUT_ACCEPT}
        multiple
        className="hidden"
        onChange={(e) => {
          void handleImportFiles(e);
        }}
      />

      {/* Top Bar + IMPORT MUSIC & VIDEO AUDIO Buttons */}
      <div className="px-2.5 py-2 border-b border-white/10 bg-[#0f1a2e] flex items-center justify-between gap-1.5">
        <span className="font-display text-sm font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5 min-w-0">
          <Music className="h-4 w-4 text-emerald-400 shrink-0" />
          <span className="truncate">Music</span>
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="phone-music-import-video-btn"
            onClick={() => {
              musicPlayer.clearNotices();
              videoInputRef.current?.click();
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-sky-400/60 bg-sky-500/20 px-2 py-1 text-[9px] font-extrabold uppercase tracking-wider text-sky-200 hover:bg-sky-500/30 active:scale-95 transition-transform cursor-pointer"
          >
            <Video className="h-3 w-3 shrink-0" />
            <span>VIDEO AUDIO</span>
          </button>
          <button
            type="button"
            data-testid="phone-music-import-btn"
            onClick={() => {
              musicPlayer.clearNotices();
              fileInputRef.current?.click();
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-2 py-1 text-[9px] font-extrabold uppercase tracking-wider text-emerald-200 hover:bg-emerald-500/30 active:scale-95 transition-transform cursor-pointer"
          >
            <Upload className="h-3 w-3 shrink-0" />
            <span>IMPORT MUSIC</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* Video Uploaded — Choose to Play Audio Now or Add to My Music */}
        {pendingVideos.length > 0 && (
          <div
            data-testid="phone-music-video-choice"
            className="rounded-2xl border border-sky-400/55 bg-sky-950/65 p-3 space-y-2.5 shadow-lg"
          >
            <div className="flex items-start gap-2">
              <Video className="h-4 w-4 text-sky-300 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-extrabold text-white truncate">
                  {pendingVideos.length === 1
                    ? pendingVideos[0].name
                    : `${pendingVideos.length} videos uploaded`}
                </div>
                <div className="text-[11px] text-sky-100/85 leading-snug mt-0.5">
                  Extract &amp; play the audio from this video offline? You can play it right away or save it to My Music.
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                data-testid="phone-music-video-play-now"
                onClick={() => {
                  void handleConfirmPendingVideos(true);
                }}
                className="rounded-lg bg-emerald-400 px-2 py-1.5 text-[10px] font-extrabold uppercase tracking-wide text-[#052010] hover:brightness-110 cursor-pointer"
              >
                Play Audio
              </button>
              <button
                type="button"
                data-testid="phone-music-video-save-only"
                onClick={() => {
                  void handleConfirmPendingVideos(false);
                }}
                className="rounded-lg border border-sky-300/45 bg-sky-500/20 px-2 py-1.5 text-[10px] font-bold text-sky-100 hover:bg-sky-500/30 cursor-pointer"
              >
                Add Only
              </button>
              <button
                type="button"
                onClick={() => setPendingVideos([])}
                className="rounded-lg border border-white/15 bg-white/5 px-2 py-1.5 text-[10px] font-bold text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Now Playing Card */}
        <div
          className="rounded-2xl border border-white/15 p-3.5 space-y-2.5 shadow-lg"
          style={{ background: track.coverGradient }}
        >
          <div className="flex items-center gap-2.5">
            <MusicTrackArtwork track={track} size="md" isPlaying={player.isPlaying} />
            <div className="min-w-0 flex-1 text-left">
              <div
                data-testid="phone-music-now-playing-title"
                className="font-display text-base font-extrabold text-white truncate leading-tight"
              >
                {track.title}
              </div>
              <div className="text-[11px] font-semibold text-white/85 truncate">
                {track.artist}
              </div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-white/70">
                {track.source === 'official'
                  ? 'Football Blitz Soundtrack'
                  : track.mediaKind === 'video'
                    ? 'My Music · Video Audio'
                    : 'My Music'}
              </div>
            </div>
            <button
              type="button"
              data-testid="phone-music-fav-current"
              aria-label={isCurrentFav ? 'Remove from favourites' : 'Add to favourites'}
              onClick={() => musicPlayer.toggleFavourite(track.id)}
              className={`rounded-full p-2 border cursor-pointer shrink-0 ${
                isCurrentFav
                  ? 'border-rose-300/70 bg-rose-500/35 text-rose-100'
                  : 'border-white/20 bg-black/25 text-white/85 hover:bg-black/40'
              }`}
            >
              <Heart className={`h-4 w-4 ${isCurrentFav ? 'fill-rose-300 text-rose-200' : ''}`} />
            </button>
          </div>

          {/* Interactive Progress Bar */}
          <div className="space-y-1">
            <input
              type="range"
              aria-label="Seek track position"
              min={0}
              max={duration}
              step={1}
              value={Math.floor(currentTime)}
              onChange={(e) => musicPlayer.seek(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-white"
            />
            <div className="flex items-center justify-between font-clock text-[10px] font-bold text-white/85 tabular-nums">
              <span>{formatMusicTime(currentTime)}</span>
              <span>{formatMusicTime(duration)}</span>
            </div>
          </div>

          {/* Transport Controls */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              aria-label="Toggle playback rotation mode"
              onClick={() =>
                musicPlayer.setPlaybackMode(
                  player.settings.playbackMode === 'shuffle'
                    ? 'loop-playlist'
                    : player.settings.playbackMode === 'loop-playlist'
                      ? 'loop-track'
                      : 'shuffle'
                )
              }
              title={
                player.settings.playbackMode === 'shuffle'
                  ? 'Random Rotation'
                  : player.settings.playbackMode === 'loop-track'
                    ? 'Repeat Track'
                    : 'Loop Playlist'
              }
              className={`rounded-full p-2 cursor-pointer ${
                player.settings.playbackMode === 'shuffle'
                  ? 'bg-emerald-400/25 text-emerald-200 hover:bg-emerald-400/35'
                  : 'bg-black/30 text-white/90 hover:bg-black/45'
              }`}
            >
              {player.settings.playbackMode === 'shuffle' ? (
                <Shuffle className="h-3.5 w-3.5" />
              ) : player.settings.playbackMode === 'loop-track' ? (
                <Repeat1 className="h-3.5 w-3.5" />
              ) : (
                <Repeat className="h-3.5 w-3.5" />
              )}
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                data-testid="music-prev-btn"
                aria-label="Previous track"
                onClick={() => {
                  void musicPlayer.prevTrack(activeSection, true).then(() => {
                    syncPhoneMeta(musicPlayer.getCurrentTrack().id, true);
                  });
                }}
                className="rounded-full bg-black/30 p-2 text-white hover:bg-black/45 cursor-pointer"
              >
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                type="button"
                data-testid="music-play-toggle"
                aria-label={player.isPlaying ? 'Pause' : 'Play'}
                onClick={() => {
                  void musicPlayer.togglePlay().then(() => {
                    const snap = musicPlayer.getSnapshot();
                    syncPhoneMeta(snap.currentTrack.id, snap.isPlaying);
                  });
                }}
                className="rounded-full bg-white text-slate-950 p-3 shadow-md hover:scale-105 active:scale-95 transition-transform cursor-pointer"
              >
                {player.isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current ml-0.5" />
                )}
              </button>
              <button
                type="button"
                data-testid="music-next-btn"
                aria-label="Next track"
                onClick={() => {
                  void musicPlayer.nextTrack(activeSection, true).then(() => {
                    syncPhoneMeta(musicPlayer.getCurrentTrack().id, true);
                  });
                }}
                className="rounded-full bg-black/30 p-2 text-white hover:bg-black/45 cursor-pointer"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-1 w-16">
              {player.settings.musicVolume <= 0.01 || player.isMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-white/80 shrink-0" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-white shrink-0" />
              )}
              <input
                type="range"
                aria-label="Music volume"
                min={0}
                max={100}
                value={Math.round(player.settings.musicVolume * 100)}
                onChange={(e) => musicPlayer.setMusicVolume(Number(e.target.value) / 100)}
                className="h-1 w-full cursor-pointer accent-white"
              />
            </div>
          </div>
        </div>

        {/* Status / Error Banner */}
        {(player.statusMessage || player.errorMessage) && (
          <div
            data-testid="phone-music-status"
            className={`rounded-xl border px-2.5 py-2 text-[11px] font-semibold flex items-center justify-between gap-2 ${
              player.errorMessage
                ? 'border-rose-400/45 bg-rose-500/15 text-rose-200'
                : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
            }`}
          >
            <span className="leading-snug">{player.errorMessage || player.statusMessage}</span>
            <button
              type="button"
              onClick={() => musicPlayer.clearNotices()}
              className="text-[10px] font-extrabold uppercase text-white/80 hover:text-white cursor-pointer shrink-0"
            >
              OK
            </button>
          </div>
        )}

        {/* Three Organised Library Sections */}
        <div className="grid grid-cols-3 gap-1" role="tablist" aria-label="Music Library Sections">
          {(
            [
              ['soundtracks', 'Soundtracks'],
              ['my-music', `My Music (${player.importedTracks.length})`],
              ['favourites', `Favourites (${player.favouriteTracks.length})`],
            ] as const
          ).map(([sectionId, label]) => (
            <button
              key={sectionId}
              type="button"
              role="tab"
              aria-selected={activeSection === sectionId}
              data-testid={`phone-music-tab-${sectionId}`}
              onClick={() => setActiveSection(sectionId)}
              className={`rounded-lg px-1.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wide transition-colors cursor-pointer ${
                activeSection === sectionId
                  ? 'bg-emerald-400 text-[#052010]'
                  : 'bg-[#10192d] text-slate-300 border border-white/10 hover:bg-[#16233d]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Section Header */}
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            {activeSection === 'soundtracks'
              ? 'Football Blitz Soundtracks'
              : activeSection === 'my-music'
                ? 'My Music (Stored Offline)'
                : 'Favourites'}
          </span>
          <span className="text-[10px] font-semibold text-slate-500">
            {sectionTracks.length} {sectionTracks.length === 1 ? 'track' : 'tracks'}
          </span>
        </div>

        {/* Track List */}
        {sectionTracks.length === 0 ? (
          <div
            data-testid={`phone-music-empty-${activeSection}`}
            className="rounded-xl border border-dashed border-white/15 bg-[#0e172a] p-4 text-center space-y-2"
          >
            <div className="text-xs font-bold text-slate-200">
              {activeSection === 'my-music'
                ? 'No personal songs imported yet'
                : 'No favourite tracks yet'}
            </div>
            <div className="text-[11px] text-slate-400 leading-snug">
              {activeSection === 'my-music'
                ? 'Import audio (MP3, WAV, AAC, M4A) or upload a video (MP4, MOV, WEBM) and choose to play its audio offline.'
                : 'Tap the heart button next to any Football Blitz soundtrack or imported song to save it here.'}
            </div>
            {activeSection === 'my-music' && (
              <div className="flex items-center justify-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#052010] hover:brightness-110 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>IMPORT MUSIC</span>
                </button>
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/20 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-200 hover:bg-sky-500/30 cursor-pointer"
                >
                  <Video className="h-3.5 w-3.5" />
                  <span>FROM VIDEO</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-1.5">
            {sectionTracks.map((item) => {
              const active = item.id === track.id;
              const fav = player.settings.favouriteTrackIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  data-testid={`phone-music-track-${item.id}`}
                  className={`rounded-xl border px-2.5 py-2 flex items-center gap-2 ${
                    active
                      ? 'border-emerald-400/60 bg-emerald-950/35'
                      : 'border-white/10 bg-[#10192d] hover:bg-[#142038]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      void musicPlayer.selectTrack(item.id, true).then(() => {
                        syncPhoneMeta(item.id, true);
                      });
                    }}
                    className="flex flex-1 items-center gap-2.5 min-w-0 text-left cursor-pointer"
                  >
                    <MusicTrackArtwork
                      track={item}
                      size="sm"
                      isPlaying={active && player.isPlaying}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-white truncate">{item.title}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {item.artist} · {item.durationSec > 0 ? formatMusicTime(item.durationSec) : '--:--'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={fav ? `Unfavourite ${item.title}` : `Favourite ${item.title}`}
                    onClick={() => musicPlayer.toggleFavourite(item.id)}
                    className={`p-1.5 rounded-lg cursor-pointer shrink-0 ${
                      fav ? 'text-rose-400' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${fav ? 'fill-rose-400' : ''}`} />
                  </button>

                  {item.source === 'imported' && (
                    <button
                      type="button"
                      data-testid={`phone-music-remove-${item.id}`}
                      aria-label={`Remove ${item.title} from library`}
                      title="Remove from game library (keeps original device file)"
                      onClick={() => {
                        void musicPlayer.removeImportedTrack(item.id);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 11. SETTINGS APP (WALLPAPER, CASES, DND, NOTIFICATIONS, DEVICE INFO)
// ============================================================================

export const PhoneSettingsApp: React.FC<{
  save: PlayerCareerSave;
  onUpdateSave: (next: PlayerCareerSave) => void;
}> = ({ save, onUpdateSave }) => {
  const phone = useMemo(() => normalizePhoneState(save.phone, save), [save]);
  const model = getSmartphoneModelById(phone.activePhoneModelId);

  return (
    <div className="flex flex-col h-full bg-[#09111f] text-slate-100" data-testid="phone-app-settings">
      <div className="px-3 py-2 border-b border-white/10 bg-[#0f1a2e] flex items-center justify-between">
        <span className="font-display text-sm font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5">
          <Settings className="h-4 w-4 text-slate-300" /> Phone Settings
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
        {/* Active Hardware Info */}
        <div className="rounded-xl border border-sky-400/35 bg-[#10192d] p-2.5 space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase text-sky-300">
            <span className="flex items-center gap-1">
              <Smartphone className="h-3.5 w-3.5" /> Active Device
            </span>
            <span>{model.tier}</span>
          </div>
          <div className="text-sm font-extrabold text-white">{model.modelName}</div>
          <div className="text-[10px] text-slate-300">
            {model.storageGb}GB · {model.cameraSpec} · {model.chipset} · {model.batteryMah}mAh
          </div>
          {phone.ownedPhones.length > 1 && (
            <div className="pt-1 flex flex-wrap gap-1">
              {phone.ownedPhones.map((owned) => {
                const m = getSmartphoneModelById(owned.modelId);
                return (
                  <button
                    key={owned.modelId}
                    type="button"
                    onClick={() => onUpdateSave(switchOwnedSmartphone(save, owned.modelId))}
                    className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                      owned.modelId === phone.activePhoneModelId
                        ? 'bg-sky-500 text-white'
                        : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {m.modelName}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Wallpaper Picker */}
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase text-slate-400">Wallpaper</div>
          <div className="grid grid-cols-3 gap-1.5">
            {PHONE_WALLPAPERS.map((wp) => (
              <button
                key={wp.id}
                type="button"
                data-testid={`settings-wp-${wp.id}`}
                onClick={() =>
                  onUpdateSave({
                    ...save,
                    phone: updatePhoneSettingsAction(save, { wallpaperId: wp.id }),
                  })
                }
                className={`rounded-lg p-2 text-left border h-12 flex items-end ${
                  phone.settings.wallpaperId === wp.id
                    ? 'border-sky-400 ring-1 ring-sky-400'
                    : 'border-white/15'
                }`}
                style={{ background: wp.gradientCss }}
              >
                <span className="text-[9px] font-bold text-white leading-tight truncate">
                  {wp.name}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Ringtone & DND */}
        <div className="rounded-xl border border-white/10 bg-[#10192d] p-2.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-white">Do Not Disturb</span>
            <button
              type="button"
              data-testid="settings-dnd-toggle"
              onClick={() =>
                onUpdateSave({
                  ...save,
                  phone: updatePhoneSettingsAction(save, {
                    doNotDisturb: !phone.settings.doNotDisturb,
                  }),
                })
              }
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                phone.settings.doNotDisturb
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-white/10 text-slate-300'
              }`}
            >
              {phone.settings.doNotDisturb ? 'ON' : 'OFF'}
            </button>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-white">Ringtone</span>
            <select
              value={phone.settings.ringtoneId}
              onChange={(e) =>
                onUpdateSave({
                  ...save,
                  phone: updatePhoneSettingsAction(save, {
                    ringtoneId: e.target.value as PhoneRingtoneId,
                  }),
                })
              }
              className="rounded bg-black/35 border border-white/15 px-2 py-0.5 text-[11px] text-white"
            >
              <option value="stadium_chime">Stadium Chime</option>
              <option value="clean_pulse">Clean Pulse</option>
              <option value="champion_brass">Champion Brass</option>
              <option value="minimal_tick">Minimal Tick</option>
            </select>
          </div>
        </div>

        {/* Category Notification Toggles */}
        <div className="rounded-xl border border-white/10 bg-[#10192d] p-2.5 space-y-1.5">
          <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
            <Bell className="h-3 w-3" /> Mute Notification Categories
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              ['messages', 'calls', 'vibe', 'invitations', 'deliveries', 'transfers'] as const
            ).map((cat) => {
              const muted = phone.settings.mutedCategories[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() =>
                    onUpdateSave({
                      ...save,
                      phone: updatePhoneSettingsAction(save, {
                        mutedCategories: {
                          ...phone.settings.mutedCategories,
                          [cat]: !muted,
                        },
                      }),
                    })
                  }
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold uppercase flex items-center justify-between ${
                    muted
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-400/30'
                      : 'bg-white/8 text-slate-200'
                  }`}
                >
                  <span>{cat}</span>
                  <span>{muted ? 'Muted' : 'Active'}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
