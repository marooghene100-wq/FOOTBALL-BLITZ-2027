import React, { useMemo, useState } from 'react';
import {
  Building2,
  Car,
  CheckCircle2,
  Gem,
  History,
  Home,
  Laptop,
  Plane,
  Smartphone,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  LIFESTYLE_CATEGORIES,
  LIFESTYLE_SHOP_CATALOG,
  SMARTPHONE_HARDWARE_CATALOG,
  computeLifestylePortfolioSummary,
  formatEuroCurrency,
  getLifestyleCatalogItem,
  getSmartphoneModelById,
  normalizePhoneState,
  normalizePlayerLifestyleState,
  purchaseSmartphoneAction,
  switchOwnedSmartphone,
  type LifestyleArtworkKey,
  type LifestyleCategoryId,
  type PlayerCareerSave,
} from '../../game/playerCareer';

interface PlayerCareerLifestyleViewProps {
  save: PlayerCareerSave;
  onBuyItem: (itemId: string) => void;
  onSellItem: (itemId: string) => void;
  onToggleRental: (itemId: string) => void;
  onUpdatePhoneSave?: (nextSave: PlayerCareerSave, bannerMessage?: string) => void;
}

type LifestyleTabFilter = LifestyleCategoryId | 'smartphones' | 'owned' | 'history';

function CategoryIcon({ category, className = 'h-4 w-4' }: { category: LifestyleCategoryId; className?: string }) {
  switch (category) {
    case 'properties':
      return <Building2 className={className} />;
    case 'vehicles':
      return <Car className={className} />;
    case 'technology':
      return <Laptop className={className} />;
    case 'luxury':
      return <Gem className={className} />;
    case 'aircraft':
      return <Plane className={className} />;
  }
}

/**
 * Crisp bespoke inline SVG emblem artwork per lifestyle item category/model
 * so every shop listing feels authentic and 100% offline.
 */
