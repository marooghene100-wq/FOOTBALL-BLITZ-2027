import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  Briefcase,
  CheckCircle2,
  Shield,
  Star,
  Users,
  XCircle,
} from 'lucide-react';
import { getOfflineLeagueById } from '../../data/football/offlineDb';
import { getRatingColorClass, getRatingTierLabel } from '../../data/football/ratings';
import type { ClubMeta } from '../../data/football/types';
import {
  clubToVisualMeta,
  realClubToClubDefinition,
  type CareerDifficultyLevel,
} from '../../game/clubs';
import {
  buildCreatedPlayerRecord,
  formatEuroCurrency,
  formatHeightImperial,
  generateAlternativeInitialOffers,
  generateInitialClubContractOffer,
  getArchetypeMeta,
  getCareerDifficultyConfig,
  getCareerPositionMeta,
  negotiateStandaloneInitialOffer,
  preloadAllCareerSeasonSquads,
  type CareerPositionCode,
  type ContractNegotiationOutcome,
  type InitialClubContractOffer,
  type InitialContractAcceptedTerms,
  type PlayerCareerDraft,
} from '../../game/playerCareer';
import {
  computeClubReputation,
  type CareerSquadRole,
  type PositionCompetitionAnalysis,
} from '../../game/playerCareerClub';
import { TeamCrest } from '../TeamCrest';
import { CreatedPlayerAvatar } from './ExhibitionCardArtwork';
import { getSquadRoleBadgeClass } from './PlayerCareerClubSelect';
import { StadiumMenuBackdrop } from './StadiumMenuBackdrop';

interface PlayerCareerConfirmProps {
  draft: PlayerCareerDraft;
  club: ClubMeta;
  analysis: PositionCompetitionAnalysis;
  difficulty?: CareerDifficultyLevel;
  onGoBack: () => void;
  onConfirmCareer: (
    club: ClubMeta,
    analysis: PositionCompetitionAnalysis,
    contractTerms: InitialContractAcceptedTerms
  ) => void;
}

const SQUAD_ROLES: readonly CareerSquadRole[] = [
  'First Team Prospect',
  'Rotation Player',
  'Squad Player',
  'Development Prospect',
];

