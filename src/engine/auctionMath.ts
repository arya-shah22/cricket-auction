import type { Auction, CategoryConfig, IncrementTier, Team } from './types';

export const DEFAULT_INCREMENT_RULES: IncrementTier[] = [
  { upTo: 1000, increment: 50 },
  { upTo: 5000, increment: 100 },
  { upTo: 15000, increment: 250 },
  { upTo: null, increment: 500 },
];

/**
 * Calculates the maximum amount a team can bid on the current player
 * while reserving enough purse to reach minSquadSize at lowestBasePrice.
 */
export function calculateMaxAllowedBid(
  remainingPurse: number,
  currentSquadCount: number,
  minSquadSize: number,
  lowestBasePrice: number
): number {
  const slotsNeededAfterThisBuy = Math.max(0, minSquadSize - currentSquadCount - 1);
  const reservedPurse = slotsNeededAfterThisBuy * Math.max(0, lowestBasePrice);
  return Math.max(0, remainingPurse - reservedPurse);
}

/**
 * Computes the next valid bid amount based on dynamic increment tiers.
 */
export function getNextBidAmount(
  currentBid: number,
  basePrice: number,
  hasBids: boolean,
  incrementRules: IncrementTier[]
): number {
  if (!hasBids) {
    return basePrice;
  }
  const sorted = [...incrementRules].sort((a, b) => {
    if (a.upTo === null) return 1;
    if (b.upTo === null) return -1;
    return a.upTo - b.upTo;
  });

  const matched = sorted.find((tier) => tier.upTo === null || currentBid < tier.upTo);
  const increment = matched ? matched.increment : 100;
  return currentBid + increment;
}

export interface BidEligibility {
  allowed: boolean;
  reason?: string;
  maxAllowedBid: number;
  effectivePurse: number;
}

export function findCategoryConfig(
  auction: Pick<Auction, 'categoryConfigs'>,
  categoryName: string | null | undefined
): CategoryConfig | undefined {
  if (!categoryName || !auction.categoryConfigs) return undefined;
  const target = categoryName.trim().toLowerCase();
  return auction.categoryConfigs.find((c) => c.name.trim().toLowerCase() === target);
}

/**
 * Determines whether a team is eligible to place the next bid,
 * supporting both Shared Wallet and Category-Wise Wallet modes.
 */
export function canTeamBid(
  team: Team,
  nextBid: number,
  leadingTeamId: string | null,
  squadCount: number,
  auction: Pick<
    Auction,
    'minSquadSize' | 'maxSquadSize' | 'lowestBasePrice' | 'walletMode' | 'categoryConfigs'
  >,
  categoryName?: string | null,
  categorySquadCount = 0
): BidEligibility {
  const catConfig =
    auction.walletMode === 'category' ? findCategoryConfig(auction, categoryName) : undefined;

  const effectivePurse = catConfig
    ? (team.categoryWallets?.[catConfig.name]?.remaining ?? catConfig.budgetPerTeam)
    : team.remainingPurse;

  const maxAllowedBid = catConfig
    ? calculateMaxAllowedBid(
        effectivePurse,
        categorySquadCount,
        catConfig.minPlayers,
        catConfig.lowestBasePrice
      )
    : calculateMaxAllowedBid(
        team.remainingPurse,
        squadCount,
        auction.minSquadSize,
        auction.lowestBasePrice
      );

  if (leadingTeamId === team.id) {
    return { allowed: false, reason: 'Already leading', maxAllowedBid, effectivePurse };
  }

  if (squadCount >= auction.maxSquadSize) {
    return { allowed: false, reason: 'Squad full', maxAllowedBid, effectivePurse };
  }

  if (catConfig && categorySquadCount >= catConfig.maxPlayers) {
    return { allowed: false, reason: 'Category full', maxAllowedBid, effectivePurse };
  }

  if (effectivePurse < nextBid) {
    return {
      allowed: false,
      reason: catConfig ? 'Insufficient cat. purse' : 'Insufficient purse',
      maxAllowedBid,
      effectivePurse,
    };
  }

  if (nextBid > maxAllowedBid) {
    return {
      allowed: false,
      reason: catConfig ? 'Cat. reserve limit' : 'Reserve guard limit',
      maxAllowedBid,
      effectivePurse,
    };
  }

  return { allowed: true, maxAllowedBid, effectivePurse };
}

export function formatCurrency(amount: number, currencyLabel: string): string {
  const formatted = new Intl.NumberFormat('en-IN').format(amount);
  return currencyLabel ? `${currencyLabel} ${formatted}` : formatted;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
