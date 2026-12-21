import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Flame,
  Scale,
  Shield,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { ClubMeta } from '../../data/football/types';
import {
  CAREER_DIFFICULTY_OPTIONS,
  clubToVisualMeta,
  realClubToClubDefinition,
  type CareerDifficultyLevel,
} from '../../game/clubs';
import {
  getCareerDifficultyConfig,
  type PlayerCareerDraft,
} from '../../game/playerCareer';
import { TeamCrest } from '../TeamCrest';
import { StadiumMenuBackdrop } from './StadiumMenuBackdrop';

interface PlayerCareerDifficultySelectProps {
  draft?: PlayerCareerDraft | null;
  club?: ClubMeta | null;
  initialDifficulty?: CareerDifficultyLevel;
  onGoBack: () => void;
  onConfirmDifficulty: (difficulty: CareerDifficultyLevel) => void;
}

const TONE_STYLES: Record<
  'emerald' | 'sky' | 'amber' | 'rose',
  {
    selectedBorder: string;
    selectedBg: string;
    badge: string;
    iconColor: string;
  }
> = {
  emerald: {
    selectedBorder: 'border-emerald-400 ring-2 ring-emerald-400/35',
    selectedBg: 'bg-gradient-to-b from-emerald-500/20 to-[#0a182d]',
    badge: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
    iconColor: 'text-emerald-300',
  },
  sky: {
    selectedBorder: 'border-sky-400 ring-2 ring-sky-400/35',
    selectedBg: 'bg-gradient-to-b from-sky-500/20 to-[#0a182d]',
    badge: 'border-sky-400/50 bg-sky-500/20 text-sky-200',
    iconColor: 'text-sky-300',
  },
  amber: {
    selectedBorder: 'border-amber-400 ring-2 ring-amber-400/35',
    selectedBg: 'bg-gradient-to-b from-amber-500/20 to-[#0a182d]',
    badge: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
    iconColor: 'text-amber-300',
  },
  rose: {
    selectedBorder: 'border-rose-400 ring-2 ring-rose-400/35',
    selectedBg: 'bg-gradient-to-b from-rose-500/20 to-[#0a182d]',
    badge: 'border-rose-400/50 bg-rose-500/20 text-rose-200',
    iconColor: 'text-rose-300',
  },
};

