import type { FinancialLedgerEntry, PlayerCareerEconomyState } from './playerCareerFinance';
import { formatEuroCurrency } from './playerCareerTransfers';

export type LifestyleCategoryId =
  | 'properties'
  | 'vehicles'
  | 'technology'
  | 'luxury'
  | 'aircraft';

export type LifestyleArtworkKey =
  | 'apartment'
  | 'starter_home'
  | 'family_home'
  | 'luxury_villa'
  | 'mansion'
  | 'holiday_villa'
  | 'hatchback'
  | 'sedan'
  | 'sports_car'
  | 'luxury_suv'
  | 'supercar'
  | 'console'
  | 'oled_tv'
  | 'smartphone'
  | 'workstation'
  | 'smart_home'
  | 'watch'
  | 'wardrobe'
  | 'accessories'
  | 'furniture'
  | 'recovery_suite'
  | 'light_jet'
  | 'luxury_jet';

export interface LifestyleCatalogItem {
  id: string;
  name: string;
  category: LifestyleCategoryId;
  categoryLabel: string;
  artworkKey: LifestyleArtworkKey;
  description: string;
  purchasePrice: number;
  marketValue: number;
  weeklyMaintenanceCost: number;
  potentialWeeklyRentalIncome: number; // > 0 for rentable properties
  resaleRatio: number; // 0.55..0.92
  reputationBoost: number; // Small bounded commercial profile boost (money alone cannot buy elite football prestige)
  moraleBoostOnBuy: number;
  canRentOut: boolean;
  canSell: boolean;
  minRecommendedWealth?: number; // Informational tier indicator (aircraft require substantial wealth)
}

export interface OwnedLifestyleItem {
  itemId: string;
  purchasedDate: string;
  purchasePrice: number;
  currentValue: number;
  rentedOut: boolean;
  cumulativeMaintenancePaid: number;
  cumulativeRentalEarned: number;
}

export interface PlayerLifestylePurchaseRecord {
  id: string;
  itemId: string;
  itemName: string;
  category: LifestyleCategoryId;
  action: 'buy' | 'sell';
  amount: number;
  dateLabel: string;
}

export interface PlayerLifestyleState {
  ownedItems: OwnedLifestyleItem[];
  purchaseHistory: PlayerLifestylePurchaseRecord[];
  settledWeekKeys: string[];
  totalSpent: number;
  totalMaintenancePaid: number;
  totalRentalIncomeEarned: number;
}

export const LIFESTYLE_CATEGORIES: ReadonlyArray<{
  id: LifestyleCategoryId;
  label: string;
  subtitle: string;
}> = [
  { id: 'properties', label: 'Properties', subtitle: 'Homes, estates & rental real estate' },
  { id: 'vehicles', label: 'Vehicles', subtitle: 'Daily drivers, luxury SUVs & supercars' },
  { id: 'technology', label: 'Technology', subtitle: 'Consoles, displays & home setups' },
  { id: 'luxury', label: 'Luxury & Lifestyle', subtitle: 'Watches, wardrobe, decor & recovery' },
  { id: 'aircraft', label: 'Aircraft', subtitle: 'Ultra-high-net-worth private aviation' },
];

