import React, { useState } from 'react';
import { ArrowLeft, Play, PlusCircle, AlertTriangle } from 'lucide-react';
import { findOfflineClubById, getOfflineLeagueById } from '../../data/football/offlineDb';
import { getRatingColorClass, getRatingTierLabel } from '../../data/football/ratings';
import { clubToVisualMeta, realClubToClubDefinition } from '../../game/clubs';
import {
  formatHeightImperial,
  getArchetypeMeta,
  getCareerPositionMeta,
  type CareerPositionCode,
  type PlayerCareerSave,
} from '../../game/playerCareer';
import { TeamCrest } from '../TeamCrest';
import { CreatedPlayerAvatar, PlayerCareerCardArtwork } from './ExhibitionCardArtwork';
import { StadiumMenuBackdrop } from './StadiumMenuBackdrop';

interface PlayerCareerHomeProps {
  savedCareer: PlayerCareerSave | null;
  onNewCareer: () => void;
  onContinueCareer: () => void;
  onBack: () => void;
}

export const PlayerCareerHome: React.FC<PlayerCareerHomeProps> = ({
  savedCareer,
  onNewCareer,
  onContinueCareer,
  onBack,
}) => {
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  const savedPlayer = savedCareer?.player ?? null;
  const savedClub = savedCareer?.clubId ? findOfflineClubById(savedCareer.clubId) ?? null : null;
  const savedLeague = savedClub ? getOfflineLeagueById(savedClub.leagueId) : null;
  const savedClubVisual = savedClub
    ? clubToVisualMeta(realClubToClubDefinition(savedClub), 'home')
    : null;
  const savedPosMeta = savedPlayer
    ? getCareerPositionMeta(savedPlayer.primaryPosition as CareerPositionCode)
    : null;
  const savedArchetype =
    savedPlayer?.archetype ? getArchetypeMeta(savedPlayer.archetype) : null;

  const handleNewCareerClick = () => {
    if (savedCareer) {
      setConfirmOverwrite(true);
      return;
    }
    onNewCareer();
  };

  return (
    <div
      data-testid="player-career-home"
      className="absolute inset-0 z-30 flex flex-col overflow-hidden select-none"
    >
      <StadiumMenuBackdrop />

      <div className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden">
      <div className="mx-auto flex min-h-full w-full max-w-[920px] flex-col justify-between px-3 py-3 sm:px-6 sm:py-5 gap-4">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-3">
          <button
            type="button"
            data-testid="pc-home-back-btn"
            onClick={onBack}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-[#3b5272] bg-gradient-to-b from-[#25354c] to-[#131e2e] px-3.5 py-2 font-display text-lg font-extrabold tracking-wider text-white shadow-[0_4px_0_#09101a,0_8px_16px_rgba(0,0,0,0.35)] hover:brightness-110 active:translate-y-0.5 transition-transform whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
          >
            <ArrowLeft className="h-5 w-5 text-sky-300 shrink-0" />
            <span>MAIN MENU</span>
          </button>

          <div className="flex flex-col items-end text-right leading-none">
            <span className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-[0.14em] text-[#facc15]">
              FOOTBALL BLITZ 2027
            </span>
            <h1
              className="font-display text-2xl sm:text-4xl font-extrabold tracking-wider text-white"
              style={{ textShadow: '0 3px 0 #0b1629' }}
            >
              PLAYER CAREER
            </h1>
          </div>
        </header>

        {/* Center Career Entry Card */}
        <main className="my-auto flex flex-col items-center">
          <div className="w-full max-w-[680px] overflow-hidden rounded-[22px] border-[3px] border-white/90 bg-[#0d1c34]/96 shadow-[0_20px_50px_rgba(4,12,28,0.72)] ring-2 ring-[#2563eb]/60">
            {/* Header Strip */}
            <div
              className="px-4 py-3 sm:px-6 sm:py-4 text-center"
              style={{
                background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
                borderBottom: '2px solid rgba(11, 25, 52, 0.55)',
              }}
            >
              <h2
                className="font-display text-2xl sm:text-3xl font-extrabold tracking-wider text-white leading-none"
                style={{ textShadow: '0 2px 0 #0a2658' }}
              >
                {savedPlayer ? 'YOUR PLAYER CAREER' : 'BEGIN YOUR CAREER'}
              </h2>
              <p className="mt-1 text-xs sm:text-sm font-semibold text-sky-100/95">
                {savedPlayer
                  ? 'Resume your saved footballer or start a brand-new career.'
                  : 'Create your custom footballer, sign for a club, and earn your place on the pitch.'}
              </p>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-6 space-y-4">
              {savedPlayer ? (
                <div
                  data-testid="pc-saved-player-summary"
                  className="flex flex-col sm:flex-row items-center gap-4 rounded-2xl border border-sky-400/30 bg-[#091529]/90 p-3.5 sm:p-4"
                >
                  <div className="relative flex items-center justify-center rounded-xl border border-white/12 bg-gradient-to-b from-[#13294b] to-[#0a1830] p-1.5">
                    <CreatedPlayerAvatar
                      shirtNumber={savedPlayer.shirtNumber}
                      skinTone={savedPlayer.skinTone}
                      hairColor={savedPlayer.hairColor}
                      isGoalkeeper={savedPlayer.primaryPosition === 'GK'}
                      heightCm={savedPlayer.heightCm ?? 180}
                      className="h-[104px] w-[104px]"
                    />
                  </div>

                  <div className="flex-1 min-w-0 text-center sm:text-left">
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <span className="rounded bg-sky-400/20 border border-sky-400/40 px-2 py-0.5 text-xs font-extrabold text-sky-200">
                        {savedPlayer.primaryPosition}
                      </span>
                      {savedPlayer.secondaryPositions[0] && (
                        <span className="rounded bg-white/10 border border-white/15 px-2 py-0.5 text-xs font-bold text-slate-200">
                          {savedPlayer.secondaryPositions[0]}
                        </span>
                      )}
                      {savedArchetype && (
                        <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                          {savedArchetype.name}
                        </span>
                      )}
                      {savedCareer?.legacy?.isRetired && (
                        <span
                          data-testid="pc-saved-player-retired-badge"
                          className="rounded bg-amber-400/25 border border-amber-300/60 px-2 py-0.5 text-[11px] font-black uppercase tracking-wider text-amber-200"
                        >
                          RETIRED · {savedCareer.legacy.retirementReport?.legacyTier ?? 'Legend'}
                        </span>
                      )}
                    </div>

                    <h3
                      data-testid="pc-saved-player-name"
                      className="mt-1 truncate font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white leading-tight"
                    >
                      {savedPlayer.fullName}
                    </h3>

                    <p className="mt-0.5 text-xs sm:text-sm font-semibold text-slate-300">
                      {savedPlayer.nationality} · Age {savedPlayer.age}
                      {savedPlayer.heightCm
                        ? ` · ${savedPlayer.heightCm} cm (${formatHeightImperial(savedPlayer.heightCm)})`
                        : ''}
                      {' · '}
                      {savedPlayer.preferredFoot} Foot
                    </p>

                    {savedClub && savedClubVisual ? (
                      <div className="mt-2 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#102342] px-2 py-1">
                          <TeamCrest team="blue" visual={savedClubVisual} size={20} />
                          <span className="text-xs font-extrabold text-white">{savedClub.name}</span>
                          {savedLeague && (
                            <span className="text-[11px] font-semibold text-slate-400">
                              · {savedLeague.shortName}
                            </span>
                          )}
                        </div>
                        {savedCareer?.expectedSquadRole && (
                          <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-extrabold text-emerald-200">
                            {savedCareer.expectedSquadRole}
                          </span>
                        )}
                        <span className="text-[11px] font-bold text-slate-300 tabular-nums">
                          {savedCareer?.careerStats.appearances ?? 0} Apps
                          {savedCareer?.careerStats.averageRating != null
                            ? ` · ${savedCareer.careerStats.averageRating.toFixed(1)} Avg`
                            : ''}
                          {(savedCareer?.legacy?.trophyCabinet.length ?? 0) > 0
                            ? ` · ${savedCareer?.legacy?.trophyCabinet.length} Trophies`
                            : ''}
                        </span>
                      </div>
                    ) : (
                      savedPosMeta && (
                        <p className="mt-0.5 text-[11px] font-semibold text-slate-400">
                          {savedPosMeta.name} · Club selection pending
                        </p>
                      )
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex flex-col items-center">
                      <span
                        data-testid="pc-saved-player-ovr"
                        className={`rounded-xl px-3 py-1.5 font-clock text-3xl font-black leading-none tabular-nums shadow ${getRatingColorClass(
                          savedPlayer.overall
                        )}`}
                      >
                        {savedPlayer.overall}
                      </span>
                      <span className="mt-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-300">
                        {getRatingTierLabel(savedPlayer.overall)}
                      </span>
                    </div>
                    <div className="flex flex-col items-center">
                      <span
                        data-testid="pc-saved-player-potential"
                        className="rounded-xl border border-amber-400/55 bg-amber-500/20 px-2.5 py-1.5 font-clock text-2xl font-black leading-none text-amber-200 tabular-nums shadow"
                      >
                        {savedCareer?.development?.potential ?? savedPlayer.potential ?? savedPlayer.overall}
                      </span>
                      <span className="mt-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                        POT · FIT {savedCareer?.development?.fitness ?? 100}%
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#091529]">
                  <div className="h-[138px] sm:h-[156px] w-full overflow-hidden">
                    <PlayerCareerCardArtwork className="h-full w-full" />
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-col gap-3">
                {savedCareer && (
                  <button
                    type="button"
                    data-testid="pc-continue-career-btn"
                    onClick={onContinueCareer}
                    className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-5 py-3 font-display text-2xl sm:text-[28px] font-extrabold tracking-wider text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.55),0_4px_0_#0b4512,0_8px_18px_rgba(0,0,0,0.35)] hover:brightness-105 active:translate-y-0.5 transition-transform whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                    style={{ textShadow: '0 2px 0 #0a4410' }}
                  >
                    <Play className="h-6 w-6 fill-white text-white shrink-0" />
                    <span>
                      {savedCareer.legacy?.isRetired
                        ? 'VIEW RETIRED LEGACY PROFILE'
                        : 'CONTINUE CAREER'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="pc-new-career-btn"
                  onClick={handleNewCareerClick}
                  className={
                    savedCareer
                      ? 'flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#3b608f] bg-gradient-to-b from-[#243d63] to-[#132440] px-5 py-2.5 font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white shadow-[0_4px_0_#0b1526,0_8px_16px_rgba(0,0,0,0.35)] hover:brightness-110 active:translate-y-0.5 transition-transform whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300'
                      : 'flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-5 py-3 font-display text-2xl sm:text-[28px] font-extrabold tracking-wider text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.55),0_4px_0_#0b4512,0_8px_18px_rgba(0,0,0,0.35)] hover:brightness-105 active:translate-y-0.5 transition-transform whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300'
                  }
                  style={savedCareer ? undefined : { textShadow: '0 2px 0 #0a4410' }}
                >
                  <PlusCircle className="h-6 w-6 shrink-0" />
                  <span>NEW CAREER</span>
                </button>

                {/* Inline overwrite confirmation (never window.confirm) */}
                {confirmOverwrite && savedPlayer && (
                  <div
                    role="alertdialog"
                    aria-label="Confirm overwriting existing career"
                    data-testid="pc-overwrite-confirm"
                    className="rounded-xl border border-amber-400/50 bg-amber-500/12 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start gap-2.5 text-left">
                      <AlertTriangle className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
                      <p className="text-xs sm:text-sm font-semibold text-amber-100 leading-snug">
                        Starting a new career will replace your saved player{' '}
                        <strong className="text-white">{savedPlayer.fullName}</strong> once you
                        finish creating a new footballer.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        data-testid="pc-overwrite-cancel-btn"
                        onClick={() => setConfirmOverwrite(false)}
                        className="min-h-[40px] rounded-lg border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-200 hover:bg-white/18 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        data-testid="pc-overwrite-confirm-btn"
                        onClick={() => {
                          setConfirmOverwrite(false);
                          onNewCareer();
                        }}
                        className="min-h-[40px] rounded-lg border border-amber-300/60 bg-amber-400 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:brightness-105 cursor-pointer"
                      >
                        Create New Player
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  data-testid="pc-home-back-bottom-btn"
                  onClick={onBack}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-white/18 bg-[#091529]/85 px-4 py-2 font-display text-lg font-extrabold tracking-wider text-slate-200 hover:bg-[#102445] hover:text-white transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" />
                  <span>BACK TO MAIN MENU</span>
                </button>
              </div>
            </div>
          </div>
        </main>

        <div className="h-1" aria-hidden="true" />
      </div>
      </div>
    </div>
  );
};
