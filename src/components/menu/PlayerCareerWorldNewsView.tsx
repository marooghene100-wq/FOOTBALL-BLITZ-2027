import React, { useMemo, useState } from 'react';
import {
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { PyramidLeagueOptions } from './PyramidLeagueOptions';
import type { LeagueId } from '../../data/football/types';
import {
  WORLD_NEWS_CATEGORIES,
  formatTransferMoney,
  getTransferWindowStatus,
  type WorldFootballNewsState,
  type WorldNewsArticle,
  type WorldNewsCategory,
  type WorldNewsCompetitionScope,
} from '../../game/playerCareer';

interface PlayerCareerWorldNewsViewProps {
  worldNews: WorldFootballNewsState;
  userClubId: string | null;
  userLeagueId: LeagueId | null;
  currentWeekNumber: number;
  activeDayIndex: number;
  seasonLabel: string;
  onMarkAllRead: () => void;
}

type CategoryFilter = 'All' | WorldNewsCategory;
type CompetitionFilter = 'all' | WorldNewsCompetitionScope;
type TransferDeskTab = 'confirmed' | 'rumours';

function getCategoryAccentTextClass(category: WorldNewsCategory): string {
  switch (category) {
    case 'Transfers':
      return 'text-sky-300';
    case 'Derby News':
      return 'text-amber-300';
    case 'Trophy Winners':
    case 'Awards':
      return 'text-amber-200';
    case 'Match Results':
      return 'text-emerald-300';
    case 'Manager News':
      return 'text-rose-300';
    case 'International Football':
      return 'text-indigo-300';
    case 'League News':
      return 'text-cyan-300';
    case 'Club News':
      return 'text-slate-300';
    case 'Player News':
      return 'text-teal-300';
  }
}

export const PlayerCareerWorldNewsView: React.FC<PlayerCareerWorldNewsViewProps> = ({
  worldNews,
  userClubId,
  userLeagueId,
  currentWeekNumber,
  activeDayIndex,
  seasonLabel,
  onMarkAllRead,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('All');
  const [selectedCompetition, setSelectedCompetition] = useState<CompetitionFilter>('all');
  const [onlyCareerRelated, setOnlyCareerRelated] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedArticleId, setExpandedArticleId] = useState<string | null>(null);
  const [transferDeskTab, setTransferDeskTab] = useState<TransferDeskTab>('confirmed');

  const transferWindow = useMemo(
    () => getTransferWindowStatus(userLeagueId, currentWeekNumber, activeDayIndex, seasonLabel),
    [userLeagueId, currentWeekNumber, activeDayIndex, seasonLabel]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: worldNews.articles.length };
    for (const cat of WORLD_NEWS_CATEGORIES) counts[cat] = 0;
    for (const article of worldNews.articles) {
      counts[article.category] = (counts[article.category] ?? 0) + 1;
    }
    return counts;
  }, [worldNews.articles]);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return worldNews.articles.filter((article) => {
      if (selectedCategory !== 'All' && article.category !== selectedCategory) return false;
      if (selectedCompetition !== 'all' && article.competitionId !== selectedCompetition) {
        return false;
      }
      if (onlyCareerRelated) {
        const linkedToUserClub = Boolean(userClubId && article.clubIds?.includes(userClubId));
        if (!article.isCareerPlayerRelated && !linkedToUserClub) return false;
      }
      if (q) {
        const hay =
          `${article.headline} ${article.summary} ${article.body} ${article.competitionName} ${article.category} ${article.transferStage ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    worldNews.articles,
    selectedCategory,
    selectedCompetition,
    onlyCareerRelated,
    searchQuery,
    userClubId,
  ]);

  const leadStory: WorldNewsArticle | null = useMemo(() => {
    if (filteredArticles.length === 0) return null;
    return (
      filteredArticles.find((a) => a.prominence === 'featured') ??
      filteredArticles.find((a) => a.prominence === 'major') ??
      filteredArticles[0]
    );
  }, [filteredArticles]);

  const wireStories = useMemo(() => {
    if (!leadStory) return [];
    return filteredArticles.filter((a) => a.id !== leadStory.id);
  }, [filteredArticles, leadStory]);

  const hasActiveFilters =
    selectedCategory !== 'All' ||
    selectedCompetition !== 'all' ||
    onlyCareerRelated ||
    searchQuery.trim().length > 0;

  const handleResetFilters = () => {
    setSelectedCategory('All');
    setSelectedCompetition('all');
    setOnlyCareerRelated(false);
    setSearchQuery('');
  };

  const toggleExpanded = (articleId: string) => {
    setExpandedArticleId((prev) => (prev === articleId ? null : articleId));
  };

  const completedCups = useMemo(
    () => worldNews.cups.filter((c) => c.completed),
    [worldNews.cups]
  );

  const activeCups = useMemo(
    () => worldNews.cups.filter((c) => !c.completed).slice(0, 4),
    [worldNews.cups]
  );

  return (
    <section
      data-testid="pc-world-news-view"
      className="overflow-hidden rounded-[22px] border border-white/18 bg-[#0b182e]/96 shadow-[0_18px_44px_rgba(4,12,28,0.68)]"
    >
      {/* Masthead Header */}
      <div className="border-b border-white/12 bg-[#0e203d] px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-400 tabular-nums">
              Season {seasonLabel}
              <span aria-hidden="true"> · </span>
              {transferWindow.displayDate}
              <span aria-hidden="true"> · </span>
              {worldNews.articles.length} Reports
              {worldNews.unreadCount > 0 ? (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="text-amber-300 font-bold">{worldNews.unreadCount} Unread</span>
                </>
              ) : null}
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white leading-tight [text-wrap:balance]">
              WORLD FOOTBALL NEWS
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div
              data-testid="pc-world-news-window-status"
              className="text-right text-xs tabular-nums"
            >
              <p
                className={`font-bold ${
                  transferWindow.isDeadlineDay
                    ? 'text-amber-300'
                    : transferWindow.isOpen
                      ? 'text-emerald-300'
                      : 'text-slate-300'
                }`}
              >
                {transferWindow.isDeadlineDay
                  ? 'Transfer Deadline Day'
                  : transferWindow.windowLabel}
              </p>
              <p className="text-slate-400">
                {transferWindow.isOpen
                  ? `${transferWindow.daysRemaining}d left · ${transferWindow.nextWindowHint}`
                  : transferWindow.nextWindowHint}
              </p>
            </div>

            {worldNews.unreadCount > 0 && (
              <button
                type="button"
                data-testid="pc-world-news-mark-read-btn"
                onClick={onMarkAllRead}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/18 bg-[#122749] px-4 py-2 text-xs font-bold text-white hover:bg-[#1a3560] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CheckCheck className="h-4 w-4 text-sky-300 shrink-0" />
                <span>Mark All Read</span>
              </button>
            )}
          </div>
        </div>

        {/* Interactive Filter Controls */}
        <div className="mt-4 space-y-3">
          {/* Category Filter Strip */}
          <div
            role="tablist"
            aria-label="World football news categories"
            data-testid="pc-world-news-category-filters"
            className="flex items-center gap-1 overflow-x-auto rounded-xl bg-[#081326] p-1 border border-white/10"
          >
            {(['All', ...WORLD_NEWS_CATEGORIES] as const).map((cat) => {
              const active = selectedCategory === cat;
              const count = categoryCounts[cat] ?? 0;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`pc-world-news-cat-${cat.toLowerCase().replace(/\s+/g, '-')}`}
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[38px] shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                    active
                      ? 'bg-[#1a56db] text-white'
                      : 'text-slate-300 hover:bg-white/6 hover:text-white'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>

          {/* Competition Scope + Search + Career Toggle */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[210px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search clubs, players, derbies, or transfers..."
                data-testid="pc-world-news-search-input"
                className="min-h-[40px] w-full rounded-xl border border-white/14 bg-[#081326] pl-9 pr-8 py-2 text-xs font-medium text-white placeholder:text-slate-500 focus:border-sky-400/70 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <label className="flex items-center gap-2 rounded-xl border border-white/14 bg-[#081326] px-3 min-h-[40px]">
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span className="sr-only">Filter by competition</span>
              <select
                value={selectedCompetition}
                onChange={(e) => setSelectedCompetition(e.target.value as CompetitionFilter)}
                data-testid="pc-world-news-competition-select"
                className="bg-transparent py-1.5 text-xs font-bold text-slate-100 focus:outline-none cursor-pointer"
              >
                <option value="all" className="bg-[#0b182e]">
                  All Competitions
                </option>
                <PyramidLeagueOptions optionClassName="bg-[#0b182e]" />
                <optgroup label="Cups & International" className="bg-[#0b182e]">
                  <option value="continental" className="bg-[#0b182e]">
                    European Champions Cup
                  </option>
                  <option value="domestic-cup" className="bg-[#0b182e]">
                    Domestic Cups
                  </option>
                  <option value="international" className="bg-[#0b182e]">
                    International Football
                  </option>
                </optgroup>
              </select>
            </label>

            <button
              type="button"
              data-testid="pc-world-news-career-only-btn"
              onClick={() => setOnlyCareerRelated((v) => !v)}
              className={`min-h-[40px] rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                onlyCareerRelated
                  ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                  : 'border-white/14 bg-[#081326] text-slate-300 hover:text-white'
              }`}
            >
              My Club &amp; Career
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                data-testid="pc-world-news-reset-filters-btn"
                onClick={handleResetFilters}
                className="min-h-[40px] rounded-xl border border-white/12 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/6 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Newsroom Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
        {/* Left Column: Lead Story + Chronological News Wire */}
        <div className="lg:col-span-8 p-4 sm:p-6 space-y-6">
          {filteredArticles.length === 0 ? (
            <div
              data-testid="pc-world-news-empty"
              className="py-12 text-center space-y-3"
            >
              <p className="font-display text-xl font-bold text-white">
                No matching stories in the archive
              </p>
              <p className="mx-auto max-w-md text-xs text-slate-400 leading-relaxed">
                Advance days on the career calendar to simulate matches, derbies, transfers, and
                competitions across all 12 leagues, or broaden your active filters.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="min-h-[40px] rounded-xl bg-[#1a56db] px-4 py-2 text-xs font-bold text-white hover:bg-[#1e40af] cursor-pointer"
                >
                  Show All News
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Featured Lead Story */}
              {leadStory && (
                <article
                  data-testid="pc-world-news-lead-story"
                  className="pb-6 border-b border-white/12 space-y-3"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-slate-400 tabular-nums">
                    <span className={getCategoryAccentTextClass(leadStory.category)}>
                      {leadStory.category}
                    </span>
                    {leadStory.transferStage && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-200">{leadStory.transferStage}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{leadStory.competitionName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{leadStory.dateLabel}</span>
                    {leadStory.scoreline && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-bold text-white">
                          {leadStory.scoreline}
                        </span>
                      </>
                    )}
                    {leadStory.isCareerPlayerRelated && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-300">Your Career</span>
                      </>
                    )}
                  </div>

                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-snug [text-wrap:balance]">
                    {leadStory.headline}
                  </h3>

                  <p className="text-sm font-medium text-slate-200 leading-relaxed max-w-[70ch]">
                    {leadStory.summary}
                  </p>

                  <p className="text-xs text-slate-300/90 leading-relaxed max-w-[72ch]">
                    {leadStory.body}
                  </p>

                  {leadStory.facts && leadStory.facts.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs font-mono text-slate-300 tabular-nums">
                      {leadStory.facts.map((fact, idx) => (
                        <React.Fragment key={idx}>
                          {idx > 0 && (
                            <span aria-hidden="true" className="text-slate-600">
                              /
                            </span>
                          )}
                          <span>{fact}</span>
                        </React.Fragment>
                      ))}
                    </div>
                  )}
                </article>
              )}

              {/* Chronological News Wire */}
              {wireStories.length > 0 && (
                <div
                  data-testid="pc-world-news-list"
                  className="divide-y divide-white/10"
                >
                  {wireStories.map((article) => {
                    const isExpanded = expandedArticleId === article.id;
                    return (
                      <article
                        key={article.id}
                        data-testid={`pc-world-news-item-${article.id}`}
                        className="py-4 first:pt-0 last:pb-0"
                      >
                        <button
                          type="button"
                          onClick={() => toggleExpanded(article.id)}
                          className="w-full text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-lg"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-slate-400 tabular-nums">
                                <span className={getCategoryAccentTextClass(article.category)}>
                                  {article.category}
                                </span>
                                {article.transferStage && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-slate-200">{article.transferStage}</span>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span>{article.competitionName}</span>
                                <span aria-hidden="true">·</span>
                                <span>{article.dateLabel}</span>
                                {article.scoreline && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono font-bold text-emerald-200">
                                      {article.scoreline}
                                    </span>
                                  </>
                                )}
                                {!article.read && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-amber-300">New</span>
                                  </>
                                )}
                              </div>

                              <h4 className="font-display text-lg font-bold text-white group-hover:text-sky-200 transition-colors leading-snug">
                                {article.headline}
                              </h4>

                              <p className="text-xs text-slate-300 leading-relaxed max-w-[70ch]">
                                {article.summary}
                              </p>
                            </div>

                            <span className="mt-1 shrink-0 text-slate-400 group-hover:text-white transition-colors">
                              {isExpanded ? (
                                <ChevronUp className="h-4 w-4" />
                              ) : (
                                <ChevronDown className="h-4 w-4" />
                              )}
                            </span>
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="mt-2.5 pt-2.5 border-t border-white/8 space-y-2">
                            <p className="text-xs text-slate-200 leading-relaxed max-w-[72ch]">
                              {article.body}
                            </p>
                            {article.facts && article.facts.length > 0 && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-slate-300 tabular-nums">
                                {article.facts.map((fact, idx) => (
                                  <React.Fragment key={idx}>
                                    {idx > 0 && (
                                      <span aria-hidden="true" className="text-slate-600">
                                        /
                                      </span>
                                    )}
                                    <span>{fact}</span>
                                  </React.Fragment>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Right Rail: Transfer Desk, Cups & Honours */}
        <aside className="lg:col-span-4 p-4 sm:p-6 space-y-6 bg-[#091426]/65">
          {/* Transfer Desk */}
          <div data-testid="pc-world-news-transfer-desk" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-extrabold tracking-wide text-white">
                Transfer Desk
              </h3>
              <div className="flex items-center gap-1 rounded-lg bg-[#07101f] p-0.5 border border-white/10">
                <button
                  type="button"
                  data-testid="pc-world-news-desk-confirmed"
                  onClick={() => setTransferDeskTab('confirmed')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                    transferDeskTab === 'confirmed'
                      ? 'bg-[#1a56db] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Confirmed ({worldNews.completedTransfers.length})
                </button>
                <button
                  type="button"
                  data-testid="pc-world-news-desk-rumours"
                  onClick={() => setTransferDeskTab('rumours')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                    transferDeskTab === 'rumours'
                      ? 'bg-[#1a56db] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Market ({worldNews.activeRumours.length})
                </button>
              </div>
            </div>

            {transferDeskTab === 'confirmed' ? (
              worldNews.completedTransfers.length === 0 ? (
                <p className="text-xs text-slate-400 leading-relaxed">
                  No completed transfers logged yet this season. Confirmed signings and loans
                  appear here when clubs finalize moves during open transfer windows.
                </p>
              ) : (
                <div className="divide-y divide-white/8">
                  {worldNews.completedTransfers.slice(0, 8).map((deal) => (
                    <div key={deal.id} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-xs font-bold text-white">
                          {deal.playerName}
                        </span>
                        <span className="shrink-0 font-mono text-xs font-bold text-emerald-300 tabular-nums">
                          {deal.dealKind === 'loan'
                            ? 'Loan'
                            : formatTransferMoney(deal.feeEur)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 truncate">
                        {deal.fromClubName} → {deal.toClubName}
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {deal.position} · {deal.overall} OVR · {deal.dateLabel}
                      </p>
                    </div>
                  ))}
                </div>
              )
            ) : worldNews.activeRumours.length === 0 ? (
              <p className="text-xs text-slate-400 leading-relaxed">
                Transfer talks are quiet right now. Advance days to track emerging club interest,
                negotiations, and medical updates.
              </p>
            ) : (
              <div className="divide-y divide-white/8">
                {worldNews.activeRumours.slice(0, 8).map((rumour) => (
                  <div key={rumour.id} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-xs font-bold text-white">
                        {rumour.playerName}
                      </span>
                      <span className="shrink-0 text-[11px] font-bold text-sky-300">
                        {rumour.stage}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 truncate">
                      {rumour.fromClubName} → {rumour.toClubName}
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      {rumour.position} · {rumour.overall} OVR · Est.{' '}
                      {rumour.dealKind === 'loan'
                        ? 'Loan'
                        : formatTransferMoney(rumour.estimatedFeeEur)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Cups & Continental Watch */}
          <div className="pt-5 border-t border-white/10 space-y-3">
            <h3 className="font-display text-lg font-extrabold tracking-wide text-white">
              Cups &amp; Continental
            </h3>
            <div className="divide-y divide-white/8">
              {completedCups.length > 0
                ? completedCups.slice(0, 6).map((cup) => (
                    <div key={cup.cupId} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-bold text-white">{cup.name}</span>
                        <span className="font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                          {cup.finalScore ?? 'Final'}
                        </span>
                      </div>
                      <p className="text-[11px] text-emerald-300 font-semibold">
                        Winners: {cup.championName}
                      </p>
                    </div>
                  ))
                : activeCups.map((cup) => {
                    const stageName =
                      cup.currentStageIndex === 0
                        ? 'Quarter-Finals ahead'
                        : cup.currentStageIndex === 1
                          ? 'Semi-Finals set'
                          : 'Finalists confirmed';
                    return (
                      <div key={cup.cupId} className="py-2 first:pt-0 last:pb-0">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs font-bold text-white">{cup.name}</span>
                          <span className="text-[11px] text-slate-400">{cup.countryLabel}</span>
                        </div>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {stageName} · {cup.participantClubIds.length} clubs remaining
                        </p>
                      </div>
                    );
                  })}
            </div>
          </div>

          {/* Season Honours & Awards Ledger */}
          <div
            data-testid="pc-world-news-awards-ledger"
            className="pt-5 border-t border-white/10 space-y-3"
          >
            <h3 className="font-display text-lg font-extrabold tracking-wide text-white">
              Awards &amp; Honours
            </h3>
            {worldNews.seasonAwards.length === 0 ? (
              <p className="text-xs text-slate-400 leading-relaxed">
                Monthly Player of the Month honours and end-of-season awards (Golden Boot, Player
                of the Season, Manager of the Season) are published strictly from completed match
                statistics.
              </p>
            ) : (
              <div className="divide-y divide-white/8">
                {worldNews.seasonAwards.slice(0, 8).map((award) => (
                  <div key={award.id} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-bold text-amber-200">{award.awardName}</span>
                      <span className="text-[11px] text-slate-400 truncate">
                        {award.competitionName}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-white">
                      {award.winnerName} · {award.clubOrNationName}
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums">{award.statCitation}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
};