export const LIFESTYLE_SHOP_CATALOG: readonly LifestyleCatalogItem[] = [
  // -------------------- PROPERTIES --------------------
  {
    id: 'prop-city-apartment',
    name: 'Riverside City Apartment',
    category: 'properties',
    categoryLabel: 'Properties',
    artworkKey: 'apartment',
    description:
      'Modern two-bedroom apartment close to the club training ground with secure underground parking.',
    purchasePrice: 185_000,
    marketValue: 185_000,
    weeklyMaintenanceCost: 420,
    potentialWeeklyRentalIncome: 950,
    resaleRatio: 0.9,
    reputationBoost: 1,
    moraleBoostOnBuy: 3,
    canRentOut: true,
    canSell: true,
  },
  {
    id: 'prop-suburban-house',
    name: 'Greenfield Starter House',
    category: 'properties',
    categoryLabel: 'Properties',
    artworkKey: 'starter_home',
    description:
      'Quiet three-bedroom suburban home with a private garden and space for visiting family.',
    purchasePrice: 420_000,
    marketValue: 420_000,
    weeklyMaintenanceCost: 780,
    potentialWeeklyRentalIncome: 1_850,
    resaleRatio: 0.91,
    reputationBoost: 2,
    moraleBoostOnBuy: 4,
    canRentOut: true,
    canSell: true,
  },
  {
    id: 'prop-family-residence',
    name: 'Oakwood Family Residence',
    category: 'properties',
    categoryLabel: 'Properties',
    artworkKey: 'family_home',
    description:
      'Spacious five-bedroom family home in a private gated cul-de-sac with a backyard pitch.',
    purchasePrice: 1_150_000,
    marketValue: 1_150_000,
    weeklyMaintenanceCost: 1_950,
    potentialWeeklyRentalIncome: 4_400,
    resaleRatio: 0.92,
    reputationBoost: 3,
    moraleBoostOnBuy: 6,
    canRentOut: true,
    canSell: true,
  },
  {
    id: 'prop-luxury-villa',
    name: 'Belvedere Luxury Villa',
    category: 'properties',
    categoryLabel: 'Properties',
    artworkKey: 'luxury_villa',
    description:
      'Architect-designed residence with heated indoor pool, gym pavilion, and panoramic terrace.',
    purchasePrice: 3_400_000,
    marketValue: 3_400_000,
    weeklyMaintenanceCost: 4_800,
    potentialWeeklyRentalIncome: 11_500,
    resaleRatio: 0.91,
    reputationBoost: 4,
    moraleBoostOnBuy: 7,
    canRentOut: true,
    canSell: true,
  },
  {
    id: 'prop-estate-mansion',
    name: 'Sovereign Park Mansion',
    category: 'properties',
    categoryLabel: 'Properties',
    artworkKey: 'mansion',
    description:
      'Landmark private estate featuring six-car garage, cinema wing, guest cottage, and landscaped grounds.',
    purchasePrice: 8_500_000,
    marketValue: 8_500_000,
    weeklyMaintenanceCost: 10_500,
    potentialWeeklyRentalIncome: 24_000,
    resaleRatio: 0.9,
    reputationBoost: 5,
    moraleBoostOnBuy: 8,
    canRentOut: true,
    canSell: true,
  },
  {
    id: 'prop-holiday-villa',
    name: 'Costa Azzurra Holiday Villa',
    category: 'properties',
    categoryLabel: 'Properties',
    artworkKey: 'holiday_villa',
    description:
      'Sun-drenched Mediterranean retreat for off-season recovery and lucrative seasonal rental yields.',
    purchasePrice: 2_250_000,
    marketValue: 2_250_000,
    weeklyMaintenanceCost: 2_900,
    potentialWeeklyRentalIncome: 8_200,
    resaleRatio: 0.9,
    reputationBoost: 3,
    moraleBoostOnBuy: 6,
    canRentOut: true,
    canSell: true,
  },

  // -------------------- VEHICLES --------------------
  {
    id: 'veh-compact-hatch',
    name: 'Veloce GT Hatchback',
    category: 'vehicles',
    categoryLabel: 'Vehicles',
    artworkKey: 'hatchback',
    description:
      'Reliable, nimble daily hatchback ideal for early-career commutes to morning training sessions.',
    purchasePrice: 24_000,
    marketValue: 24_000,
    weeklyMaintenanceCost: 95,
    potentialWeeklyRentalIncome: 0,
    resaleRatio: 0.72,
    reputationBoost: 0,
    moraleBoostOnBuy: 2,
    canRentOut: false,
    canSell: true,
  },
  {
    id: 'veh-exec-sedan',
    name: 'Bavaria S-Line Executive Sedan',
    category: 'vehicles',
    categoryLabel: 'Vehicles',
    artworkKey: 'sedan',
    description:
      'Refined four-door touring saloon blending quiet highway comfort with crisp handling.',
    purchasePrice: 68_000,
    marketValue: 68_000,
    weeklyMaintenanceCost: 210,
    potentialWeeklyRentalIncome: 0,
    resaleRatio: 0.74,
    reputationBoost: 1,
    moraleBoostOnBuy: 3,
    canRentOut: false,
    canSell: true,
  },
  {
    id: 'veh-luxury-suv',
    name: 'Highland Crest Luxury SUV',
    category: 'vehicles',
    categoryLabel: 'Vehicles',
    artworkKey: 'luxury_suv',
    description:
      'Commanding all-weather family SUV popular across top-flight training ground car parks.',
    purchasePrice: 135_000,
    marketValue: 135_000,
    weeklyMaintenanceCost: 390,
    potentialWeeklyRentalIncome: 0,
    resaleRatio: 0.76,
    reputationBoost: 2,
    moraleBoostOnBuy: 4,
    canRentOut: false,
    canSell: true,
  },
  {
    id: 'veh-sports-coupe',
    name: 'Stuttgart RS Sports Coupe',
    category: 'vehicles',
    categoryLabel: 'Vehicles',
    artworkKey: 'sports_car',
    description:
      'Precision-engineered twin-turbo grand tourer built for crisp weekend coastal drives.',
    purchasePrice: 195_000,
    marketValue: 195_000,
    weeklyMaintenanceCost: 560,
    potentialWeeklyRentalIncome: 0,
    resaleRatio: 0.79,
    reputationBoost: 2,
    moraleBoostOnBuy: 5,
    canRentOut: false,
    canSell: true,
  },
  {
    id: 'veh-supercar',
    name: 'Modena Stradale V12 Supercar',
    category: 'vehicles',
    categoryLabel: 'Vehicles',
    artworkKey: 'supercar',
    description:
      'Limited-production Italian exotic flagship turning heads outside every stadium entrance.',
    purchasePrice: 460_000,
    marketValue: 460_000,
    weeklyMaintenanceCost: 1_350,
    potentialWeeklyRentalIncome: 0,
    resaleRatio: 0.84,
    reputationBoost: 3,
    moraleBoostOnBuy: 6,
    canRentOut: false,
    canSell: true,
  },

  // -------------------- TECHNOLOGY --------------------
  {
    id: 'tech-gaming-console',
    name: 'ApexStation Pro Console Bundle',
    category: 'technology',
    categoryLabel: 'Technology',
    artworkKey: 'console',
    description:
      'Next-gen home console with dual pro controllers — great for unwinding with teammates on away trips.',
    purchasePrice: 850,
    marketValue: 850,
    weeklyMaintenanceCost: 0,
    potentialWeeklyRentalIncome: 0,
    resaleRatio: 0.58,
    reputationBoost: 0,
    moraleBoostOnBuy: 2,
    canRentOut: false,
    canSell: true,
  },
  {
    id: 'tech-smartphone',
    name: 'Titanium Pro Smartphone',
    category: 'technology',
    categoryLabel: 'Technology',
    artworkKey: 'smartphone',
    description:
      'Flagship mobile device with encrypted communications for agent calls, family video chats, and match clips.',
    purchasePrice: 1_450,
    marketValue: 1_450,
    weeklyMaintenanceCost: 0,
    potentialWeeklyRentalIncome: 0,
    resaleRatio: 0.55,
    reputationBoost: 0,
    moraleBoostOnBuy: 1,
    canRentOut: false,
    canSell: true,
  },
  {
    id: 'tech-oled-tv',
    name: '85" Cinema OLED Match Display',
    category: 'technology',
    categoryLabel: 'Technology',
    artworkKey: 'oled_tv',
    description:
      'Ultra-sharp 4K living-room display with Dolby surround sound for tactical film study and movie nights.',
    purchasePrice: 4_800,
    marketValue: 4_800,
    weeklyMaintenanceCost: 0,
    potentialWeeklyRentalIncome: 0,
    resaleRatio: 0.6,
    reputationBoost: 0,
    moraleBoostOnBuy: 2,
    canRentOut: false,
    canSell: true,
  },
  {
    id: 'tech-workstation',
    name: 'Pro Tactical & Media PC Studio',
    category: 'technology',
    categoryLabel: 'Technology',
    artworkKey: 'workstation',
    description:
      'Custom dual-monitor performance workstation for reviewing match telemetry and managing business ventures.',
    purchasePrice: 6_200,
    marketValue: 6_200,
    weeklyMaintenanceCost: 0,
    potentialWeeklyRentalIncome: 0,
    resaleRatio: 0.62,
    reputationBoost: 0,
    moraleBoostOnBuy: 2,
    canRentOut: false,
    canSell: true,
  },
  {
    id: 'tech-smart-suite',
    name: 'Whole-Home Smart Security & Audio',
    category: 'technology',
    categoryLabel: 'Technology',
    artworkKey: 'smart_home',
    description:
      'Integrated lighting, climate, biometric security, and multi-room acoustics for complete peace of mind.',
    purchasePrice: 28_000,
    marketValue: 28_000,
    weeklyMaintenanceCost: 75,
    potentialWeeklyRentalIncome: 0,
    resaleRatio: 0.65,
    reputationBoost: 1,
    moraleBoostOnBuy: 3,
    canRentOut: false,
    canSell: true,
  },

  // -------------------- LUXURY & LIFESTYLE --------------------
  {
    id: 'lux-wardrobe',
    name: 'Bespoke Matchday Wardrobe',
    category: 'luxury',
    categoryLabel: 'Luxury & Lifestyle',
    artworkKey: 'wardrobe',
    description:
      'Tailored Italian suits and elevated casual wear for press conferences, galas, and club travel.',
    purchasePrice: 9_500,
    marketValue: 9_500,
    weeklyMaintenanceCost: 0,
    potentialWeeklyRentalIncome: 0,
    resaleRatio: 0.5,
    reputationBoost: 1,
    moraleBoostOnBuy: 2,
    canRentOut: false,
    canSell: true,
  },
  {
    id: 'lux-accessories',
    name: 'Signature Travel & Accessories Kit',
    category: 'luxury',
    categoryLabel: 'Luxury & Lifestyle',
    artworkKey: 'accessories',
    description:
      'Handcrafted leather weekend luggage, polarized eyewear, and custom grooming case for European away trips.',
    purchasePrice: 6_400,
    marketValue: 6_400,
    weeklyMaintenanceCost: 0,
    potentialWeeklyRentalIncome: 0,
    resaleRatio: 0.55,
    reputationBoost: 1,
    moraleBoostOnBuy: 2,
    canRentOut: false,
    canSell: true,
  },
  {
    id: 'lux-swiss-watch',
    name: 'Geneva Perpetual Chronograph Watch',
    category: 'luxury',
    categoryLabel: 'Luxury & Lifestyle',
    artworkKey: 'watch',
    description:
      'Collector-grade mechanical Swiss timepiece that holds its value across decades.',
    purchasePrice: 42_000,
    marketValue: 42_000,
    weeklyMaintenanceCost: 0,
    potentialWeeklyRentalIncome: 0,
    resaleRatio: 0.88,
    reputationBoost: 2,
    moraleBoostOnBuy: 3,
    canRentOut: false,
    canSell: true,
  },
  {
    id: 'lux-interior-furniture',
    name: 'Milanese Designer Furniture Suite',
    category: 'luxury',
    categoryLabel: 'Luxury & Lifestyle',
    artworkKey: 'furniture',
    description:
      'Custom dining room, lounge sofas, and acoustic artwork transforming your home into a calm sanctuary.',
    purchasePrice: 54_000,
    marketValue: 54_000,
    weeklyMaintenanceCost: 0,
    potentialWeeklyRentalIncome: 0,
    resaleRatio: 0.65,
    reputationBoost: 1,
    moraleBoostOnBuy: 3,
    canRentOut: false,
    canSell: true,
  },
  {
    id: 'lux-recovery-suite',
    name: 'Home Cryotherapy & Hydro-Recovery Suite',
    category: 'luxury',
    categoryLabel: 'Luxury & Lifestyle',
    artworkKey: 'recovery_suite',
    description:
      'Private cold-plunge, infrared sauna, and physio table at home to keep your body sharp between fixtures.',
    purchasePrice: 95_000,
    marketValue: 95_000,
    weeklyMaintenanceCost: 220,
    potentialWeeklyRentalIncome: 0,
    resaleRatio: 0.72,
    reputationBoost: 1,
    moraleBoostOnBuy: 4,
    canRentOut: false,
    canSell: true,
  },

  // -------------------- AIRCRAFT --------------------
  {
    id: 'air-light-jet',
    name: 'AeroVista Sovereign Light Jet',
    category: 'aircraft',
    categoryLabel: 'Aircraft',
    artworkKey: 'light_jet',
    description:
      'Six-seat private continental jet reserved for ultra-wealthy stars who demand seamless international travel.',
    purchasePrice: 5_200_000,
    marketValue: 5_200_000,
    weeklyMaintenanceCost: 14_500,
    potentialWeeklyRentalIncome: 0,
    resaleRatio: 0.82,
    reputationBoost: 4,
    moraleBoostOnBuy: 7,
    canRentOut: false,
    canSell: true,
    minRecommendedWealth: 5_200_000,
  },
  {
    id: 'air-luxury-jet',
    name: 'Celestia Global 7000 Luxury Jet',
    category: 'aircraft',
    categoryLabel: 'Aircraft',
    artworkKey: 'luxury_jet',
    description:
      'Intercontinental flagship private aircraft with private stateroom, dining lounge, and dedicated flight crew.',
    purchasePrice: 14_800_000,
    marketValue: 14_800_000,
    weeklyMaintenanceCost: 34_000,
    potentialWeeklyRentalIncome: 0,
    resaleRatio: 0.84,
    reputationBoost: 5,
    moraleBoostOnBuy: 9,
    canRentOut: false,
    canSell: true,
    minRecommendedWealth: 14_800_000,
  },
];

