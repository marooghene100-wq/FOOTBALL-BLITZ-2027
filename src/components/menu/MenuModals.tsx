import React, { useState } from 'react';
import {
  BarChart3,
  Database,
  Film,
  Gamepad2,
  Music,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Settings,
  Trash2,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import {
  checkForOptionalDatabaseUpdate,
  resetToBundledDatabase,
  rollbackDatabaseUpdate,
} from '../../data/football/dbUpdater';
import { BUNDLED_DATABASE_VERSION } from '../../data/football/offlineDb';
import { soundEngine, useStadiumAudioMix } from '../../game/audio';
import type { CareerStatsRecord } from '../../game/clubs';
import type { GoalCelebrationPreference } from '../../game/celebrations';
import { useControlLayoutSettings } from '../../game/controlSettings';
import { musicPlayer, useSharedMusicPlayer } from '../../game/musicPlayer';
import { useOfflineDatabase } from '../../hooks/useOfflineDatabase';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { PWAInstallButton } from '../PWAInstallButton';
import { CelebrationPickerPanel } from './CelebrationPickerPanel';
import { GraphicsSettingsPanel } from './GraphicsSettingsPanel';

export type MenuModalKind = 'settings' | 'stats' | 'controls' | null;

interface MenuModalsProps {
  activeModal: MenuModalKind;
  muted: boolean;
  autoRotateEnabled: boolean;
  playIntroEnabled: boolean;
  preferredCelebration: GoalCelebrationPreference;
  stats: CareerStatsRecord;
  onClose: () => void;
  onToggleMute: () => void;
  onToggleAutoRotate: () => void;
  onTogglePlayIntro: () => void;
  onChangePreferredCelebration: (next: GoalCelebrationPreference) => void;
  onResetStats: () => void;
}

export const MenuModals: React.FC<MenuModalsProps> = ({
  activeModal,
  muted,
  autoRotateEnabled,
  playIntroEnabled,
  preferredCelebration,
  stats,
  onClose,
  onToggleMute,
  onToggleAutoRotate,
  onTogglePlayIntro,
  onChangePreferredCelebration,
  onResetStats,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [dbFeedback, setDbFeedback] = useState<string | null>(null);
  const db = useOfflineDatabase();
  const isOnline = useOnlineStatus();
  const music = useSharedMusicPlayer();
  const stadiumAudio = useStadiumAudioMix();
  const {
    settings: controlLayout,
    updateSettings: updateControlLayout,
    resetSettings: resetControlLayout,
  } = useControlLayoutSettings();

  if (!activeModal) return null;

  const handleCheckDatabaseUpdate = async () => {
    setCheckingUpdate(true);
    setDbFeedback(null);
    const res = await checkForOptionalDatabaseUpdate({ isOnline });
    setDbFeedback(res.message);
    setCheckingUpdate(false);
  };

  const handleRollbackDatabase = async () => {
    setCheckingUpdate(true);
    const res = await rollbackDatabaseUpdate();
    setDbFeedback(
      res.restored
        ? `Restored previous local database v${res.version}.`
        : `Local database v${res.version} is active.`
    );
    setCheckingUpdate(false);
  };

  const handleRestoreBundledDatabase = async () => {
    setCheckingUpdate(true);
    const meta = await resetToBundledDatabase();
    setDbFeedback(`Restored bundled offline database v${meta.version}.`);
    setCheckingUpdate(false);
  };

  const winRate =
    stats.matchesPlayed > 0 ? Math.round((stats.wins / stats.matchesPlayed) * 100) : 0;
  const goalDiff = stats.goalsScored - stats.goalsConceded;

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid={`modal-${activeModal}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 px-4 py-4 select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border-2 border-[#3b608f] bg-[#0f1c33] p-5 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/12 pb-3">
          <div className="flex items-center gap-2.5">
            {activeModal === 'settings' && <Settings className="h-5 w-5 text-sky-300" />}
            {activeModal === 'stats' && <BarChart3 className="h-5 w-5 text-amber-300" />}
            {activeModal === 'controls' && <Gamepad2 className="h-5 w-5 text-emerald-300" />}
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wider text-white leading-none">
              {activeModal === 'settings'
                ? 'SETTINGS'
                : activeModal === 'stats'
                  ? 'MATCH STATISTICS'
                  : 'CONTROLS & SKILLS'}
            </h2>
          </div>

          <button
            type="button"
            data-testid="modal-close-btn"
            aria-label="Close modal"
            onClick={() => {
              setConfirmReset(false);
              onClose();
            }}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-slate-200 hover:bg-white/15 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* SETTINGS CONTENT */}
        {activeModal === 'settings' && (
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#152542] px-4 py-3">
              <div className="flex items-center gap-3">
                {muted ? (
                  <VolumeX className="h-5 w-5 text-red-400" />
                ) : (
                  <Volume2 className="h-5 w-5 text-emerald-400" />
                )}
                <div>
                  <div className="text-sm font-bold text-white">Master Audio</div>
                  <div className="text-xs text-slate-400">Mute or unmute all game audio</div>
                </div>
              </div>
              <button
                type="button"
                data-testid="settings-mute-toggle"
                onClick={onToggleMute}
                className={`min-h-[40px] min-w-[78px] rounded-lg px-3.5 py-1.5 font-display text-base font-extrabold tracking-wider cursor-pointer ${
                  muted
                    ? 'bg-slate-700 text-slate-200'
                    : 'bg-emerald-500 text-[#052010]'
                }`}
              >
                {muted ? 'OFF' : 'ON'}
              </button>
            </div>

            {/* INDEPENDENT MUSIC & SOUND EFFECTS CONTROLS */}
            <div
              data-testid="settings-audio-mix-card"
              className="rounded-xl border border-white/10 bg-[#152542] px-4 py-3 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Music className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span className="text-sm font-bold text-white">Music &amp; Sound Effects</span>
                </div>
                <span className="text-[11px] font-semibold text-sky-300 truncate max-w-[160px]">
                  {music.currentTrack.title}
                </span>
              </div>

              <div className="space-y-2">
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-1">
                    <span>Music Volume</span>
                    <span className="font-clock tabular-nums text-emerald-300">
                      {Math.round(music.settings.musicVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="settings-music-volume"
                    aria-label="Music Volume"
                    min={0}
                    max={100}
                    value={Math.round(music.settings.musicVolume * 100)}
                    onChange={(e) => musicPlayer.setMusicVolume(Number(e.target.value) / 100)}
                    className="h-2 w-full cursor-pointer accent-emerald-400"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-1">
                    <span>Stadium Crowd Volume</span>
                    <span className="font-clock tabular-nums text-amber-300">
                      {Math.round(stadiumAudio.crowdVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="settings-crowd-volume"
                    aria-label="Stadium Crowd Volume"
                    min={0}
                    max={100}
                    value={Math.round(stadiumAudio.crowdVolume * 100)}
                    onChange={(e) =>
                      soundEngine.updateMixSettings({ crowdVolume: Number(e.target.value) / 100 })
                    }
                    className="h-2 w-full cursor-pointer accent-amber-400"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-1">
                    <span>Match Sound Effects Volume</span>
                    <span className="font-clock tabular-nums text-sky-300">
                      {Math.round(stadiumAudio.sfxVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="settings-sfx-volume"
                    aria-label="Sound Effects Volume"
                    min={0}
                    max={100}
                    value={Math.round(stadiumAudio.sfxVolume * 100)}
                    onChange={(e) => {
                      const v = Number(e.target.value) / 100;
                      musicPlayer.setSfxVolume(v);
                      soundEngine.setSfxVolume(v);
                    }}
                    className="h-2 w-full cursor-pointer accent-sky-400"
                  />
                </div>
              </div>

              <div className="border-t border-white/10 pt-2.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white">Menu Soundtrack Music</div>
                    <div className="text-[11px] text-slate-400">
                      Plays in menus only — active matches use stadium crowd &amp; match SFX
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="settings-music-enabled-toggle"
                    onClick={() =>
                      musicPlayer.setMusicEnabled(!music.settings.musicEnabled)
                    }
                    className={`min-h-[34px] min-w-[66px] rounded-lg px-3 py-1 font-display text-sm font-extrabold tracking-wider cursor-pointer ${
                      music.settings.musicEnabled
                        ? 'bg-emerald-500 text-[#052010]'
                        : 'bg-slate-700 text-slate-200'
                    }`}
                  >
                    {music.settings.musicEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white">Soundtrack Rotation</div>
                    <div className="text-[11px] text-slate-400">
                      Randomly rotates all 5 tracks without consecutive repeats
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {(
                      [
                        ['shuffle', 'Shuffle'],
                        ['loop-playlist', 'Order'],
                        ['loop-track', 'Repeat 1'],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        data-testid={`settings-music-mode-${mode}`}
                        onClick={() => musicPlayer.setPlaybackMode(mode)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-extrabold tracking-wide cursor-pointer ${
                          music.settings.playbackMode === mode
                            ? 'bg-sky-400 text-[#071525]'
                            : 'bg-slate-700/80 text-slate-300 hover:bg-slate-600'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white">Broadcast Replay &amp; Goal Cues</div>
                    <div className="text-[11px] text-slate-400">
                      Broadcast stingers for goal replays and key match moments
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="settings-commentary-toggle"
                    onClick={() =>
                      soundEngine.updateMixSettings({
                        commentaryEnabled: !stadiumAudio.commentaryEnabled,
                      })
                    }
                    className={`min-h-[34px] min-w-[66px] rounded-lg px-3 py-1 font-display text-sm font-extrabold tracking-wider cursor-pointer ${
                      stadiumAudio.commentaryEnabled
                        ? 'bg-amber-400 text-[#081220]'
                        : 'bg-slate-700 text-slate-200'
                    }`}
                  >
                    {stadiumAudio.commentaryEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#152542] px-4 py-3">
              <div className="flex items-center gap-3">
                <RotateCw className="h-5 w-5 text-sky-300" />
                <div>
                  <div className="text-sm font-bold text-white">Auto-Rotate Landscape</div>
                  <div className="text-xs text-slate-400">Rotates match pitch on portrait phones</div>
                </div>
              </div>
              <button
                type="button"
                data-testid="settings-rotate-toggle"
                onClick={onToggleAutoRotate}
                className={`min-h-[40px] min-w-[78px] rounded-lg px-3.5 py-1.5 font-display text-base font-extrabold tracking-wider cursor-pointer ${
                  autoRotateEnabled
                    ? 'bg-sky-400 text-[#071525]'
                    : 'bg-slate-700 text-slate-200'
                }`}
              >
                {autoRotateEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* TOUCH CONTROL LAYOUT CUSTOMIZATION */}
            <div
              data-testid="settings-control-layout-card"
              className="rounded-xl border border-white/10 bg-[#152542] px-4 py-3 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Gamepad2 className="h-4 w-4 text-sky-300 shrink-0" />
                  <div>
                    <div className="text-sm font-bold text-white">Touch Control Layout</div>
                    <div className="text-[11px] text-slate-400">
                      Resize and reposition mobile controls for thumb comfort
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="settings-control-layout-reset"
                  onClick={resetControlLayout}
                  className="min-h-[34px] rounded-lg border border-white/15 bg-white/8 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-white/15 cursor-pointer"
                >
                  Reset
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-1">
                    <span>Button Size</span>
                    <span className="font-clock tabular-nums text-sky-300">
                      {Math.round(controlLayout.buttonScale * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="settings-button-scale"
                    aria-label="Button Size"
                    min={85}
                    max={125}
                    step={5}
                    value={Math.round(controlLayout.buttonScale * 100)}
                    onChange={(e) =>
                      updateControlLayout({ buttonScale: Number(e.target.value) / 100 })
                    }
                    className="h-2 w-full cursor-pointer accent-sky-400"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-1">
                    <span>Joystick Size</span>
                    <span className="font-clock tabular-nums text-emerald-300">
                      {Math.round(controlLayout.joystickScale * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="settings-joystick-scale"
                    aria-label="Joystick Size"
                    min={85}
                    max={125}
                    step={5}
                    value={Math.round(controlLayout.joystickScale * 100)}
                    onChange={(e) =>
                      updateControlLayout({ joystickScale: Number(e.target.value) / 100 })
                    }
                    className="h-2 w-full cursor-pointer accent-emerald-400"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-1">
                    <span>Vertical Lift</span>
                    <span className="font-clock tabular-nums text-amber-300">
                      {controlLayout.bottomOffsetPx >= 0
                        ? `+${controlLayout.bottomOffsetPx}px`
                        : `${controlLayout.bottomOffsetPx}px`}
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="settings-bottom-offset"
                    aria-label="Vertical Lift"
                    min={-8}
                    max={28}
                    step={2}
                    value={controlLayout.bottomOffsetPx}
                    onChange={(e) =>
                      updateControlLayout({ bottomOffsetPx: Number(e.target.value) })
                    }
                    className="h-2 w-full cursor-pointer accent-amber-400"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-1">
                    <span>Edge Inset</span>
                    <span className="font-clock tabular-nums text-amber-300">
                      {controlLayout.sideOffsetPx >= 0
                        ? `+${controlLayout.sideOffsetPx}px`
                        : `${controlLayout.sideOffsetPx}px`}
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="settings-side-offset"
                    aria-label="Edge Inset"
                    min={-6}
                    max={24}
                    step={2}
                    value={controlLayout.sideOffsetPx}
                    onChange={(e) =>
                      updateControlLayout({ sideOffsetPx: Number(e.target.value) })
                    }
                    className="h-2 w-full cursor-pointer accent-amber-400"
                  />
                </div>
              </div>
            </div>

            <div
              data-testid="settings-intro-card"
              className="flex items-center justify-between rounded-xl border border-white/10 bg-[#152542] px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <Film className="h-5 w-5 text-emerald-300 shrink-0" />
                <div>
                  <div className="text-sm font-bold text-white">Play Intro</div>
                  <div className="text-xs text-slate-400">Play opening cinematic on game launch</div>
                </div>
              </div>
              <button
                type="button"
                data-testid="settings-intro-toggle"
                onClick={onTogglePlayIntro}
                className={`min-h-[40px] min-w-[78px] rounded-lg px-3.5 py-1.5 font-display text-base font-extrabold tracking-wider cursor-pointer ${
                  playIntroEnabled
                    ? 'bg-emerald-500 text-[#052010]'
                    : 'bg-slate-700 text-slate-200'
                }`}
              >
                {playIntroEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <div
              data-testid="settings-graphics-card"
              className="rounded-xl border border-white/10 bg-[#152542] px-4 py-3.5"
            >
              <GraphicsSettingsPanel compact />
            </div>

            <div
              data-testid="settings-celebration-card"
              className="rounded-xl border border-white/10 bg-[#152542] px-4 py-3.5"
            >
              <CelebrationPickerPanel
                compact
                value={preferredCelebration}
                onChange={onChangePreferredCelebration}
                subtitle="Pick your default goal celebration or Random for variety. Switch live on screen after scoring."
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#152542] px-4 py-3">
              <div className="flex items-center gap-3">
                <Trash2 className="h-5 w-5 text-amber-300" />
                <div>
                  <div className="text-sm font-bold text-white">Reset Saved Statistics</div>
                  <div className="text-xs text-slate-400">Clear Exhibition win/loss &amp; goal totals</div>
                </div>
              </div>
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="min-h-[40px] rounded-lg border border-red-400/50 bg-red-500/15 px-3 py-1.5 text-xs font-bold text-red-200 hover:bg-red-500/25 cursor-pointer"
                >
                  Reset
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onResetStats();
                      setConfirmReset(false);
                    }}
                    className="min-h-[38px] rounded-lg bg-red-600 px-3 py-1 text-xs font-bold text-white cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[38px] rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            {/* OFFLINE SQUAD DATABASE & OPTIONAL UPDATES */}
            <div
              data-testid="settings-offline-db-card"
              className="rounded-xl border border-white/10 bg-[#152542] px-4 py-3 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-3">
                  <Database className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white">Offline Squad Database</span>
                      <span
                        data-testid="settings-db-version"
                        className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-clock text-[11px] font-bold text-emerald-300 border border-emerald-400/30"
                      >
                        v{db.meta.version}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-300">
                      {db.meta.leagueCount} Leagues · {db.meta.clubCount} Clubs ·{' '}
                      {db.meta.playerCount.toLocaleString()} Players · Local Storage Ready
                    </div>
                  </div>
                </div>
                {!isOnline && (
                  <span
                    data-testid="settings-offline-pill"
                    className="flex shrink-0 items-center gap-1 rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200 border border-amber-400/40"
                  >
                    <WifiOff className="h-3 w-3" />
                    Offline
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="settings-check-db-update"
                  disabled={checkingUpdate}
                  onClick={() => {
                    void handleCheckDatabaseUpdate();
                  }}
                  className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                  <span>{checkingUpdate ? 'Checking...' : 'Check for Updates'}</span>
                </button>

                {db.meta.hasRollbackSnapshot && (
                  <button
                    type="button"
                    data-testid="settings-rollback-db"
                    disabled={checkingUpdate}
                    onClick={() => {
                      void handleRollbackDatabase();
                    }}
                    className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-60 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Roll Back</span>
                  </button>
                )}

                {db.meta.version !== BUNDLED_DATABASE_VERSION && (
                  <button
                    type="button"
                    data-testid="settings-restore-bundled-db"
                    disabled={checkingUpdate}
                    onClick={() => {
                      void handleRestoreBundledDatabase();
                    }}
                    className="min-h-[36px] rounded-lg border border-white/20 bg-white/8 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/15 disabled:opacity-60 cursor-pointer"
                  >
                    Restore Bundled
                  </button>
                )}

                <PWAInstallButton compact />
              </div>

              {dbFeedback && (
                <div
                  data-testid="settings-db-feedback"
                  className="rounded-lg bg-[#0c182c] px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 border border-white/10"
                >
                  {dbFeedback}
                </div>
              )}
            </div>

            <div className="pt-1 text-center text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Football Blitz 2027 · 12 Global Leagues · 2026/27 Edition
            </div>
          </div>
        )}

        {/* STATISTICS CONTENT */}
        {activeModal === 'stats' && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                { label: 'Played', value: String(stats.matchesPlayed), color: 'text-white' },
                { label: 'Wins', value: String(stats.wins), color: 'text-emerald-400' },
                { label: 'Draws', value: String(stats.draws), color: 'text-amber-300' },
                { label: 'Losses', value: String(stats.losses), color: 'text-red-400' },
              ].map((cell) => (
                <div
                  key={cell.label}
                  className="rounded-xl border border-white/10 bg-[#152542] py-2.5 px-2"
                >
                  <div className={`font-display text-3xl font-extrabold tabular-nums leading-none ${cell.color}`}>
                    {cell.value}
                  </div>
                  <div className="mt-1 text-[11px] font-semibold text-slate-400">{cell.label}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-white/10 bg-[#152542] py-2.5 px-2">
                <div className="font-display text-2xl font-extrabold text-sky-300 tabular-nums leading-none">
                  {winRate}%
                </div>
                <div className="mt-1 text-[11px] font-semibold text-slate-400">Win Rate</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#152542] py-2.5 px-2">
                <div className="font-display text-2xl font-extrabold text-white tabular-nums leading-none">
                  {stats.goalsScored} : {stats.goalsConceded}
                </div>
                <div className="mt-1 text-[11px] font-semibold text-slate-400">
                  Goals ({goalDiff >= 0 ? `+${goalDiff}` : goalDiff})
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#152542] py-2.5 px-2">
                <div className="font-display text-2xl font-extrabold text-emerald-300 tabular-nums leading-none">
                  {stats.cleanSheets}
                </div>
                <div className="mt-1 text-[11px] font-semibold text-slate-400">Clean Sheets</div>
              </div>
            </div>

            <div>
              <div className="text-xs font-bold tracking-wider text-slate-300 uppercase mb-2">
                Recent Exhibition Results
              </div>
              {stats.recentMatches.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#152542]/70 px-4 py-4 text-center text-xs sm:text-sm text-slate-300">
                  Play an Exhibition match to record your results and match stats.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {stats.recentMatches.map((m) => {
                    const decidedByPens = m.decidedBy === 'penalties' && Boolean(m.penaltyScore);
                    const outcome = decidedByPens && m.penaltyScore
                      ? m.penaltyScore.home > m.penaltyScore.away
                        ? 'W'
                        : 'L'
                      : m.homeScore > m.awayScore
                        ? 'W'
                        : m.homeScore < m.awayScore
                          ? 'L'
                          : 'D';
                    const outcomeColor =
                      outcome === 'W'
                        ? 'text-emerald-400'
                        : outcome === 'L'
                          ? 'text-red-400'
                          : 'text-amber-300';
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between rounded-lg border border-white/10 bg-[#152542] px-3 py-2 text-xs sm:text-sm tabular-nums"
                      >
                        <span className={`font-display text-base font-extrabold w-5 ${outcomeColor}`}>
                          {outcome}
                        </span>
                        <span className="flex-1 text-center font-bold text-white">
                          {m.homeCode}{' '}
                          <span className="mx-1.5 font-display text-lg text-sky-300">
                            {m.homeScore} - {m.awayScore}
                          </span>{' '}
                          {m.awayCode}
                          {decidedByPens && m.penaltyScore && (
                            <span className="ml-1.5 text-[10px] font-extrabold text-amber-300">
                              (PENS {m.penaltyScore.home}-{m.penaltyScore.away})
                            </span>
                          )}
                          {m.decidedBy === 'extra_time' && (
                            <span className="ml-1.5 text-[10px] font-extrabold text-sky-300">
                              (AET)
                            </span>
                          )}
                        </span>
                        <span className="text-[11px] font-semibold uppercase text-slate-400">
                          {m.difficulty}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* CONTROLS & SKILLS CONTENT */}
        {activeModal === 'controls' && (
          <div className="mt-4 space-y-3 text-xs sm:text-sm text-slate-200">
            <div className="rounded-xl border border-white/10 bg-[#152542] p-3.5 space-y-1.5">
              <div className="font-display text-base font-extrabold tracking-wider text-sky-300">
                ATTACKING CONTROLS
              </div>
              <p>
                <strong className="text-white">Move:</strong> Virtual Joystick or WASD / Arrow Keys
              </p>
              <p>
                <strong className="text-white">Pass / Lofted Pass:</strong> Tap or Hold Pass (Key J)
              </p>
              <p>
                <strong className="text-white">Through Ball / Cross:</strong> Key K (Through) · Key C (Cross)
              </p>
              <p>
                <strong className="text-white">Shoot / Chip Shot:</strong> Hold Shoot (Space) · Hold E + Space for Chip
              </p>
              <p>
                <strong className="text-white">Dribble Skills:</strong> Swipe Up / Down / Left / Right on Sprint button
              </p>
              <p>
                <strong className="text-white">Goal Celebrations &amp; Replays:</strong> Pick from 12 celebrations during the 6-second window after scoring (Keys 1–0, -, =), or press Enter to skip to replay / kick-off
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#152542] p-3.5 space-y-1.5">
              <div className="font-display text-base font-extrabold tracking-wider text-emerald-300">
                DEFENDING, GOALKEEPER &amp; PENALTIES
              </div>
              <p>
                <strong className="text-white">Standing Tackle:</strong> Tap Tackle (Key L) to challenge cleanly based on timing and angle
              </p>
              <p>
                <strong className="text-white">Slide Tackle:</strong> Swipe Up on Tackle (Key X) to commit to a directional sliding challenge
              </p>
              <p>
                <strong className="text-white">Teammate AI Press:</strong> Hold Team Press (Key E / R) to send an AI teammate to press while you cut passing lanes
              </p>
              <p>
                <strong className="text-white">Press &amp; Switch:</strong> Hold Press (Shift / Key J) · Switch Player (Key Q)
              </p>
              <p>
                <strong className="text-white">Manual Goalkeeper:</strong> Tap GK button (Key G) to control keeper, dive, rush or distribute
              </p>
              <p>
                <strong className="text-white">Penalty Shootout:</strong> Aim with Joystick / WASD + hold Shoot (Space) to strike; pick Dive Left / Stay / Dive Right (Keys A / S / D) to save
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
