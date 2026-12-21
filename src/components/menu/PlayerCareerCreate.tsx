import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  Star,
  UserCheck,
} from 'lucide-react';
import {
  ATTRIBUTE_DEFINITIONS,
  GOALKEEPER_ATTRIBUTE_KEYS,
  OUTFIELD_ATTRIBUTE_GROUPS,
  POSITION_PRIORITY_ATTRIBUTES,
} from '../../data/football/attributes';
import { getRatingColorClass, getRatingTierLabel } from '../../data/football/ratings';
import type { PlayerArchetypeId, PositionLine } from '../../data/football/types';
import type { CareerDifficultyLevel } from '../../game/clubs';
import {
  CAREER_HAIR_COLORS,
  CAREER_MAX_AGE,
  CAREER_MAX_HEIGHT_CM,
  CAREER_MIN_AGE,
  CAREER_MIN_HEIGHT_CM,
  CAREER_NATIONALITIES,
  CAREER_POSITIONS,
  CAREER_SKIN_TONES,
  PLAYER_ARCHETYPES,
  buildCreatedPlayerRecord,
  createDefaultCareerDraft,
  formatHeightImperial,
  getAllowedSecondaryPositions,
  getArchetypeMeta,
  getCareerDifficultyConfig,
  getCareerPositionMeta,
  getDefaultArchetypeForPosition,
  isArchetypeCompatibleWithPosition,
  validateCareerDraft,
  type CareerPositionCode,
  type CareerPreferredFoot,
  type PlayerCareerDraft,
  type PlayerCareerValidationErrors,
} from '../../game/playerCareer';
import { CreatedPlayerAvatar } from './ExhibitionCardArtwork';
import { StadiumMenuBackdrop } from './StadiumMenuBackdrop';

interface PlayerCareerCreateProps {
  initialDraft?: PlayerCareerDraft | null;
  difficulty?: CareerDifficultyLevel;
  onBack: () => void;
  onComplete: (draft: PlayerCareerDraft) => void;
}

function getLineAccent(line: PositionLine, active: boolean): string {
  if (!active) {
    return 'border-white/14 bg-[#091529]/85 text-slate-200 hover:border-white/30 hover:bg-[#122645]';
  }
  switch (line) {
    case 'GK':
      return 'border-amber-300 bg-amber-400/20 text-amber-100 shadow-[0_0_12px_rgba(250,204,21,0.35)]';
    case 'DEF':
      return 'border-sky-300 bg-sky-500/25 text-white shadow-[0_0_12px_rgba(56,189,248,0.35)]';
    case 'MID':
      return 'border-emerald-300 bg-emerald-500/25 text-white shadow-[0_0_12px_rgba(52,211,153,0.35)]';
    case 'ATT':
      return 'border-rose-300 bg-rose-500/25 text-white shadow-[0_0_12px_rgba(251,113,133,0.35)]';
  }
}

function getBarColorClass(value: number): string {
  if (value >= 82) return 'bg-emerald-400';
  if (value >= 74) return 'bg-sky-400';
  if (value >= 65) return 'bg-amber-400';
  if (value >= 55) return 'bg-orange-400';
  return 'bg-slate-400';
}

function getValueTextClass(value: number): string {
  if (value >= 82) return 'text-emerald-300';
  if (value >= 74) return 'text-sky-200';
  if (value >= 65) return 'text-amber-200';
  return 'text-slate-300';
}