export function getLifestyleCatalogItem(itemId: string): LifestyleCatalogItem | null {
  return LIFESTYLE_SHOP_CATALOG.find((item) => item.id === itemId) ?? null;
}

export function createInitialPlayerLifestyleState(): PlayerLifestyleState {
  return {
    ownedItems: [],
    purchaseHistory: [],
    settledWeekKeys: [],
    totalSpent: 0,
    totalMaintenancePaid: 0,
    totalRentalIncomeEarned: 0,
  };
}

export function normalizePlayerLifestyleState(
  raw: Partial<PlayerLifestyleState> | undefined | null
): PlayerLifestyleState {
  if (!raw || typeof raw !== 'object') {
    return createInitialPlayerLifestyleState();
  }
  return {
    ownedItems: Array.isArray(raw.ownedItems)
      ? raw.ownedItems.filter((item) => Boolean(getLifestyleCatalogItem(item.itemId)))
      : [],
    purchaseHistory: Array.isArray(raw.purchaseHistory) ? raw.purchaseHistory.slice(0, 80) : [],
    settledWeekKeys: Array.isArray(raw.settledWeekKeys) ? raw.settledWeekKeys.slice(-80) : [],
    totalSpent: Math.max(0, Math.round(raw.totalSpent ?? 0)),
    totalMaintenancePaid: Math.max(0, Math.round(raw.totalMaintenancePaid ?? 0)),
    totalRentalIncomeEarned: Math.max(0, Math.round(raw.totalRentalIncomeEarned ?? 0)),
  };
}

