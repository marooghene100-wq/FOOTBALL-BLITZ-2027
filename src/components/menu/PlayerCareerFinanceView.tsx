import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  Building2,
  Coins,
  Handshake,
  History,
  LineChart,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  computePlayerFinancialSummary,
  formatEuroCurrency,
  getPlayerCareerLifestylePortfolio,
  getReputationTierLabel,
  normalizePlayerEconomyState,
  purchaseCareerBusiness,
  sellCareerBusiness,
  signCareerSponsorship,
  tradeCareerStock,
  type PlayerCareerSave,
} from '../../game/playerCareer';
import { findOfflineClubById } from '../../data/football/offlineDb';

type FinanceSectionTab = 'sponsorships' | 'businesses' | 'stocks' | 'history';

interface PlayerCareerFinanceViewProps {
  save: PlayerCareerSave;
  onUpdateSave?: (nextSave: PlayerCareerSave) => void;
  onNotify?: (message: string) => void;
}

export const PlayerCareerFinanceView: React.FC<PlayerCareerFinanceViewProps> = ({
  save,
  onUpdateSave,
  onNotify,
}) => {
  const [sectionTab, setSectionTab] = useState<FinanceSectionTab>('sponsorships');
  const isRetired = Boolean(save.legacy?.isRetired);

  const economy = useMemo(
    () =>
      normalizePlayerEconomyState(save.economy, {
        player: save.player,
        club: save.clubId ? findOfflineClubById(save.clubId) ?? null : null,
        contract: save.contract ?? null,
        squadRole: save.expectedSquadRole,
      }),
    [save.economy, save.player, save.clubId, save.contract, save.expectedSquadRole]
  );

  const lifestylePortfolio = useMemo(
    () => getPlayerCareerLifestylePortfolio(save),
    [save]
  );

  const summary = useMemo(
    () =>
      computePlayerFinancialSummary(economy, save.contract ?? null, {
        lifestyleAssetValue: lifestylePortfolio.totalAssetValue,
        weeklyLifestyleNet: lifestylePortfolio.weeklyNetLifestyleFlow,
      }),
    [economy, save.contract, lifestylePortfolio]
  );

  const activeSponsorshipCount = useMemo(
    () => economy.sponsorships.filter((s) => s.status === 'active').length,
    [economy.sponsorships]
  );

  const ownedBusinessCount = useMemo(
    () => economy.businesses.filter((b) => b.owned).length,
    [economy.businesses]
  );

  const handleSignSponsorship = (sponsorshipId: string) => {
    if (isRetired) return;
    const outcome = signCareerSponsorship(save, sponsorshipId);
    if (outcome.accepted) {
      onUpdateSave?.(outcome.save);
    }
    onNotify?.(outcome.message);
  };

  const handleBuyBusiness = (businessId: string) => {
    if (isRetired) return;
    const outcome = purchaseCareerBusiness(save, businessId);
    if (outcome.purchased) {
      onUpdateSave?.(outcome.save);
    }
    onNotify?.(outcome.message);
  };

  const handleSellBusiness = (businessId: string) => {
    if (isRetired) return;
    const outcome = sellCareerBusiness(save, businessId);
    if (outcome.sold) {
      onUpdateSave?.(outcome.save);
    }
    onNotify?.(outcome.message);
  };

  const handleTradeStock = (ticker: string, action: 'buy' | 'sell', shares: number) => {
    if (isRetired) return;
    const outcome = tradeCareerStock(save, ticker, action, shares);
    if (outcome.executed) {
      onUpdateSave?.(outcome.save);
    }
    onNotify?.(outcome.message);
  };

  return (
    <section
      data-testid="pc-finance-hub"
      className="overflow-hidden rounded-[22px] border-[3px] border-white/85 bg-[#0d1c34]/96 shadow-[0_18px_44px_rgba(4,12,28,0.68)] ring-2 ring-[#2563eb]/50"
    >
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
        style={{
          background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)',
          borderBottom: '2px solid rgba(11, 25, 52, 0.55)',
        }}
      >
        <div className="flex items-center gap-2.5">
          <Wallet className="h-5 w-5 text-amber-300 shrink-0" />
          <div>
            <h2
              className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white leading-none"
              style={{ textShadow: '0 2px 0 #0a2658' }}
            >
              PLAYER WALLET, SPONSORSHIPS &amp; INVESTMENTS
            </h2>
            <p className="mt-0.5 text-[11px] font-bold text-sky-100">
              Simulated career earnings in EUR (€) · Public Reputation: {economy.reputation}/100 ({getReputationTierLabel(economy.reputation)})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            data-testid="pc-finance-networth-badge"
            className="rounded-lg border border-emerald-300/45 bg-emerald-500/20 px-3 py-1 font-clock text-xs font-black text-emerald-200 tabular-nums"
          >
            Net Worth: {formatEuroCurrency(summary.netWorth)}
          </span>
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-5">
        {/* Wallet & Salary Summary Grid */}
        <div
          data-testid="pc-finance-wallet-summary"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5"
        >
          <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/12 p-3">
            <span className="block text-[10px] font-extrabold uppercase tracking-wider text-emerald-200/90">
              Wallet Balance
            </span>
            <span
              data-testid="pc-finance-balance"
              className="mt-1 block font-clock text-lg sm:text-xl font-black text-emerald-300 tabular-nums"
            >
              {formatEuroCurrency(summary.walletBalance)}
            </span>
          </div>

          <div className="rounded-2xl border border-white/14 bg-[#091529] p-3">
            <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Weekly Salary
            </span>
            <span
              data-testid="pc-finance-weekly-salary"
              className="mt-1 block font-clock text-lg sm:text-xl font-black text-white tabular-nums"
            >
              {formatEuroCurrency(summary.weeklySalary)}
            </span>
            <span className="text-[10px] font-semibold text-slate-400">
              {economy.isFreeAgent ? 'Free Agent' : save.contract?.clubCode ?? 'Club Wage'}
            </span>
          </div>

          <div className="rounded-2xl border border-white/14 bg-[#091529] p-3">
            <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Monthly Est. (4w)
            </span>
            <span className="mt-1 block font-clock text-lg font-black text-sky-300 tabular-nums">
              {formatEuroCurrency(summary.monthlySalaryEstimate)}
            </span>
          </div>

          <div className="rounded-2xl border border-white/14 bg-[#091529] p-3">
            <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Annual Salary (52w)
            </span>
            <span className="mt-1 block font-clock text-lg font-black text-sky-200 tabular-nums">
              {formatEuroCurrency(summary.annualSalary)}
            </span>
          </div>

          <div className="rounded-2xl border border-white/14 bg-[#091529] p-3">
            <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Career Earnings
            </span>
            <span
              data-testid="pc-finance-career-earnings"
              className="mt-1 block font-clock text-lg font-black text-amber-300 tabular-nums"
            >
              {formatEuroCurrency(summary.careerEarnings)}
            </span>
          </div>

          <div className="rounded-2xl border border-white/14 bg-[#091529] p-3">
            <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Portfolio &amp; Assets
            </span>
            <span className="mt-1 block font-clock text-lg font-black text-white tabular-nums">
              {formatEuroCurrency(summary.businessEquity + summary.stockPortfolioValue)}
            </span>
            <span className="text-[10px] font-semibold text-slate-400">
              {ownedBusinessCount} Biz · {formatEuroCurrency(summary.stockPortfolioValue)} Stocks
            </span>
          </div>
        </div>

        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Finance sub-sections"
          className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl border border-white/15 bg-[#091529] p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === 'sponsorships'}
            data-testid="pc-finance-tab-sponsorships"
            onClick={() => setSectionTab('sponsorships')}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 font-display text-sm font-extrabold uppercase tracking-wider cursor-pointer transition-colors ${
              sectionTab === 'sponsorships'
                ? 'bg-gradient-to-b from-[#2b8dff] to-[#1060e3] text-white border border-amber-300/70'
                : 'text-slate-300 hover:bg-[#13294b] hover:text-white'
            }`}
          >
            <Handshake className="h-4 w-4 shrink-0" />
            <span>Sponsorships ({activeSponsorshipCount}/2)</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === 'businesses'}
            data-testid="pc-finance-tab-businesses"
            onClick={() => setSectionTab('businesses')}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 font-display text-sm font-extrabold uppercase tracking-wider cursor-pointer transition-colors ${
              sectionTab === 'businesses'
                ? 'bg-gradient-to-b from-[#2b8dff] to-[#1060e3] text-white border border-amber-300/70'
                : 'text-slate-300 hover:bg-[#13294b] hover:text-white'
            }`}
          >
            <Building2 className="h-4 w-4 shrink-0" />
            <span>Businesses ({ownedBusinessCount})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === 'stocks'}
            data-testid="pc-finance-tab-stocks"
            onClick={() => setSectionTab('stocks')}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 font-display text-sm font-extrabold uppercase tracking-wider cursor-pointer transition-colors ${
              sectionTab === 'stocks'
                ? 'bg-gradient-to-b from-[#2b8dff] to-[#1060e3] text-white border border-amber-300/70'
                : 'text-slate-300 hover:bg-[#13294b] hover:text-white'
            }`}
          >
            <LineChart className="h-4 w-4 shrink-0" />
            <span>Stock Market</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === 'history'}
            data-testid="pc-finance-tab-history"
            onClick={() => setSectionTab('history')}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 font-display text-sm font-extrabold uppercase tracking-wider cursor-pointer transition-colors ${
              sectionTab === 'history'
                ? 'bg-gradient-to-b from-[#2b8dff] to-[#1060e3] text-white border border-amber-300/70'
                : 'text-slate-300 hover:bg-[#13294b] hover:text-white'
            }`}
          >
            <History className="h-4 w-4 shrink-0" />
            <span>Ledger ({economy.financialLedger.length})</span>
          </button>
        </div>

        {/* 1. SPONSORSHIPS */}
        {sectionTab === 'sponsorships' && (
          <div data-testid="pc-finance-sponsorships-panel" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>
                Sign up to <strong>2 simultaneous brand endorsements</strong>. Higher Reputation and Overall Rating unlock lucrative global partners.
              </span>
              <span className="font-clock font-bold text-amber-300 tabular-nums">
                Rep {economy.reputation}/100 · OVR {save.player.overall}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {economy.sponsorships.map((deal) => {
                const eligible =
                  economy.reputation >= deal.minReputation &&
                  save.player.overall >= deal.minOverall;
                const isActive = deal.status === 'active';
                return (
                  <div
                    key={deal.id}
                    data-testid={`pc-sponsorship-card-${deal.id}`}
                    className={`flex flex-col justify-between rounded-2xl border-2 p-4 space-y-3 ${
                      isActive
                        ? 'border-emerald-400/55 bg-emerald-500/10'
                        : eligible
                          ? 'border-white/18 bg-[#091529]'
                          : 'border-white/10 bg-[#091529]/65 opacity-85'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                            {deal.sector}
                          </span>
                          <h3 className="font-display text-xl font-extrabold text-white leading-tight">
                            {deal.sponsorName}
                          </h3>
                        </div>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                            isActive
                              ? 'border-emerald-300/60 bg-emerald-500/25 text-emerald-200'
                              : deal.status === 'expired'
                                ? 'border-slate-500/50 bg-slate-600/20 text-slate-300'
                                : eligible
                                  ? 'border-amber-300/50 bg-amber-500/20 text-amber-200'
                                  : 'border-white/15 bg-white/5 text-slate-400'
                          }`}
                        >
                          {isActive
                            ? `Active (${deal.weeksRemaining}w left)`
                            : deal.status === 'expired'
                              ? 'Completed'
                              : eligible
                                ? 'Unlocked'
                                : `Req ${deal.minReputation} Rep / ${deal.minOverall} OVR`}
                        </span>
                      </div>

                      <p className="text-xs font-medium text-slate-300">{deal.description}</p>

                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-2">
                          <span className="block text-[10px] font-bold uppercase text-slate-400">
                            Weekly Income
                          </span>
                          <span className="font-clock font-black text-emerald-300 tabular-nums">
                            +{formatEuroCurrency(deal.weeklyIncome)}
                          </span>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-2">
                          <span className="block text-[10px] font-bold uppercase text-slate-400">
                            Goal / CS Bonus
                          </span>
                          <span className="font-clock font-black text-amber-300 tabular-nums">
                            +{formatEuroCurrency(deal.matchGoalOrCsBonus)}
                          </span>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-2">
                          <span className="block text-[10px] font-bold uppercase text-slate-400">
                            Earned Total
                          </span>
                          <span className="font-clock font-black text-white tabular-nums">
                            {formatEuroCurrency(deal.totalEarned)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {isActive ? (
                      <div className="flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200">
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                        <span>Weekly retainer deposits automatically each Monday.</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        data-testid={`pc-sign-sponsorship-${deal.id}`}
                        disabled={isRetired || !eligible || activeSponsorshipCount >= 2}
                        onClick={() => handleSignSponsorship(deal.id)}
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-4 py-2 font-display text-base font-extrabold tracking-wider text-white shadow-[0_3px_0_#0b4512] hover:brightness-105 disabled:opacity-45 disabled:border-slate-700 disabled:from-slate-700 disabled:to-slate-800 cursor-pointer"
                      >
                        <Award className="h-4 w-4 shrink-0" />
                        <span>
                          {!eligible
                            ? `NEED ${deal.minReputation} REP & ${deal.minOverall} OVR`
                            : activeSponsorshipCount >= 2
                              ? 'SLOTS FULL (MAX 2)'
                              : `SIGN ENDORSEMENT`}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 2. BUSINESS OWNERSHIP */}
        {sectionTab === 'businesses' && (
          <div data-testid="pc-finance-businesses-panel" className="space-y-3">
            <p className="text-xs text-slate-300">
              Invest your career savings into off-pitch businesses. Weekly revenue fluctuates with market demand and operating expenses — profitable weeks grow business reputation, while slow weeks can record net losses.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {economy.businesses.map((biz) => {
                const canAfford = economy.walletBalance >= biz.purchaseCost;
                const resaleEstimate = Math.round(
                  biz.purchaseCost * (0.72 + (biz.businessReputation / 100) * 0.35)
                );
                return (
                  <div
                    key={biz.id}
                    data-testid={`pc-business-card-${biz.id}`}
                    className={`flex flex-col justify-between rounded-2xl border-2 p-4 space-y-3 ${
                      biz.owned
                        ? 'border-sky-400/55 bg-sky-500/10'
                        : 'border-white/18 bg-[#091529]'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                            {biz.categoryLabel}
                          </span>
                          <h3 className="font-display text-xl font-extrabold text-white leading-tight">
                            {biz.name}
                          </h3>
                        </div>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                            biz.owned
                              ? 'border-sky-300/60 bg-sky-500/25 text-sky-200'
                              : 'border-white/15 bg-white/5 text-slate-300'
                          }`}
                        >
                          {biz.owned ? `Owned (${biz.weeksOwned}w)` : 'Available'}
                        </span>
                      </div>

                      <p className="text-xs font-medium text-slate-300">{biz.description}</p>

                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-2">
                          <span className="block text-[10px] font-bold uppercase text-slate-400">
                            Buy Cost
                          </span>
                          <span className="font-clock font-black text-white tabular-nums">
                            {formatEuroCurrency(biz.purchaseCost)}
                          </span>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-2">
                          <span className="block text-[10px] font-bold uppercase text-slate-400">
                            Base Rev / Wk
                          </span>
                          <span className="font-clock font-black text-emerald-300 tabular-nums">
                            ~{formatEuroCurrency(biz.baseWeeklyRevenue)}
                          </span>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-[#0d1c34] p-2">
                          <span className="block text-[10px] font-bold uppercase text-slate-400">
                            Weekly Cost
                          </span>
                          <span className="font-clock font-black text-rose-300 tabular-nums">
                            -{formatEuroCurrency(biz.weeklyOperatingCost)}
                          </span>
                        </div>
                      </div>

                      {biz.owned && (
                        <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/12 bg-[#0d1c34]/90 p-2.5 text-xs">
                          <div>
                            <span className="block text-[10px] font-bold uppercase text-slate-400">
                              Last Week P/L
                            </span>
                            <span
                              className={`font-clock font-black tabular-nums ${
                                biz.lastWeekNet >= 0 ? 'text-emerald-300' : 'text-rose-300'
                              }`}
                            >
                              {biz.lastWeekNet >= 0 ? '+' : ''}
                              {formatEuroCurrency(biz.lastWeekNet)}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[10px] font-bold uppercase text-slate-400">
                              Total Profit
                            </span>
                            <span
                              className={`font-clock font-black tabular-nums ${
                                biz.cumulativeProfit >= 0 ? 'text-emerald-300' : 'text-rose-300'
                              }`}
                            >
                              {biz.cumulativeProfit >= 0 ? '+' : ''}
                              {formatEuroCurrency(biz.cumulativeProfit)}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[10px] font-bold uppercase text-slate-400">
                              Reputation
                            </span>
                            <span className="font-clock font-black text-amber-300 tabular-nums">
                              {biz.businessReputation}/100
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    {biz.owned ? (
                      <button
                        type="button"
                        data-testid={`pc-sell-business-${biz.id}`}
                        disabled={isRetired}
                        onClick={() => handleSellBusiness(biz.id)}
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/20 px-4 py-2 font-display text-base font-extrabold tracking-wider text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                      >
                        <Coins className="h-4 w-4 shrink-0" />
                        <span>SELL STAKE (~{formatEuroCurrency(resaleEstimate)})</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid={`pc-buy-business-${biz.id}`}
                        disabled={isRetired || !canAfford}
                        onClick={() => handleBuyBusiness(biz.id)}
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0e4a16] bg-gradient-to-b from-[#34d92d] via-[#1ab71d] to-[#118b16] px-4 py-2 font-display text-base font-extrabold tracking-wider text-white shadow-[0_3px_0_#0b4512] hover:brightness-105 disabled:opacity-45 disabled:border-slate-700 disabled:from-slate-700 disabled:to-slate-800 cursor-pointer"
                      >
                        <Building2 className="h-4 w-4 shrink-0" />
                        <span>
                          {canAfford
                            ? `ACQUIRE FOR ${formatEuroCurrency(biz.purchaseCost)}`
                            : `NEED ${formatEuroCurrency(biz.purchaseCost - economy.walletBalance)} MORE`}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. SIMULATED STOCK MARKET */}
        {sectionTab === 'stocks' && (
          <div data-testid="pc-finance-stocks-panel" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>
                Offline simulated equities updated weekly with football &amp; commercial market swings. Zero real-money trading.
              </span>
              <span className="font-clock font-bold text-emerald-300 tabular-nums">
                Portfolio Value: {formatEuroCurrency(summary.stockPortfolioValue)}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {economy.stocks.map((stk) => {
                const delta = stk.currentPrice - stk.previousPrice;
                const pct =
                  stk.previousPrice > 0
                    ? Math.round((delta / stk.previousPrice) * 1000) / 10
                    : 0;
                const holdingVal = Math.round(stk.sharesOwned * stk.currentPrice);
                const unrealizedPl =
                  stk.sharesOwned > 0
                    ? Math.round((stk.currentPrice - stk.averageBuyPrice) * stk.sharesOwned)
                    : 0;

                // Build clean SVG sparkline points
                const hist = stk.priceHistory.length >= 2 ? stk.priceHistory : [stk.previousPrice, stk.currentPrice];
                const minP = Math.min(...hist);
                const maxP = Math.max(...hist);
                const span = Math.max(1, maxP - minP);
                const points = hist
                  .map((p, idx) => {
                    const x = (idx / Math.max(1, hist.length - 1)) * 120;
                    const y = 28 - ((p - minP) / span) * 24;
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(' ');

                return (
                  <div
                    key={stk.ticker}
                    data-testid={`pc-stock-card-${stk.ticker}`}
                    className="flex flex-col justify-between rounded-2xl border-2 border-white/18 bg-[#091529] p-4 space-y-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="rounded bg-white/10 px-1.5 py-0.5 font-clock text-[10px] font-black text-sky-200">
                            {stk.ticker}
                          </span>
                          <h3 className="mt-1 font-display text-lg font-extrabold text-white leading-tight">
                            {stk.companyName}
                          </h3>
                          <span className="text-[11px] font-semibold text-slate-400">
                            {stk.sector}
                          </span>
                        </div>

                        <div className="text-right shrink-0">
                          <span
                            data-testid={`pc-stock-price-${stk.ticker}`}
                            className="block font-clock text-xl font-black text-white tabular-nums"
                          >
                            {formatEuroCurrency(stk.currentPrice)}
                          </span>
                          <span
                            className={`inline-flex items-center gap-0.5 font-clock text-xs font-black tabular-nums ${
                              delta >= 0 ? 'text-emerald-300' : 'text-rose-300'
                            }`}
                          >
                            {delta >= 0 ? (
                              <TrendingUp className="h-3.5 w-3.5" />
                            ) : (
                              <TrendingDown className="h-3.5 w-3.5" />
                            )}
                            {delta >= 0 ? '+' : ''}
                            {pct.toFixed(1)}%
                          </span>
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#0d1c34] px-3 py-2 flex items-center justify-between gap-3">
                        <svg viewBox="0 0 120 32" className="h-8 w-28 shrink-0" aria-hidden="true">
                          <polyline
                            fill="none"
                            stroke={delta >= 0 ? '#34d399' : '#fb7185'}
                            strokeWidth="2.2"
                            points={points}
                          />
                        </svg>
                        <div className="text-right text-[11px] font-semibold tabular-nums">
                          <div className="text-white font-bold">
                            {stk.sharesOwned} sh ({formatEuroCurrency(holdingVal)})
                          </div>
                          {stk.sharesOwned > 0 && (
                            <div className={unrealizedPl >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                              P/L: {unrealizedPl >= 0 ? '+' : ''}
                              {formatEuroCurrency(unrealizedPl)}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      <button
                        type="button"
                        data-testid={`pc-stock-buy1-${stk.ticker}`}
                        disabled={isRetired || economy.walletBalance < stk.currentPrice}
                        onClick={() => handleTradeStock(stk.ticker, 'buy', 1)}
                        className="min-h-[44px] rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-2 py-1.5 font-clock text-xs font-black text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-40 cursor-pointer"
                      >
                        +1
                      </button>
                      <button
                        type="button"
                        data-testid={`pc-stock-buy10-${stk.ticker}`}
                        disabled={isRetired || economy.walletBalance < stk.currentPrice * 10}
                        onClick={() => handleTradeStock(stk.ticker, 'buy', 10)}
                        className="min-h-[44px] rounded-xl border border-emerald-400/50 bg-emerald-500/25 px-2 py-1.5 font-clock text-xs font-black text-emerald-100 hover:bg-emerald-500/35 disabled:opacity-40 cursor-pointer"
                      >
                        +10
                      </button>
                      <button
                        type="button"
                        data-testid={`pc-stock-sell1-${stk.ticker}`}
                        disabled={isRetired || stk.sharesOwned < 1}
                        onClick={() => handleTradeStock(stk.ticker, 'sell', 1)}
                        className="min-h-[44px] rounded-xl border border-rose-400/45 bg-rose-500/20 px-2 py-1.5 font-clock text-xs font-black text-rose-200 hover:bg-rose-500/30 disabled:opacity-40 cursor-pointer"
                      >
                        -1
                      </button>
                      <button
                        type="button"
                        data-testid={`pc-stock-sellall-${stk.ticker}`}
                        disabled={isRetired || stk.sharesOwned < 1}
                        onClick={() => handleTradeStock(stk.ticker, 'sell', Math.max(1, stk.sharesOwned))}
                        className="min-h-[44px] rounded-xl border border-amber-400/45 bg-amber-500/20 px-2 py-1.5 font-clock text-[11px] font-black text-amber-200 hover:bg-amber-500/30 disabled:opacity-40 cursor-pointer"
                      >
                        ALL
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 4. FINANCIAL HISTORY LEDGER */}
        {sectionTab === 'history' && (
          <div data-testid="pc-finance-ledger-panel" className="space-y-2.5">
            {economy.financialLedger.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-[#091529] p-6 text-center text-sm font-semibold text-slate-300">
                No financial transactions recorded yet. Advance calendar weeks or play matches to log salary, bonuses, sponsorships, and investments.
              </div>
            ) : (
              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {economy.financialLedger.map((entry) => {
                  const isPositive = entry.amount >= 0;
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#091529] px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                            isPositive
                              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                              : 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {isPositive ? (
                            <ArrowUpRight className="h-4 w-4" />
                          ) : (
                            <ArrowDownRight className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <span className="block truncate font-extrabold text-white">
                            {entry.title}
                          </span>
                          <span className="block truncate text-[11px] font-medium text-slate-400">
                            {entry.dateLabel} · {entry.detail}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 font-clock text-sm font-black tabular-nums ${
                          isPositive ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {isPositive ? '+' : ''}
                        {formatEuroCurrency(entry.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
