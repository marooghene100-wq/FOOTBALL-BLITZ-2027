import React, { useMemo, useState } from 'react';
import {
  Award,
  Briefcase,
  Heart,
  Home,
  Mic,
  Newspaper,
  Shield,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  computeAverageTeammateChemistry,
  computeWeeklyFamilyExpenses,
  formatEuroCurrency,
  getMediaRelationshipTier,
  getReputationOpportunitySummary,
  type LifeSocialActionKind,
  type PlayerCareerSave,
  type RomanceStage,
} from '../../game/playerCareer';
import { computeFameProfile } from '../../game/openWorld/openWorldEngine';
import { CreatedPlayerAvatar } from './ExhibitionCardArtwork';

interface PlayerCareerLifeViewProps {
  save: PlayerCareerSave;
  onPerformLifeAction: (action: LifeSocialActionKind, targetId?: string) => void;
  onScheduleMediaInterview: () => void;
}

type LifeSubSection = 'reputation' | 'club_agent' | 'family_friends' | 'romance' | 'press';

function ScoreBar({ value, tone = 'sky' }: { value: number; tone?: 'sky' | 'emerald' | 'amber' | 'rose' }) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const fillClass =
    tone === 'emerald'
      ? 'bg-emerald-400'
      : tone === 'amber'
        ? 'bg-amber-400'
        : tone === 'rose'
          ? 'bg-rose-400'
          : 'bg-sky-400';
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
      <div
        className={`h-full rounded-full transition-all duration-300 ${fillClass}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

function getRomanceStageLabel(stage: RomanceStage): string {
  switch (stage) {
    case 'single':
      return 'Single';
    case 'acquaintance':
      return 'Getting To Know Each Other';
    case 'dating':
      return 'Dating';
    case 'serious':
      return 'Serious Relationship';
    case 'engaged':
      return 'Engaged';
    case 'married':
      return 'Married';
  }
}

export const PlayerCareerLifeView: React.FC<PlayerCareerLifeViewProps> = ({
  save,
  onPerformLifeAction,
  onScheduleMediaInterview,
}) => {
  const [subTab, setSubTab] = useState<LifeSubSection>('reputation');

  const life = save.life;
  const isRetired = Boolean(save.legacy?.isRetired);
  const playerAge = save.player.age;

  const repProfile = life?.reputationProfile;
  const rep = repProfile?.reputation ?? save.economy?.reputation ?? 25;
  const mediaRel = repProfile?.mediaRelationship ?? 50;
  const popularity = repProfile?.publicPopularity ?? 45;
  const sporting = repProfile?.sportingPrestige ?? rep;
  const commercial = repProfile?.commercialProfile ?? 18;
  const mediaTier = getMediaRelationshipTier(mediaRel);
  const repOpportunities = useMemo(() => getReputationOpportunitySummary(rep), [rep]);
  const fameProfile = useMemo(() => computeFameProfile(save), [save]);
  const intlEval = save.international?.currentEvaluation;

  const teammatesList = useMemo(
    () =>
      Object.values(life?.teammates ?? {}).sort((a, b) => b.score - a.score),
    [life?.teammates]
  );
  const avgTeammateChem = useMemo(
    () => (life ? computeAverageTeammateChemistry(life.teammates) : 60),
    [life]
  );
  const weeklyFamilyExp = useMemo(
    () => (life ? computeWeeklyFamilyExpenses(life) : 0),
    [life]
  );

  if (!life) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#0d1c34] p-6 text-sm text-slate-300">
        Personal life and relationships are initializing for this career.
      </div>
    );
  }

  const partner = life.romance.partner;

  return (
    <div className="space-y-5" data-testid="career-life-view">
      {/* Sub-navigation inside the unified Life & People tab */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
        {[
          { id: 'reputation' as const, label: 'Reputation & Media', icon: Award },
          { id: 'club_agent' as const, label: 'Club & Agent', icon: UserCheck },
          { id: 'family_friends' as const, label: 'Family & Friends', icon: Home },
          { id: 'romance' as const, label: 'Romance & Home', icon: Heart },
          { id: 'press' as const, label: `Press Room (${life.press.totalCompleted})`, icon: Mic },
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`min-h-[40px] flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                active
                  ? 'bg-sky-500 text-white shadow-md'
                  : 'border border-white/10 bg-[#0d1c34] text-slate-300 hover:border-sky-400/40 hover:text-white'
              }`}
              data-testid={`life-subtab-${item.id}`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. REPUTATION & MEDIA */}
      {subTab === 'reputation' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Composite Reputation Card */}
            <div className="lg:col-span-7 rounded-2xl border border-sky-400/25 bg-[#0d1c34] p-5 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-sky-300">
                    Player Reputation (0–100)
                  </div>
                  <h3 className="mt-1 font-display text-2xl font-extrabold text-white">
                    {repOpportunities.tier} · {repOpportunities.headline}
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">
                    Distinct from Overall Rating ({save.player.overall}) and Manager Trust ({save.economy?.managerTrust ?? 50}%). Driven primarily by match impact, trophies, and international caps.
                  </p>
                </div>
                <div
                  className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/15 font-clock text-2xl font-extrabold tabular-nums text-amber-200"
                  data-testid="life-reputation-score"
                >
                  {rep}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
                <div className="space-y-1.5 rounded-xl bg-black/25 p-3">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-300">Sporting Prestige (64%)</span>
                    <span className="font-clock font-bold tabular-nums text-emerald-300">{sporting}/100</span>
                  </div>
                  <ScoreBar value={sporting} tone="emerald" />
                </div>

                <div className="space-y-1.5 rounded-xl bg-black/25 p-3">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-300">Public Popularity (16%)</span>
                    <span className="font-clock font-bold tabular-nums text-sky-300">{popularity}/100</span>
                  </div>
                  <ScoreBar value={popularity} tone="sky" />
                </div>

                <div className="space-y-1.5 rounded-xl bg-black/25 p-3">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-300">Media Relationship (12%)</span>
                    <span className="font-clock font-bold tabular-nums text-amber-300">{mediaRel}/100</span>
                  </div>
                  <ScoreBar value={mediaRel} tone="amber" />
                </div>

                <div className="space-y-1.5 rounded-xl bg-black/25 p-3">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-300">Commercial Profile (Capped 8%)</span>
                    <span className="font-clock font-bold tabular-nums text-slate-200">{commercial}/100</span>
                  </div>
                  <ScoreBar value={commercial} tone="sky" />
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#10203a] p-3.5 space-y-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-2">
                    Current Standing Unlocks
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-200">
                    {repOpportunities.unlocks.map((u) => (
                      <li key={u} className="flex items-start gap-2">
                        <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0 mt-0.5" />
                        <span>{u}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 border-t border-white/10 pt-3">
                  <div className="rounded-lg border border-white/10 bg-black/25 px-2.5 py-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Open-World Fame
                    </div>
                    <div className="mt-0.5 text-xs font-extrabold text-sky-200">
                      {fameProfile.label}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {Math.round(fameProfile.recognitionChance * 100)}% Street Recognition
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-black/25 px-2.5 py-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      National Team Status
                    </div>
                    <div className="mt-0.5 text-xs font-extrabold text-emerald-200">
                      {save.international?.supported
                        ? intlEval?.calledUp
                          ? `${intlEval.selectedRole} (${save.international.nationalTeamCode})`
                          : `${save.international.nationalTeamName} Contender`
                        : save.player.nationality}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      Rep/Pop Impact: {(intlEval?.factors.reputationFactor ?? 0) >= 0 ? '+' : ''}
                      {(intlEval?.factors.reputationFactor ?? 0).toFixed(1)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-black/25 px-2.5 py-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      VIBE Followers
                    </div>
                    <div className="mt-0.5 font-clock text-xs font-extrabold text-amber-200 tabular-nums">
                      {(save.phone?.social.followersCount ?? 0).toLocaleString()}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      Popularity {popularity}/100
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Media Relationship & History Card */}
            <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0d1c34] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                    <Newspaper className="h-4 w-4" />
                    <span>Media Relationship</span>
                  </div>
                  <span
                    className="font-clock text-lg font-extrabold tabular-nums text-white"
                    data-testid="life-media-score"
                  >
                    {mediaRel}/100
                  </span>
                </div>
                <div className="text-sm font-bold text-white">{mediaTier}</div>
                <ScoreBar value={mediaRel} tone={mediaRel >= 60 ? 'emerald' : mediaRel >= 40 ? 'amber' : 'rose'} />
                <p className="text-xs text-slate-300 leading-relaxed">
                  Separate from fan popularity. Press conference composure shapes journalist tone, feature interviews, sponsorship leverage, and national team visibility.
                </p>

                <button
                  type="button"
                  disabled={isRetired || Boolean(life.press.activeSession)}
                  onClick={onScheduleMediaInterview}
                  className="min-h-[42px] w-full rounded-xl px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-white transition hover:brightness-110 disabled:opacity-50"
                  style={{ background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)' }}
                  data-testid="schedule-media-interview-btn"
                >
                  {life.press.activeSession ? 'Press Conference Ready' : 'Host Scheduled Media Interview'}
                </button>
              </div>

              <div className="border-t border-white/10 pt-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Recent Reputation Shifts
                </div>
                {(repProfile?.history.length ?? 0) === 0 ? (
                  <p className="text-xs text-slate-400">Play matches and answer media questions to build your footballing profile.</p>
                ) : (
                  <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                    {repProfile!.history.slice(0, 6).map((h) => (
                      <div key={h.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-300 truncate">{h.reason}</span>
                        <span
                          className={`shrink-0 font-clock font-bold tabular-nums ${
                            h.delta > 0 ? 'text-emerald-300' : h.delta < 0 ? 'text-rose-300' : 'text-slate-400'
                          }`}
                        >
                          {h.delta > 0 ? `+${h.delta}` : h.delta}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. CLUB & AGENT RELATIONSHIPS */}
      {subTab === 'club_agent' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Manager Relationship */}
            <div className="rounded-2xl border border-white/10 bg-[#0d1c34] p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>Manager Relationship</span>
                  </div>
                  <h4 className="mt-1 font-display text-lg font-extrabold text-white">
                    {life.manager.name}
                  </h4>
                  <div className="text-xs text-slate-400">
                    {life.manager.status} · Personality: {life.manager.personality}
                  </div>
                </div>
                <div className="font-clock text-2xl font-extrabold tabular-nums text-white" data-testid="life-manager-rel-score">
                  {life.manager.score}
                </div>
              </div>
              <ScoreBar value={life.manager.score} tone={life.manager.score >= 60 ? 'emerald' : 'amber'} />
              <div className="text-[11px] text-slate-400">
                Personal bond (separate from professional Manager Trust: {save.economy?.managerTrust ?? 50}%).
              </div>
              <button
                type="button"
                disabled={isRetired}
                onClick={() => onPerformLifeAction('manager_talk')}
                className="min-h-[42px] w-full rounded-xl border border-sky-400/35 bg-sky-500/15 px-3.5 py-2 text-xs font-bold text-sky-200 transition hover:bg-sky-500/25"
                data-testid="life-action-manager-checkin"
              >
                1-on-1 Tactical Check-In
              </button>
              {life.manager.memories.length > 0 && (
                <div className="border-t border-white/10 pt-2.5 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Recent Memories</div>
                  {life.manager.memories.slice(0, 3).map((m) => (
                    <div key={m.id} className="text-xs text-slate-300">
                      • {m.summary} <span className="text-slate-500">({m.dateLabel})</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Agent Relationship */}
            <div className="rounded-2xl border border-white/10 bg-[#0d1c34] p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    <Briefcase className="h-3.5 w-3.5" />
                    <span>Player Agent</span>
                  </div>
                  <h4 className="mt-1 font-display text-lg font-extrabold text-white">
                    {life.agent.name}
                  </h4>
                  <div className="text-xs text-slate-400">
                    {life.agent.status} · Personality: {life.agent.personality}
                  </div>
                </div>
                <div className="font-clock text-2xl font-extrabold tabular-nums text-white" data-testid="life-agent-rel-score">
                  {life.agent.score}
                </div>
              </div>
              <ScoreBar value={life.agent.score} tone="emerald" />
              <div className="text-[11px] text-slate-400">
                Shapes negotiation advice, market tone, and commercial outreach without guaranteeing deals.
              </div>
              <button
                type="button"
                disabled={isRetired}
                onClick={() => onPerformLifeAction('agent_strategy')}
                className="min-h-[42px] w-full rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
                data-testid="life-action-agent-talk"
              >
                Career Strategy Meeting
              </button>
              {life.agent.memories.length > 0 && (
                <div className="border-t border-white/10 pt-2.5 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Recent Memories</div>
                  {life.agent.memories.slice(0, 3).map((m) => (
                    <div key={m.id} className="text-xs text-slate-300">
                      • {m.summary} <span className="text-slate-500">({m.dateLabel})</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Individual Teammates */}
          <div className="rounded-2xl border border-white/10 bg-[#0d1c34] p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-sky-300" />
                <h4 className="font-display text-base font-extrabold text-white">
                  Individual Teammates
                </h4>
              </div>
              <div className="text-xs font-clock tabular-nums text-sky-200">
                Dressing Room Chemistry: <span className="font-bold text-white">{avgTeammateChem}/100</span>
              </div>
            </div>

            {teammatesList.length === 0 ? (
              <p className="text-xs text-slate-400">
                Sign with a club to build individual relationships with your real squadmates.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {teammatesList.slice(0, 9).map((mate) => (
                  <div
                    key={mate.id}
                    className="rounded-xl border border-white/10 bg-[#10203a] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-white/15 bg-[#0b182e]">
                        <CreatedPlayerAvatar
                          skinTone={mate.skinTone}
                          hairColor={mate.hairColor}
                          shirtNumber={mate.shirtNumber}
                          isGoalkeeper={mate.position === 'GK'}
                          className="h-full w-full"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold text-white">{mate.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {mate.position} · #{mate.shirtNumber} · {mate.personality}
                        </div>
                      </div>
                      <div className="font-clock text-sm font-extrabold tabular-nums text-sky-200">
                        {mate.score}
                      </div>
                    </div>
                    <ScoreBar value={mate.score} tone={mate.score >= 65 ? 'emerald' : mate.score < 42 ? 'rose' : 'sky'} />
                    {mate.memories[0] && (
                      <p
                        className={`truncate text-[11px] ${
                          mate.memories[0].sentiment === 'positive'
                            ? 'text-emerald-300/85'
                            : mate.memories[0].sentiment === 'negative'
                              ? 'text-rose-300/85'
                              : 'text-slate-400'
                        }`}
                        title={mate.memories[0].summary}
                      >
                        {mate.memories[0].summary}
                      </p>
                    )}
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span>{mate.status}</span>
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {(mate.score < 54 || mate.memories[0]?.sentiment === 'negative') && (
                          <button
                            type="button"
                            disabled={isRetired}
                            onClick={() => onPerformLifeAction('teammate_apologize', mate.playerId)}
                            className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
                          >
                            Apologize
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isRetired}
                          onClick={() => onPerformLifeAction('teammate_support', mate.playerId)}
                          className="rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/25"
                        >
                          Support
                        </button>
                        <button
                          type="button"
                          disabled={isRetired}
                          onClick={() => onPerformLifeAction('teammate_hangout', mate.playerId)}
                          className="rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25"
                        >
                          Dinner
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. FAMILY & FRIENDS */}
      {subTab === 'family_friends' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-[#0d1c34] p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-display text-base font-extrabold text-white">Family Circle</h4>
                <p className="text-xs text-slate-400">
                  Your parents and siblings age naturally each season and follow your career milestones.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {life.family.map((member) => (
                <div
                  key={member.id}
                  className={`rounded-xl border p-4 space-y-2.5 ${
                    member.alive
                      ? 'border-white/10 bg-[#10203a]'
                      : 'border-slate-500/25 bg-slate-900/50 opacity-85'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-white">{member.name}</div>
                      <div className="text-xs text-slate-400">
                        {member.relation} · {member.alive ? `Age ${member.age}` : `In loving memory (${member.passedAwaySeason ?? 'Remembered'})`}
                      </div>
                    </div>
                    {member.alive && (
                      <div className="font-clock text-base font-extrabold tabular-nums text-emerald-200">
                        {member.score}
                      </div>
                    )}
                  </div>
                  {member.alive ? (
                    <>
                      <ScoreBar value={member.score} tone="emerald" />
                      <div className="text-[11px] text-slate-400">
                        {member.status} · {member.personality}
                      </div>
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isRetired}
                          onClick={() => onPerformLifeAction('family_call', member.id)}
                          className="min-h-[38px] flex-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
                          data-testid={`life-family-call-${member.id}`}
                        >
                          Call
                        </button>
                        <button
                          type="button"
                          disabled={isRetired}
                          onClick={() => onPerformLifeAction('family_visit', member.id)}
                          className="min-h-[38px] flex-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                        >
                          Visit Home
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-slate-400 italic">
                      {member.passedAwayNote ?? 'Forever remembered as part of your football journey.'}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0d1c34] p-5 space-y-3">
            <h4 className="font-display text-base font-extrabold text-white">Close Friends</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {life.friends.map((friend) => (
                <div
                  key={friend.id}
                  className="rounded-xl border border-white/10 bg-[#10203a] p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-white">{friend.name}</div>
                      <div className="text-xs text-slate-400">
                        {friend.roleLabel} · {friend.personality}
                      </div>
                    </div>
                    <div className="font-clock text-base font-extrabold tabular-nums text-sky-200">
                      {friend.score}
                    </div>
                  </div>
                  <ScoreBar value={friend.score} tone="sky" />
                  <button
                    type="button"
                    disabled={isRetired}
                    onClick={() => onPerformLifeAction('friend_hangout', friend.id)}
                    className="min-h-[38px] w-full rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
                  >
                    Catch Up &amp; Unwind
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. ROMANCE & HOME LIFE */}
      {subTab === 'romance' && (
        <div className="space-y-4">
          {playerAge < 18 ? (
            <div className="rounded-2xl border border-amber-400/30 bg-[#0d1c34] p-6 space-y-2">
              <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
                <Shield className="h-4 w-4" />
                <span>Youth Development Stage (Age {playerAge})</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Romantic relationships, marriage, and starting a family unlock cleanly once your player reaches adulthood (age 18+). Focus on club breakthroughs, training, and family support for now.
              </p>
            </div>
          ) : (
            <>
              {!partner ? (
                <div className="rounded-2xl border border-white/10 bg-[#0d1c34] p-5 space-y-4">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                      Status: Single
                    </div>
                    <h4 className="mt-1 font-display text-lg font-extrabold text-white">
                      Meet Someone Outside Football
                    </h4>
                    <p className="mt-1 text-xs text-slate-300">
                      Partners are independent adults with their own careers, personalities, and schedules. Wealth never buys affection — genuine time and respect build a lasting relationship.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {life.romance.socialContacts.map((cand) => (
                      <div
                        key={cand.id}
                        className="rounded-xl border border-white/10 bg-[#10203a] p-4 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-bold text-white">{cand.name}</div>
                          <div className="text-xs text-sky-300">{cand.profession} · Age {cand.age}</div>
                          <div className="mt-1 text-[11px] text-slate-400">
                            Personality: {cand.personality}
                          </div>
                          <div className="mt-1.5 text-[11px] text-slate-300">
                            {cand.metContext}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isRetired}
                          onClick={() => onPerformLifeAction('romance_meet', cand.id)}
                          className="min-h-[40px] w-full rounded-xl px-3 py-2 text-xs font-bold text-white transition hover:brightness-110"
                          style={{ background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)' }}
                          data-testid={`romance-meet-${cand.id}`}
                        >
                          Introduce Yourself
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-sky-400/25 bg-[#0d1c34] p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                        {getRomanceStageLabel(partner.stage)}
                      </div>
                      <h4 className="mt-0.5 font-display text-xl font-extrabold text-white">
                        {partner.name}
                      </h4>
                      <div className="text-xs text-slate-300">
                        {partner.profession} · Age {partner.age} · {partner.personality}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-clock text-2xl font-extrabold tabular-nums text-white" data-testid="romance-partner-score">
                        {partner.score}/100
                      </div>
                      <div className="text-[11px] text-slate-400">{partner.status}</div>
                    </div>
                  </div>

                  <ScoreBar value={partner.score} tone={partner.score >= 60 ? 'emerald' : partner.score >= 35 ? 'amber' : 'rose'} />

                  {partner.hasActiveDisagreement && (
                    <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-amber-200">
                        There is a small misunderstanding to talk through with {partner.name}.
                      </div>
                      <button
                        type="button"
                        disabled={isRetired}
                        onClick={() => onPerformLifeAction('romance_resolve_disagreement')}
                        className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:brightness-110"
                      >
                        Talk It Through
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      disabled={isRetired}
                      onClick={() => onPerformLifeAction('romance_message')}
                      className="min-h-[42px] rounded-xl border border-sky-400/35 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
                      data-testid="romance-action-message"
                    >
                      Call / Message
                    </button>
                    <button
                      type="button"
                      disabled={isRetired}
                      onClick={() => onPerformLifeAction('romance_date')}
                      className="min-h-[42px] rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                      data-testid="romance-action-date"
                    >
                      Go On Date
                    </button>
                    <button
                      type="button"
                      disabled={isRetired}
                      onClick={() => onPerformLifeAction('romance_gift')}
                      className="min-h-[42px] rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
                    >
                      Thoughtful Gift
                    </button>

                    {partner.stage === 'dating' && (
                      <button
                        type="button"
                        disabled={isRetired}
                        onClick={() => onPerformLifeAction('romance_ask_official')}
                        className="min-h-[42px] rounded-xl bg-sky-500 px-3 py-2 text-xs font-extrabold text-white hover:brightness-110"
                      >
                        Become Serious
                      </button>
                    )}

                    {(partner.stage === 'serious' || partner.stage === 'engaged') && playerAge >= 19 && (
                      <button
                        type="button"
                        disabled={isRetired}
                        onClick={() => onPerformLifeAction('romance_propose')}
                        className="min-h-[42px] rounded-xl bg-amber-500 px-3 py-2 text-xs font-extrabold text-slate-950 hover:brightness-110"
                      >
                        Propose &amp; Marry
                      </button>
                    )}

                    {(partner.stage === 'married' || partner.stage === 'serious') && playerAge >= 20 && (
                      <button
                        type="button"
                        disabled={isRetired}
                        onClick={() => onPerformLifeAction('family_have_child')}
                        className="min-h-[42px] rounded-xl border border-emerald-400/40 bg-emerald-600/25 px-3 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-600/35"
                      >
                        Start / Grow Family
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isRetired}
                      onClick={() => onPerformLifeAction('romance_breakup')}
                      className="min-h-[42px] rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/20"
                    >
                      End Relationship
                    </button>
                  </div>

                  {partner.memories.length > 0 && (
                    <div className="border-t border-white/10 pt-3 space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Shared Memories
                      </div>
                      {partner.memories.slice(0, 4).map((m) => (
                        <div key={m.id} className="text-xs text-slate-300">
                          • {m.summary} <span className="text-slate-500">({m.dateLabel})</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Children & Household Summary */}
              {life.romance.children.length > 0 && (
                <div className="rounded-2xl border border-emerald-400/25 bg-[#0d1c34] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-display text-base font-extrabold text-white">
                      Children &amp; Family Home
                    </h4>
                    <span className="text-xs font-clock tabular-nums text-slate-300">
                      Household Costs: {formatEuroCurrency(weeklyFamilyExp)}/wk
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {life.romance.children.map((child) => (
                      <div
                        key={child.id}
                        className="rounded-xl border border-white/10 bg-[#10203a] p-3.5 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-bold text-white">{child.name}</div>
                          <div className="text-xs text-slate-400">
                            Age {child.age} · Born {child.bornSeason}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isRetired}
                          onClick={() => onPerformLifeAction('family_child_time', child.id)}
                          className="rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                        >
                          Family Time
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 5. PRESS ROOM ARCHIVE */}
      {subTab === 'press' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-[#0d1c34] p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="font-display text-base font-extrabold text-white">
                Press Conference Archive &amp; Media Desk
              </h4>
              <p className="text-xs text-slate-400">
                Press conferences open automatically around derbies, finals, trophies, and standout or controversial fixtures. You can also arrange a periodic media interview.
              </p>
            </div>
            <button
              type="button"
              disabled={isRetired || Boolean(life.press.activeSession)}
              onClick={onScheduleMediaInterview}
              className="min-h-[42px] rounded-xl px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-white transition hover:brightness-110 disabled:opacity-50"
              style={{ background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)' }}
            >
              {life.press.activeSession ? 'Session Ready' : 'Request Media Interview'}
            </button>
          </div>

          {life.press.history.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#0d1c34] p-6 text-center text-sm text-slate-400">
              No completed press conferences yet. Step into a big match or request an interview above.
            </div>
          ) : (
            <div className="space-y-3">
              {life.press.history.map((hist) => (
                <div
                  key={hist.id}
                  className="rounded-2xl border border-white/10 bg-[#0d1c34] p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-display text-sm font-extrabold text-white">{hist.title}</div>
                      <div className="text-[11px] text-slate-400">{hist.dateLabel} · Week {hist.weekNumber}</div>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-clock tabular-nums">
                      <span className={hist.overallMediaDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                        Media {hist.overallMediaDelta >= 0 ? `+${hist.overallMediaDelta}` : hist.overallMediaDelta}
                      </span>
                      <span className={hist.overallReputationDelta >= 0 ? 'text-amber-300' : 'text-rose-300'}>
                        Rep {hist.overallReputationDelta >= 0 ? `+${hist.overallReputationDelta}` : hist.overallReputationDelta}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1.5 border-t border-white/10 pt-2">
                    {hist.answers.map((ans) => (
                      <div key={ans.questionId} className="text-xs">
                        <span className="font-bold text-amber-200">“{ans.headlineGenerated}”</span>
                        <span className="text-slate-400"> — {ans.appliedLabels.join(' · ')}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
