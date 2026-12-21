import React from 'react';
import {
  GOAL_CELEBRATION_CATALOG,
  getCelebrationPreferenceLabel,
  type GoalCelebrationId,
  type GoalCelebrationPreference,
} from '../../game/celebrations';

interface CelebrationPickerPanelProps {
  value: GoalCelebrationPreference;
  onChange: (next: GoalCelebrationPreference) => void;
  compact?: boolean;
  subtitle?: string;
}

function CelebrationGlyph({ id }: { id: GoalCelebrationPreference }) {
  const stroke = 'currentColor';
  switch (id) {
    case 'random':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 3h5v5" />
          <path d="M4 20L21 3" />
          <path d="M21 16v5h-5" />
          <path d="M15 15l6 6" />
          <path d="M4 4l5 5" />
        </svg>
      );
    case 'knee_slide':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="13" cy="6" r="2" />
          <path d="M6 11l7-1 6 1" />
          <path d="M13 10l-1 6-6 2" />
          <path d="M3 20h14" />
        </svg>
      );
    case 'suiii':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="5" r="2" />
          <path d="M12 7v6" />
          <path d="M12 10l-7 4" />
          <path d="M12 10l7 4" />
          <path d="M12 13l-4 7" />
          <path d="M12 13l4 7" />
        </svg>
      );
    case 'arms_up':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="6" r="2" />
          <path d="M12 8v6" />
          <path d="M12 10L6 4" />
          <path d="M12 10l6-6" />
          <path d="M12 14l-3 6" />
          <path d="M12 14l3 6" />
        </svg>
      );
    case 'finger_point':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="2" />
          <path d="M8 12V3" />
          <path d="M16 12V3" />
          <path d="M8 12h8" />
          <path d="M12 12v8" />
        </svg>
      );
    case 'calm_down':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="6" r="2" />
          <path d="M12 8v6" />
          <path d="M6 12h12" />
          <path d="M7 15v2" />
          <path d="M17 15v2" />
          <path d="M12 14l-3 6" />
          <path d="M12 14l3 6" />
        </svg>
      );
    case 'heart':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 20s-7-4.6-7-9.6A4.2 4.2 0 0 1 12 7.5a4.2 4.2 0 0 1 7 2.9C19 15.4 12 20 12 20z" />
        </svg>
      );
    case 'slide_fist_pump':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="7" r="2" />
          <path d="M11 9v6" />
          <path d="M11 11l6-7" />
          <path d="M11 15l-5 4h11" />
        </svg>
      );
    case 'shush':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="10" r="6" />
          <path d="M12 10v10" />
          <path d="M9.5 8.5h.01" />
          <path d="M14.5 8.5h.01" />
        </svg>
      );
    case 'running':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="15" cy="5" r="2" />
          <path d="M4 11h16" />
          <path d="M13 11l-3 5-5 2" />
          <path d="M13 11l4 4-1 5" />
        </svg>
      );
    case 'team_celebration':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="6" r="2" />
          <circle cx="5.5" cy="8.5" r="1.7" />
          <circle cx="18.5" cy="8.5" r="1.7" />
          <path d="M9 19v-5a3 3 0 0 1 6 0v5" />
          <path d="M3 19v-4a2.5 2.5 0 0 1 4-2" />
          <path d="M21 19v-4a2.5 2.5 0 0 0-4-2" />
        </svg>
      );
  }
}

export const CelebrationPickerPanel: React.FC<CelebrationPickerPanelProps> = ({
  value,
  onChange,
  compact = false,
  subtitle,
}) => {
  const activeLabel = getCelebrationPreferenceLabel(value);
  const options: Array<{
    id: GoalCelebrationPreference;
    label: string;
    description: string;
    keyHint?: string;
  }> = [
    {
      id: 'random',
      label: 'Random (Variety)',
      description: 'Cycles dynamically through all 10 celebrations without immediate repeats.',
    },
    ...GOAL_CELEBRATION_CATALOG.map((item) => ({
      id: item.id as GoalCelebrationId,
      label: item.label,
      description: item.description,
      keyHint: item.keyHint,
    })),
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
            Goal Celebration
          </div>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>
          )}
        </div>
        <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
          Active: {activeLabel}
        </span>
      </div>

      <div
        className={`grid gap-2 ${
          compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'
        }`}
      >
        {options.map((opt) => {
          const selected = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              aria-pressed={selected}
              className={`min-h-[48px] flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition active:scale-[0.99] ${
                selected
                  ? 'border-amber-400/80 bg-amber-500/15 text-white shadow-[0_0_0_1px_rgba(251,191,36,0.28)]'
                  : 'border-white/10 bg-white/[0.03] text-slate-200 hover:border-white/25 hover:bg-white/[0.06]'
              }`}
            >
              <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  selected
                    ? 'bg-amber-400/20 text-amber-300'
                    : 'bg-white/[0.06] text-slate-300'
                }`}
              >
                <CelebrationGlyph id={opt.id} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-1.5">
                  <span className="truncate font-display text-sm font-black uppercase tracking-wide">
                    {opt.label}
                  </span>
                  {selected ? (
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                      Selected
                    </span>
                  ) : opt.keyHint ? (
                    <span className="hidden text-[10px] font-bold text-slate-500 sm:inline">
                      Key {opt.keyHint}
                    </span>
                  ) : null}
                </span>
                <span className="mt-0.5 block line-clamp-2 text-[11px] leading-snug text-slate-400">
                  {opt.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