export const PlayerCareerDifficultySelect: React.FC<PlayerCareerDifficultySelectProps> = ({
  draft,
  club,
  initialDifficulty = 'normal',
  onGoBack,
  onConfirmDifficulty,
}) => {
  const [selectedDifficulty, setSelectedDifficulty] =
    useState<CareerDifficultyLevel>(initialDifficulty);

  const clubVisual = club
    ? clubToVisualMeta(realClubToClubDefinition(club), 'home')
    : null;
  const fullName = draft
    ? `${draft.firstName.trim()} ${draft.lastName.trim()}`.trim()
    : '';
  const activeOption =
    CAREER_DIFFICULTY_OPTIONS.find((opt) => opt.id === selectedDifficulty) ??
    CAREER_DIFFICULTY_OPTIONS[1];
  const activeCfg = getCareerDifficultyConfig(selectedDifficulty);

  return (
    <div
      data-testid="player-career-difficulty-screen"
      className="fixed inset-0 z-30 overflow-hidden select-none"
    >
      <StadiumMenuBackdrop />

      <div className="relative z-10 h-full w-full overflow-y-auto overscroll-contain">
        <div className="mx-auto flex min-h-full w-full max-w-[1060px] flex-col justify-between gap-4 px-3 py-4 sm:px-6 sm:py-6">
          {/* Header */}
          <header className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              data-testid="pc-difficulty-back-btn"
              onClick={onGoBack}
              className="flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-[#3b5272] bg-gradient-to-b from-[#25354c] to-[#131e2e] px-3.5 py-2 font-display text-base font-extrabold tracking-wider text-white shadow-[0_4px_0_#09101a] hover:brightness-110 active:translate-y-0.5 transition-transform cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4 text-sky-300 shrink-0" />
              <span>BACK</span>
            </button>

            <div className="text-center flex-1 min-w-[220px]">
              <span className="inline-block rounded-lg border border-amber-300/50 bg-[#0c1d38]/90 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-300">
                STEP 1 OF 4 · CAREER DIFFICULTY
              </span>
              <h1
                className="font-display text-3xl sm:text-4xl font-extrabold tracking-wider text-white leading-tight mt-0.5"
                style={{ textShadow: '0 3px 0 #091d42, 0 8px 20px rgba(0,0,0,0.65)' }}
              >
                CHOOSE CAREER DIFFICULTY
              </h1>
            </div>

            {club && clubVisual ? (
              <div className="hidden sm:flex items-center gap-2 rounded-xl border border-white/18 bg-[#0b182e]/90 px-3 py-1.5">
                <TeamCrest team="blue" visual={clubVisual} size={30} />
                <div className="text-left">
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                    {fullName}
                  </span>
                  <span className="block text-xs font-bold text-white">{club.shortName}</span>
                </div>
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-2 rounded-xl border border-white/18 bg-[#0b182e]/90 px-3 py-1.5">
                <Trophy className="h-5 w-5 text-amber-300 shrink-0" />
                <div className="text-left">
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                    STARTING PROFILE
                  </span>
                  <span className="block text-xs font-bold text-white">
                    {activeCfg.startingOvrHint}
                  </span>
                </div>
              </div>
            )}
          </header>

          {/* Main Card */}
          <main className="overflow-hidden rounded-[22px] border-[3px] border-white/85 bg-[#0d1c34]/95 shadow-[0_22px_54px_rgba(4,12,28,0.72)] ring-2 ring-[#2563eb]/50">
            <div
              className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
              style={{
                background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
                borderBottom: '2px solid rgba(11, 25, 52, 0.55)',
              }}
            >
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-amber-300 shrink-0" />
                <span className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white">
                  SHAPES MATCH AI, STARTING PROFILE, CONTRACTS &amp; PROGRESSION
                </span>
              </div>
              <span className="rounded-lg border border-white/25 bg-[#0a2558]/70 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-sky-100">
                Saved to Career · Editable Later in Settings
              </span>
            </div>

            <div className="p-4 sm:p-6 space-y-5">
              <p className="text-xs sm:text-sm font-semibold text-slate-300 leading-relaxed">
                Select your Player Career difficulty once before creating your pro. Your choice
                governs match AI, starting overall and technical refinement, club selection
                competition, contract salaries and negotiations, manager trust, attribute
                development, transfer offers, awards, and international call-ups.
              </p>

              {/* 4 Difficulty Cards */}
              <div
                data-testid="pc-difficulty-options-grid"
                className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
              >
                {CAREER_DIFFICULTY_OPTIONS.map((opt) => {
                  const isSelected = selectedDifficulty === opt.id;
                  const tone = TONE_STYLES[opt.tone];
                  const tierCfg = getCareerDifficultyConfig(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`pc-difficulty-option-${opt.id}`}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedDifficulty(opt.id)}
                      className={`text-left flex flex-col justify-between rounded-2xl border-2 p-4 transition-all cursor-pointer ${
                        isSelected
                          ? `${tone.selectedBorder} ${tone.selectedBg} shadow-[0_12px_28px_rgba(4,12,28,0.55)]`
                          : 'border-white/14 bg-[#091529]/90 hover:border-white/30 hover:bg-[#0e1f3a]'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {opt.id === 'easy' && (
                              <Sparkles className={`h-5 w-5 shrink-0 ${tone.iconColor}`} />
                            )}
                            {opt.id === 'normal' && (
                              <Scale className={`h-5 w-5 shrink-0 ${tone.iconColor}`} />
                            )}
                            {opt.id === 'hard' && (
                              <Shield className={`h-5 w-5 shrink-0 ${tone.iconColor}`} />
                            )}
                            {opt.id === 'very_hard' && (
                              <Flame className={`h-5 w-5 shrink-0 ${tone.iconColor}`} />
                            )}
                            <span className="font-display text-2xl font-extrabold tracking-wider text-white">
                              {opt.label.toUpperCase()}
                            </span>
                          </div>
                          <span
                            className={`rounded-lg border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${tone.badge}`}
                          >
                            {tierCfg.startingOvrHint}
                          </span>
                        </div>

                        <p className="text-xs font-semibold text-slate-200 leading-relaxed">
                          {opt.desc}
                        </p>

                        <ul className="space-y-1 pt-1">
                          {opt.highlights.map((line) => (
                            <li
                              key={line}
                              className="flex items-start gap-1.5 text-[11px] font-semibold text-slate-300"
                            >
                              <CheckCircle2
                                className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${tone.iconColor}`}
                              />
                              <span>{line}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider">
                        <span className={isSelected ? 'text-white' : 'text-slate-400'}>
                          {isSelected ? 'Selected Difficulty' : 'Click to Select'}
                        </span>
                        {isSelected && <CheckCircle2 className="h-4 w-4 text-emerald-300" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Whole-Career & Fair Tactical AI Note */}
              <div className="rounded-xl border border-sky-400/30 bg-sky-500/10 px-4 py-3 text-xs font-semibold text-sky-100 flex items-start gap-2.5">
                <Shield className="h-4 w-4 text-sky-300 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-white">Fair Tactical AI &amp; Career Depth:</strong>{' '}
                  Opponents rely on intelligent positioning, pressing triggers, passing lane
                  anticipation, and adaptation to your habits—never unfair sprint speed, infinite
                  stamina, or hidden attribute nerfs.
                </span>
              </div>

              {/* Footer Action */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="text-xs font-semibold text-slate-300">
                  Selected:{' '}
                  <strong
                    data-testid="pc-difficulty-selected-label"
                    className="text-white font-extrabold uppercase"
                  >
                    {activeOption.label}
                  </strong>{' '}
                  ({activeCfg.startingOvrHint})
                </div>

                <button
                  type="button"
                  data-testid="pc-difficulty-start-career-btn"
                  onClick={() => onConfirmDifficulty(selectedDifficulty)}
                  className="flex min-h-[54px] min-w-[240px] items-center justify-center gap-2 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-6 py-2.5 font-display text-2xl font-extrabold tracking-wider text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.55),0_4px_0_#0b4512] hover:brightness-105 active:translate-y-0.5 transition-transform cursor-pointer"
                  style={{ textShadow: '0 2px 0 #0a4410' }}
                >
                  <CheckCircle2 className="h-6 w-6 shrink-0" />
                  <span>CONTINUE ({activeOption.shortLabel})</span>
                </button>
              </div>
            </div>
          </main>

          <div className="h-1" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
};
