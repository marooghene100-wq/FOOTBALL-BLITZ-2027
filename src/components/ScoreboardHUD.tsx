import React from 'react';
import { Music, RotateCw, Volume2, VolumeX } from 'lucide-react';
import type { HudSnapshot } from '../game/types';
import { TeamCrest, TrophyIcon } from './TeamCrest';

interface ScoreboardHUDProps {
  hud: HudSnapshot;
  muted: boolean;
  compact?: boolean;
  showRotateToggle?: boolean;
  rotated?: boolean;
  showMusicButton?: boolean;
  musicOpen?: boolean;
  musicPlaying?: boolean;
  onPause: () => void;
  onToggleMute: () => void;
  onToggleMusicOverlay?: () => void;
  onToggleGoalkeeper: () => void;
  onToggleRotate?: () => void;
}

const WeatherBadge: React.FC<{ weather: HudSnapshot['weather'] }> = ({ weather }) => {
  const colorClass =
    weather.condition === 'rainy'
      ? 'text-sky-300'
      : weather.condition === 'snowy'
        ? 'text-cyan-100'
        : 'text-amber-300';

  return (
    <span
      data-testid="weather-indicator"
      data-weather={weather.condition}
      title={`${weather.label} · Traction ${weather.tractionPct}% · Ball: ${weather.ballFrictionLabel}`}
      className={`inline-flex items-center gap-1 font-display tracking-wider text-xs sm:text-sm leading-none whitespace-nowrap ${colorClass}`}
    >
      {weather.condition === 'sunny' && (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="3.4" fill="currentColor" />
          <path
            d="M8 1.4v2M8 12.6v2M1.4 8h2M12.6 8h2M3.3 3.3l1.4 1.4M11.3 11.3l1.4 1.4M12.7 3.3l-1.4 1.4M4.7 11.3l-1.4 1.4"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      )}
      {weather.condition === 'rainy' && (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M4.3 9.5h7.6a2.6 2.6 0 0 0 .3-5.18A3.8 3.8 0 0 0 4.9 3.6 2.9 2.9 0 0 0 4.3 9.5Z"
            fill="currentColor"
          />
          <path
            d="M5.4 11.5l-.9 2.3M8.5 11.5l-.9 2.3M11.6 11.5l-.9 2.3"
            stroke="currentColor"
            strokeWidth="1.45"
            strokeLinecap="round"
          />
        </svg>
      )}
      {weather.condition === 'snowy' && (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M8 1.6v12.8M2.4 4.8l11.2 6.4M13.6 4.8L2.4 11.2"
            stroke="currentColor"
            strokeWidth="1.45"
            strokeLinecap="round"
          />
          <circle cx="8" cy="8" r="1.4" fill="currentColor" />
        </svg>
      )}
      <span>{weather.label}</span>
    </span>
  );
};