export const PlayerCareerConfirm: React.FC<PlayerCareerConfirmProps> = ({
  draft,
  club,
  analysis,
  difficulty = 'normal',
  onGoBack,
  onConfirmCareer,
}) => {
  const player = useMemo(
    () => buildCreatedPlayerRecord(draft, { playerId: 'pc-confirm-preview', difficulty }),
    [draft, difficulty]
  );
  const diffCfg = getCareerDifficultyConfig(difficulty);

  const [activeSelection, setActiveSelection] = useState<{
    club: ClubMeta;
    analysis: PositionCompetitionAnalysis;
  }>({ club, analysis });

  const [squadsReadyTick, setSquadsReadyTick] = useState(0);
  useEffect(() => {
    let alive = true;
    void preloadAllCareerSeasonSquads().then(() => {
      if (alive) setSquadsReadyTick((t) => t + 1);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    setActiveSelection({ club, analysis });
  }, [club, analysis]);

  const initialBaselineOffer = useMemo(
    () =>
      generateInitialClubContractOffer({
        player,
        club: activeSelection.club,
        analysis: activeSelection.analysis,
        difficulty,
      }),
    [player, activeSelection, difficulty]
  );

  const [currentOffer, setCurrentOffer] = useState<InitialClubContractOffer>(
    initialBaselineOffer
  );
  const [rejectedOfferClubIds, setRejectedOfferClubIds] = useState<string[]>([]);
  const [showNegotiate, setShowNegotiate] = useState(false);
  const [showOtherOffers, setShowOtherOffers] = useState(false);

  const [negSalary, setNegSalary] = useState(initialBaselineOffer.weeklySalary);
  const [negYears, setNegYears] = useState(initialBaselineOffer.durationYears);
  const [negRole, setNegRole] = useState<CareerSquadRole>(initialBaselineOffer.squadRole);
  const [negRound, setNegRound] = useState(1);
  const [lastNegOutcome, setLastNegOutcome] = useState<ContractNegotiationOutcome | null>(null);

  useEffect(() => {
    setCurrentOffer(initialBaselineOffer);
    setNegSalary(initialBaselineOffer.weeklySalary);
    setNegYears(initialBaselineOffer.durationYears);
    setNegRole(initialBaselineOffer.squadRole);
    setNegRound(1);
    setLastNegOutcome(null);
    setShowNegotiate(false);
  }, [initialBaselineOffer]);

  const alternativeOffers = useMemo(() => {
    void squadsReadyTick;
    return generateAlternativeInitialOffers({
      player,
      excludeClubId: activeSelection.club.id,
      maxOffers: 3,
      difficulty,
    });
  }, [player, activeSelection.club.id, squadsReadyTick, difficulty]);

  const league = useMemo(
    () => getOfflineLeagueById(activeSelection.club.leagueId),
    [activeSelection.club.leagueId]
  );
  const reputation = useMemo(
    () => computeClubReputation(activeSelection.club, league),
    [activeSelection.club, league]
  );
  const clubVisual = useMemo(
    () => clubToVisualMeta(realClubToClubDefinition(activeSelection.club), 'home'),
    [activeSelection.club]
  );
  const posMeta = getCareerPositionMeta(player.primaryPosition as CareerPositionCode);
  const archetypeMeta = player.archetype ? getArchetypeMeta(player.archetype) : null;
  const isGkOrDef =
    player.primaryPosition === 'GK' ||
    player.primaryPosition === 'CB' ||
    player.primaryPosition === 'LB' ||
    player.primaryPosition === 'RB' ||
    player.primaryPosition === 'CDM';

  const isCurrentRejected = rejectedOfferClubIds.includes(activeSelection.club.id);
  const isOfferBlocked =
    currentOffer.negotiationStatus === 'withdrawn' || isCurrentRejected;

  const handleSubmitNegotiation = () => {
    if (currentOffer.negotiationStatus === 'withdrawn') return;
    const res = negotiateStandaloneInitialOffer({
      player,
      offer: currentOffer,
      proposal: {
        proposedWeeklySalary: negSalary,
        proposedDurationYears: negYears,
        requestedSquadRole: negRole,
      },
      round: negRound,
      alternativeOffersCount: alternativeOffers.length,
      difficulty,
    });
    setCurrentOffer(res.offer);
    setLastNegOutcome(res.outcome);
    setNegRound((r) => r + 1);
    if (res.outcome.outcome === 'accepted' || res.outcome.outcome === 'countered') {
      setNegSalary(res.offer.weeklySalary);
      setNegYears(res.offer.durationYears);
      setNegRole(res.offer.squadRole);
    }
  };

  const handleRejectCurrentOffer = () => {
    setRejectedOfferClubIds((prev) =>
      prev.includes(activeSelection.club.id) ? prev : [...prev, activeSelection.club.id]
    );
    setShowNegotiate(false);
    setShowOtherOffers(true);
  };

  const handleAcceptAndSign = () => {
    if (isOfferBlocked) return;
    onConfirmCareer(activeSelection.club, activeSelection.analysis, {
      weeklySalary: currentOffer.weeklySalary,
      durationYears: currentOffer.durationYears,
      squadRole: currentOffer.squadRole,
      appearanceBonus: currentOffer.appearanceBonus,
      goalOrCleanSheetBonus: currentOffer.goalOrCleanSheetBonus,
      signingBonus: currentOffer.signingBonus,
      startDate: currentOffer.startDate,
      expiryDate: currentOffer.expiryDate,
      expiryYear: currentOffer.expiryYear,
    });
  };

  const salaryChanged = currentOffer.weeklySalary !== initialBaselineOffer.weeklySalary;
  const durationChanged = currentOffer.durationYears !== initialBaselineOffer.durationYears;
  const roleChanged = currentOffer.squadRole !== initialBaselineOffer.squadRole;

  return (
    <div
      data-testid="player-career-confirm"
      className="absolute inset-0 z-30 flex flex-col overflow-hidden"
    >
      <StadiumMenuBackdrop />

      <div className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="mx-auto flex min-h-full w-full max-w-[960px] flex-col justify-between gap-4 px-3 py-3 sm:px-6 sm:py-5">
          {/* Header */}
          <header className="flex items-center justify-between gap-3">
            <button
              type="button"
              data-testid="pc-confirm-back-btn"
              onClick={onGoBack}
              className="flex min-h-[44px] items-center gap-2 rounded-xl border border-white/25 bg-[#12223c] px-3.5 py-2 font-display text-base sm:text-lg font-extrabold tracking-wider text-white hover:bg-[#193053] transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5 text-sky-300 shrink-0" />
              <span>CHANGE CLUB</span>
            </button>

            <div className="flex flex-col items-end text-right leading-none">
              <span className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-[0.14em] text-[#facc15]">
                STEP 4 OF 4 · {diffCfg.label.toUpperCase()} DIFFICULTY
              </span>
              <h1
                className="font-display text-2xl sm:text-4xl font-extrabold tracking-wider text-white"
                style={{ textShadow: '0 3px 0 #0b1629' }}
              >
                CONTRACT OFFER &amp; SIGNING
              </h1>
            </div>
          </header>

          {/* Main Confirmation & Contract Card */}
          <main className="my-auto">
            <div className="overflow-hidden rounded-[22px] border-2 border-white/75 bg-[#0d1c34]/96 shadow-[0_20px_50px_rgba(4,12,28,0.72)]">
              <div
                className="px-4 py-3.5 sm:px-6 text-center"
                style={{
                  background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
                  borderBottom: '2px solid rgba(11, 25, 52, 0.55)',
                }}
              >
                <h2
                  className="font-display text-2xl sm:text-3xl font-extrabold tracking-wider text-white leading-none"
                  style={{ textShadow: '0 2px 0 #0a2658' }}
                >
                  OFFICIAL CLUB CONTRACT PROPOSAL
                </h2>
                <p className="mt-1 text-xs sm:text-sm font-semibold text-sky-100/95">
                  Review, negotiate, or compare competing club offers before signing for the 2026/27 season.
                </p>
              </div>

              <div className="p-4 sm:p-6 space-y-4">
                {/* Player & Target Club Side-by-Side */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Player Summary */}
                  <div className="rounded-2xl border border-white/15 bg-[#091529] p-4 space-y-3">
                    <div className="flex items-center gap-3.5">
                      <div className="rounded-xl border border-white/12 bg-gradient-to-b from-[#13294b] to-[#0a1830] p-1 shrink-0">
                        <CreatedPlayerAvatar
                          shirtNumber={player.shirtNumber}
                          skinTone={player.skinTone}
                          hairColor={player.hairColor}
                          isGoalkeeper={player.primaryPosition === 'GK'}
                          heightCm={player.heightCm ?? 180}
                          className="h-[88px] w-[88px]"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                          {player.primaryPosition}
                          {player.secondaryPositions[0] ? ` / ${player.secondaryPositions[0]}` : ''}
                          {archetypeMeta ? ` · ${archetypeMeta.name}` : ` · ${posMeta.name}`}
                        </p>
                        <h3
                          data-testid="pc-confirm-player-name"
                          className="mt-0.5 truncate font-display text-2xl font-extrabold text-white leading-tight"
                        >
                          {player.fullName}
                        </h3>
                        <p className="mt-0.5 text-xs font-semibold text-slate-300">
                          {player.nationality} · Age {player.age} · {player.preferredFoot} Foot
                          {player.heightCm ? ` · ${formatHeightImperial(player.heightCm)}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-center">
                          <span
                            data-testid="pc-confirm-player-ovr"
                            className={`inline-block rounded-xl px-3 py-1.5 font-clock text-2xl font-black tabular-nums ${getRatingColorClass(
                              player.overall
                            )}`}
                          >
                            {player.overall}
                          </span>
                          <span className="mt-1 block text-[10px] font-extrabold uppercase text-slate-400">
                            {getRatingTierLabel(player.overall)}
                          </span>
                        </div>
                        <div className="text-center">
                          <span
                            data-testid="pc-confirm-player-potential"
                            className="inline-block rounded-xl border border-amber-400/55 bg-amber-500/20 px-2.5 py-1.5 font-clock text-xl font-black text-amber-200 tabular-nums"
                          >
                            {player.potential ?? player.overall}
                          </span>
                          <span className="mt-1 block text-[10px] font-extrabold uppercase text-amber-300">
                            POT
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Target Club Summary */}
                  <div className="rounded-2xl border border-white/15 bg-[#091529] p-4 flex flex-col justify-between space-y-2.5">
                    <div className="flex items-center gap-3.5">
                      <TeamCrest team="blue" visual={clubVisual} size={56} className="shrink-0" />
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                          Offering Club
                        </span>
                        <h3
                          data-testid="pc-confirm-club-name"
                          className="truncate font-display text-2xl font-extrabold text-white leading-tight"
                        >
                          {activeSelection.club.name}
                        </h3>
                        <p className="truncate text-xs font-semibold text-slate-300">
                          {league.name} · {activeSelection.club.country}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-xl px-2.5 py-1 font-clock text-xl font-black tabular-nums ${getRatingColorClass(
                          activeSelection.club.ratings.overall
                        )}`}
                      >
                        {activeSelection.club.ratings.overall}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-xs">
                      <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                        <Star className="h-3.5 w-3.5 fill-amber-300" />
                        {reputation.label} ({reputation.stars}★)
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-slate-300">
                        <Users className="h-3.5 w-3.5 text-sky-300" />
                        Depth #{currentOffer.projectedDepthRank} · {currentOffer.competitorCount}{' '}
                        {player.primaryPosition} rivals (Top: {currentOffer.topCompetitorOvr} OVR)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Formal Contract Offer Details */}
                <section
                  data-testid="pc-confirm-contract-offer"
                  className="rounded-2xl border border-sky-400/35 bg-[#091529] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                    <div className="flex items-center gap-2">
                      <Briefcase className="h-4 w-4 text-sky-300 shrink-0" />
                      <h3 className="font-display text-lg sm:text-xl font-extrabold tracking-wider text-white uppercase">
                        Formal Contract Offer Terms
                      </h3>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <span
                        data-testid="pc-confirm-expected-role"
                        className={`rounded-lg border px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider ${getSquadRoleBadgeClass(
                          currentOffer.squadRole
                        )}`}
                      >
                        {currentOffer.squadRole}
                      </span>
                    </div>
                  </div>

                  {/* Primary Financial & Term Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-2.5">
                      <span className="block text-[10px] font-extrabold uppercase text-emerald-200/80">
                        Weekly Salary
                      </span>
                      <span
                        data-testid="pc-confirm-weekly-salary"
                        className="font-clock text-xl font-black text-emerald-300 tabular-nums"
                      >
                        {formatEuroCurrency(currentOffer.weeklySalary)}/wk
                      </span>
                      {salaryChanged && (
                        <span className="block text-[10px] font-semibold text-amber-300 tabular-nums">
                          Was {formatEuroCurrency(initialBaselineOffer.weeklySalary)}/wk
                        </span>
                      )}
                    </div>

                    <div className="rounded-xl border border-white/12 bg-[#0d1c34] p-2.5">
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        Est. Annual Salary
                      </span>
                      <span
                        data-testid="pc-confirm-annual-salary"
                        className="font-clock text-lg font-black text-white tabular-nums"
                      >
                        {formatEuroCurrency(currentOffer.annualSalary)}/yr
                      </span>
                    </div>

                    <div className="rounded-xl border border-white/12 bg-[#0d1c34] p-2.5">
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        Contract Length
                      </span>
                      <span
                        data-testid="pc-confirm-duration"
                        className="font-display text-lg font-extrabold text-white tabular-nums"
                      >
                        {currentOffer.durationYears}{' '}
                        {currentOffer.durationYears === 1 ? 'Year' : 'Years'}
                      </span>
                      <span className="block text-[10px] font-semibold text-slate-300">
                        {currentOffer.startDate} – {currentOffer.expiryDate}
                        {durationChanged ? ` (was ${initialBaselineOffer.durationYears}y)` : ''}
                      </span>
                    </div>

                    <div className="rounded-xl border border-white/12 bg-[#0d1c34] p-2.5">
                      <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                        Signing Bonus
                      </span>
                      <span className="font-clock text-lg font-black text-amber-300 tabular-nums">
                        {formatEuroCurrency(currentOffer.signingBonus)}
                      </span>
                      <span className="block text-[10px] font-semibold text-slate-300 tabular-nums">
                        +{formatEuroCurrency(currentOffer.appearanceBonus)} app · +
                        {formatEuroCurrency(currentOffer.goalOrCleanSheetBonus)}{' '}
                        {isGkOrDef ? 'CS' : 'goal'}
                      </span>
                    </div>
                  </div>

                  {/* Playing Time, Competition & Expectations */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl border border-white/10 bg-[#0d1c34]/80 p-3 space-y-1">
                      <span className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                        <Shield className="h-3.5 w-3.5 shrink-0" />
                        Expected Playing Time &amp; Competition
                      </span>
                      <p className="font-bold text-white">{currentOffer.expectedPlayingTime}</p>
                      <p className="font-medium text-slate-300">
                        {activeSelection.analysis.roleSummary}
                        {roleChanged ? ` (Updated from ${initialBaselineOffer.squadRole})` : ''}
                      </p>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-[#0d1c34]/80 p-3 space-y-1">
                      <span className="block text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                        Club Expectations
                      </span>
                      <p className="font-medium text-slate-200 leading-relaxed">
                        {currentOffer.clubExpectations}
                      </p>
                    </div>
                  </div>

                  {/* Negotiation Status Banner if negotiated or rejected */}
                  {(lastNegOutcome || isCurrentRejected) && (
                    <div
                      data-testid="pc-confirm-negotiation-status"
                      className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                        isOfferBlocked
                          ? 'border-rose-400/55 bg-rose-500/15 text-rose-100'
                          : lastNegOutcome?.outcome === 'accepted'
                            ? 'border-emerald-400/55 bg-emerald-500/15 text-emerald-100'
                            : 'border-amber-400/55 bg-amber-500/15 text-amber-100'
                      }`}
                    >
                      {isCurrentRejected
                        ? `You declined ${activeSelection.club.name}'s contract offer. Review other available offers below or change club.`
                        : currentOffer.lastNegotiationNote}
                    </div>
                  )}

                  {/* Inline Contract Negotiation Controls */}
                  {showNegotiate && !isOfferBlocked && (
                    <div
                      data-testid="pc-confirm-negotiate-panel"
                      className="rounded-xl border border-amber-400/35 bg-[#0c1a32] p-3.5 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                          Negotiate Contract Terms · Round {Math.min(3, negRound)}/3
                        </span>
                        <span className="text-[11px] font-semibold text-slate-400">
                          {alternativeOffers.length} competing club offer(s) add leverage
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {/* Salary adjustment */}
                        <div className="space-y-1">
                          <label className="block text-[10px] font-extrabold uppercase text-slate-300">
                            Requested Weekly Wage
                          </label>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setNegSalary((s) => Math.max(1_000, s - 1_000))}
                              className="min-h-[44px] rounded-lg border border-white/20 bg-[#091529] px-2.5 font-clock text-xs font-black text-white hover:bg-[#13294b] cursor-pointer"
                            >
                              -1k
                            </button>
                            <input
                              type="number"
                              data-testid="pc-confirm-neg-salary-input"
                              min={1000}
                              step={500}
                              value={negSalary}
                              onChange={(e) =>
                                setNegSalary(Math.max(1000, Math.round(Number(e.target.value) || 1000)))
                              }
                              className="min-h-[44px] w-full rounded-lg border border-white/25 bg-[#091529] px-2 text-center font-clock text-sm font-black text-white tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => setNegSalary((s) => s + 1_000)}
                              className="min-h-[44px] rounded-lg border border-white/20 bg-[#091529] px-2.5 font-clock text-xs font-black text-white hover:bg-[#13294b] cursor-pointer"
                            >
                              +1k
                            </button>
                          </div>
                        </div>

                        {/* Length selection */}
                        <div className="space-y-1">
                          <span className="block text-[10px] font-extrabold uppercase text-slate-300">
                            Requested Length
                          </span>
                          <div className="grid grid-cols-5 gap-1">
                            {[1, 2, 3, 4, 5].map((yrs) => (
                              <button
                                key={yrs}
                                type="button"
                                onClick={() => setNegYears(yrs)}
                                className={`min-h-[44px] rounded-lg border font-clock text-xs font-black cursor-pointer ${
                                  negYears === yrs
                                    ? 'border-amber-300 bg-amber-400 text-slate-950'
                                    : 'border-white/18 bg-[#091529] text-white hover:bg-[#13294b]'
                                }`}
                              >
                                {yrs}y
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Role selection */}
                        <div className="space-y-1">
                          <span className="block text-[10px] font-extrabold uppercase text-slate-300">
                            Requested Squad Role
                          </span>
                          <select
                            value={negRole}
                            onChange={(e) => setNegRole(e.target.value as CareerSquadRole)}
                            className="min-h-[44px] w-full rounded-lg border border-white/25 bg-[#091529] px-2.5 text-xs font-bold text-white"
                          >
                            {SQUAD_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowNegotiate(false)}
                          className="min-h-[44px] rounded-xl border border-white/20 bg-[#091529] px-4 py-2 text-xs font-extrabold uppercase text-slate-200 hover:bg-[#13294b] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          data-testid="pc-confirm-neg-submit-btn"
                          onClick={handleSubmitNegotiation}
                          className="min-h-[44px] rounded-xl border border-amber-300/80 bg-amber-400 px-4 py-2 font-display text-base font-extrabold tracking-wider text-slate-950 hover:brightness-105 cursor-pointer"
                        >
                          SUBMIT COUNTER-PROPOSAL
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Competing / Alternative Club Offers Panel */}
                  {showOtherOffers && (
                    <div
                      data-testid="pc-confirm-alt-offers-panel"
                      className="rounded-xl border border-white/15 bg-[#0c1a32] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                          Other Available Club Contract Offers ({alternativeOffers.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowOtherOffers(false)}
                          className="text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                        >
                          Hide
                        </button>
                      </div>

                      {alternativeOffers.length === 0 ? (
                        <p className="text-xs font-semibold text-slate-400">
                          No competing clubs are currently within range — use Change Club to browse all leagues.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {alternativeOffers.map((alt) => (
                            <div
                              key={alt.club.id}
                              data-testid={`pc-confirm-alt-card-${alt.club.id}`}
                              className="flex flex-col justify-between rounded-xl border border-white/15 bg-[#091529] p-3 space-y-2"
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <h4 className="truncate font-display text-base font-extrabold text-white">
                                    {alt.club.name}
                                  </h4>
                                  <span className="font-clock text-xs font-black text-sky-300 tabular-nums">
                                    {alt.club.ratings.overall} OVR
                                  </span>
                                </div>
                                <p className="text-[11px] font-semibold text-slate-400">
                                  {alt.offer.leagueName} · {alt.offer.squadRole}
                                </p>
                                <p className="mt-1 font-clock text-sm font-black text-emerald-300 tabular-nums">
                                  {formatEuroCurrency(alt.offer.weeklySalary)}/wk ·{' '}
                                  {alt.offer.durationYears}y
                                </p>
                              </div>
                              <button
                                type="button"
                                data-testid={`pc-confirm-switch-offer-${alt.club.id}`}
                                onClick={() => {
                                  setActiveSelection({ club: alt.club, analysis: alt.analysis });
                                  setShowOtherOffers(false);
                                }}
                                className="min-h-[44px] w-full rounded-lg border border-sky-400/50 bg-sky-500/20 px-3 py-1.5 text-xs font-extrabold uppercase text-sky-100 hover:bg-sky-500/35 cursor-pointer"
                              >
                                Review This Offer
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* Primary Decision Row */}
                <div className="flex flex-col sm:flex-row flex-wrap items-stretch gap-2.5 pt-1">
                  <button
                    type="button"
                    data-testid="pc-confirm-reject-offer-btn"
                    onClick={handleRejectCurrentOffer}
                    disabled={isOfferBlocked}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-rose-400/45 bg-rose-600/20 px-4 py-2.5 font-display text-base font-extrabold tracking-wider text-rose-200 hover:bg-rose-600/35 disabled:opacity-45 cursor-pointer"
                  >
                    <XCircle className="h-4 w-4 shrink-0" />
                    <span>REJECT OFFER</span>
                  </button>

                  <button
                    type="button"
                    data-testid="pc-confirm-negotiate-btn"
                    onClick={() => setShowNegotiate((v) => !v)}
                    disabled={isOfferBlocked}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/20 px-4 py-2.5 font-display text-base font-extrabold tracking-wider text-amber-200 hover:bg-amber-500/30 disabled:opacity-45 cursor-pointer"
                  >
                    <Briefcase className="h-4 w-4 shrink-0" />
                    <span>NEGOTIATE TERMS</span>
                  </button>

                  <button
                    type="button"
                    data-testid="pc-confirm-alt-offers-btn"
                    onClick={() => setShowOtherOffers((v) => !v)}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-sky-400/45 bg-sky-500/15 px-4 py-2.5 font-display text-base font-extrabold tracking-wider text-sky-100 hover:bg-sky-500/25 cursor-pointer"
                  >
                    <ArrowRightLeft className="h-4 w-4 shrink-0" />
                    <span>OTHER OFFERS ({alternativeOffers.length})</span>
                  </button>

                  <button
                    type="button"
                    data-testid="pc-confirm-career-btn"
                    onClick={handleAcceptAndSign}
                    disabled={isOfferBlocked}
                    className="flex min-h-[52px] flex-1 min-w-[220px] items-center justify-center gap-2 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-6 py-2.5 font-display text-2xl font-extrabold tracking-wider text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.55),0_4px_0_#0b4512] hover:brightness-105 disabled:opacity-45 disabled:cursor-not-allowed active:translate-y-0.5 transition-transform cursor-pointer"
                    style={{ textShadow: '0 2px 0 #0a4410' }}
                  >
                    <CheckCircle2 className="h-6 w-6 shrink-0" />
                    <span>ACCEPT OFFER &amp; START CAREER</span>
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