export interface LifestylePortfolioSummary {
  ownedCount: number;
  ownedPropertiesCount: number;
  totalAssetValue: number;
  weeklyMaintenanceTotal: number;
  weeklyRentalIncomeTotal: number;
  weeklyNetLifestyleFlow: number;
  boundedReputationContribution: number; // Strictly capped at +10 so money alone cannot manufacture world-class fame
}

export function computeLifestylePortfolioSummary(
  state: PlayerLifestyleState
): LifestylePortfolioSummary {
  let totalAssetValue = 0;
  let weeklyMaintenanceTotal = 0;
  let weeklyRentalIncomeTotal = 0;
  let ownedPropertiesCount = 0;
  let rawRepBoost = 0;

  for (const owned of state.ownedItems) {
    const meta = getLifestyleCatalogItem(owned.itemId);
    if (!meta) continue;
    totalAssetValue += owned.currentValue;
    weeklyMaintenanceTotal += meta.weeklyMaintenanceCost;
    if (meta.category === 'properties') {
      ownedPropertiesCount += 1;
      if (owned.rentedOut && meta.canRentOut) {
        weeklyRentalIncomeTotal += meta.potentialWeeklyRentalIncome;
      }
    }
    rawRepBoost += meta.reputationBoost;
  }

  return {
    ownedCount: state.ownedItems.length,
    ownedPropertiesCount,
    totalAssetValue: Math.round(totalAssetValue),
    weeklyMaintenanceTotal: Math.round(weeklyMaintenanceTotal),
    weeklyRentalIncomeTotal: Math.round(weeklyRentalIncomeTotal),
    weeklyNetLifestyleFlow: Math.round(weeklyRentalIncomeTotal - weeklyMaintenanceTotal),
    boundedReputationContribution: Math.min(10, rawRepBoost),
  };
}

