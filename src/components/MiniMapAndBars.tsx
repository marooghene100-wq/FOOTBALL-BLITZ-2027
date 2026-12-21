import React from 'react';
import type { HudSnapshot } from '../game/types';
import { TeamCrest } from './TeamCrest';

interface MiniMapAndBarsProps {
  hud: HudSnapshot;
  compact?: boolean;
}

export const MiniMapAndBars: React.FC<MiniMapAndBarsProps> = ({ hud, compact = false }) => {
  const blueStaminaPct = Math.max(0, Math.min(100, hud.controlledPlayer.stamina));
  const blueStaminaTrailPct = Math.max(blueStaminaPct, Math.min(100, hud.controlledPlayer.staminaTrail));
  const blueStaminaMaxPct = Math.max(
    blueStaminaPct,
    Math.min(100, hud.controlledPlayer.staminaMax ?? 100)
  );
  const blueStaminaColor =
    blueStaminaPct > 45
      ? '#4ade80'
      : blueStaminaPct > 22
        ? '#facc15'
        : '#ef4444';

  const redStaminaPct = Math.max(0, Math.min(100, hud.activeRedPlayer.stamina));
  const redStaminaMaxPct = Math.max(
    redStaminaPct,
    Math.min(100, hud.activeRedPlayer.staminaMax ?? 100)
  );
  const redStaminaColor =
    redStaminaPct > 45 ? '#f97316' : redStaminaPct > 22 ? '#facc15' : '#ef4444';

  return (
    <div
      className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-2 ${
        compact ? 'px-3 pb-1.5' : 'px-2.5 pb-2 sm:px-5 sm:pb-3'
      }`}
    >
      {/* Bottom-Left Controlled Blue Player Bar (matches reference's crest + number + name + stamina) */}
      <div className="flex items-center min-w-0">
        <div className="relative z-10 -mr-3 shrink-0">
          <TeamCrest
            team="blue"
            visual={hud.teams.blue}
            size={40}
            className={compact ? 'w-8 h-8 drop-shadow-md' : 'w-8 h-8 sm:w-10 sm:h-10 drop-shadow-md'}
          />
        </div>
        <div
          className={`rounded-r-md border border-white/15 bg-[#121924]/88 pl-4 pr-2.5 py-1 shadow-lg ${
            compact ? 'w-[144px]' : 'w-[132px] sm:w-[215px] sm:py-1.5'
          }`}
        >
          <div className="flex items-center gap-1.5 truncate">
            <span className={`font-clock font-bold text-slate-300 tabular-nums ${compact ? 'text-xs' : 'text-xs sm:text-sm'}`}>
              {hud.controlledPlayer.number}
            </span>
            <span className={`truncate font-bold text-white ${compact ? 'text-xs' : 'text-xs sm:text-sm'}`}>
              {hud.controlledPlayer.name}
            </span>
            {hud.controlledPlayer.overall !== undefined && !compact && (
              <span className="ml-auto shrink-0 rounded bg-sky-400/20 px-1 py-0.5 font-clock text-[10px] font-bold text-sky-200 tabular-nums">
                {hud.controlledPlayer.overall}
              </span>
            )}
            {hud.controlledPlayer.yellowCards > 0 && (
              <span
                className="inline-block h-3 w-2 shrink-0 rounded-[1px] border border-black/40 bg-[#facc15]"
                title="Yellow card"
                aria-label="Booked with yellow card"
              />
            )}
          </div>
          {/* Stamina Bar with smooth linear interpolation, trailing drain indicator, and match-wear ceiling */}
          <div
            className="relative mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15"
            data-testid="blue-stamina-bar"
          >
            {blueStaminaMaxPct < 99.5 && (
              <div
                className="absolute inset-y-0 right-0 bg-black/50 border-l border-white/30"
                style={{ width: `${100 - blueStaminaMaxPct}%` }}
                title={`Recoverable Stamina Ceiling: ${Math.round(blueStaminaMaxPct)}%`}
              />
            )}
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-white/45 transition-[width] duration-100 ease-linear"
              style={{ width: `${blueStaminaTrailPct}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 rounded-full transition-[width,background-color] duration-100 ease-linear"
              style={{
                width: `${blueStaminaPct}%`,
                backgroundColor: blueStaminaColor,
              }}
            />
          </div>
        </div>
      </div>

      {/* Bottom-Center Live Pitch Mini-Map (matches reference radar) */}
      <div
        className="shrink-0 rounded border border-white/45 bg-[#1b3a12]/76 p-1 shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
        data-testid="minimap"
        aria-label="Live pitch radar"
      >
        <svg
          viewBox="0 0 160 96"
          className={`block ${
            compact
              ? 'h-[56px] w-[94px]'
              : 'h-[52px] w-[86px] sm:h-[82px] sm:w-[138px] md:h-[94px] md:w-[158px]'
          }`}
        >
          {/* Pitch outline & markings */}
          <rect x="2" y="2" width="156" height="92" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="1.2" />
          <line x1="80" y1="2" x2="80" y2="94" stroke="rgba(255,255,255,0.62)" strokeWidth="1" />
          <circle cx="80" cy="48" r="14" fill="none" stroke="rgba(255,255,255,0.62)" strokeWidth="1" />
          <rect x="2" y="24" width="22" height="48" fill="none" stroke="rgba(255,255,255,0.58)" strokeWidth="1" />
          <rect x="136" y="24" width="22" height="48" fill="none" stroke="rgba(255,255,255,0.58)" strokeWidth="1" />

          {/* Players (22-player 11v11 radar) */}
          {hud.minimapPlayers.map((p) => {
            const cx = 4 + p.x * 152;
            const cy = 4 + p.y * 88;
            return (
              <g key={p.id}>
                {p.isControlled && (
                  <circle cx={cx} cy={cy} r="4.8" fill="none" stroke="#38e8ff" strokeWidth="1.35" />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={p.isControlled ? 2.9 : 2.2}
                  fill={p.isGk ? '#1e293b' : p.team === 'blue' ? hud.teams.blue.accent : hud.teams.red.accent}
                  stroke="#ffffff"
                  strokeWidth={p.isGk ? 1.0 : 0.6}
                />
              </g>
            );
          })}

          {/* Ball */}
          <circle
            cx={4 + hud.minimapBall.x * 152}
            cy={4 + hud.minimapBall.y * 88}
            r="2.4"
            fill="#fde047"
            stroke="#0f172a"
            strokeWidth="0.8"
          />
        </svg>
      </div>

      {/* Bottom-Right Opponent Info Bar */}
      <div className="flex items-center min-w-0">
        <div
          className={`rounded-l-md border border-white/15 bg-[#121924]/88 pl-2.5 pr-4 py-1 shadow-lg text-right ${
            compact ? 'w-[144px]' : 'w-[132px] sm:w-[215px] sm:py-1.5'
          }`}
        >
          <div className="flex items-center justify-end gap-1.5 truncate">
            {hud.activeRedPlayer.yellowCards > 0 && (
              <span
                className="inline-block h-3 w-2 shrink-0 rounded-[1px] border border-black/40 bg-[#facc15]"
                title="Yellow card"
                aria-label="Booked with yellow card"
              />
            )}
            {hud.activeRedPlayer.overall !== undefined && !compact && (
              <span className="mr-auto shrink-0 rounded bg-red-400/20 px-1 py-0.5 font-clock text-[10px] font-bold text-red-200 tabular-nums">
                {hud.activeRedPlayer.overall}
              </span>
            )}
            <span className={`font-clock font-bold text-slate-300 tabular-nums ${compact ? 'text-xs' : 'text-xs sm:text-sm'}`}>
              {hud.activeRedPlayer.number}
            </span>
            <span className={`truncate font-bold text-white ${compact ? 'text-xs' : 'text-xs sm:text-sm'}`}>
              {hud.activeRedPlayer.name}
            </span>
          </div>
          <div
            className="relative mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15"
            data-testid="red-stamina-bar"
          >
            {redStaminaMaxPct < 99.5 && (
              <div
                className="absolute inset-y-0 left-0 bg-black/50 border-r border-white/30"
                style={{ width: `${100 - redStaminaMaxPct}%` }}
              />
            )}
            <div
              className="absolute inset-y-0 right-0 rounded-full transition-[width,background-color] duration-100 ease-linear"
              style={{
                width: `${redStaminaPct}%`,
                backgroundColor: redStaminaColor,
              }}
            />
          </div>
        </div>
        <div className="relative z-10 -ml-3 shrink-0">
          <TeamCrest
            team="red"
            visual={hud.teams.red}
            size={40}
            className={compact ? 'w-8 h-8 drop-shadow-md' : 'w-8 h-8 sm:w-10 sm:h-10 drop-shadow-md'}
          />
        </div>
      </div>
    </div>
  );
};
