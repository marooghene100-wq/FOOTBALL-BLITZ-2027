import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Battery,
  Bell,
  BellOff,
  Calendar,
  Camera,
  ChevronDown,
  Compass,
  CreditCard,
  Home,
  Image as ImageIcon,
  Keyboard,
  Lock,
  MessageSquare,
  Music,
  Newspaper,
  Package,
  Phone,
  PhoneIncoming,
  Settings,
  ShoppingBag,
  Signal,
  Sparkles,
  Sun,
  Unlock,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import type { PlayerCareerSave } from '../../game/playerCareer';
import {
  PHONE_CASES,
  PHONE_WALLPAPERS,
  getCityLocationInfo,
  getSmartphoneModelById,
} from '../../game/playerCareerPhoneCatalog';
import {
  getUnreadPhoneBadgeCount,
  handlePhoneNotificationAction,
  normalizePhoneState,
  respondToIncomingCall,
  setPhoneUiNavigation,
} from '../../game/playerCareerPhoneEngine';
import type {
  PhoneAppId,
  PlayerCareerWorldLocationId,
} from '../../game/playerCareerPhoneTypes';
import { computeCareerFullDateLabel } from '../../game/playerCareerTransfers';
import {
  formatWorldClockTime,
  getLifeSimFromSave,
  getNeedStatusLevel,
  PLAYER_NEEDS_META,
} from '../../game/openWorld/lifeSimEngine';
import { PhoneSocialApp } from './apps/PhoneSocialApp';
import {
  PhoneCallsApp,
  PhoneContactsApp,
  PhoneMessagesApp,
} from './apps/PhoneMessagingAndCallsApps';
import {
  PhoneCalendarApp,
  PhoneCameraApp,
  PhoneFinanceApp,
  PhoneGalleryApp,
  PhoneMapApp,
  PhoneMusicApp,
  PhoneNewsApp,
  PhoneOrdersApp,
  PhoneSettingsApp,
  PhoneShoppingApp,
  PhoneWeatherApp,
} from './apps/PhoneCoreUtilityApps';
import {
  SmartphoneKeyboard,
  backspaceEditable,
  insertTextIntoEditable,
  isPhoneEditableElement,
  triggerEnterOnEditable,
} from './SmartphoneKeyboard';

interface SmartphoneShellProps {
  save: PlayerCareerSave;
  onUpdateSave: (nextSave: PlayerCareerSave) => void;
  onClosePhone: () => void;
  onNavigateHubLocation?: (
    tab: 'overview' | 'calendar' | 'life' | 'lifestyle' | 'club' | 'finance',
    locationId: PlayerCareerWorldLocationId
  ) => void;
}

const APP_DEFINITIONS: ReadonlyArray<{
  id: PhoneAppId;
  label: string;
  gradient: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'social', label: 'VIBE', gradient: 'from-fuchsia-500 to-rose-500', icon: Sparkles },
  { id: 'messages', label: 'Messages', gradient: 'from-emerald-500 to-teal-600', icon: MessageSquare },
  { id: 'calls', label: 'Calls', gradient: 'from-green-500 to-emerald-700', icon: Phone },
  { id: 'contacts', label: 'Contacts', gradient: 'from-sky-500 to-indigo-600', icon: Users },
  { id: 'news', label: 'News', gradient: 'from-blue-600 to-cyan-600', icon: Newspaper },
  { id: 'calendar', label: 'Calendar', gradient: 'from-rose-500 to-orange-500', icon: Calendar },
  { id: 'map', label: 'City Map', gradient: 'from-teal-500 to-emerald-600', icon: Compass },
  { id: 'camera', label: 'Camera', gradient: 'from-slate-600 to-slate-800', icon: Camera },
  { id: 'gallery', label: 'Gallery', gradient: 'from-violet-500 to-purple-700', icon: ImageIcon },
  { id: 'finance', label: 'Finance', gradient: 'from-emerald-600 to-green-800', icon: CreditCard },
  { id: 'shopping', label: 'Shop', gradient: 'from-amber-500 to-orange-600', icon: ShoppingBag },
  { id: 'orders', label: 'Orders', gradient: 'from-orange-500 to-red-600', icon: Package },
  { id: 'weather', label: 'Weather', gradient: 'from-sky-400 to-blue-600', icon: Sun },
  { id: 'music', label: 'Music', gradient: 'from-indigo-500 to-violet-700', icon: Music },
  { id: 'settings', label: 'Settings', gradient: 'from-slate-500 to-slate-700', icon: Settings },
];