export function purchaseLifestyleItemAction(params: {
  lifestyle: PlayerLifestyleState;
  economy: PlayerCareerEconomyState;
  itemId: string;
  weekKey: string;
  dateLabel: string;
  nowMs?: number;
}): {
  purchased: boolean;
  message: string;
  lifestyle: PlayerLifestyleState;
  economy: PlayerCareerEconomyState;
  moraleDelta: number;
  commercialReputationDelta: number;
} {
  const lifestyle = normalizePlayerLifestyleState(params.lifestyle);
  const item = getLifestyleCatalogItem(params.itemId);
  if (!item) {
    return {
      purchased: false,
      message: 'That item is no longer listed in the Lifestyle Shop.',
      lifestyle,
      economy: params.economy,
      moraleDelta: 0,
      commercialReputationDelta: 0,
    };
  }
  if (lifestyle.ownedItems.some((o) => o.itemId === item.id)) {
    return {
      purchased: false,
      message: `You already own ${item.name}.`,
      lifestyle,
      economy: params.economy,
      moraleDelta: 0,
      commercialReputationDelta: 0,
    };
  }
  if (params.economy.walletBalance < item.purchasePrice) {
    return {
      purchased: false,
      message: `Insufficient funds for ${item.name}. Requires ${formatEuroCurrency(item.purchasePrice)} (wallet: ${formatEuroCurrency(params.economy.walletBalance)}).`,
      lifestyle,
      economy: params.economy,
      moraleDelta: 0,
      commercialReputationDelta: 0,
    };
  }

  const beforeSummary = computeLifestylePortfolioSummary(lifestyle);
  const nextOwned: OwnedLifestyleItem = {
    itemId: item.id,
    purchasedDate: params.dateLabel,
    purchasePrice: item.purchasePrice,
    currentValue: item.marketValue,
    rentedOut: false,
    cumulativeMaintenancePaid: 0,
    cumulativeRentalEarned: 0,
  };
  const nextLifestyle: PlayerLifestyleState = {
    ...lifestyle,
    ownedItems: [nextOwned, ...lifestyle.ownedItems],
    purchaseHistory: [
      {
        id: `lp-buy-${item.id}-${(params.nowMs ?? Date.now()).toString(36)}`,
        itemId: item.id,
        itemName: item.name,
        category: item.category,
        action: 'buy' as const,
        amount: item.purchasePrice,
        dateLabel: params.dateLabel,
      },
      ...lifestyle.purchaseHistory,
    ].slice(0, 80),
    totalSpent: lifestyle.totalSpent + item.purchasePrice,
  };
  const afterSummary = computeLifestylePortfolioSummary(nextLifestyle);
  const commercialDelta = Math.max(
    0,
    afterSummary.boundedReputationContribution - beforeSummary.boundedReputationContribution
  );

  const ledgerEntry: FinancialLedgerEntry = {
    id: `led-life-buy-${item.id}-${(params.nowMs ?? Date.now()).toString(36)}`,
    weekKey: params.weekKey,
    dateLabel: params.dateLabel,
    type: 'lifestyle_purchase',
    category: 'expense',
    amount: -item.purchasePrice,
    title: `Purchased ${item.name}`,
    detail: `${item.categoryLabel}${item.weeklyMaintenanceCost > 0 ? ` · Upkeep ${formatEuroCurrency(item.weeklyMaintenanceCost)}/wk` : ''}`,
  };

  const nextEconomy: PlayerCareerEconomyState = {
    ...params.economy,
    walletBalance: Math.max(0, params.economy.walletBalance - item.purchasePrice),
    financialLedger: [ledgerEntry, ...params.economy.financialLedger].slice(0, 80),
  };

  return {
    purchased: true,
    message: `Purchased ${item.name} for ${formatEuroCurrency(item.purchasePrice)}.`,
    lifestyle: nextLifestyle,
    economy: nextEconomy,
    moraleDelta: item.moraleBoostOnBuy,
    commercialReputationDelta: commercialDelta,
  };
}

