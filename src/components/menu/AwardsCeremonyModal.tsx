import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  MailOpen,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { findOfflineClubById } from '../../data/football/offlineDb';
import { soundEngine } from '../../game/audio';
import { musicPlayer } from '../../game/musicPlayer';
import type { CeremonyStage } from '../../game/ceremonyStage';
import type {
  AwardCeremonyId,
  AwardCeremonyResult,
  AwardSpeechTone,
  SeasonAwardCeremoniesReport,
} from '../../game/playerCareerAwards';
import { TeamCrest } from '../TeamCrest';
import {
  AwardsCeremonyCanvas,
  type CeremonyPlayerAppearance,
  type CeremonySoundCueKind,
} from './AwardsCeremonyCanvas';

interface AwardsCeremonyModalProps {
  report: SeasonAwardCeremoniesReport;
  initialCeremonyId?: AwardCeremonyId | null;
  playerAppearance?: CeremonyPlayerAppearance;
  onAttendCeremony: (
    ceremonyId: AwardCeremonyId,
    speechTone: AwardSpeechTone,
    seasonLabel: string
  ) => void;
  onClose: () => void;
}

const STAGE_ORDER: readonly CeremonyStage[] = [
  'invitation',
  'red_carpet',
  'auditorium',
  'nominees',
  'reveal',
];

const STAGE_LABELS: Record<CeremonyStage, string> = {
  invitation: 'Arrival',
  red_carpet: 'Red Carpet',
  auditorium: 'Stage',
  nominees: 'Shortlist',
  reveal: 'Winner Reveal',
};

