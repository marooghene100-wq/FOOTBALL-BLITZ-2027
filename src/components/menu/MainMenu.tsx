import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Film,
  Gamepad2,
  Lock,
  Music,
  Settings,
  WifiOff,
} from 'lucide-react';
import cardExhibitionPitch from '../../assets/images/card_exhibition_pitch_1797798065627.jpg';
import cardClubTunnel from '../../assets/images/card_club_career_tunnel_1797798064015.jpg';
import cardPlayerBoots from '../../assets/images/card_player_career_boots_1797798064293.jpg';
import { MENU_MODES, type MenuModeDefinition } from '../../game/clubs';
import { useHighlightsGallery } from '../../game/goalReplay';
import { useSharedMusicPlayer } from '../../game/musicPlayer';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { MusicPlayerOverlay } from '../MusicPlayerOverlay';
import { PWAInstallButton } from '../PWAInstallButton';
import { StadiumMenuBackdrop } from './StadiumMenuBackdrop';

interface MainMenuProps {
  compactHeight?: boolean;
  hasCareerSave?: boolean;
  onSelectExhibition: () => void;
  onSelectPlayerCareer: () => void;
  onOpenSettings: () => void;
  onOpenStats: () => void;
  onOpenControls: () => void;
  onOpenHighlights?: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  compactHeight = false,
  hasCareerSave = false,
  onSelectExhibition,
  onSelectPlayerCareer,
  onOpenSettings,
  onOpenStats,
  onOpenControls,
  onOpenHighlights,
}) => {
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [shakingMode, setShakingMode] = useState<string | null>(null);
  const [musicOpen, setMusicOpen] = useState(false);
  const toastTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const isOnline = useOnlineStatus();
  const music = useSharedMusicPlayer();
  const savedHighlights = useHighlightsGallery();

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    };
  }, []);

  const handleModeClick = (mode: MenuModeDefinition) => {
    if (mode.available && mode.id === 'exhibition') {
      onSelectExhibition();
      return;
    }
    if (mode.available && mode.id === 'player_career') {
      onSelectPlayerCareer();
      return;
    }
    const msg = mode.lockedMessage ?? `${mode.title} is coming soon.`;
    setToastMessage(msg);
    setShakingMode(mode.id);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = window.setTimeout(() => setShakingMode(null), 420);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2600);
  };

  const exhibitionMode = MENU_MODES[0];
  const clubCareerMode = MENU_MODES[1];
  const playerCareerMode = MENU_MODES[2];

  const utilBtnBase =
    'flex items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#0c1219]/75 text-slate-100 hover:bg-[#17222d]/90 hover:border-white/25 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

  return (
    <div
      data-testid="main-menu"
      className="absolute inset-0 z-30 flex flex-col justify-between overflow-y-auto overflow-x-hidden select-none"
    >
      {/* Authentic Twilight European Stadium Backdrop */}
      <StadiumMenuBackdrop />

      {/* Main Responsive Layout Container */}
      <div
        className={`relative z-10 mx-auto flex min-h-full w-full max-w-[1320px] flex-col justify-between ${
          compactHeight
            ? 'px-4 py-2 gap-2'
            : 'px-4 py-4 sm:px-8 sm:py-6 md:px-10 md:py-7 gap-4'
        }`}
      >
        {/* Top Broadcast Bar */}
        <header className="flex items-center justify-between gap-4 border-b border-white/10 pb-3 sm:pb-4">
          <div data-testid="game-title-logo" className="flex items-baseline gap-2.5 shrink-0">
            <span
              className={`font-display font-extrabold tracking-[0.06em] text-white leading-none whitespace-nowrap ${
                compactHeight ? 'text-2xl' : 'text-[28px] sm:text-[36px] md:text-[42px]'
              }`}
            >
              FOOTBALL BLITZ
            </span>
            <span
              className={`font-clock font-semibold tracking-wider text-amber-400/95 leading-none tabular-nums whitespace-nowrap ${
                compactHeight ? 'text-sm' : 'text-sm sm:text-base md:text-lg'
              }`}
            >
              2027
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact={compactHeight} />
            <button
              type="button"
              data-testid="menu-soundtrack-btn"
              aria-label={`Soundtrack selector: ${music.currentTrack.title}`}
              onClick={() => setMusicOpen((prev) => !prev)}
              title={`Soundtrack: ${music.currentTrack.title}`}
              className={`${utilBtnBase} px-2.5 ${
                musicOpen ? 'border-emerald-400/60 bg-emerald-950/60 text-emerald-200' : ''
              } ${compactHeight ? 'h-9 text-xs' : 'h-10 text-xs sm:text-[13px]'}`}
            >
              <Music
                className={`h-4 w-4 shrink-0 ${
                  !music.settings.musicEnabled
                    ? 'text-slate-400'
                    : music.isPlaying
                      ? 'text-emerald-400'
                      : 'text-slate-200'
                }`}
                strokeWidth={2}
              />
              <span className="hidden md:inline max-w-[140px] truncate font-medium">
                {music.settings.musicEnabled ? music.currentTrack.title : 'Music Off'}
              </span>
            </button>

            {onOpenHighlights && (
              <button
                type="button"
                data-testid="menu-highlights-btn"
                aria-label="Open Saved Highlights"
                title="Saved Highlights"
                onClick={onOpenHighlights}
                className={`${utilBtnBase} px-2.5 ${
                  compactHeight ? 'h-9 text-xs' : 'h-10 text-xs sm:text-[13px]'
                }`}
              >
                <Film className="h-4 w-4 shrink-0 text-amber-300" strokeWidth={2} />
                <span className="hidden lg:inline font-medium">Highlights</span>
                {savedHighlights.length > 0 && (
                  <span className="font-clock text-xs text-amber-300 tabular-nums">
                    {savedHighlights.length}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              data-testid="menu-stats-btn"
              aria-label="Open Match Statistics"
              onClick={onOpenStats}
              className={`${utilBtnBase} ${compactHeight ? 'h-9 w-9' : 'h-10 w-10'}`}
            >
              <BarChart3 className="h-4 w-4" strokeWidth={2} />
            </button>

            <button
              type="button"
              data-testid="menu-settings-btn"
              aria-label="Open Settings"
              onClick={onOpenSettings}
              className={`${utilBtnBase} ${compactHeight ? 'h-9 w-9' : 'h-10 w-10'}`}
            >
              <Settings className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
        </header>

        {/* Center Game Modes Grid — Authentic Editorial Photography Cards */}
        <section
          aria-label="Game Modes"
          className={`my-auto grid grid-cols-1 sm:grid-cols-3 items-stretch ${
            compactHeight ? 'gap-3 py-1' : 'gap-4 sm:gap-5 md:gap-6 py-2 sm:py-4'
          }`}
        >
          {/* Card 1 — Exhibition */}
          <div
            data-testid="mode-card-exhibition"
            onClick={() => handleModeClick(exhibitionMode)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleModeClick(exhibitionMode);
              }
            }}
            className={`group relative flex flex-col justify-end overflow-hidden rounded-lg border border-white/18 bg-[#0b1117] text-left shadow-[0_18px_40px_rgba(0,0,0,0.52)] transition-transform duration-200 hover:-translate-y-0.5 hover:border-white/38 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${
              compactHeight ? 'min-h-[195px]' : 'min-h-[260px] sm:min-h-[360px] md:min-h-[420px]'
            }`}
          >
            <img
              src={cardExhibitionPitch}
              alt="Match football resting on wet grass beside a chalk touchline"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(7, 11, 15, 0.14) 0%, rgba(7, 11, 15, 0.34) 44%, rgba(7, 11, 15, 0.90) 80%, rgba(7, 11, 15, 0.96) 100%)',
              }}
            />

            <div className={`relative z-10 flex flex-col ${compactHeight ? 'p-4' : 'p-5 sm:p-6'}`}>
              <div className="text-[11px] font-medium text-slate-300/90 tracking-wide">
                Quick Match · Local AI
              </div>
              <h2
                className={`mt-1 font-display font-extrabold tracking-wide text-white leading-none ${
                  compactHeight ? 'text-2xl' : 'text-[30px] sm:text-[34px] md:text-[40px]'
                }`}
              >
                Exhibition
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-slate-200/88 leading-relaxed max-w-[30ch]">
                {exhibitionMode.description}
              </p>
              <button
                type="button"
                data-testid="exhibition-play-btn"
                data-start="true"
                onClick={(e) => {
                  e.stopPropagation();
                  handleModeClick(exhibitionMode);
                }}
                className={`mt-4 inline-flex w-full items-center justify-between rounded-md bg-white px-4 font-semibold text-[#0b1117] transition-colors hover:bg-slate-200 cursor-pointer whitespace-nowrap ${
                  compactHeight ? 'min-h-[40px] text-xs' : 'min-h-[46px] text-sm'
                }`}
              >
                <span>Play Match</span>
                <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>

          {/* Card 2 — Player Career */}
          <div
            data-testid="mode-card-player-career"
            onClick={() => handleModeClick(playerCareerMode)}
            role="button"
            tabIndex={0}
            aria-label="Player Career"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleModeClick(playerCareerMode);
              }
            }}
            className={`group relative flex flex-col justify-end overflow-hidden rounded-lg border border-amber-300/30 bg-[#0b1117] text-left shadow-[0_18px_40px_rgba(0,0,0,0.52)] transition-transform duration-200 hover:-translate-y-0.5 hover:border-amber-300/60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-300 ${
              compactHeight ? 'min-h-[195px]' : 'min-h-[260px] sm:min-h-[360px] md:min-h-[420px]'
            }`}
          >
            <img
              src={cardPlayerBoots}
              alt="Worn leather football boots resting on a timber dressing room bench"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(10, 12, 14, 0.16) 0%, rgba(10, 12, 14, 0.38) 44%, rgba(9, 11, 13, 0.91) 80%, rgba(8, 10, 12, 0.97) 100%)',
              }}
            />

            <div className={`relative z-10 flex flex-col ${compactHeight ? 'p-4' : 'p-5 sm:p-6'}`}>
              <div className="text-[11px] font-medium text-amber-300/90 tracking-wide">
                {hasCareerSave ? 'Career In Progress' : 'Single Player Story'}
              </div>
              <h2
                className={`mt-1 font-display font-extrabold tracking-wide text-white leading-none ${
                  compactHeight ? 'text-2xl' : 'text-[30px] sm:text-[34px] md:text-[40px]'
                }`}
              >
                Player Career
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-slate-200/88 leading-relaxed max-w-[30ch]">
                {playerCareerMode.description}
              </p>
              <button
                type="button"
                data-testid="player-career-enter-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  handleModeClick(playerCareerMode);
                }}
                className={`mt-4 inline-flex w-full items-center justify-between rounded-md bg-amber-400 px-4 font-semibold text-[#0b1117] transition-colors hover:bg-amber-300 cursor-pointer whitespace-nowrap ${
                  compactHeight ? 'min-h-[40px] text-xs' : 'min-h-[46px] text-sm'
                }`}
              >
                <span>{hasCareerSave ? 'Continue Career' : 'Start Career'}</span>
                <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>

          {/* Card 3 — Club Career (Locked / Coming Soon) */}
          <button
            type="button"
            data-testid="mode-card-club-career"
            aria-label="Club Career — Coming Soon"
            onClick={() => handleModeClick(clubCareerMode)}
            className={`group relative flex flex-col justify-end overflow-hidden rounded-lg border border-white/12 bg-[#0b1117] text-left shadow-[0_18px_40px_rgba(0,0,0,0.48)] transition-colors duration-200 hover:border-white/24 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${
              compactHeight ? 'min-h-[160px]' : 'min-h-[220px] sm:min-h-[360px] md:min-h-[420px]'
            } ${shakingMode === clubCareerMode.id ? 'menu-lock-shake' : ''}`}
          >
            <img
              src={cardClubTunnel}
              alt="Weathered concrete football players tunnel leading toward a sunlit pitch"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover object-center grayscale-[55%] brightness-[0.65]"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(7, 10, 14, 0.34) 0%, rgba(7, 10, 14, 0.56) 46%, rgba(7, 10, 14, 0.94) 84%, rgba(7, 10, 14, 0.98) 100%)',
              }}
            />

            <div className={`relative z-10 flex flex-col ${compactHeight ? 'p-4' : 'p-5 sm:p-6'}`}>
              <div
                data-testid="club-career-badge"
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300/85 tracking-wide"
              >
                <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" strokeWidth={2} />
                <span>Coming Soon</span>
              </div>
              <h2
                className={`mt-1 font-display font-extrabold tracking-wide text-slate-200 leading-none ${
                  compactHeight ? 'text-2xl' : 'text-[30px] sm:text-[34px] md:text-[40px]'
                }`}
              >
                Club Career
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-slate-300/75 leading-relaxed max-w-[30ch]">
                {clubCareerMode.description}
              </p>
              <div
                className={`mt-4 inline-flex w-full items-center justify-between rounded-md border border-white/15 bg-white/5 px-4 font-medium text-slate-300/85 whitespace-nowrap ${
                  compactHeight ? 'min-h-[40px] text-xs' : 'min-h-[46px] text-sm'
                }`}
              >
                <span>In Development</span>
                <Lock className="h-3.5 w-3.5 opacity-70 shrink-0" />
              </div>
            </div>
          </button>
        </section>

        {/* Minimal Footer */}
        <footer className="flex items-center justify-between gap-4 border-t border-white/10 pt-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              data-testid="menu-controls-btn"
              onClick={onOpenControls}
              className="inline-flex items-center gap-2 rounded-md border border-white/15 bg-[#0c1219]/75 px-3.5 py-2 text-xs sm:text-[13px] font-medium text-slate-100 hover:bg-[#17222d]/90 hover:border-white/25 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Gamepad2 className="h-4 w-4 text-slate-300 shrink-0" strokeWidth={2} />
              <span>Controls</span>
            </button>
            {!isOnline && (
              <span
                data-testid="menu-offline-indicator"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300/90"
              >
                <WifiOff className="h-3.5 w-3.5 shrink-0" />
                <span>Offline · Local Save</span>
              </span>
            )}
          </div>

          <span className="text-xs font-medium text-slate-400 tracking-wide whitespace-nowrap">
            Exhibition · Player Career · Local Open World
          </span>
        </footer>
      </div>

      {/* Locked Mode Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          data-testid="coming-soon-toast"
          onClick={() => setToastMessage(null)}
          className="menu-toast-in fixed bottom-16 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2 rounded-md border border-white/20 bg-[#0d141c]/95 px-4 py-2.5 text-xs sm:text-sm font-medium text-white shadow-xl cursor-pointer whitespace-nowrap"
        >
          <Lock className="h-4 w-4 text-amber-400 shrink-0" strokeWidth={2} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Compact Soundtrack Selector Overlay */}
      <MusicPlayerOverlay
        open={musicOpen}
        onClose={() => setMusicOpen(false)}
        contextLabel="Official Soundtracks"
      />
    </div>
  );
};