export function sellLifestyleItemAction(params: {
  lifestyle: PlayerLifestyleState;
  economy: PlayerCareerEconomyState;
  itemId: string;
  weekKey: string;
  dateLabel: string;
  nowMs?: number;
}): {
  sold: boolean;
  message: string;
  salePrice: number;
  lifestyle: PlayerLifestyleState;
  economy: PlayerCareerEconomyState;
} {
  const lifestyle = normalizePlayerLifestyleState(params.lifestyle);
  const owned = lifestyle.ownedItems.find((o) => o.itemId === params.itemId);
  const item = getLifestyleCatalogItem(params.itemId);
  if (!owned || !item) {
    return {
      sold: false,
      message: 'You do not currently own this item.',
      salePrice: 0,
      lifestyle,
      economy: params.economy,
    };
  }
  if (!item.canSell) {
    return {
      sold: false,
      message: `${item.name} cannot be resold.`,
      salePrice: 0,
      lifestyle,
      economy: params.economy,
    };
  }

  const salePrice = Math.max(100, Math.round(owned.currentValue * item.resaleRatio));
  const nextLifestyle: PlayerLifestyleState = {
    ...lifestyle,
    ownedItems: lifestyle.ownedItems.filter((o) => o.itemId !== item.id),
    purchaseHistory: [
      {
        id: `lp-sell-${item.id}-${(params.nowMs ?? Date.now()).toString(36)}`,
        itemId: item.id,
        itemName: item.name,
        category: item.category,
        action: 'sell' as const,
        amount: salePrice,
        dateLabel: params.dateLabel,
      },
      ...lifestyle.purchaseHistory,
    ].slice(0, 80),
  };

  const ledgerEntry: FinancialLedgerEntry = {
    id: `led-life-sell-${item.id}-${(params.nowMs ?? Date.now()).toString(36)}`,
    weekKey: params.weekKey,
    dateLabel: params.dateLabel,
    type: 'lifestyle_sale',
    category: 'income',
    amount: salePrice,
    title: `Sold ${item.name}`,
    detail: `${item.categoryLabel} resale (${Math.round(item.resaleRatio * 100)}% market value)`,
  };

  const nextEconomy: PlayerCareerEconomyState = {
    ...params.economy,
    walletBalance: params.economy.walletBalance + salePrice,
    financialLedger: [ledgerEntry, ...params.economy.financialLedger].slice(0, 80),
  };

  return {
    sold: true,
    message: `Sold ${item.name} for ${formatEuroCurrency(salePrice)}.`,
    salePrice,
    lifestyle: nextLifestyle,
    economy: nextEconomy,
  };
}