function LifestyleItemArtwork({ artwork, category }: { artwork: LifestyleArtworkKey; category: LifestyleCategoryId }) {
  const palette =
    category === 'properties'
      ? { bg: 'from-sky-900/70 to-[#0d1c34]', stroke: '#38bdf8', accent: '#f59e0b' }
      : category === 'vehicles'
        ? { bg: 'from-emerald-900/60 to-[#0d1c34]', stroke: '#34d399', accent: '#38bdf8' }
        : category === 'technology'
          ? { bg: 'from-cyan-900/60 to-[#0d1c34]', stroke: '#22d3ee', accent: '#60a5fa' }
          : category === 'luxury'
            ? { bg: 'from-amber-900/55 to-[#0d1c34]', stroke: '#fbbf24', accent: '#fde68a' }
            : { bg: 'from-blue-900/75 to-[#0d1c34]', stroke: '#60a5fa', accent: '#fbbf24' };

  return (
    <div
      className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-gradient-to-br ${palette.bg}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="h-12 w-12" fill="none">
        {category === 'properties' && (
          <>
            <path d="M10 30L32 13L54 30" stroke={palette.accent} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="16" y="29" width="32" height="23" rx="2" stroke={palette.stroke} strokeWidth="2.5" />
            <rect x="27" y="38" width="10" height="14" rx="1.5" stroke={palette.accent} strokeWidth="2" />
            <rect x="20" y="34" width="5" height="5" fill={palette.stroke} opacity="0.65" />
            <rect x="39" y="34" width="5" height="5" fill={palette.stroke} opacity="0.65" />
            {artwork === 'mansion' || artwork === 'luxury_villa' ? (
              <path d="M8 52H56" stroke={palette.stroke} strokeWidth="2" opacity="0.5" />
            ) : null}
          </>
        )}
        {category === 'vehicles' && (
          <>
            <path d="M10 38L16 26H42L52 34L55 38V44H9V38Z" stroke={palette.stroke} strokeWidth="2.5" strokeLinejoin="round" />
            <circle cx="19" cy="45" r="5" stroke={palette.accent} strokeWidth="2.5" fill="#0b182e" />
            <circle cx="45" cy="45" r="5" stroke={palette.accent} strokeWidth="2.5" fill="#0b182e" />
            <path d="M21 29H39L45 34H17L21 29Z" fill={palette.stroke} opacity="0.28" />
          </>
        )}
        {category === 'technology' && (
          <>
            <rect x="12" y="16" width="40" height="26" rx="3" stroke={palette.stroke} strokeWidth="2.5" />
            <path d="M8 46H56" stroke={palette.accent} strokeWidth="3" strokeLinecap="round" />
            <path d="M22 28L28 33L41 23" stroke={palette.accent} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
        {category === 'luxury' && (
          <>
            <circle cx="32" cy="32" r="15" stroke={palette.stroke} strokeWidth="2.6" />
            <circle cx="32" cy="32" r="10" stroke={palette.accent} strokeWidth="1.5" opacity="0.7" />
            <path d="M32 23V32L38 35" stroke={palette.accent} strokeWidth="2.5" strokeLinecap="round" />
            <rect x="26" y="10" width="12" height="6" rx="2" fill={palette.stroke} opacity="0.6" />
            <rect x="26" y="48" width="12" height="6" rx="2" fill={palette.stroke} opacity="0.6" />
          </>
        )}
        {category === 'aircraft' && (
          <>
            <path
              d="M10 38L26 32L32 12L38 32L54 38L52 42L37 38L35 48L41 51V54L32 52L23 54V51L29 48L27 38L12 42L10 38Z"
              stroke={palette.stroke}
              strokeWidth="2.3"
              strokeLinejoin="round"
              fill={palette.stroke}
              fillOpacity="0.16"
            />
            <circle cx="32" cy="24" r="2.2" fill={palette.accent} />
          </>
        )}
      </svg>
    </div>
  );
}

export const PlayerCareerLifestyleView: React.FC<PlayerCareerLifestyleViewProps> = ({
  save,
  onBuyItem,
  onSellItem,
  onToggleRental,
  onUpdatePhoneSave,
}) => {
  const [activeFilter, setActiveFilter] = useState<LifestyleTabFilter>('properties');
  const [tradeInOldPhone, setTradeInOldPhone] = useState(true);
  const [selectedColorByModel, setSelectedColorByModel] = useState<Record<string, string>>({});
  const [storeNotice, setStoreNotice] = useState<string | null>(null);

  const phoneState = useMemo(() => normalizePhoneState(save.phone, save), [save]);
  const activePhoneModel = useMemo(
    () => getSmartphoneModelById(phoneState.activePhoneModelId),
    [phoneState.activePhoneModelId]
  );

  const lifestyle = useMemo(
    () => normalizePlayerLifestyleState(save.life?.lifestyle),
    [save.life?.lifestyle]
  );
  const walletBalance = save.economy?.walletBalance ?? 0;
  const isRetired = Boolean(save.legacy?.isRetired);

  const summary = useMemo(
    () => computeLifestylePortfolioSummary(lifestyle),
    [lifestyle]
  );

  const ownedById = useMemo(() => {
    const map = new Map<string, NonNullable<typeof lifestyle>['ownedItems'][number]>();
    for (const o of lifestyle?.ownedItems ?? []) {
      map.set(o.itemId, o);
    }
    return map;
  }, [lifestyle]);

  const displayedItems = useMemo(() => {
    if (activeFilter === 'owned') {
      return (lifestyle?.ownedItems ?? [])
        .map((o) => getLifestyleCatalogItem(o.itemId))
        .filter((x): x is NonNullable<typeof x> => Boolean(x));
    }
    if (activeFilter === 'history' || activeFilter === 'smartphones') return [];
    return LIFESTYLE_SHOP_CATALOG.filter((item) => item.category === activeFilter);
  }, [activeFilter, lifestyle]);

  return (
    <div className="space-y-5" data-testid="lifestyle-shop-view">
      {/* Top Portfolio Overview Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-white/10 bg-[#0d1c34] p-4">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-sky-300">
            <Wallet className="h-3.5 w-3.5" />
            <span>Available Wallet</span>
          </div>
          <div className="mt-1.5 font-clock text-xl font-extrabold tabular-nums text-white" data-testid="lifestyle-wallet-balance">
            {formatEuroCurrency(walletBalance)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">Synced with club earnings</div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#0d1c34] p-4">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <Home className="h-3.5 w-3.5" />
            <span>Lifestyle Assets</span>
          </div>
          <div className="mt-1.5 font-clock text-xl font-extrabold tabular-nums text-white" data-testid="lifestyle-total-assets">
            {formatEuroCurrency(summary.totalAssetValue)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            {summary.ownedCount} owned item{summary.ownedCount === 1 ? '' : 's'}
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#0d1c34] p-4">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-rose-300">
            <TrendingUp className="h-3.5 w-3.5" />
            <span>Weekly Upkeep</span>
          </div>
          <div className="mt-1.5 font-clock text-xl font-extrabold tabular-nums text-rose-200">
            -{formatEuroCurrency(summary.weeklyMaintenanceTotal)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            Rental income: +{formatEuroCurrency(summary.weeklyRentalIncomeTotal)}/wk
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#0d1c34] p-4">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
            <Gem className="h-3.5 w-3.5" />
            <span>Commercial Profile</span>
          </div>
          <div className="mt-1.5 font-clock text-xl font-extrabold tabular-nums text-emerald-200">
            +{summary.boundedReputationContribution} / 10
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            Capped — pitch form still drives Reputation
          </div>
        </div>
      </div>

      {/* Category Navigation Strip */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
        {LIFESTYLE_CATEGORIES.map((cat) => {
          const active = activeFilter === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveFilter(cat.id)}
              className={`min-h-[40px] flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                active
                  ? 'bg-sky-500 text-white shadow-md'
                  : 'border border-white/10 bg-[#0d1c34] text-slate-300 hover:border-sky-400/40 hover:text-white'
              }`}
              data-testid={`lifestyle-cat-${cat.id}`}
            >
              <CategoryIcon category={cat.id} className="h-3.5 w-3.5" />
              <span>{cat.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setActiveFilter('smartphones')}
          className={`min-h-[40px] flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
            activeFilter === 'smartphones'
              ? 'bg-cyan-500 text-slate-950 shadow-md'
              : 'border border-white/10 bg-[#0d1c34] text-slate-300 hover:border-cyan-400/40 hover:text-white'
          }`}
          data-testid="lifestyle-cat-smartphones"
        >
          <Smartphone className="h-3.5 w-3.5" />
          <span>Mall Electronics (Phones)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter('owned')}
          className={`min-h-[40px] flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
            activeFilter === 'owned'
              ? 'bg-emerald-600 text-white shadow-md'
              : 'border border-white/10 bg-[#0d1c34] text-slate-300 hover:border-emerald-400/40 hover:text-white'
          }`}
          data-testid="lifestyle-cat-owned"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Owned ({summary.ownedCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter('history')}
          className={`min-h-[40px] flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
            activeFilter === 'history'
              ? 'bg-amber-600 text-white shadow-md'
              : 'border border-white/10 bg-[#0d1c34] text-slate-300 hover:border-amber-400/40 hover:text-white'
          }`}
          data-testid="lifestyle-cat-history"
        >
          <History className="h-3.5 w-3.5" />
          <span>Purchase Log</span>
        </button>
      </div>

      {/* Physical Shopping Mall Electronics Store (Smartphones) */}
      {activeFilter === 'smartphones' ? (
        <div className="space-y-4" data-testid="mall-electronics-store">
          <div className="rounded-2xl border border-cyan-400/35 bg-[#0d1c34] p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                Grand Galleria Mall · Instant In-Store Pickup
              </div>
              <h3 className="font-display text-lg font-extrabold text-white">
                Official Smartphone Showroom
              </h3>
              <p className="text-xs text-slate-300">
                Active Device: <strong className="text-white">{activePhoneModel.modelName}</strong> ({activePhoneModel.tier}). Upgrading preserves all contacts, VIBE followers, chats, and gallery photos.
              </p>
            </div>
            <label className="flex items-center gap-2 rounded-xl border border-white/15 bg-black/25 px-3 py-2 text-xs font-bold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                data-testid="mall-tradein-checkbox"
                checked={tradeInOldPhone}
                onChange={(e) => setTradeInOldPhone(e.target.checked)}
              />
              <span>Trade-in {activePhoneModel.modelName} (-{formatEuroCurrency(activePhoneModel.tradeInValueEur)})</span>
            </label>
          </div>

          {storeNotice && (
            <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-200">
              {storeNotice}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SMARTPHONE_HARDWARE_CATALOG.map((model) => {
              const owned = phoneState.ownedPhones.some((p) => p.modelId === model.id);
              const isActive = phoneState.activePhoneModelId === model.id;
              const credit =
                tradeInOldPhone && activePhoneModel.id !== model.id
                  ? activePhoneModel.tradeInValueEur
                  : 0;
              const finalCost = Math.max(0, model.priceEur - credit);
              const canAfford = walletBalance >= finalCost;
              const chosenColor = selectedColorByModel[model.id] ?? model.colors[0];

              return (
                <div
                  key={model.id}
                  data-testid={`mall-phone-${model.id}`}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                    isActive
                      ? 'border-emerald-400/45 bg-[#0e2239]'
                      : 'border-white/10 bg-[#0d1c34]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                        {model.tier} · {model.brand}
                      </span>
                      <h4 className="font-display text-base font-extrabold text-white">
                        {model.modelName}
                      </h4>
                      <p className="text-xs text-slate-300 mt-0.5">{model.tagline}</p>
                    </div>
                    {isActive && (
                      <span className="shrink-0 rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-200">
                        Active
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-black/25 px-3 py-2 text-xs">
                    <div>
                      <div className="text-[10px] uppercase text-slate-400">Storage</div>
                      <div className="font-bold text-white">{model.storageGb} GB</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-slate-400">Camera</div>
                      <div className="font-bold text-sky-200 truncate">{model.cameraSpec}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-slate-400">In-Store</div>
                      <div className="font-clock font-bold text-amber-300">
                        {formatEuroCurrency(finalCost)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {model.colors.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() =>
                          setSelectedColorByModel((prev) => ({ ...prev, [model.id]: c }))
                        }
                        className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                          chosenColor === c
                            ? 'bg-cyan-500 text-slate-950'
                            : 'bg-white/8 text-slate-300'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    data-testid={`mall-buy-${model.id}`}
                    disabled={isRetired || isActive || (!owned && !canAfford)}
                    onClick={() => {
                      if (owned) {
                        const switched = switchOwnedSmartphone(save, model.id);
                        if (onUpdatePhoneSave) {
                          onUpdatePhoneSave(switched, `Equipped ${model.modelName}.`);
                          setStoreNotice(null);
                        } else {
                          setStoreNotice(`Switched active handset to ${model.modelName}.`);
                        }
                      } else {
                        const res = purchaseSmartphoneAction(save, {
                          modelId: model.id,
                          colorName: chosenColor,
                          channel: 'electronics_store',
                          tradeInCurrentPhone: tradeInOldPhone,
                        });
                        if (res.purchased && onUpdatePhoneSave) {
                          onUpdatePhoneSave(res.save, res.message);
                          setStoreNotice(null);
                        } else {
                          setStoreNotice(res.message);
                        }
                      }
                    }}
                    className={`min-h-[42px] w-full rounded-xl px-4 py-2 font-display text-xs font-extrabold uppercase tracking-wider transition ${
                      isActive
                        ? 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-200 cursor-default'
                        : owned
                          ? 'bg-sky-600 text-white hover:bg-sky-500'
                          : canAfford && !isRetired
                            ? 'bg-gradient-to-b from-cyan-400 to-sky-600 text-slate-950 hover:brightness-110'
                            : 'border border-white/10 bg-slate-800/70 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {isActive
                      ? 'Currently In Use'
                      : owned
                        ? `Equip ${model.modelName}`
                        : canAfford
                          ? `Buy & Activate (${formatEuroCurrency(finalCost)})`
                          : `Need ${formatEuroCurrency(finalCost - walletBalance)} more`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : activeFilter === 'history' ? (
        <div className="rounded-2xl border border-white/10 bg-[#0d1c34] p-5">
          <h3 className="font-display text-base font-bold text-white mb-3">
            Lifestyle Transaction History
          </h3>
          {(lifestyle?.purchaseHistory.length ?? 0) === 0 ? (
            <p className="text-sm text-slate-400">
              No lifestyle purchases or sales recorded yet. Earn club wages and explore the shop categories above.
            </p>
          ) : (
            <div className="divide-y divide-white/10">
              {lifestyle!.purchaseHistory.map((entry) => (
                <div key={entry.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-white">
                      {entry.action === 'buy' ? 'Purchased' : 'Sold'} {entry.itemName}
                    </div>
                    <div className="text-xs text-slate-400">{entry.dateLabel}</div>
                  </div>
                  <div
                    className={`font-clock text-sm font-extrabold tabular-nums ${
                      entry.action === 'sell' ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {entry.action === 'sell' ? '+' : '-'}
                    {formatEuroCurrency(entry.amount)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : displayedItems.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0d1c34] p-8 text-center">
          <p className="text-sm font-semibold text-slate-300">
            You do not own any lifestyle assets yet.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Browse Properties, Vehicles, Technology, Luxury, or Aircraft to spend your career earnings.
          </p>
        </div>
      ) : (
        /* Catalog / Owned Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {displayedItems.map((item) => {
            const owned = ownedById.get(item.id);
            const canAfford = walletBalance >= item.purchasePrice;
            const resaleEstimate = owned
              ? Math.max(100, Math.round(owned.currentValue * item.resaleRatio))
              : 0;

            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 transition ${
                  owned
                    ? 'border-emerald-400/35 bg-[#0e2239]'
                    : 'border-white/10 bg-[#0d1c34]'
                }`}
                data-testid={`lifestyle-item-${item.id}`}
              >
                <div className="flex items-start gap-3.5">
                  <LifestyleItemArtwork artwork={item.artworkKey} category={item.category} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-display text-base font-extrabold text-white leading-tight">
                        {item.name}
                      </h4>
                      {owned && (
                        <span className="shrink-0 rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                          Owned
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl bg-black/25 px-3 py-2.5 text-xs">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      {owned ? 'Est. Value' : 'Price'}
                    </div>
                    <div className="font-clock font-bold tabular-nums text-white">
                      {formatEuroCurrency(owned ? owned.currentValue : item.purchasePrice)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      Weekly Upkeep
                    </div>
                    <div className="font-clock font-bold tabular-nums text-rose-200">
                      {item.weeklyMaintenanceCost > 0
                        ? `${formatEuroCurrency(item.weeklyMaintenanceCost)}/wk`
                        : '€0/wk'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      {item.canRentOut ? 'Rental Yield' : 'Profile Boost'}
                    </div>
                    <div className="font-clock font-bold tabular-nums text-emerald-300">
                      {item.canRentOut
                        ? `+${formatEuroCurrency(item.potentialWeeklyRentalIncome)}/wk`
                        : `+${item.reputationBoost} Com`}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {owned ? (
                    <>
                      {item.canRentOut ? (
                        <button
                          type="button"
                          disabled={isRetired}
                          onClick={() => onToggleRental(item.id)}
                          className={`min-h-[42px] flex-1 rounded-xl px-3 py-2 text-xs font-bold transition ${
                            owned.rentedOut
                              ? 'border border-emerald-400/40 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                              : 'border border-sky-400/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                          }`}
                          data-testid={`lifestyle-rent-${item.id}`}
                        >
                          {owned.rentedOut ? 'Rented Out (Switch to Personal)' : 'Rent Out Property'}
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          Purchased {owned.purchasedDate}
                        </span>
                      )}

                      {item.canSell && (
                        <button
                          type="button"
                          disabled={isRetired}
                          onClick={() => onSellItem(item.id)}
                          className="min-h-[42px] rounded-xl border border-amber-400/35 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25"
                          data-testid={`lifestyle-sell-${item.id}`}
                        >
                          Sell ({formatEuroCurrency(resaleEstimate)})
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={isRetired || !canAfford}
                      onClick={() => onBuyItem(item.id)}
                      className={`min-h-[44px] w-full rounded-xl px-4 py-2.5 font-display text-xs font-extrabold uppercase tracking-wider transition ${
                        canAfford && !isRetired
                          ? 'text-white shadow-md hover:brightness-110 active:scale-[0.99]'
                          : 'cursor-not-allowed border border-white/10 bg-slate-800/70 text-slate-400'
                      }`}
                      style={
                        canAfford && !isRetired
                          ? { background: 'linear-gradient(180deg, #2b8dff 0%, #1060e3 100%)' }
                          : undefined
                      }
                      data-testid={`lifestyle-buy-${item.id}`}
                    >
                      {canAfford
                        ? `Buy for ${formatEuroCurrency(item.purchasePrice)}`
                        : `Need ${formatEuroCurrency(item.purchasePrice - walletBalance)} more`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