export const SmartphoneShell: React.FC<SmartphoneShellProps> = ({
  save,
  onUpdateSave,
  onClosePhone,
  onNavigateHubLocation,
}) => {
  const phone = useMemo(() => normalizePhoneState(save.phone, save), [save]);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [deepLinkThreadId, setDeepLinkThreadId] = useState<string | null>(null);
  const [deepLinkVibePhotoId, setDeepLinkVibePhotoId] = useState<string | null>(null);
  const [virtualKbOpen, setVirtualKbOpen] = useState(false);
  const [osKeyboardOpen, setOsKeyboardOpen] = useState(false);
  const activeEditableRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const baseViewportHeightRef = useRef<number>(
    typeof window !== 'undefined' ? window.innerHeight : 800
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const checkViewport = () => {
      const baseH = Math.max(baseViewportHeightRef.current, window.innerHeight);
      baseViewportHeightRef.current = baseH;
      setOsKeyboardOpen(vv.height < baseH - 135);
    };
    vv.addEventListener('resize', checkViewport);
    return () => vv.removeEventListener('resize', checkViewport);
  }, []);

  const model = getSmartphoneModelById(phone.activePhoneModelId);
  const activeOwned = phone.ownedPhones.find((p) => p.modelId === model.id);
  const activeCase = PHONE_CASES.find((c) => c.id === activeOwned?.activeCaseId) ?? PHONE_CASES[0];
  const wallpaper =
    PHONE_WALLPAPERS.find((w) => w.id === phone.settings.wallpaperId) ?? PHONE_WALLPAPERS[0];

  const weekNum = save.calendar?.currentWeekNumber ?? 1;
  const dayIdx = save.calendar?.activeDayIndex ?? 0;
  const currentDateLabel = computeCareerFullDateLabel(weekNum, dayIdx);
  const currentLoc = getCityLocationInfo(phone.currentLocation);
  const lifeSim = useMemo(() => getLifeSimFromSave(save), [save]);
  const liveClockLabel = save.openWorld?.lifeSim
    ? formatWorldClockTime(lifeSim.clock.minuteOfDay)
    : phone.currentTimeLabel;

  const unreadMessagesCount = phone.threads.reduce(
    (sum, t) => sum + (t.muted ? 0 : t.unreadCount),
    0
  );
  const pendingInvitesCount = phone.invitations.filter((i) => i.status === 'pending').length;
  const pendingOrdersCount = phone.orders.filter((o) => o.status !== 'delivered').length;
  const missedCallsCount = phone.calls.filter((c) => c.status === 'missed' && !c.read).length;
  const visibleNotifs = phone.notifications.filter((n) => !n.dismissed);
  const unreadNotifCount = visibleNotifs.filter((n) => !n.read).length;
  const totalBadge = getUnreadPhoneBadgeCount(phone);

  const ringingCall = phone.activeIncomingCallId
    ? phone.calls.find((c) => c.id === phone.activeIncomingCallId && c.status === 'ringing')
    : undefined;

  const openApp = (app: PhoneAppId | null, targetId?: string) => {
    setNotifDrawerOpen(false);
    setVirtualKbOpen(false);
    activeEditableRef.current = null;
    if (app === 'messages') {
      setDeepLinkThreadId(targetId ?? null);
    } else if (app === 'social') {
      setDeepLinkVibePhotoId(targetId && targetId.startsWith('ph-') ? targetId : null);
    }
    onUpdateSave(setPhoneUiNavigation(save, { activeApp: app, isLocked: false }));
  };

  const getBadgeForApp = (appId: PhoneAppId): number => {
    if (appId === 'messages') return unreadMessagesCount;
    if (appId === 'calendar') return pendingInvitesCount;
    if (appId === 'orders') return pendingOrdersCount;
    if (appId === 'calls') return missedCallsCount + (ringingCall ? 1 : 0);
    if (appId === 'social')
      return phone.social.suggestedOpportunities.filter((o) => !o.dismissed).length;
    return 0;
  };

  const handleChassisFocusCapture = (e: React.FocusEvent<HTMLDivElement>) => {
    if (isPhoneEditableElement(e.target)) {
      activeEditableRef.current = e.target;
      if (!osKeyboardOpen) {
        setVirtualKbOpen(true);
      }
      requestAnimationFrame(() => {
        e.target.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
      });
    }
  };

  const resolveTargetEditable = (): HTMLInputElement | HTMLTextAreaElement | null => {
    if (activeEditableRef.current && document.contains(activeEditableRef.current)) {
      return activeEditableRef.current;
    }
    if (isPhoneEditableElement(document.activeElement)) {
      activeEditableRef.current = document.activeElement;
      return document.activeElement;
    }
    return null;
  };

  return (
    <div
      data-testid="smartphone-device-chassis"
      onFocusCapture={handleChassisFocusCapture}
      className={`relative w-full max-w-[380px] h-[min(90dvh,700px)] flex flex-col rounded-[36px] border-[5px] ${activeCase.bezelClass} bg-[#050811] shadow-[0_28px_80px_rgba(0,0,0,0.85)] overflow-hidden`}
      style={{
        boxShadow: `0 24px 70px rgba(0,0,0,0.85), inset 0 0 0 2px ${model.frameHex}`,
      }}
    >
      {/* Top Speaker Notch + Status Bar */}
      <div className="relative z-20 flex items-center justify-between px-4 pt-2 pb-1.5 bg-black/85 text-[10px] font-bold text-white border-b border-white/10">
        <div className="flex items-center gap-1.5">
          <span className="font-clock tracking-wider">{liveClockLabel}</span>
          {phone.settings.doNotDisturb && (
            <span title="Do Not Disturb" className="inline-flex items-center">
              <BellOff className="h-3 w-3 text-amber-300" />
            </span>
          )}
        </div>

        <button
          type="button"
          data-testid="phone-notif-drawer-toggle"
          onClick={() => setNotifDrawerOpen((v) => !v)}
          className="flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold text-sky-200 hover:bg-white/20"
        >
          <Bell className="h-3 w-3" />
          <span>{unreadNotifCount > 0 ? `${unreadNotifCount} Alerts` : 'Alerts'}</span>
          <ChevronDown className="h-2.5 w-2.5" />
        </button>

        <div className="flex items-center gap-1.5">
          <Signal className="h-3 w-3 text-slate-200" />
          <Wifi className="h-3 w-3 text-slate-200" />
          <span className="flex items-center gap-0.5 text-[9px]">
            <Battery className="h-3 w-3 text-emerald-400" />
            {phone.batteryPct}%
          </span>
        </div>
      </div>

      {/* Ringing Call Banner if not already inside Calls app */}
      {ringingCall && phone.activeApp !== 'calls' && !phone.isLocked && (
        <div
          data-testid="phone-incoming-call-banner"
          className="relative z-20 mx-2 mt-1.5 rounded-xl border border-emerald-400/50 bg-[#0d281f] px-3 py-2 flex items-center justify-between gap-2 shadow-lg"
        >
          <div className="min-w-0">
            <div className="text-[10px] font-extrabold uppercase text-emerald-300 flex items-center gap-1">
              <PhoneIncoming className="h-3 w-3 animate-bounce" />
              Incoming {ringingCall.mode} call
            </div>
            <div className="text-xs font-extrabold text-white truncate">
              {ringingCall.contactName}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => openApp('calls')}
              className="rounded-lg bg-emerald-500 px-2 py-1 text-[10px] font-extrabold text-slate-950"
            >
              Open
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateSave(respondToIncomingCall(save, ringingCall.id, 'decline'))
              }
              className="rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-extrabold text-white"
            >
              End
            </button>
          </div>
        </div>
      )}

      {/* Notification Centre Overlay Drawer */}
      {notifDrawerOpen && (
        <div
          data-testid="phone-notification-centre"
          className="absolute inset-x-0 top-[33px] bottom-[40px] z-30 bg-[#070d1af5] flex flex-col"
        >
          <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
            <span className="font-display text-xs font-extrabold uppercase tracking-wider text-white">
              Notification Centre ({visibleNotifs.length})
            </span>
            <div className="flex items-center gap-2">
              {visibleNotifs.length > 0 && (
                <button
                  type="button"
                  data-testid="notif-clear-all-btn"
                  onClick={() =>
                    onUpdateSave(handlePhoneNotificationAction(save, 'clear_all'))
                  }
                  className="text-[10px] font-bold text-sky-300"
                >
                  Clear All
                </button>
              )}
              <button
                type="button"
                onClick={() => setNotifDrawerOpen(false)}
                className="rounded p-1 text-slate-300 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
            {visibleNotifs.length === 0 ? (
              <div className="text-center text-xs text-slate-400 py-10">
                No pending notifications. You are all caught up!
              </div>
            ) : (
              visibleNotifs.map((n) => (
                <div
                  key={n.id}
                  data-testid={`phone-notif-${n.id}`}
                  className={`rounded-xl border p-2.5 space-y-1 ${
                    n.read
                      ? 'border-white/10 bg-white/5'
                      : 'border-sky-400/40 bg-sky-950/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[9px] font-bold uppercase text-sky-300">
                    <span>{n.category}</span>
                    <span className="text-slate-400">{n.timeLabel} · {n.dateLabel}</span>
                  </div>
                  <div className="text-xs font-extrabold text-white">{n.title}</div>
                  <p className="text-[11px] text-slate-300 leading-snug">{n.body}</p>
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const marked = handlePhoneNotificationAction(save, 'read', n.id);
                        onUpdateSave(marked);
                        setNotifDrawerOpen(false);
                        setDeepLinkThreadId(
                          n.deepLinkApp === 'messages' ? n.deepLinkTargetId ?? null : null
                        );
                        onUpdateSave(
                          setPhoneUiNavigation(marked, {
                            activeApp: n.deepLinkApp,
                            isLocked: false,
                          })
                        );
                      }}
                      className="rounded-md bg-sky-600 px-2 py-0.5 text-[10px] font-bold text-white"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSave(handlePhoneNotificationAction(save, 'dismiss', n.id))
                      }
                      className="text-[10px] text-slate-400 hover:text-white"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Main Viewport Area: Lock Screen OR Home Screen OR Active App */}
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        {phone.isLocked ? (
          /* LOCK SCREEN */
          <div
            data-testid="phone-lock-screen"
            className="flex-1 flex flex-col justify-between p-5 text-white"
            style={{ background: wallpaper.gradientCss }}
          >
            <div className="text-center pt-6 space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-widest text-white/80">
                {currentDateLabel}
              </div>
              <div className="font-clock text-5xl font-black tracking-tight drop-shadow">
                {phone.currentTimeLabel}
              </div>
              <div className="text-[11px] font-semibold text-white/75">
                {model.modelName} · 📍 {currentLoc.name}
              </div>
            </div>

            <div className="space-y-2 max-h-[210px] overflow-y-auto">
              {visibleNotifs.slice(0, 3).map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-white/20 bg-black/45 backdrop-blur-md p-2.5"
                >
                  <div className="text-[10px] font-extrabold text-sky-300 uppercase">
                    {n.title}
                  </div>
                  <div className="text-[11px] text-slate-200 truncate">{n.body}</div>
                </div>
              ))}
              {visibleNotifs.length === 0 && (
                <div className="rounded-xl border border-white/15 bg-black/35 p-3 text-center text-xs text-white/75">
                  No new alerts while locked
                </div>
              )}
            </div>

            <button
              type="button"
              data-testid="phone-unlock-btn"
              onClick={() =>
                onUpdateSave(setPhoneUiNavigation(save, { isLocked: false }))
              }
              className="mx-auto flex items-center gap-2 rounded-full border border-white/30 bg-black/45 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-black/65"
            >
              <Unlock className="h-3.5 w-3.5" /> Tap to Unlock ({totalBadge} alerts)
            </button>
          </div>
        ) : phone.activeApp === null ? (
          /* HOME SCREEN */
          <div
            data-testid="phone-home-screen"
            className="flex-1 flex flex-col justify-between p-3.5 overflow-y-auto"
            style={{ background: wallpaper.gradientCss }}
          >
            {/* Top Career Info Widget */}
            <div className="rounded-2xl border border-white/20 bg-black/40 backdrop-blur-md p-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  {save.player.shortName} · {currentDateLabel}
                </div>
                <div className="text-xs font-extrabold text-white truncate">
                  📍 {currentLoc.name}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[10px] font-bold text-emerald-300">
                  VIBE {phone.social.followersCount.toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-300">{model.modelName}</div>
              </div>
            </div>

            {/* Live Player Needs & Life Status Widget (Shared with Open World HUD) */}
            <div
              data-testid="phone-needs-summary"
              className="mt-2 rounded-2xl border border-white/15 bg-black/40 backdrop-blur-md px-2.5 py-2"
            >
              <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-slate-300 mb-1">
                <span>Daily Needs</span>
                <span className="text-sky-300 font-clock">{liveClockLabel}</span>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {PLAYER_NEEDS_META.map((meta) => {
                  const val = Math.round(lifeSim.needs[meta.key]);
                  const lvl = getNeedStatusLevel(val);
                  const barColor =
                    lvl === 'low'
                      ? 'bg-rose-500'
                      : lvl === 'medium'
                        ? 'bg-amber-400'
                        : 'bg-emerald-400';
                  return (
                    <div key={meta.key} className="text-center">
                      <div className="text-[8px] font-bold text-slate-200">{meta.shortLabel}</div>
                      <div className="h-1 w-full rounded-full bg-white/15 overflow-hidden mt-0.5">
                        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${val}%` }} />
                      </div>
                      <div className="text-[8px] font-clock text-slate-300 mt-0.5">{val}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 15-App Grid */}
            <div className="grid grid-cols-4 gap-x-2 gap-y-3 my-auto py-2">
              {APP_DEFINITIONS.map((app) => {
                const Icon = app.icon;
                const badge = getBadgeForApp(app.id);
                return (
                  <button
                    key={app.id}
                    type="button"
                    data-testid={`phone-app-icon-${app.id}`}
                    onClick={() => openApp(app.id)}
                    className="relative flex flex-col items-center gap-1 group"
                  >
                    <div
                      className={`h-11 w-11 rounded-2xl bg-gradient-to-br ${app.gradient} flex items-center justify-center shadow-lg border border-white/20 group-hover:scale-105 transition-transform`}
                    >
                      <Icon className="h-5 w-5 text-white" />
                    </div>
                    {badge > 0 && (
                      <span className="absolute -top-1 right-1.5 rounded-full bg-rose-500 px-1.5 py-0.2 text-[9px] font-black text-white shadow">
                        {badge}
                      </span>
                    )}
                    <span className="text-[10px] font-bold text-white drop-shadow truncate max-w-full">
                      {app.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Bottom Quick Dock */}
            <div className="rounded-2xl border border-white/20 bg-black/45 backdrop-blur-md px-3 py-2 flex items-center justify-around">
              {(['calls', 'messages', 'social', 'camera'] as const).map((dockId) => {
                const app = APP_DEFINITIONS.find((a) => a.id === dockId)!;
                const Icon = app.icon;
                return (
                  <button
                    key={dockId}
                    type="button"
                    data-testid={`phone-dock-${dockId}`}
                    onClick={() => openApp(dockId)}
                    className={`h-10 w-10 rounded-xl bg-gradient-to-br ${app.gradient} flex items-center justify-center border border-white/20`}
                    title={app.label}
                  >
                    <Icon className="h-4.5 w-4.5 text-white" />
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* ACTIVE APP SCREEN */
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {phone.activeApp === 'social' && (
              <PhoneSocialApp
                save={save}
                onUpdateSave={onUpdateSave}
                initialPhotoId={deepLinkVibePhotoId}
              />
            )}
            {phone.activeApp === 'messages' && (
              <PhoneMessagesApp
                save={save}
                onUpdateSave={onUpdateSave}
                initialThreadId={deepLinkThreadId}
              />
            )}
            {phone.activeApp === 'calls' && (
              <PhoneCallsApp save={save} onUpdateSave={onUpdateSave} />
            )}
            {phone.activeApp === 'contacts' && (
              <PhoneContactsApp
                save={save}
                onUpdateSave={onUpdateSave}
                onOpenApp={(app, targetId) => openApp(app, targetId)}
              />
            )}
            {phone.activeApp === 'news' && <PhoneNewsApp save={save} />}
            {phone.activeApp === 'calendar' && (
              <PhoneCalendarApp save={save} onUpdateSave={onUpdateSave} />
            )}
            {phone.activeApp === 'map' && (
              <PhoneMapApp
                save={save}
                onUpdateSave={onUpdateSave}
                onNavigateHubLocation={(tab, locId) => {
                  onClosePhone();
                  onNavigateHubLocation?.(tab, locId);
                }}
              />
            )}
            {phone.activeApp === 'camera' && (
              <PhoneCameraApp
                save={save}
                onUpdateSave={onUpdateSave}
                onOpenPhotoInVibe={(photoId) => openApp('social', photoId)}
              />
            )}
            {phone.activeApp === 'gallery' && (
              <PhoneGalleryApp
                save={save}
                onUpdateSave={onUpdateSave}
                onPostPhotoToVibe={(photoId) => openApp('social', photoId)}
              />
            )}
            {phone.activeApp === 'finance' && <PhoneFinanceApp save={save} />}
            {phone.activeApp === 'shopping' && (
              <PhoneShoppingApp
                save={save}
                onUpdateSave={onUpdateSave}
                onOpenApp={(app) => openApp(app)}
              />
            )}
            {phone.activeApp === 'orders' && <PhoneOrdersApp save={save} />}
            {phone.activeApp === 'weather' && <PhoneWeatherApp save={save} />}
            {phone.activeApp === 'music' && (
              <PhoneMusicApp save={save} onUpdateSave={onUpdateSave} />
            )}
            {phone.activeApp === 'settings' && (
              <PhoneSettingsApp save={save} onUpdateSave={onUpdateSave} />
            )}
          </div>
        )}
      </div>

      {/* Integrated Full-QWERTY Mobile On-Screen Keyboard */}
      {virtualKbOpen && !osKeyboardOpen && !phone.isLocked && phone.activeApp !== null && (
        <SmartphoneKeyboard
          onTypeText={(txt) => {
            const el = resolveTargetEditable();
            if (el) {
              el.focus();
              insertTextIntoEditable(el, txt);
            }
          }}
          onBackspace={() => {
            const el = resolveTargetEditable();
            if (el) {
              el.focus();
              backspaceEditable(el);
            }
          }}
          onEnter={() => {
            const el = resolveTargetEditable();
            if (el) {
              triggerEnterOnEditable(el);
            }
          }}
          onHide={() => setVirtualKbOpen(false)}
        />
      )}

      {/* Bottom OS Hardware Navigation Bar */}
      <div className="relative z-20 flex items-center justify-around bg-black/80 border-t border-white/10 py-1.5 px-3 text-slate-300">
        <button
          type="button"
          data-testid="phone-nav-back-btn"
          onClick={() => openApp(null)}
          className="rounded-lg p-1.5 hover:bg-white/10 cursor-pointer"
          title="Back to Home Screen"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          data-testid="phone-nav-home-btn"
          onClick={() => openApp(null)}
          className="rounded-full bg-white/15 px-4 py-1 hover:bg-white/25 flex items-center gap-1 text-[10px] font-bold text-white cursor-pointer"
          title="Home Screen"
        >
          <Home className="h-3.5 w-3.5" />
          <span>Home</span>
        </button>
        <button
          type="button"
          data-testid="phone-keyboard-toggle-btn"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setVirtualKbOpen((v) => !v)}
          className={`rounded-lg p-1.5 cursor-pointer ${
            virtualKbOpen ? 'bg-sky-500/25 text-sky-300' : 'hover:bg-white/10'
          }`}
          title="Toggle Mobile Keyboard"
          aria-label="Toggle Mobile Keyboard"
        >
          <Keyboard className="h-4 w-4" />
        </button>
        <button
          type="button"
          data-testid="phone-nav-lock-btn"
          onClick={() => {
            setVirtualKbOpen(false);
            onUpdateSave(setPhoneUiNavigation(save, { isLocked: !phone.isLocked }));
          }}
          className="rounded-lg p-1.5 hover:bg-white/10 cursor-pointer"
          title={phone.isLocked ? 'Unlock Screen' : 'Lock Screen'}
        >
          <Lock className="h-4 w-4" />
        </button>
        <button
          type="button"
          data-testid="phone-overlay-close-btn"
          onClick={() => {
            setVirtualKbOpen(false);
            onClosePhone();
          }}
          className="rounded-lg bg-rose-500/20 px-2 py-1 text-[10px] font-extrabold text-rose-200 hover:bg-rose-500/35 cursor-pointer"
          title="Put Phone Away"
        >
          Put Away
        </button>
      </div>
    </div>
  );
};