export function togglePropertyRentalAction(params: {
  lifestyle: PlayerLifestyleState;
  itemId: string;
}): {
  toggled: boolean;
  rentedOut: boolean;
  message: string;
  lifestyle: PlayerLifestyleState;
} {
  const lifestyle = normalizePlayerLifestyleState(params.lifestyle);
  const owned = lifestyle.ownedItems.find((o) => o.itemId === params.itemId);
  const item = getLifestyleCatalogItem(params.itemId);
  if (!owned || !item || !item.canRentOut) {
    return {
      toggled: false,
      rentedOut: false,
      message: 'Rental management is only available for owned properties.',
      lifestyle,
    };
  }
  const nextRented = !owned.rentedOut;
  const nextOwned = lifestyle.ownedItems.map((o) =>
    o.itemId === item.id ? { ...o, rentedOut: nextRented } : o
  );
  return {
    toggled: true,
    rentedOut: nextRented,
    message: nextRented
      ? `${item.name} is now rented out (+${formatEuroCurrency(item.potentialWeeklyRentalIncome)}/wk rental income).`
      : `${item.name} is now reserved for personal use.`,
    lifestyle: {
      ...lifestyle,
      ownedItems: nextOwned,
    },
  };
}

/**
 * Settles weekly recurring lifestyle upkeep, property rental income, and family expenses
 * exactly once per weekKey (deduplicated) into the existing PlayerCareerEconomyState wallet.
 */