export const AwardsCeremonyModal: React.FC<AwardsCeremonyModalProps> = ({
  report,
  initialCeremonyId,
  playerAppearance,
  onAttendCeremony,
  onClose,
}) => {
  const defaultCeremonyId: AwardCeremonyId = useMemo(() => {
    if (
      initialCeremonyId &&
      report.ceremonies.some((c) => c.ceremonyId === initialCeremonyId)
    ) {
      return initialCeremonyId;
    }
    return (
      report.ceremonies.find((c) => c.userWonAny)?.ceremonyId ??
      report.ceremonies.find((c) => c.userInvited)?.ceremonyId ??
      report.ceremonies[0]?.ceremonyId ??
      'ballon_dor'
    );
  }, [initialCeremonyId, report.ceremonies]);

  const [selectedCeremonyId, setSelectedCeremonyId] =
    useState<AwardCeremonyId>(defaultCeremonyId);
  const [stage, setStage] = useState<CeremonyStage>('invitation');
  const [selectedCategoryIdx, setSelectedCategoryIdx] = useState(0);
  const [envelopeOpened, setEnvelopeOpened] = useState(false);
  const [speechTone, setSpeechTone] = useState<AwardSpeechTone>('humble');
  const [speechPicked, setSpeechPicked] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const [replayNonce, setReplayNonce] = useState(0);
  const [sfxEnabled, setSfxEnabled] = useState(true);

  // Silence background music strictly while inside the Award Ceremony broadcast
  useEffect(() => {
    musicPlayer.setCeremonyMuted(true);
    return () => {
      musicPlayer.setCeremonyMuted(false);
    };
  }, []);

  const playCue = useCallback(
    (kind: CeremonySoundCueKind) => {
      if (!sfxEnabled) return;
      soundEngine.unlock();
      soundEngine.playCeremonyCue(kind);
    },
    [sfxEnabled]
  );

  const activeCeremony: AwardCeremonyResult = useMemo(
    () =>
      report.ceremonies.find((c) => c.ceremonyId === selectedCeremonyId) ??
      report.ceremonies[0],
    [report.ceremonies, selectedCeremonyId]
  );

  const activeCategory = useMemo(
    () =>
      activeCeremony.categories[selectedCategoryIdx] ??
      activeCeremony.categories[0],
    [activeCeremony.categories, selectedCategoryIdx]
  );

  const handleSelectCeremony = (ceremonyId: AwardCeremonyId) => {
    setSelectedCeremonyId(ceremonyId);
    setStage('invitation');
    setSelectedCategoryIdx(0);
    setEnvelopeOpened(false);
    setSpeechPicked(false);
    setAutoPlay(false);
    setReplayNonce((n) => n + 1);
  };

  useEffect(() => {
    if (stage === 'red_carpet') {
      playCue('flash');
    } else if (stage === 'auditorium') {
      playCue('applause');
    } else if (stage === 'reveal' && !envelopeOpened) {
      playCue('drumroll');
    }
  }, [stage, selectedCeremonyId, envelopeOpened, playCue]);

  const handleEnterEnvelopeStage = useCallback(() => {
    setStage('reveal');
    setEnvelopeOpened(false);
    setSpeechPicked(false);
    playCue('drumroll');
  }, [playCue]);

  const handleUnsealEnvelope = useCallback(() => {
    setEnvelopeOpened(true);
    playCue('envelope');
    playCue('fanfare');
  }, [playCue]);

  const handleAutoAdvanceStage = useCallback(
    (nextStage: CeremonyStage) => {
      setStage(nextStage);
      if (nextStage === 'reveal') {
        setEnvelopeOpened(false);
        playCue('drumroll');
      }
    },
    [playCue]
  );

  const handleAutoUnseal = useCallback(() => {
    setEnvelopeOpened(true);
    playCue('envelope');
    playCue('fanfare');
  }, [playCue]);

  const handleAutoComplete = useCallback(() => {
    setAutoPlay(false);
  }, []);

  const handleToggleAutoPlay = () => {
    if (!autoPlay) {
      soundEngine.unlock();
      if (stage === 'reveal' && envelopeOpened) {
        setStage('invitation');
        setEnvelopeOpened(false);
        setSpeechPicked(false);
        setReplayNonce((n) => n + 1);
      }
      setAutoPlay(true);
    } else {
      setAutoPlay(false);
    }
  };

  const handleReplayScene = () => {
    if (stage === 'reveal') {
      setEnvelopeOpened(false);
      setSpeechPicked(false);
    }
    setReplayNonce((n) => n + 1);
  };

  const handleCompleteAttendance = () => {
    onAttendCeremony(activeCeremony.ceremonyId, speechTone, report.seasonLabel);
  };

  const speechPreviewText = useMemo(() => {
    if (speechTone === 'ambitious') {
      return activeCategory.userWon
        ? `"Credit to everyone who set the standard in training. We want to be back here again next year."`
        : `"Being nominated keeps the bar high. The aim now is simple: win silverware and earn another invite."`;
    }
    if (speechTone === 'fans') {
      return activeCategory.userWon
        ? `"For the supporters who travel every weekend and stay behind the team — thank you."`
        : `"Playing in front of supporters every week made this season unforgettable."`;
    }
    return activeCategory.userWon
      ? `"My teammates, the staff, and my family made this possible. Individual awards always reflect the group."`
      : `"Congratulations to tonight's winners. Proud of what our squad put together this season."`;
  }, [speechTone, activeCategory.userWon]);

  return (
    <div
      data-testid="awards-ceremony-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`Season ${report.seasonLabel} Award Ceremonies`}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/92 p-2 sm:p-4"
    >
      <div className="flex max-h-[96vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0c0d0f] shadow-[0_32px_90px_rgba(0,0,0,0.95)]">
        {/* Editorial Broadcast Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0e0f12] px-4 py-2.5 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#c9a962]">
              <span>OFFICIAL BROADCAST</span>
              <span className="text-white/20">/</span>
              <span className="text-zinc-400 tabular-nums">
                {report.seasonLabel} · {report.totalNominations} Noms
              </span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold uppercase tracking-wide text-[#f4f2ec] truncate leading-tight">
              {activeCeremony.ceremonyName}
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="ceremony-autoplay-btn"
              onClick={handleToggleAutoPlay}
              className={`flex min-h-[34px] items-center gap-1.5 rounded-md px-3 py-1 text-[11px] font-semibold tracking-wide transition-colors cursor-pointer ${
                autoPlay
                  ? 'bg-[#c9a962] text-[#0c0d0f] hover:bg-[#d8bb7a]'
                  : 'border border-[#c9a962]/40 bg-[#c9a962]/10 text-[#e5d3a3] hover:bg-[#c9a962]/20'
              }`}
            >
              {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{autoPlay ? 'Pause' : 'Auto-Play'}</span>
            </button>

            <button
              type="button"
              data-testid="ceremony-sfx-toggle-btn"
              onClick={() => setSfxEnabled((v) => !v)}
              title="Toggle ceremony sound effects (music is muted)"
              className={`flex min-h-[34px] items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                sfxEnabled
                  ? 'border-white/15 bg-white/[0.04] text-[#f4f2ec] hover:bg-white/[0.08]'
                  : 'border-white/10 bg-transparent text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {sfxEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{sfxEnabled ? 'SFX' : 'Muted'}</span>
            </button>

            <button
              type="button"
              data-testid="ceremony-replay-scene-btn"
              onClick={handleReplayScene}
              title="Replay current scene"
              className="flex min-h-[34px] items-center gap-1 rounded-md border border-white/12 bg-white/[0.03] px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:bg-white/[0.08] hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Replay</span>
            </button>

            <button
              type="button"
              data-testid="awards-ceremony-close-btn"
              onClick={onClose}
              className="flex min-h-[34px] items-center gap-1 rounded-md border border-white/15 bg-transparent px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-white/[0.08] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* 5 Ceremonies Navigation Strip */}
        <div
          role="tablist"
          aria-label="Official End-of-Season Award Ceremonies"
          className="flex items-center gap-0 overflow-x-auto border-b border-white/10 bg-[#090a0c] px-3 sm:px-5"
        >
          {report.ceremonies.map((cer) => {
            const isActive = cer.ceremonyId === activeCeremony.ceremonyId;
            return (
              <button
                key={cer.ceremonyId}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`ceremony-tab-${cer.ceremonyId}`}
                onClick={() => handleSelectCeremony(cer.ceremonyId)}
                className={`relative min-h-[38px] shrink-0 px-3 py-1.5 text-left transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#f4f2ec]'
                    : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="font-display text-xs font-bold uppercase tracking-wider whitespace-nowrap">
                    {cer.shortName}
                  </span>
                  {cer.invitation.attended && (
                    <Check className="h-3 w-3 text-[#c9a962] shrink-0" />
                  )}
                </div>
                {isActive && (
                  <span className="absolute bottom-0 left-3 right-3 h-[2px] bg-[#c9a962]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Stage Bar */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto border-b border-white/8 bg-[#101114] px-4 py-1.5 sm:px-5">
          <div className="flex items-center gap-1">
            {STAGE_ORDER.map((s, idx) => {
              const active = s === stage;
              return (
                <button
                  key={s}
                  type="button"
                  data-testid={`ceremony-stage-btn-${s}`}
                  onClick={() => {
                    setAutoPlay(false);
                    setStage(s);
                    if (s === 'reveal') {
                      setEnvelopeOpened(true);
                    }
                  }}
                  className={`min-h-[28px] shrink-0 rounded px-2.5 py-0.5 text-[11px] font-semibold tracking-wide transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#f4f2ec] text-[#0c0d0f]'
                      : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100'
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-60 mr-1">{idx + 1}.</span>
                  {STAGE_LABELS[s]}
                </button>
              );
            })}
          </div>

          <div className="hidden md:flex items-center gap-1.5 font-mono text-[10px] text-zinc-500 shrink-0 uppercase tracking-wider">
            <span>{activeCeremony.venue}</span>
            <span>·</span>
            <span>{activeCeremony.hostCity}</span>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 overflow-y-auto px-3 py-3 sm:px-5 sm:py-4 space-y-3">
          <AwardsCeremonyCanvas
            ceremony={activeCeremony}
            category={activeCategory}
            stage={stage}
            seasonLabel={report.seasonLabel}
            userPlayerName={report.userPlayerName}
            playerAppearance={playerAppearance}
            envelopeOpened={envelopeOpened}
            speechActive={speechPicked}
            autoPlay={autoPlay}
            replayNonce={replayNonce}
            onUnsealEnvelope={handleUnsealEnvelope}
            onAutoAdvanceStage={handleAutoAdvanceStage}
            onAutoUnseal={handleAutoUnseal}
            onAutoComplete={handleAutoComplete}
            onSoundCue={playCue}
          />

          {/* STAGE 1: ARRIVAL */}
          {stage === 'invitation' && (
            <div
              data-testid="ceremony-stage-invitation"
              className="flex flex-col gap-3 border-t border-white/10 pt-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 max-w-2xl space-y-1">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#c9a962] tabular-nums">
                    {activeCeremony.invitation.vipTier} · {activeCeremony.dateLabel} · {activeCeremony.invitation.inviteCode}
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-[#f4f2ec] leading-tight">
                    {activeCeremony.invitation.headline}
                  </h3>
                  <p className="text-xs sm:text-sm text-zinc-400">
                    {activeCeremony.invitation.message}
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="ceremony-enter-red-carpet-btn"
                  onClick={() => {
                    setAutoPlay(false);
                    setStage('red_carpet');
                  }}
                  className="flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#f4f2ec] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#0c0d0f] hover:bg-white cursor-pointer"
                >
                  <span>
                    {activeCeremony.userInvited
                      ? 'Red Carpet'
                      : 'Watch Coverage'}
                  </span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
                {activeCeremony.categories.map((cat) => (
                  <span
                    key={cat.categoryId}
                    className={cat.userNominated ? 'text-[#e5d3a3] font-medium' : ''}
                  >
                    {cat.categoryName}
                    {cat.userNominated && cat.userRank ? ` (#${cat.userRank})` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* STAGE 2: RED CARPET */}
          {stage === 'red_carpet' && (
            <div
              data-testid="ceremony-stage-red-carpet"
              className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3"
            >
              <div className="min-w-0 max-w-2xl space-y-1">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#c9a962]">
                  Arrival Quote · {report.userPlayerName}
                </div>
                <p className="font-display text-base sm:text-lg font-medium text-[#f4f2ec] italic">
                  {activeCeremony.invitation.redCarpetQuote}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAutoPlay(false);
                    setStage('invitation');
                  }}
                  className="min-h-[38px] rounded-md border border-white/12 px-3.5 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-white/[0.06] cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  data-testid="ceremony-enter-auditorium-btn"
                  onClick={() => {
                    setAutoPlay(false);
                    setStage('auditorium');
                  }}
                  className="flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#f4f2ec] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#0c0d0f] hover:bg-white cursor-pointer"
                >
                  <span>Enter Hall</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STAGE 3: STAGE & CATEGORY PICKER */}
          {stage === 'auditorium' && (
            <div
              data-testid="ceremony-stage-auditorium"
              className="space-y-3 border-t border-white/10 pt-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#c9a962]">
                    Select Category
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-400">
                    {activeCeremony.auditoriumIntro}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAutoPlay(false);
                      setStage('red_carpet');
                    }}
                    className="min-h-[38px] rounded-md border border-white/12 px-3.5 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-white/[0.06] cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    data-testid="ceremony-view-nominees-btn"
                    onClick={() => {
                      setAutoPlay(false);
                      setStage('nominees');
                    }}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#f4f2ec] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#0c0d0f] hover:bg-white cursor-pointer"
                  >
                    <span>View Shortlist</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {activeCeremony.categories.map((cat, idx) => {
                  const selected = idx === selectedCategoryIdx;
                  return (
                    <button
                      key={cat.categoryId}
                      type="button"
                      data-testid={`ceremony-category-btn-${cat.categoryId}`}
                      onClick={() => setSelectedCategoryIdx(idx)}
                      className={`min-h-[58px] rounded-md border px-3 py-2 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#c9a962]/70 bg-[#c9a962]/[0.08]'
                          : 'border-white/10 bg-white/[0.02] hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                        <span className={cat.userNominated ? 'text-[#c9a962]' : 'text-zinc-500'}>
                          {cat.userNominated ? 'Shortlisted' : 'Slate'}
                        </span>
                        {cat.userRank && (
                          <span className="text-zinc-300 tabular-nums">
                            #{cat.userRank}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-display text-sm font-bold text-[#f4f2ec] truncate">
                        {cat.categoryName}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STAGE 4: SHORTLIST */}
          {stage === 'nominees' && (
            <div
              data-testid="ceremony-stage-nominees"
              className="space-y-3 border-t border-white/10 pt-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="font-display text-lg font-bold uppercase tracking-wide text-[#f4f2ec]">
                    {activeCategory.categoryName}
                  </h3>
                  {activeCeremony.categories.length > 1 && (
                    <div className="flex gap-1">
                      {activeCeremony.categories.map((cat, idx) => (
                        <button
                          key={cat.categoryId}
                          type="button"
                          onClick={() => setSelectedCategoryIdx(idx)}
                          className={`min-h-[26px] rounded px-2 font-mono text-[10px] font-semibold cursor-pointer ${
                            idx === selectedCategoryIdx
                              ? 'bg-[#c9a962] text-[#0c0d0f]'
                              : 'bg-white/[0.06] text-zinc-400 hover:bg-white/[0.12] hover:text-white'
                          }`}
                        >
                          {idx + 1}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAutoPlay(false);
                      setStage('auditorium');
                    }}
                    className="min-h-[38px] rounded-md border border-white/12 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-white/[0.06] cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    data-testid="ceremony-open-envelope-stage-btn"
                    onClick={() => {
                      setAutoPlay(false);
                      handleEnterEnvelopeStage();
                    }}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#c9a962] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#0c0d0f] hover:bg-[#d8bb7a] cursor-pointer"
                  >
                    <MailOpen className="h-3.5 w-3.5" />
                    <span>Winner Reveal</span>
                  </button>
                </div>
              </div>

              <div className="divide-y divide-white/[0.06]">
                {activeCategory.nominees.map((nom) => {
                  const clubMeta = findOfflineClubById(nom.clubId);
                  return (
                    <div
                      key={nom.playerId}
                      data-testid={`ceremony-nominee-row-${nom.rank}`}
                      className={`flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 ${
                        nom.isUserPlayer ? 'bg-[#c9a962]/[0.08] border-l-2 border-[#c9a962]' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-xs font-semibold text-zinc-400 w-6 text-center tabular-nums">
                          {nom.rank}
                        </span>
                        {clubMeta ? (
                          <TeamCrest
                            team="blue"
                            visual={{
                              clubId: clubMeta.id,
                              crestShape: clubMeta.badge.shape,
                              crestPrimary: clubMeta.badge.primary,
                              crestSecondary: clubMeta.badge.secondary,
                              crestAccent: clubMeta.badge.accent,
                              crestPattern: clubMeta.badge.pattern,
                              crestMonogram: clubMeta.badge.monogram,
                            }}
                            size={22}
                          />
                        ) : (
                          <div className="h-5 w-5 rounded-full bg-zinc-800" />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-display text-sm font-bold text-[#f4f2ec] truncate">
                              {nom.playerName}
                            </span>
                            {nom.isUserPlayer && (
                              <span className="font-mono text-[10px] font-semibold uppercase text-[#c9a962]">
                                You
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {nom.clubName} · {nom.position} · Age {nom.age}
                          </div>
                        </div>
                      </div>

                      <div className="text-right tabular-nums">
                        <div className="text-xs font-medium text-zinc-200">
                          {nom.highlightLine}
                        </div>
                        <div className="font-mono text-[10px] text-zinc-500">
                          {nom.overall} OVR · {nom.ceremonyScore.toFixed(1)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STAGE 5: WINNER REVEAL & SPEECH */}
          {stage === 'reveal' && (
            <div
              data-testid="ceremony-stage-reveal"
              className="space-y-3 border-t border-white/10 pt-3"
            >
              {activeCeremony.categories.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {activeCeremony.categories.map((cat, idx) => (
                    <button
                      key={cat.categoryId}
                      type="button"
                      onClick={() => {
                        setSelectedCategoryIdx(idx);
                        setEnvelopeOpened(true);
                      }}
                      className={`min-h-[28px] rounded px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer ${
                        idx === selectedCategoryIdx
                          ? 'bg-[#c9a962] text-[#0c0d0f]'
                          : 'bg-white/[0.06] text-zinc-400 hover:bg-white/[0.12] hover:text-zinc-100'
                      }`}
                    >
                      {cat.categoryName.split('(')[0].trim()}
                    </button>
                  ))}
                </div>
              )}

              {!envelopeOpened ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#c9a962]">
                      {activeCategory.categoryName}
                    </div>
                    <p className="text-xs sm:text-sm text-zinc-400">
                      Open the envelope to announce the winner and reveal the trophy.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="ceremony-unseal-envelope-btn"
                    onClick={handleUnsealEnvelope}
                    className="flex min-h-[42px] items-center gap-2 rounded-md bg-[#f4f2ec] px-5 py-2 text-xs font-bold uppercase tracking-wider text-[#0c0d0f] hover:bg-white cursor-pointer"
                  >
                    <MailOpen className="h-4 w-4" />
                    <span>Open Envelope</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div
                    data-testid="ceremony-winner-card"
                    className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3"
                  >
                    <div>
                      <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#c9a962]">
                        {activeCategory.userWon
                          ? 'Winner · Your Honour'
                          : `${report.seasonLabel} Official Winner`}
                      </div>
                      <div className="font-display text-xl sm:text-2xl font-bold text-[#f4f2ec]">
                        {activeCategory.winner.playerName}
                      </div>
                      <div className="text-xs text-zinc-400">
                        {activeCategory.winner.clubName} · {activeCategory.winner.position} ·{' '}
                        {activeCategory.winner.highlightLine}
                      </div>
                    </div>

                    <div className="text-right tabular-nums">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        Index Score
                      </div>
                      <div className="font-mono text-xl font-bold text-[#f4f2ec]">
                        {activeCategory.winner.ceremonyScore.toFixed(1)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'humble', label: 'Humble' },
                          { id: 'ambitious', label: 'Driven' },
                          { id: 'fans', label: 'Supporters' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`ceremony-speech-${opt.id}`}
                          onClick={() => {
                            setSpeechTone(opt.id);
                            setSpeechPicked(true);
                          }}
                          className={`min-h-[34px] rounded-md border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                            speechTone === opt.id
                              ? 'border-[#c9a962] bg-[#c9a962]/15 text-[#f4f2ec]'
                              : 'border-white/12 bg-transparent text-zinc-400 hover:border-white/25 hover:text-zinc-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                      {activeCeremony.invitation.attended && (
                        <span className="ml-1 inline-flex items-center gap-1 text-xs font-semibold text-[#c9a962]">
                          <Check className="h-3.5 w-3.5" />
                          Saved
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      data-testid="ceremony-confirm-attendance-btn"
                      onClick={handleCompleteAttendance}
                      className="flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#c9a962] px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-[#0c0d0f] hover:bg-[#d8bb7a] cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>
                        {activeCeremony.invitation.attended
                          ? 'Update & Save'
                          : activeCeremony.userInvited
                            ? 'Confirm & Save'
                            : 'Archive Results'}
                      </span>
                    </button>
                  </div>

                  <p className="text-xs italic text-zinc-400">
                    {speechPreviewText}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