export const ScoreboardHUD: React.FC<ScoreboardHUDProps> = ({
  hud,
  muted,
  compact = false,
  showRotateToggle = false,
  rotated = false,
  showMusicButton = true,
  musicOpen = false,
  musicPlaying = false,
  onPause,
  onToggleMute,
  onToggleMusicOverlay,
  onToggleGoalkeeper,
  onToggleRotate,
}) => {
  const isGkControlled =
    hud.controlMode === 'goalkeeper' ||
    hud.controlMode === 'goalkeeper_defend' ||
    hud.gkManualSelected;

  const subBanner = hud.substitutionBanner ?? null;
  const injuryAssessment = hud.injuryAssessment ?? null;
  const periodDisplay =
    hud.phase === 'PENALTY_SHOOTOUT'
      ? 'PENALTIES'
      : hud.extraTimePeriod === 1
        ? 'ET · 1ST'
        : hud.extraTimePeriod === 2
          ? 'ET · 2ND'
          : hud.half === 1
            ? '1ST HALF'
            : '2ND HALF';
  const shootout = hud.phase === 'PENALTY_SHOOTOUT' ? hud.penaltyShootout ?? null : null;

  return (
    <>
    <div
      className={`pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between ${
        compact ? 'px-2.5 pt-2' : 'px-2.5 pt-2 sm:px-4 sm:pt-3'
      }`}
    >
      {/* Top-Left Broadcast Scoreboard & Objective Strip (matches reference layout) */}
      <div className="flex flex-col gap-1.5">
        <div
          className="flex items-center rounded-md border border-white/15 bg-[#121924]/92 shadow-[0_6px_20px_rgba(0,0,0,0.45)]"
          data-testid="scoreboard"
        >
          {/* Home Crest & Code */}
          <div className={`flex items-center gap-1.5 pl-1.5 pr-2 py-1 ${compact ? '' : 'sm:gap-2 sm:pl-2 sm:pr-2.5'}`}>
            <TeamCrest team="blue" visual={hud.teams.blue} size={28} className={compact ? 'w-6 h-6 shrink-0' : 'w-6 h-6 sm:w-7 sm:h-7 shrink-0'} />
            <span className={`font-display font-extrabold tracking-wide text-white leading-none ${compact ? 'text-base' : 'text-base sm:text-xl'}`}>
              {hud.teams.blue.code}
            </span>
            {hud.blueActivePlayers < 11 && (
              <span
                className="flex items-center gap-0.5 rounded bg-red-600/90 px-1 py-0.5 text-[10px] font-extrabold text-white leading-none tabular-nums"
                title={`${hud.teams.blue.name} playing with ${hud.blueActivePlayers} players`}
                data-testid="blue-red-card-count"
              >
                <span className="inline-block h-2.5 w-1.5 rounded-[1px] bg-red-200" aria-hidden="true" />
                {hud.blueActivePlayers}
              </span>
            )}
          </div>

          {/* Crisp White Score Box */}
          <div
            className={`flex items-center justify-center bg-[#f8fafc] px-2.5 py-1 text-[#0f172a] font-display font-extrabold tabular-nums leading-none ${
              compact ? 'text-lg min-w-[54px]' : 'text-lg sm:text-2xl sm:px-3.5 sm:py-1.5 min-w-[54px] sm:min-w-[68px]'
            }`}
            data-testid="score-readout"
          >
            {hud.scoreBlue} - {hud.scoreRed}
          </div>

          {/* Away Code & Crest */}
          <div className={`flex items-center gap-1.5 pl-2 pr-1.5 py-1 ${compact ? '' : 'sm:gap-2 sm:pl-2.5 sm:pr-2'}`}>
            {hud.redActivePlayers < 11 && (
              <span
                className="flex items-center gap-0.5 rounded bg-red-600/90 px-1 py-0.5 text-[10px] font-extrabold text-white leading-none tabular-nums"
                title={`${hud.teams.red.name} playing with ${hud.redActivePlayers} players`}
                data-testid="red-red-card-count"
              >
                <span className="inline-block h-2.5 w-1.5 rounded-[1px] bg-red-200" aria-hidden="true" />
                {hud.redActivePlayers}
              </span>
            )}
            <span className={`font-display font-extrabold tracking-wide text-white leading-none ${compact ? 'text-base' : 'text-base sm:text-xl'}`}>
              {hud.teams.red.code}
            </span>
            <TeamCrest team="red" visual={hud.teams.red} size={28} className={compact ? 'w-6 h-6 shrink-0' : 'w-6 h-6 sm:w-7 sm:h-7 shrink-0'} />
          </div>

          {/* Match Clock + Fourth-Official Stoppage Time Board */}
          <div
            className={`flex items-center gap-1.5 border-l border-white/15 bg-[#0b1018]/90 px-2.5 py-1 rounded-r-md font-clock font-bold text-white leading-none tabular-nums ${
              compact ? 'text-sm' : 'text-sm sm:text-lg sm:px-3.5 sm:py-1.5'
            }`}
            data-testid="match-clock"
          >
            <span>{hud.clockText}</span>
            {hud.inStoppageTime && hud.addedTimeMinutes !== null && (
              <span
                data-testid="stoppage-time-badge"
                className="rounded bg-emerald-500/25 border border-emerald-400/55 px-1.5 py-0.5 text-[10px] sm:text-xs font-extrabold text-emerald-300 leading-none"
                title={`Minimum ${hud.addedTimeMinutes} minute${hud.addedTimeMinutes === 1 ? '' : 's'} of added time`}
              >
                +{hud.addedTimeMinutes}
              </span>
            )}
          </div>
        </div>

        {/* Compact Match Objective, Half & Live Weather Strip */}
        {hud.playerCareer ? (
          <div
            data-testid="pc-live-hud-strip"
            className="flex flex-wrap items-center gap-1.5 self-start rounded bg-[#101822]/88 border border-sky-400/35 px-2.5 py-1 text-[11px] sm:text-xs font-semibold text-slate-100 shadow-md"
          >
            <span
              data-testid="pc-live-rating"
              className={`rounded px-1.5 py-0.5 font-clock text-xs font-black tabular-nums leading-none ${
                hud.playerCareer.liveRating >= 7.5
                  ? 'bg-emerald-500/30 text-emerald-200'
                  : hud.playerCareer.liveRating >= 6.4
                    ? 'bg-sky-500/30 text-sky-200'
                    : 'bg-amber-500/30 text-amber-200'
              }`}
            >
              {hud.playerCareer.liveRating.toFixed(1)}
            </span>
            <span className="font-bold text-white whitespace-nowrap">
              {hud.playerCareer.position}
            </span>
            <span className="text-white/35" aria-hidden="true">
              ·
            </span>
            <span
              data-testid="pc-live-objectives-count"
              className="font-bold text-emerald-300 whitespace-nowrap tabular-nums"
            >
              {hud.playerCareer.objectives.filter((o) => o.completed).length}/
              {hud.playerCareer.objectives.length} OBJ
            </span>
            {hud.playerCareer.callingForPass && (
              <>
                <span className="text-white/35" aria-hidden="true">
                  ·
                </span>
                <span
                  data-testid="pc-calling-for-pass"
                  className="rounded bg-amber-400/25 border border-amber-300/60 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-200 whitespace-nowrap"
                >
                  CALLING PASS
                </span>
              </>
            )}
            {hud.subsUsed && (
              <>
                <span className="text-white/35" aria-hidden="true">
                  ·
                </span>
                <span
                  data-testid="pc-live-subs-count"
                  className="font-clock text-[11px] font-bold text-slate-300 whitespace-nowrap tabular-nums"
                >
                  SUBS {hud.subsUsed.blue}/{hud.subsUsed.max}
                </span>
              </>
            )}
            <span className="text-white/35" aria-hidden="true">
              ·
            </span>
            <span className="font-display tracking-wider text-sky-300 text-xs sm:text-sm leading-none">
              {periodDisplay}
            </span>
            <span className="text-white/35" aria-hidden="true">
              ·
            </span>
            <WeatherBadge weather={hud.weather} />
          </div>
        ) : (
          <div className="flex items-center gap-2 self-start rounded bg-[#101822]/82 border border-white/12 px-2.5 py-1 text-[11px] sm:text-xs font-semibold text-slate-100 shadow-md">
            <TrophyIcon size={15} />
            <span className="whitespace-nowrap">
              {hud.matchRules === 'knockout' ? 'Knockout' : 'Win the match'}
            </span>
            <span className="text-white/35" aria-hidden="true">
              ·
            </span>
            <span className="font-display tracking-wider text-sky-300 text-xs sm:text-sm leading-none">
              {periodDisplay}
            </span>
            {hud.teammatePressing && (
              <>
                <span className="text-white/35" aria-hidden="true">
                  ·
                </span>
                <span
                  data-testid="teammate-press-indicator"
                  className="font-display tracking-wider text-amber-300 text-xs sm:text-sm leading-none whitespace-nowrap"
                >
                  TEAM PRESS
                </span>
              </>
            )}
            <span className="text-white/35" aria-hidden="true">
              ·
            </span>
            <WeatherBadge weather={hud.weather} />
          </div>
        )}
      </div>

      {/* Non-Obstructive Center-Top Referee / Set-Piece / Save Callout */}
      {hud.refereeNotice ? (
        <div
          data-testid="referee-notice"
          className={`flex items-center gap-2 rounded-md border bg-[#0f1726]/92 shadow-[0_6px_20px_rgba(0,0,0,0.5)] ${
            hud.refereeNotice.card === 'red'
              ? 'border-red-500/70'
              : hud.refereeNotice.card === 'yellow'
                ? 'border-amber-400/70'
                : 'border-white/25'
          } ${compact ? 'px-2.5 py-1' : 'px-3 py-1 sm:px-4 sm:py-1.5'}`}
        >
          {hud.refereeNotice.card && (
            <span
              className={`inline-block shrink-0 rounded-[2px] border border-black/40 shadow-sm ${
                compact ? 'h-4 w-2.5' : 'h-4 w-2.5 sm:h-5 sm:w-3.5'
              } ${hud.refereeNotice.card === 'red' ? 'bg-[#ef4444]' : 'bg-[#facc15]'}`}
              aria-hidden="true"
            />
          )}
          <div className="flex flex-col leading-tight">
            <span
              className={`font-display font-extrabold tracking-wider text-white ${
                compact ? 'text-xs' : 'text-xs sm:text-base'
              }`}
            >
              {hud.refereeNotice.title}
            </span>
            {hud.refereeNotice.subtitle && (
              <span
                className={`font-semibold text-slate-300 ${
                  compact ? 'text-[10px]' : 'text-[10px] sm:text-xs'
                }`}
              >
                {hud.refereeNotice.subtitle}
              </span>
            )}
          </div>
        </div>
      ) : (
        hud.saveCallout && (
          <div className="hidden sm:flex items-center rounded-md border border-sky-400/50 bg-[#0c1a2c]/92 px-4 py-1.5 font-display text-lg font-extrabold tracking-wider text-sky-200 shadow-lg">
            {hud.saveCallout}
          </div>
        )
      )}

      {/* Top-Right Utility Controls */}
      <div className="pointer-events-auto flex items-center gap-2">
        {!hud.playerCareer && (
          <button
            type="button"
            tabIndex={-1}
            data-testid="gk-toggle-btn"
            aria-label={isGkControlled ? 'Release Goalkeeper' : 'Control Goalkeeper'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleGoalkeeper();
            }}
            className={`flex items-center justify-center rounded-md border font-display font-extrabold tracking-wider active:scale-95 transition-all shadow-md cursor-pointer ${
              isGkControlled
                ? 'border-emerald-300 bg-emerald-500/90 text-[#052010]'
                : 'border-white/20 bg-[#151e2c]/90 text-emerald-300 hover:bg-[#1e2a3d]'
            } ${compact ? 'h-9 px-2 text-xs' : 'h-10 px-2.5 text-sm sm:h-11 sm:px-3 sm:text-base'}`}
          >
            GK
          </button>
        )}

        {showRotateToggle && onToggleRotate && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={rotated ? 'Switch to portrait view' : 'Rotate to landscape view'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleRotate();
            }}
            className={`flex items-center justify-center rounded-md border border-white/20 bg-[#151e2c]/90 text-sky-300 hover:bg-[#1e2a3d] active:scale-95 transition-transform shadow-md cursor-pointer ${
              compact ? 'h-9 w-9' : 'h-10 w-10 sm:h-11 sm:w-11'
            }`}
          >
            <RotateCw className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        )}

        {showMusicButton && onToggleMusicOverlay && (
          <button
            type="button"
            tabIndex={-1}
            data-testid="match-music-btn"
            aria-label={musicOpen ? 'Close Music Player' : 'Open Music Player'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMusicOverlay();
            }}
            className={`flex items-center justify-center rounded-md border active:scale-95 transition-transform shadow-md cursor-pointer ${
              musicOpen
                ? 'border-emerald-300 bg-emerald-500/85 text-[#052010]'
                : musicPlaying
                  ? 'border-emerald-400/55 bg-[#151e2c]/90 text-emerald-300 hover:bg-[#1e2a3d]'
                  : 'border-white/20 bg-[#151e2c]/90 text-slate-200 hover:bg-[#1e2a3d]'
            } ${compact ? 'h-9 w-9' : 'h-10 w-10 sm:h-11 sm:w-11'}`}
          >
            <Music className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        )}

        <button
          type="button"
          tabIndex={-1}
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className={`flex items-center justify-center rounded-md border border-white/20 bg-[#151e2c]/90 text-slate-200 hover:bg-[#1e2a3d] active:scale-95 transition-transform shadow-md cursor-pointer ${
            compact ? 'h-9 w-9' : 'h-10 w-10 sm:h-11 sm:w-11'
          }`}
        >
          {muted ? <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" /> : <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />}
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Pause match"
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          className={`flex items-center justify-center rounded-md border border-white/25 bg-[#1a2436]/92 text-white hover:bg-[#24324a] active:scale-95 transition-transform shadow-md cursor-pointer ${
            compact ? 'h-9 w-9' : 'h-10 w-10 sm:h-11 sm:w-11'
          }`}
        >
          <svg width="15" height="17" viewBox="0 0 16 18" fill="currentColor" aria-hidden="true">
            <rect x="1.5" y="1" width="4.5" height="16" rx="1.2" />
            <rect x="10" y="1" width="4.5" height="16" rx="1.2" />
          </svg>
        </button>
      </div>
    </div>

    {/* Broadcast Live Penalty Shootout Scoreboard Strip */}
    {shootout && (
      <div
        data-testid="penalty-shootout-hud"
        className="pointer-events-none absolute left-1/2 top-14 sm:top-4 z-25 -translate-x-1/2 flex flex-col items-center gap-1 rounded-lg border border-amber-300/40 bg-[#0b1320]/94 px-3.5 py-2 shadow-[0_10px_28px_rgba(0,0,0,0.6)]"
      >
        <div className="flex items-center gap-3 text-xs sm:text-sm font-display font-extrabold tracking-wider">
          <span className="text-amber-300 uppercase">
            {shootout.suddenDeath ? `SUDDEN DEATH · KICK ${shootout.round}` : `PENALTY SHOOTOUT · ROUND ${shootout.round}/5`}
          </span>
          <span className="text-white/30">·</span>
          <span className="font-clock text-white tabular-nums">
            {hud.teams.blue.code} {shootout.blueScore} - {shootout.redScore} {hud.teams.red.code}
          </span>
        </div>

        <div className="flex items-center gap-4">
          {/* Blue Kicks */}
          <div className="flex items-center gap-1" aria-label="Home penalties">
            {Array.from({ length: Math.max(5, shootout.blueHistory.length) }).map((_, i) => {
              const res = shootout.blueHistory[i];
              return (
                <span
                  key={`b-${i}`}
                  className={`h-3 w-3 rounded-full border ${
                    res === 'goal'
                      ? 'border-emerald-300 bg-emerald-400'
                      : res === 'saved' || res === 'missed'
                        ? 'border-rose-300 bg-rose-500'
                        : 'border-sky-300/45 bg-transparent'
                  }`}
                />
              );
            })}
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">VS</span>
          {/* Red Kicks */}
          <div className="flex items-center gap-1" aria-label="Away penalties">
            {Array.from({ length: Math.max(5, shootout.redHistory.length) }).map((_, i) => {
              const res = shootout.redHistory[i];
              return (
                <span
                  key={`r-${i}`}
                  className={`h-3 w-3 rounded-full border ${
                    res === 'goal'
                      ? 'border-emerald-300 bg-emerald-400'
                      : res === 'saved' || res === 'missed'
                        ? 'border-rose-300 bg-rose-500'
                        : 'border-rose-300/45 bg-transparent'
                  }`}
                />
              );
            })}
          </div>
        </div>

        <div className="text-[11px] sm:text-xs font-semibold text-slate-200 whitespace-nowrap">
          {shootout.stage === 'result' ? (
            <span className="font-display text-sm font-extrabold tracking-wider text-amber-300">
              {shootout.lastOutcomeText}
            </span>
          ) : shootout.isUserKicking ? (
            <span>
              <strong className="text-sky-300">{shootout.shooterName}</strong> — Aim &amp; Shoot
            </span>
          ) : (
            <span>
              <strong className="text-emerald-300">{shootout.gkName}</strong> — Pick Dive ({shootout.userDiveChoice.toUpperCase()})
            </span>
          )}
        </div>
      </div>
    )}

    {/* Broadcast Live Substitution Banner */}
    {subBanner && (
      <div
        data-testid="match-substitution-banner"
        className="pointer-events-none absolute left-1/2 top-16 sm:top-20 z-20 -translate-x-1/2 flex items-center gap-3 rounded-md border border-white/20 bg-[#0d1624]/95 px-3.5 py-2 shadow-[0_10px_28px_rgba(0,0,0,0.6)]"
      >
        <span
          className={`h-8 w-1.5 rounded-xs shrink-0 ${
            subBanner.team === 'blue' ? 'bg-sky-400' : 'bg-rose-400'
          }`}
          aria-hidden="true"
        />
        <div className="flex flex-col leading-tight min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-display text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-amber-300">
              SUBSTITUTION · {subBanner.minute}&apos;
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {subBanner.reasonLabel}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs sm:text-sm font-extrabold">
            <span className="text-emerald-300 tabular-nums">
              ▲ #{subBanner.playerInNumber} {subBanner.playerInName}
            </span>
            <span className="text-rose-300 tabular-nums">
              ▼ #{subBanner.playerOutNumber} {subBanner.playerOutName}
            </span>
          </div>
        </div>
      </div>
    )}

    {/* Non-Graphic Medical Assessment Banner */}
    {injuryAssessment && (
      <div
        data-testid="match-injury-assessment-banner"
        className="pointer-events-none absolute left-1/2 top-28 sm:top-32 z-20 -translate-x-1/2 flex items-center gap-3 rounded-md border border-amber-400/60 bg-[#141a24]/95 px-4 py-2 shadow-[0_10px_28px_rgba(0,0,0,0.65)]"
      >
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-rose-600 text-white font-black text-base leading-none"
          aria-hidden="true"
        >
          +
        </span>
        <div className="flex flex-col leading-tight">
          <span className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider text-amber-200">
            MEDICAL CHECK · {injuryAssessment.playerName}
          </span>
          <span className="text-[11px] sm:text-xs font-semibold text-slate-200">
            {injuryAssessment.injuryLabel} ({injuryAssessment.severity.toUpperCase()}) ·{' '}
            {injuryAssessment.outcome === 'forced_substitution'
              ? 'Preparing Forced Substitution'
              : 'Clearing to Continue'}
          </span>
        </div>
      </div>
    )}
    </>
  );
};