export const PlayerCareerCreate: React.FC<PlayerCareerCreateProps> = ({
  initialDraft,
  difficulty = 'normal',
  onBack,
  onComplete,
}) => {
  const [draft, setDraft] = useState<PlayerCareerDraft>(() =>
    initialDraft ? { ...initialDraft } : createDefaultCareerDraft()
  );
  const [heightTouched, setHeightTouched] = useState(() => Boolean(initialDraft));
  const [submitted, setSubmitted] = useState(false);
  const [showDetailed, setShowDetailed] = useState(false);

  const errors: PlayerCareerValidationErrors = useMemo(
    () => (submitted ? validateCareerDraft(draft) : {}),
    [draft, submitted]
  );

  const previewPlayer = useMemo(
    () => buildCreatedPlayerRecord(draft, { playerId: 'pc-preview', difficulty }),
    [draft, difficulty]
  );
  const diffCfg = getCareerDifficultyConfig(difficulty);

  const posMeta = getCareerPositionMeta(draft.primaryPosition);
  const archetypeMeta = getArchetypeMeta(draft.archetype);
  const allowedSecondary = getAllowedSecondaryPositions(draft.primaryPosition);
  const prioritySet = useMemo(
    () => new Set(POSITION_PRIORITY_ATTRIBUTES[draft.primaryPosition] ?? []),
    [draft.primaryPosition]
  );

  const handleSelectPrimaryPosition = (pos: CareerPositionCode) => {
    const nextPosMeta = getCareerPositionMeta(pos);
    setDraft((prev) => {
      let nextArchetype = prev.archetype;
      if (!isArchetypeCompatibleWithPosition(nextArchetype, pos)) {
        nextArchetype = getDefaultArchetypeForPosition(pos);
      } else if (pos === 'GK') {
        nextArchetype = 'goalkeeper_specialist';
      } else if (prev.primaryPosition === 'GK') {
        nextArchetype = getDefaultArchetypeForPosition(pos);
      }

      const nextSecondary =
        pos === 'GK' || prev.secondaryPosition === pos ? null : prev.secondaryPosition;

      return {
        ...prev,
        primaryPosition: pos,
        secondaryPosition: nextSecondary,
        archetype: nextArchetype,
        heightCm: heightTouched ? prev.heightCm : nextPosMeta.defaultHeightCm,
      };
    });
  };

  const handleSelectArchetype = (archetypeId: PlayerArchetypeId) => {
    if (!isArchetypeCompatibleWithPosition(archetypeId, draft.primaryPosition)) return;
    setDraft((prev) => ({ ...prev, archetype: archetypeId }));
  };

  const handleAdjustAge = (delta: number) => {
    setDraft((prev) => ({
      ...prev,
      age: Math.max(CAREER_MIN_AGE, Math.min(CAREER_MAX_AGE, prev.age + delta)),
    }));
  };

  const handleAdjustHeight = (delta: number) => {
    setHeightTouched(true);
    setDraft((prev) => ({
      ...prev,
      heightCm: Math.max(
        CAREER_MIN_HEIGHT_CM,
        Math.min(CAREER_MAX_HEIGHT_CM, prev.heightCm + delta)
      ),
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const validation = validateCareerDraft(draft);
    if (Object.keys(validation).length > 0) {
      if (validation.firstName) {
        document.getElementById('pc-first-name')?.focus();
      } else if (validation.lastName) {
        document.getElementById('pc-last-name')?.focus();
      }
      return;
    }
    onComplete(draft);
  };

  const displayName =
    [draft.firstName.trim(), draft.lastName.trim()].filter(Boolean).join(' ') || 'Your Player';

  const summaryStats: Array<{ label: string; value: number }> =
    previewPlayer.attributes.kind === 'goalkeeper'
      ? [
          { label: 'DIV', value: previewPlayer.attributes.diving },
          { label: 'HAN', value: previewPlayer.attributes.handling },
          { label: 'REF', value: previewPlayer.attributes.reflexes },
          { label: 'POS', value: previewPlayer.attributes.positioning },
          { label: 'DIS', value: previewPlayer.attributes.distribution },
          { label: 'PHY', value: previewPlayer.attributes.physicality },
        ]
      : [
          { label: 'PAC', value: previewPlayer.attributes.pace },
          { label: 'SHO', value: previewPlayer.attributes.shooting },
          { label: 'PAS', value: previewPlayer.attributes.passing },
          { label: 'DRI', value: previewPlayer.attributes.dribbling },
          { label: 'DEF', value: previewPlayer.attributes.defending },
          { label: 'PHY', value: previewPlayer.attributes.physicality },
        ];

  return (
    <div
      data-testid="player-career-create"
      className="absolute inset-0 z-30 flex flex-col overflow-hidden"
    >
      <StadiumMenuBackdrop />

      <div className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="mx-auto flex w-full max-w-[1220px] flex-col gap-4 px-3 py-3 sm:px-6 sm:py-5 pb-8"
      >
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-3">
          <button
            type="button"
            data-testid="pc-create-back-btn"
            onClick={onBack}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-[#3b5272] bg-gradient-to-b from-[#25354c] to-[#131e2e] px-3.5 py-2 font-display text-lg font-extrabold tracking-wider text-white shadow-[0_4px_0_#09101a] hover:brightness-110 active:translate-y-0.5 transition-transform whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
          >
            <ArrowLeft className="h-5 w-5 text-sky-300 shrink-0" />
            <span>BACK</span>
          </button>

          <div className="flex items-center gap-3 min-w-0">
            <div className="text-right leading-none">
              <span className="font-display text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.14em] text-[#facc15]">
                STEP 2 OF 4 · {diffCfg.label.toUpperCase()} DIFFICULTY
              </span>
              <h1
                className="font-display text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-wider text-white truncate"
                style={{ textShadow: '0 3px 0 #0b1629' }}
              >
                CREATE YOUR PLAYER
              </h1>
            </div>

            <div className="flex lg:hidden flex-col items-center shrink-0">
              <span
                className={`rounded-xl px-2.5 py-1 font-clock text-xl font-black leading-none tabular-nums shadow ${getRatingColorClass(
                  previewPlayer.overall
                )}`}
              >
                {previewPlayer.overall}
              </span>
              <span className="mt-0.5 text-[9px] font-extrabold uppercase text-slate-300">
                OVR
              </span>
            </div>
          </div>
        </header>

        {/* Responsive 2-Column Layout: Form Left, Live Player & Attributes Right */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(340px,0.85fr)] gap-4 items-start">
          {/* LEFT COLUMN: Identity & Football Information */}
          <div className="space-y-4">
            {/* SECTION 1: IDENTITY */}
            <section
              aria-labelledby="pc-section-identity"
              className="overflow-hidden rounded-2xl border-2 border-white/20 bg-[#0b182e] shadow-[0_14px_34px_rgba(4,12,28,0.62)]"
            >
              <div
                className="px-4 py-2.5 sm:px-5"
                style={{
                  background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
                  borderBottom: '2px solid rgba(11, 25, 52, 0.5)',
                }}
              >
                <h2
                  id="pc-section-identity"
                  className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white leading-none"
                  style={{ textShadow: '0 2px 0 #0a2658' }}
                >
                  1. IDENTITY
                </h2>
              </div>

              <div className="p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="pc-first-name"
                      className="block text-xs font-extrabold uppercase tracking-wider text-sky-200 mb-1.5"
                    >
                      First Name
                    </label>
                    <input
                      id="pc-first-name"
                      data-testid="pc-first-name-input"
                      type="text"
                      maxLength={24}
                      autoComplete="given-name"
                      placeholder="e.g. Leo"
                      value={draft.firstName}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, firstName: e.target.value }))
                      }
                      aria-invalid={Boolean(errors.firstName)}
                      className={`min-h-[44px] w-full rounded-xl border bg-[#091529] px-3.5 py-2 text-sm font-bold text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 ${
                        errors.firstName
                          ? 'border-rose-400 focus:ring-rose-400/60'
                          : 'border-white/18 focus:border-sky-400 focus:ring-sky-400/40'
                      }`}
                    />
                    {errors.firstName && (
                      <p
                        data-testid="pc-first-name-error"
                        className="mt-1 text-xs font-bold text-rose-300"
                      >
                        {errors.firstName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="pc-last-name"
                      className="block text-xs font-extrabold uppercase tracking-wider text-sky-200 mb-1.5"
                    >
                      Last Name
                    </label>
                    <input
                      id="pc-last-name"
                      data-testid="pc-last-name-input"
                      type="text"
                      maxLength={28}
                      autoComplete="family-name"
                      placeholder="e.g. Vance"
                      value={draft.lastName}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, lastName: e.target.value }))
                      }
                      aria-invalid={Boolean(errors.lastName)}
                      className={`min-h-[44px] w-full rounded-xl border bg-[#091529] px-3.5 py-2 text-sm font-bold text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 ${
                        errors.lastName
                          ? 'border-rose-400 focus:ring-rose-400/60'
                          : 'border-white/18 focus:border-sky-400 focus:ring-sky-400/40'
                      }`}
                    />
                    {errors.lastName && (
                      <p
                        data-testid="pc-last-name-error"
                        className="mt-1 text-xs font-bold text-rose-300"
                      >
                        {errors.lastName}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="pc-nationality"
                      className="block text-xs font-extrabold uppercase tracking-wider text-sky-200 mb-1.5"
                    >
                      Nationality
                    </label>
                    <select
                      id="pc-nationality"
                      data-testid="pc-nationality-select"
                      value={draft.nationality}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, nationality: e.target.value }))
                      }
                      className="min-h-[44px] w-full rounded-xl border border-white/18 bg-[#091529] px-3.5 py-2 text-sm font-bold text-white focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400/40 cursor-pointer"
                    >
                      {CAREER_NATIONALITIES.map((nation) => (
                        <option key={nation} value={nation}>
                          {nation}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="pc-age-range"
                        className="text-xs font-extrabold uppercase tracking-wider text-sky-200"
                      >
                        Age
                      </label>
                      <span
                        data-testid="pc-age-value"
                        className="font-clock text-base font-black text-white tabular-nums"
                      >
                        {draft.age} yrs
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Decrease age"
                        onClick={() => handleAdjustAge(-1)}
                        disabled={draft.age <= CAREER_MIN_AGE}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/18 bg-[#091529] text-white hover:bg-[#13294b] disabled:opacity-40 cursor-pointer"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <input
                        id="pc-age-range"
                        data-testid="pc-age-slider"
                        type="range"
                        min={CAREER_MIN_AGE}
                        max={CAREER_MAX_AGE}
                        value={draft.age}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, age: Number(e.target.value) }))
                        }
                        className="w-full accent-[#38bdf8] cursor-pointer"
                      />
                      <button
                        type="button"
                        aria-label="Increase age"
                        onClick={() => handleAdjustAge(1)}
                        disabled={draft.age >= CAREER_MAX_AGE}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/18 bg-[#091529] text-white hover:bg-[#13294b] disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Appearance Swatches matching Football Blitz 2027 2D sprites */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1 border-t border-white/10">
                  <div>
                    <span className="block text-xs font-extrabold uppercase tracking-wider text-slate-300 mb-2">
                      Skin Tone
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {CAREER_SKIN_TONES.map((tone) => {
                        const selected = draft.skinTone === tone.hex;
                        return (
                          <button
                            key={tone.hex}
                            type="button"
                            aria-label={`Skin tone ${tone.label}`}
                            aria-pressed={selected}
                            onClick={() =>
                              setDraft((prev) => ({ ...prev, skinTone: tone.hex }))
                            }
                            className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition-transform cursor-pointer ${
                              selected
                                ? 'border-white scale-110 ring-2 ring-sky-400'
                                : 'border-white/25 hover:scale-105'
                            }`}
                            style={{ backgroundColor: tone.hex }}
                          >
                            {selected && <Check className="h-4 w-4 text-slate-950 stroke-[3]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-extrabold uppercase tracking-wider text-slate-300 mb-2">
                      Hair Color
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {CAREER_HAIR_COLORS.map((hair) => {
                        const selected = draft.hairColor === hair.hex;
                        return (
                          <button
                            key={hair.hex}
                            type="button"
                            aria-label={`Hair color ${hair.label}`}
                            aria-pressed={selected}
                            onClick={() =>
                              setDraft((prev) => ({ ...prev, hairColor: hair.hex }))
                            }
                            className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition-transform cursor-pointer ${
                              selected
                                ? 'border-white scale-110 ring-2 ring-sky-400'
                                : 'border-white/25 hover:scale-105'
                            }`}
                            style={{ backgroundColor: hair.hex }}
                          >
                            {selected && (
                              <Check
                                className={`h-4 w-4 stroke-[3] ${
                                  hair.hex === '#d4ab55' || hair.hex === '#b8c0cc'
                                    ? 'text-slate-950'
                                    : 'text-white'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* SECTION 2: FOOTBALL INFORMATION */}
            <section
              aria-labelledby="pc-section-football"
              className="overflow-hidden rounded-2xl border-2 border-white/20 bg-[#0b182e] shadow-[0_14px_34px_rgba(4,12,28,0.62)]"
            >
              <div
                className="px-4 py-2.5 sm:px-5"
                style={{
                  background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
                  borderBottom: '2px solid rgba(11, 25, 52, 0.5)',
                }}
              >
                <h2
                  id="pc-section-football"
                  className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white leading-none"
                  style={{ textShadow: '0 2px 0 #0a2658' }}
                >
                  2. FOOTBALL INFORMATION
                </h2>
              </div>

              <div className="p-4 sm:p-5 space-y-5">
                {/* Primary Position Grid (All 11 exact positions) */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-sky-200">
                      Primary Position
                    </span>
                    <span className="text-xs font-bold text-slate-300">
                      {posMeta.name}
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Primary position"
                    className="grid grid-cols-4 sm:grid-cols-6 gap-2"
                  >
                    {CAREER_POSITIONS.map((pos) => {
                      const active = draft.primaryPosition === pos.code;
                      return (
                        <button
                          key={pos.code}
                          type="button"
                          data-testid={`pc-pos-${pos.code}`}
                          aria-pressed={active}
                          onClick={() => handleSelectPrimaryPosition(pos.code)}
                          className={`min-h-[44px] rounded-xl border-2 px-2 py-2 font-display text-lg font-extrabold tracking-wider transition-all cursor-pointer ${getLineAccent(
                            pos.line,
                            active
                          )}`}
                        >
                          {pos.code}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Secondary Position (Optional) + Preferred Foot */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="pc-secondary-pos"
                      className="block text-xs font-extrabold uppercase tracking-wider text-sky-200 mb-1.5"
                    >
                      Secondary Position{' '}
                      <span className="font-semibold text-slate-400 normal-case">(Optional)</span>
                    </label>
                    {draft.primaryPosition === 'GK' ? (
                      <div className="flex min-h-[44px] items-center rounded-xl border border-white/12 bg-[#091529]/70 px-3.5 text-xs font-semibold text-slate-400">
                        Goalkeepers specialize exclusively in goal.
                      </div>
                    ) : (
                      <select
                        id="pc-secondary-pos"
                        data-testid="pc-secondary-pos-select"
                        value={draft.secondaryPosition ?? ''}
                        onChange={(e) => {
                          const val = e.target.value as CareerPositionCode | '';
                          setDraft((prev) => ({
                            ...prev,
                            secondaryPosition: val ? val : null,
                          }));
                        }}
                        className="min-h-[44px] w-full rounded-xl border border-white/18 bg-[#091529] px-3.5 py-2 text-sm font-bold text-white focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400/40 cursor-pointer"
                      >
                        <option value="">None (Specialist)</option>
                        {allowedSecondary.map((code) => {
                          const meta = getCareerPositionMeta(code);
                          return (
                            <option key={code} value={code}>
                              {code} — {meta.name}
                            </option>
                          );
                        })}
                      </select>
                    )}
                  </div>

                  <div>
                    <span className="block text-xs font-extrabold uppercase tracking-wider text-sky-200 mb-1.5">
                      Preferred Foot
                    </span>
                    <div
                      role="group"
                      aria-label="Preferred foot"
                      className="grid grid-cols-2 gap-2"
                    >
                      {(['Left', 'Right'] as const satisfies readonly CareerPreferredFoot[]).map(
                        (foot) => {
                          const active = draft.preferredFoot === foot;
                          return (
                            <button
                              key={foot}
                              type="button"
                              data-testid={`pc-foot-${foot.toLowerCase()}`}
                              aria-pressed={active}
                              onClick={() =>
                                setDraft((prev) => ({ ...prev, preferredFoot: foot }))
                              }
                              className={`min-h-[44px] rounded-xl border-2 font-display text-lg font-extrabold tracking-wider transition-all cursor-pointer ${
                                active
                                  ? 'border-sky-300 bg-sky-500/25 text-white shadow-[0_0_12px_rgba(56,189,248,0.3)]'
                                  : 'border-white/14 bg-[#091529]/85 text-slate-300 hover:border-white/30 hover:text-white'
                              }`}
                            >
                              {foot.toUpperCase()}
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>
                </div>

                {/* Height Control */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="pc-height-range"
                      className="text-xs font-extrabold uppercase tracking-wider text-sky-200"
                    >
                      Height
                    </label>
                    <span
                      data-testid="pc-height-value"
                      className="font-clock text-base font-black text-white tabular-nums"
                    >
                      {draft.heightCm} cm{' '}
                      <span className="text-xs font-bold text-slate-300">
                        ({formatHeightImperial(draft.heightCm)})
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease height"
                      onClick={() => handleAdjustHeight(-1)}
                      disabled={draft.heightCm <= CAREER_MIN_HEIGHT_CM}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/18 bg-[#091529] text-white hover:bg-[#13294b] disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <input
                      id="pc-height-range"
                      data-testid="pc-height-slider"
                      type="range"
                      min={CAREER_MIN_HEIGHT_CM}
                      max={CAREER_MAX_HEIGHT_CM}
                      value={draft.heightCm}
                      onChange={(e) => {
                        setHeightTouched(true);
                        setDraft((prev) => ({ ...prev, heightCm: Number(e.target.value) }));
                      }}
                      className="w-full accent-[#38bdf8] cursor-pointer"
                    />
                    <button
                      type="button"
                      aria-label="Increase height"
                      onClick={() => handleAdjustHeight(1)}
                      disabled={draft.heightCm >= CAREER_MAX_HEIGHT_CM}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/18 bg-[#091529] text-white hover:bg-[#13294b] disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Player Archetype Grid (All 9 exact archetypes) */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-sky-200">
                      Player Archetype
                    </span>
                    <span className="text-[11px] font-semibold text-slate-300">
                      Shapes starting attribute distribution
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Player archetype"
                    className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                  >
                    {PLAYER_ARCHETYPES.map((arch) => {
                      const compatible = isArchetypeCompatibleWithPosition(
                        arch.id,
                        draft.primaryPosition
                      );
                      const active = draft.archetype === arch.id;
                      const recommended = posMeta.recommendedArchetypes.includes(arch.id);

                      return (
                        <button
                          key={arch.id}
                          type="button"
                          data-testid={`pc-archetype-${arch.id}`}
                          disabled={!compatible}
                          aria-pressed={active}
                          onClick={() => handleSelectArchetype(arch.id)}
                          className={`flex flex-col items-start rounded-xl border-2 p-3 text-left transition-all ${
                            !compatible
                              ? 'border-white/8 bg-[#081122]/60 opacity-45 cursor-not-allowed'
                              : active
                                ? 'border-amber-300 bg-[#142b52] shadow-[0_0_16px_rgba(250,204,21,0.28)] cursor-pointer'
                                : 'border-white/14 bg-[#091529]/90 hover:border-white/30 hover:bg-[#102242] cursor-pointer'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="font-display text-lg font-extrabold tracking-wide text-white leading-none">
                              {arch.name}
                            </span>
                            {recommended && compatible && (
                              <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                                Natural Fit
                              </span>
                            )}
                            {!compatible && (
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                {arch.gkOnly ? 'GK Only' : 'Outfield Only'}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs font-medium leading-snug text-slate-300">
                            {arch.tagline}
                          </p>
                          <div className="mt-1.5 text-[11px] font-bold text-emerald-300">
                            Focus: {arch.strengths.join(' · ')}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Live Player Preview & Attributes */}
          <aside className="lg:sticky lg:top-4 space-y-4">
            <div className="overflow-hidden rounded-2xl border-2 border-white/25 bg-[#0b182e] shadow-[0_18px_42px_rgba(4,12,28,0.72)]">
              {/* Preview Header */}
              <div className="flex items-center justify-between gap-3 border-b border-white/12 bg-gradient-to-r from-[#13294d] via-[#0e203e] to-[#13294d] px-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-white/12 px-1.5 py-0.5 font-clock text-xs font-extrabold text-slate-100 tabular-nums">
                      #{previewPlayer.shirtNumber}
                    </span>
                    <span className="rounded bg-sky-400/20 border border-sky-400/40 px-1.5 py-0.5 text-[11px] font-extrabold text-sky-200">
                      {previewPlayer.primaryPosition}
                    </span>
                    {previewPlayer.secondaryPositions[0] && (
                      <span className="rounded bg-white/10 border border-white/15 px-1.5 py-0.5 text-[11px] font-bold text-slate-200">
                        {previewPlayer.secondaryPositions[0]}{' '}
                        {previewPlayer.secondaryRatings?.[previewPlayer.secondaryPositions[0]]}
                      </span>
                    )}
                  </div>
                  <h3
                    data-testid="pc-preview-name"
                    className="mt-1 truncate font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white leading-none"
                  >
                    {displayName}
                  </h3>
                  <p className="mt-1 text-xs font-semibold text-amber-300">
                    {archetypeMeta.name}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex flex-col items-center">
                    <span
                      data-testid="pc-preview-ovr"
                      className={`rounded-xl px-3 py-1.5 font-clock text-3xl font-black leading-none tabular-nums shadow ${getRatingColorClass(
                        previewPlayer.overall
                      )}`}
                    >
                      {previewPlayer.overall}
                    </span>
                    <span className="mt-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-300">
                      {getRatingTierLabel(previewPlayer.overall)}
                    </span>
                  </div>
                  <div className="flex flex-col items-center">
                    <span
                      data-testid="pc-preview-potential"
                      className="rounded-xl border border-amber-400/55 bg-amber-500/20 px-2.5 py-1.5 font-clock text-2xl font-black leading-none text-amber-200 tabular-nums shadow"
                    >
                      {previewPlayer.potential ?? previewPlayer.overall}
                    </span>
                    <span className="mt-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                      POT
                    </span>
                  </div>
                </div>
              </div>

              {/* 2D Football Blitz Sprite + Bio Summary */}
              <div className="p-4 space-y-4">
                <div className="flex items-center gap-4 rounded-xl border border-white/10 bg-[#091529]/90 p-3">
                  <CreatedPlayerAvatar
                    shirtNumber={previewPlayer.shirtNumber}
                    skinTone={draft.skinTone}
                    hairColor={draft.hairColor}
                    isGoalkeeper={draft.primaryPosition === 'GK'}
                    heightCm={draft.heightCm}
                    className="h-[104px] w-[104px]"
                  />
                  <dl className="flex-1 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                    <div>
                      <dt className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        Nation
                      </dt>
                      <dd className="font-bold text-white truncate">{draft.nationality}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        Age
                      </dt>
                      <dd className="font-bold text-white">{draft.age}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        Height
                      </dt>
                      <dd className="font-bold text-white tabular-nums">
                        {draft.heightCm} cm ({formatHeightImperial(draft.heightCm)})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        Foot
                      </dt>
                      <dd className="font-bold text-white">{draft.preferredFoot}</dd>
                    </div>
                  </dl>
                </div>

                {/* Live 6-Category Football Blitz Ratings */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-sky-200">
                      Starting Attributes
                    </span>
                    <span className="text-[11px] font-semibold text-slate-400">
                      Position-Weighted OVR
                    </span>
                  </div>
                  <div
                    data-testid="pc-preview-summary-stats"
                    className="grid grid-cols-3 gap-2"
                  >
                    {summaryStats.map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-xl border border-white/12 bg-[#091529]/90 px-2.5 py-2 text-center"
                      >
                        <div className="text-[10px] font-extrabold tracking-wider text-slate-400">
                          {stat.label}
                        </div>
                        <div
                          className={`mt-0.5 font-clock text-xl font-black tabular-nums leading-none ${getValueTextClass(
                            stat.value
                          )}`}
                        >
                          {stat.value}
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className={`h-full rounded-full ${getBarColorClass(stat.value)}`}
                            style={{ width: `${stat.value}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Expandable Full Detailed Attributes */}
                <div className="rounded-xl border border-white/12 bg-[#091529]/85 overflow-hidden">
                  <button
                    type="button"
                    data-testid="pc-toggle-detailed-btn"
                    aria-expanded={showDetailed}
                    onClick={() => setShowDetailed((prev) => !prev)}
                    className="flex min-h-[44px] w-full items-center justify-between px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider text-sky-200 hover:bg-white/5 cursor-pointer"
                  >
                    <span>
                      {previewPlayer.detailedAttributes?.kind === 'goalkeeper'
                        ? 'Detailed Goalkeeper Attributes (10)'
                        : 'Detailed Outfield Attributes (26)'}
                    </span>
                    {showDetailed ? (
                      <ChevronUp className="h-4 w-4 shrink-0" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0" />
                    )}
                  </button>

                  {showDetailed && previewPlayer.detailedAttributes && (
                    <div className="max-h-[300px] overflow-y-auto border-t border-white/10 p-3 space-y-3">
                      {previewPlayer.detailedAttributes.kind === 'goalkeeper' ? (
                        <div className="space-y-2">
                          {GOALKEEPER_ATTRIBUTE_KEYS.map((key) => {
                            const val =
                              previewPlayer.detailedAttributes?.kind === 'goalkeeper'
                                ? previewPlayer.detailedAttributes[key]
                                : 50;
                            const isPriority = prioritySet.has(key);
                            return (
                              <div key={key} className="space-y-0.5">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="flex items-center gap-1 font-bold text-slate-200">
                                    {isPriority && (
                                      <Star className="h-3 w-3 fill-amber-300 text-amber-300 shrink-0" />
                                    )}
                                    <span>{ATTRIBUTE_DEFINITIONS[key].label}</span>
                                  </span>
                                  <span
                                    className={`font-clock font-black tabular-nums ${getValueTextClass(
                                      val
                                    )}`}
                                  >
                                    {val}
                                  </span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                                  <div
                                    className={`h-full rounded-full ${getBarColorClass(val)}`}
                                    style={{ width: `${val}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        OUTFIELD_ATTRIBUTE_GROUPS.map((group) => (
                          <div key={group.id} className="space-y-1.5">
                            <div className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300 border-b border-white/10 pb-1">
                              {group.label}
                            </div>
                            {group.keys.map((key) => {
                              const val =
                                previewPlayer.detailedAttributes?.kind === 'outfield'
                                  ? previewPlayer.detailedAttributes[key]
                                  : 50;
                              const isPriority = prioritySet.has(key);
                              return (
                                <div key={key} className="space-y-0.5">
                                  <div className="flex items-center justify-between text-xs">
                                    <span
                                      className={`flex items-center gap-1 ${
                                        isPriority
                                          ? 'font-extrabold text-white'
                                          : 'font-semibold text-slate-300'
                                      }`}
                                    >
                                      {isPriority && (
                                        <Star className="h-3 w-3 fill-amber-300 text-amber-300 shrink-0" />
                                      )}
                                      <span>{ATTRIBUTE_DEFINITIONS[key].label}</span>
                                    </span>
                                    <span
                                      className={`font-clock font-black tabular-nums ${getValueTextClass(
                                        val
                                      )}`}
                                    >
                                      {val}
                                    </span>
                                  </div>
                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                                    <div
                                      className={`h-full rounded-full ${getBarColorClass(val)}`}
                                      style={{ width: `${val}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>

                {/* Validation summary if user submitted incomplete form */}
                {submitted && Object.keys(errors).length > 0 && (
                  <div
                    role="alert"
                    data-testid="pc-validation-summary"
                    className="rounded-xl border border-rose-400/50 bg-rose-500/15 px-3.5 py-2.5 text-xs font-bold text-rose-200"
                  >
                    Please enter your player&apos;s first and last name to save your career.
                  </div>
                )}

                {/* Primary Submit CTA */}
                <button
                  type="submit"
                  data-testid="pc-create-submit-btn"
                  className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-5 py-3 font-display text-2xl font-extrabold tracking-wider text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.55),0_4px_0_#0b4512,0_8px_18px_rgba(0,0,0,0.35)] hover:brightness-105 active:translate-y-0.5 transition-transform whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                  style={{ textShadow: '0 2px 0 #0a4410' }}
                >
                  <UserCheck className="h-6 w-6 shrink-0" />
                  <span>CHOOSE STARTING CLUB</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      </form>
      </div>
    </div>
  );
};