export function processWeeklyLifestyleAndFamilyExpenses(params: {
  lifestyle: PlayerLifestyleState;
  economy: PlayerCareerEconomyState;
  familyWeeklyExpense: number;
  weekKey: string;
  dateLabel: string;
}): {
  lifestyle: PlayerLifestyleState;
  economy: PlayerCareerEconomyState;
  notifications: string[];
} {
  const lifestyle = normalizePlayerLifestyleState(params.lifestyle);
  if (lifestyle.settledWeekKeys.includes(params.weekKey)) {
    return { lifestyle, economy: params.economy, notifications: [] };
  }

  let totalUpkeep = 0;
  let totalRental = 0;
  const nextOwned = lifestyle.ownedItems.map((owned) => {
    const meta = getLifestyleCatalogItem(owned.itemId);
    if (!meta) return owned;
    const upkeep = meta.weeklyMaintenanceCost;
    const rental = owned.rentedOut && meta.canRentOut ? meta.potentialWeeklyRentalIncome : 0;
    totalUpkeep += upkeep;
    totalRental += rental;
    return {
      ...owned,
      cumulativeMaintenancePaid: owned.cumulativeMaintenancePaid + upkeep,
      cumulativeRentalEarned: owned.cumulativeRentalEarned + rental,
    };
  });

  const familyCost = Math.max(0, Math.round(params.familyWeeklyExpense));
  const notifications: string[] = [];
  let wallet = params.economy.walletBalance;
  let careerEarnings = params.economy.careerEarnings;
  const newLedgerEntries: FinancialLedgerEntry[] = [];

  if (totalRental > 0) {
    wallet += totalRental;
    careerEarnings += totalRental;
    newLedgerEntries.push({
      id: `led-rental-${params.weekKey}`,
      weekKey: params.weekKey,
      dateLabel: params.dateLabel,
      type: 'rental_income',
      category: 'income',
      amount: totalRental,
      title: 'Property Rental Income',
      detail: 'Weekly rental yield from leased real estate',
    });
    notifications.push(`Property Rental Income: +${formatEuroCurrency(totalRental)}.`);
  }

  if (totalUpkeep > 0) {
    wallet = Math.max(0, wallet - totalUpkeep);
    newLedgerEntries.push({
      id: `led-upkeep-${params.weekKey}`,
      weekKey: params.weekKey,
      dateLabel: params.dateLabel,
      type: 'lifestyle_maintenance',
      category: 'expense',
      amount: -totalUpkeep,
      title: 'Lifestyle & Property Maintenance',
      detail: 'Weekly upkeep for owned properties, vehicles & assets',
    });
  }

  if (familyCost > 0) {
    wallet = Math.max(0, wallet - familyCost);
    newLedgerEntries.push({
      id: `led-family-${params.weekKey}`,
      weekKey: params.weekKey,
      dateLabel: params.dateLabel,
      type: 'family_expense',
      category: 'expense',
      amount: -familyCost,
      title: 'Family & Household Expenses',
      detail: 'Weekly household, family life & childcare costs',
    });
  }

  return {
    lifestyle: {
      ...lifestyle,
      ownedItems: nextOwned,
      settledWeekKeys: [...lifestyle.settledWeekKeys, params.weekKey].slice(-80),
      totalMaintenancePaid: lifestyle.totalMaintenancePaid + totalUpkeep,
      totalRentalIncomeEarned: lifestyle.totalRentalIncomeEarned + totalRental,
    },
    economy: {
      ...params.economy,
      walletBalance: wallet,
      careerEarnings,
      financialLedger: [...newLedgerEntries, ...params.economy.financialLedger].slice(0, 80),
    },
    notifications,
  };
}
