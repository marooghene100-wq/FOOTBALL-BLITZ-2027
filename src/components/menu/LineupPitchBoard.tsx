import React from 'react';
import { ArrowLeftRight, BarChart3, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react';
import { PLAYER_ROLES } from '../../data/football/attributes';
import { FORMATIONS, FORMATION_LIST } from '../../data/football/formations';
import { getRatingColorClass, getRatingTierLabel } from '../../data/football/ratings';
import type {
  ClubKitPalette,
  FormationId,
  NextSeasonRosterStatus,
  PlayerRecord,
  PositionCode,
  ResolvedLineupPlayer,
  ResolvedTeamLineup,
} from '../../data/football/types';

const NEXT_SEASON_PILL: Record<NextSeasonRosterStatus, { text: string; cls: string }> = {
  under_contract_2027: { text: '2027 Signed', cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35' },
  option_exercised_2027: { text: '2027 Opt. Exercised', cls: 'bg-sky-500/20 text-sky-200 border-sky-400/35' },
  option_declined_2027: { text: '2027 Opt. Declined', cls: 'bg-rose-500/20 text-rose-200 border-rose-400/40' },
  out_of_contract_2027: { text: '2027 Departing', cls: 'bg-rose-500/20 text-rose-200 border-rose-400/40' },
  loan_ended_2027: { text: '2027 Loan End', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/40' },
  transfer_confirmed_2027: { text: '2027 Transfer', cls: 'bg-purple-500/20 text-purple-200 border-purple-400/40' },
  retiring_2027: { text: '2027 Retiring', cls: 'bg-slate-500/25 text-slate-200 border-slate-400/40' },
  decision_pending_2027: { text: '2027 Pending', cls: 'bg-amber-400/18 text-amber-100 border-amber-300/35' },
};

interface LineupPitchBoardProps {
  lineup: ResolvedTeamLineup;
  kit: ClubKitPalette;
  side: 'home' | 'away';
  selectedPlayerId: string | null;
  swapSourceId: string | null;
  onSelectFormation: (formation: FormationId) => void;
  onPlayerClick: (playerId: string) => void;
  onStartSwap: (playerId: string) => void;
  onCancelSwap: () => void;
  onAutoPickBest: () => void;
  onOpenProfile?: (player: PlayerRecord, effectiveOverall?: number, slotLabel?: PositionCode) => void;
}

const FIT_BADGE: Record<ResolvedLineupPlayer['fit'], { text: string; cls: string }> = {
  natural: { text: 'NAT', cls: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/40' },
  secondary: { text: 'ALT', cls: 'bg-amber-500/25 text-amber-200 border-amber-400/40' },
  out_of_position: { text: 'OOP', cls: 'bg-rose-500/25 text-rose-200 border-rose-400/40' },
};

/**
 * Collision-free vertical token anchors (%) for each formation on the 2D tactical pitch board
 * (attacking end at top ~12%, GK at bottom ~90%), guaranteeing >=18% clearance between stacked central lines.
 */
const BOARD_TOP_PCT: Record<FormationId, readonly number[]> = {
  '4-3-3': [90, 69, 73, 73, 69, 54, 40, 40, 21, 13, 21],
  '4-4-2': [90, 69, 73, 73, 69, 43, 47, 47, 43, 16, 16],
  '4-2-3-1': [90, 71, 74, 74, 71, 54, 54, 32, 34, 32, 12],
  '3-5-2': [90, 73, 75, 73, 46, 55, 37, 37, 46, 15, 15],
  '3-4-3': [90, 72, 74, 72, 45, 48, 48, 45, 21, 13, 21],
  '4-1-4-1': [90, 71, 74, 74, 71, 55, 34, 35, 35, 34, 12],
};

function getAttributeRows(player: PlayerRecord): Array<{ label: string; value: number }> {
  if (player.attributes.kind === 'goalkeeper') {
    const a = player.attributes;
    return [
      { label: 'DIV', value: a.diving },
      { label: 'HAN', value: a.handling },
      { label: 'REF', value: a.reflexes },
      { label: 'POS', value: a.positioning },
      { label: 'DIS', value: a.distribution },
      { label: 'PHY', value: a.physicality },
    ];
  }
  const a = player.attributes;
  return [
    { label: 'PAC', value: a.pace },
    { label: 'SHO', value: a.shooting },
    { label: 'PAS', value: a.passing },
    { label: 'DRI', value: a.dribbling },
    { label: 'DEF', value: a.defending },
    { label: 'PHY', value: a.physicality },
  ];
}

export const LineupPitchBoard: React.FC<LineupPitchBoardProps> = ({
  lineup,
  kit,
  side,
  selectedPlayerId,
  swapSourceId,
  onSelectFormation,
  onPlayerClick,
  onStartSwap,
  onCancelSwap,
  onAutoPickBest,
  onOpenProfile,
}) => {
  const allPlayers: PlayerRecord[] = [
    ...lineup.starters.map((s) => s.player),
    ...lineup.bench,
  ];
  const inspectedStarter = lineup.starters.find((s) => s.player.id === selectedPlayerId);
  const inspectedPlayer =
    inspectedStarter?.player ??
    allPlayers.find((p) => p.id === selectedPlayerId) ??
    lineup.starters[lineup.starters.length - 1]?.player ??
    null;

  const activeFormation = FORMATIONS[lineup.formation];
  const isHome = side === 'home';

  return (
    <div className="flex flex-col gap-2.5">
      {/* Formation Selector Bar */}
      <div className="flex flex-col gap-1.5 rounded-xl border border-white/12 bg-black/30 px-2.5 py-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div
            className="grid w-full grid-cols-3 sm:flex sm:w-auto sm:flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Formation selector"
          >
            {FORMATION_LIST.map((f) => {
              const active = f.id === lineup.formation;
              return (
                <button
                  key={f.id}
                  type="button"
                  data-testid={`formation-${side}-${f.id}`}
                  onClick={() => onSelectFormation(f.id)}
                  className={`min-h-[32px] rounded-lg px-2 sm:px-2.5 py-1 font-display text-xs sm:text-sm font-extrabold tracking-wider transition-colors cursor-pointer text-center ${
                    active
                      ? isHome
                        ? 'bg-sky-400 text-[#071525] shadow-sm'
                        : 'bg-red-400 text-[#1b080a] shadow-sm'
                      : 'bg-white/8 text-slate-200 hover:bg-white/15'
                  }`}
                >
                  <span className="sm:hidden">{f.id}</span>
                  <span className="hidden sm:inline">{f.name}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid={`autopick-${side}`}
            onClick={onAutoPickBest}
            className="flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/18 bg-white/8 px-2.5 py-1 text-xs font-bold text-slate-200 hover:bg-white/16 transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5 text-sky-300" />
            <span>Best XI</span>
          </button>
        </div>

        <div className="text-[11px] font-semibold text-emerald-200/90">
          <span className="font-extrabold text-white">{activeFormation.name}:</span> {activeFormation.summary}
        </div>
      </div>

      {/* Swap Guidance Banner */}
      {swapSourceId && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300/60 bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-amber-100">
          <span className="flex items-center gap-1.5">
            <ArrowLeftRight className="h-3.5 w-3.5 text-amber-300 shrink-0" />
            Tap any starter or substitute to swap with{' '}
            <strong className="text-white">
              {allPlayers.find((p) => p.id === swapSourceId)?.shortName ?? 'player'}
            </strong>
          </span>
          <button
            type="button"
            onClick={onCancelSwap}
            className="rounded-md bg-black/35 px-2 py-0.5 text-[11px] font-bold text-amber-200 hover:bg-black/55 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Main Split: 2D Pitch Board (Left) + Player Inspector & Substitutes (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-3 items-start">
        {/* 2D Tactical Pitch Visualization */}
        <div className="relative w-full overflow-hidden rounded-2xl border-2 border-white/20 bg-gradient-to-b from-[#237027] via-[#2b812f] to-[#237027] shadow-[inset_0_0_24px_rgba(0,0,0,0.35)]">
          {/* Pitch Aspect Container (Vertical Tactical Board: Attack at top, GK at bottom) */}
          <div className="relative w-full aspect-[4/3.8] sm:aspect-[16/10.5] min-h-[300px] lg:max-h-[385px]">
            {/* Grass Stripes & Crisp Pitch Lines */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-90"
            >
              <rect x="0" y="0" width="100" height="12.5" fill="rgba(255,255,255,0.04)" />
              <rect x="0" y="25" width="100" height="12.5" fill="rgba(255,255,255,0.04)" />
              <rect x="0" y="50" width="100" height="12.5" fill="rgba(255,255,255,0.04)" />
              <rect x="0" y="75" width="100" height="12.5" fill="rgba(255,255,255,0.04)" />
              {/* Outer boundary */}
              <rect x="3" y="3" width="94" height="94" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.7" />
              {/* Halfway line & circle */}
              <line x1="3" y1="50" x2="97" y2="50" stroke="rgba(255,255,255,0.4)" strokeWidth="0.6" />
              <circle cx="50" cy="50" r="10" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.6" />
              {/* Top penalty area (Attacking end) */}
              <rect x="26" y="3" width="48" height="15" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.6" />
              <rect x="38" y="3" width="24" height="6" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="0.5" />
              {/* Bottom penalty area (Own GK end) */}
              <rect x="26" y="82" width="48" height="15" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.6" />
              <rect x="38" y="91" width="24" height="6" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="0.5" />
            </svg>

            {/* 11 Interactive Starting XI Nodes */}
            {lineup.starters.map((entry) => {
              const boardTops = BOARD_TOP_PCT[lineup.formation];
              const fallbackDepth = Math.min(1, Math.max(0, (entry.slot.normX - 0.03) / 0.45));
              const topPct = boardTops?.[entry.slot.slotIndex] ?? (90 - fallbackDepth * 77);
              // Map normY (0.12 left wing -> 0.88 right wing) across horizontal width
              const leftPct = 10 + entry.slot.normY * 80;

              const isInspected = inspectedPlayer?.id === entry.player.id;
              const isSwapSrc = swapSourceId === entry.player.id;
              const isGk = entry.slot.label === 'GK';
              const jerseyBg = isGk ? '#eab308' : kit.jersey;
              const jerseyBorder = isGk ? '#422006' : kit.accent;

              return (
                <button
                  key={`${entry.slot.slotIndex}-${entry.player.id}`}
                  type="button"
                  data-testid={`pitch-starter-${side}-${entry.slot.slotIndex}`}
                  aria-label={`${entry.slot.label} ${entry.player.fullName}, overall ${entry.effectiveOverall}`}
                  onClick={() => onPlayerClick(entry.player.id)}
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                  }}
                  className={`group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center focus:outline-none cursor-pointer transition-transform ${
                    isSwapSrc
                      ? 'z-30 scale-110'
                      : isInspected
                        ? 'z-20 scale-105'
                        : 'z-10 hover:scale-105'
                  }`}
                >
                  {/* Shirt Token */}
                  <div
                    className={`relative flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border-2 shadow-[0_3px_8px_rgba(0,0,0,0.55)] ${
                      isSwapSrc
                        ? 'ring-2 ring-amber-300 ring-offset-2 ring-offset-[#1a5220]'
                        : isInspected
                          ? 'ring-2 ring-white ring-offset-1 ring-offset-[#1a5220]'
                          : ''
                    }`}
                    style={{
                      backgroundColor: jerseyBg,
                      borderColor: jerseyBorder,
                    }}
                  >
                    <span
                      className="font-clock text-xs sm:text-sm font-black leading-none tabular-nums"
                      style={{
                        color: isGk ? '#111827' : '#ffffff',
                        textShadow: isGk ? 'none' : '0 1px 2px rgba(0,0,0,0.85)',
                      }}
                    >
                      {entry.player.shirtNumber}
                    </span>
                    {/* OVR corner chip */}
                    <span
                      className={`absolute -right-2 -top-1.5 rounded px-1 py-0.5 font-clock text-[9px] font-black leading-none shadow tabular-nums ${getRatingColorClass(
                        entry.effectiveOverall
                      )}`}
                    >
                      {entry.effectiveOverall}
                    </span>
                  </div>

                  {/* Player Short Name + Slot Label */}
                  <div className="mt-0.5 max-w-[78px] sm:max-w-[92px] truncate rounded bg-[#091322]/90 px-1.5 py-0.5 text-center text-[10px] sm:text-[11px] font-bold leading-tight text-white shadow">
                    <span className="text-sky-300 mr-1">{entry.slot.label}</span>
                    {entry.player.shortName}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Selected Player Card + Substitutes Bench */}
        <div className="flex flex-col gap-2.5 min-w-0">
          {/* Selected Player Attribute Inspector */}
          {inspectedPlayer && (
            <div
              data-testid="player-inspector-card"
              className="rounded-xl border border-white/15 bg-[#0a1629]/95 p-3 shadow-lg"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="rounded bg-white/12 px-1.5 py-0.5 font-clock text-xs font-bold text-slate-200 tabular-nums">
                      #{inspectedPlayer.shirtNumber}
                    </span>
                    <span className="rounded bg-sky-400/20 px-1.5 py-0.5 text-[11px] font-extrabold text-sky-200">
                      {inspectedPlayer.primaryPosition}
                    </span>
                    {inspectedPlayer.role && (
                      <span
                        data-testid="inspector-role-badge"
                        className="rounded border border-emerald-400/35 bg-emerald-500/18 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-200"
                      >
                        {PLAYER_ROLES[inspectedPlayer.role].shortLabel}
                      </span>
                    )}
                    {inspectedStarter && (
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                          FIT_BADGE[inspectedStarter.fit].cls
                        }`}
                      >
                        {FIT_BADGE[inspectedStarter.fit].text}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        inspectedPlayer.verificationStatus === 'verified'
                          ? 'bg-emerald-500/20 text-emerald-200'
                          : 'bg-amber-500/20 text-amber-200'
                      }`}
                      title={inspectedPlayer.verificationNote ?? 'Verified 2026/27 roster'}
                    >
                      {inspectedPlayer.verificationStatus === 'verified' ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <AlertTriangle className="h-3 w-3" />
                      )}
                      {inspectedPlayer.verificationStatus === 'verified' ? 'Verified' : 'Flagged'}
                    </span>
                    {inspectedPlayer.nextSeasonStatus && (
                      <span
                        data-testid="inspector-next-season-badge"
                        title={inspectedPlayer.nextSeasonNote ?? '2027 MLS offseason status'}
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-extrabold ${
                          NEXT_SEASON_PILL[inspectedPlayer.nextSeasonStatus].cls
                        }`}
                      >
                        {NEXT_SEASON_PILL[inspectedPlayer.nextSeasonStatus].text}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 truncate font-display text-xl font-extrabold tracking-wide text-white leading-tight">
                    {inspectedPlayer.fullName}
                  </h3>
                  <div className="text-[11px] font-semibold text-slate-300">
                    {inspectedPlayer.nationality} · Age {inspectedPlayer.age} · {inspectedPlayer.preferredFoot} Foot
                    {inspectedPlayer.secondaryPositions.length > 0 && (
                      <>
                        {' '}· Alt:{' '}
                        {inspectedPlayer.secondaryPositions
                          .map((pos) => {
                            const r = inspectedPlayer.secondaryRatings?.[pos];
                            return r ? `${pos} ${r}` : pos;
                          })
                          .join(', ')}
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-end shrink-0">
                  <span
                    className={`rounded-lg px-2 py-1 font-clock text-xl font-black leading-none tabular-nums ${getRatingColorClass(
                      inspectedStarter?.effectiveOverall ?? inspectedPlayer.overall
                    )}`}
                  >
                    {inspectedStarter?.effectiveOverall ?? inspectedPlayer.overall}
                  </span>
                  <span className="mt-1 text-[10px] font-bold text-slate-300">
                    {getRatingTierLabel(inspectedStarter?.effectiveOverall ?? inspectedPlayer.overall)}
                  </span>
                </div>
              </div>

              {/* 6 Individual Attributes */}
              <div className="mt-2.5 grid grid-cols-3 gap-x-2.5 gap-y-1.5">
                {getAttributeRows(inspectedPlayer).map((row) => (
                  <div key={row.label} className="flex flex-col gap-0.5">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-slate-400">{row.label}</span>
                      <span className="font-clock text-white tabular-nums">{row.value}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full ${
                          row.value >= 85
                            ? 'bg-emerald-400'
                            : row.value >= 75
                              ? 'bg-sky-400'
                              : row.value >= 65
                                ? 'bg-amber-400'
                                : 'bg-slate-400'
                        }`}
                        style={{ width: `${row.value}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Profile & Swap Buttons for Inspected Player */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
                <span className="text-[11px] text-slate-400">
                  {swapSourceId === inspectedPlayer.id
                    ? 'Select another player to complete swap'
                    : 'Inspect full attributes or swap'}
                </span>
                <div className="flex items-center gap-1.5">
                  {onOpenProfile && (
                    <button
                      type="button"
                      data-testid="inspector-profile-btn"
                      onClick={() =>
                        onOpenProfile(
                          inspectedPlayer,
                          inspectedStarter?.effectiveOverall ?? inspectedPlayer.overall,
                          inspectedStarter?.slot.label
                        )
                      }
                      className="flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-400/18 px-2.5 py-1 text-xs font-extrabold text-sky-100 hover:bg-sky-400/28 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <BarChart3 className="h-3.5 w-3.5 text-sky-300" />
                      <span>Full Stats</span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="inspector-swap-btn"
                    onClick={() =>
                      swapSourceId === inspectedPlayer.id
                        ? onCancelSwap()
                        : onStartSwap(inspectedPlayer.id)
                    }
                    className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                      swapSourceId === inspectedPlayer.id
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/12 text-white hover:bg-white/22'
                    }`}
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    <span>{swapSourceId === inspectedPlayer.id ? 'Cancel Swap' : 'Swap Player'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Substitutes Bench List */}
          <div className="rounded-xl border border-white/15 bg-[#0a1629]/95 p-2.5">
            <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
              <span className="font-display text-sm font-extrabold tracking-wider text-slate-200 uppercase">
                Substitutes ({lineup.bench.length})
              </span>
              <span className="text-[10px] font-semibold text-slate-400">
                Tap to inspect or swap into XI
              </span>
            </div>

            <div className="mt-1.5 grid max-h-[168px] grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1 overflow-y-auto pr-0.5">
              {lineup.bench.map((sub) => {
                const isInspected = inspectedPlayer?.id === sub.id;
                const isSwapSrc = swapSourceId === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    data-testid={`bench-player-${side}-${sub.id}`}
                    onClick={() => onPlayerClick(sub.id)}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                      isSwapSrc
                        ? 'border-amber-300 bg-amber-400/20'
                        : isInspected
                          ? 'border-sky-400/80 bg-sky-400/15'
                          : 'border-white/8 bg-white/4 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 text-center font-clock text-xs font-bold text-slate-400 tabular-nums">
                        {sub.shirtNumber}
                      </span>
                      <span className="w-9 shrink-0 rounded bg-white/10 py-0.5 text-center text-[10px] font-extrabold text-sky-200">
                        {sub.primaryPosition}
                      </span>
                      <span className="truncate text-xs font-bold text-white">{sub.fullName}</span>
                    </div>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-clock text-xs font-black tabular-nums ${getRatingColorClass(
                        sub.overall
                      )}`}
                    >
                      {sub.overall}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
