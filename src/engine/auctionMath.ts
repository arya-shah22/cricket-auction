import type { Auction, CategoryConfig, IncrementTier, Player, PlayerRole, Team } from './types';

export const DEFAULT_INCREMENT_RULES: IncrementTier[] = [
  { upTo: 1000, increment: 50 },
  { upTo: 5000, increment: 100 },
  { upTo: 15000, increment: 250 },
  { upTo: null, increment: 500 },
];

export const PRESET_BID_JUMPS: { label: string; amount: number }[] = [
  { label: '+1k', amount: 1000 },
  { label: '+2k', amount: 2000 },
  { label: '+5k', amount: 5000 },
  { label: '+10k', amount: 10000 },
  { label: '+25k', amount: 25000 },
  { label: '+50k', amount: 50000 },
  { label: '+1L', amount: 100000 },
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
 * Computes the next valid bid amount based on dynamic increment tiers,
 * or an active per-player jump override once bidding has started.
 */
export function getNextBidAmount(
  currentBid: number,
  basePrice: number,
  hasBids: boolean,
  incrementRules: IncrementTier[],
  customJumpAmount?: number | null
): number {
  if (!hasBids) {
    return basePrice;
  }
  if (customJumpAmount && customJumpAmount > 0 && Number.isFinite(customJumpAmount)) {
    return currentBid + Math.round(customJumpAmount);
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

/**
 * Formats an auction scheduledAt value (YYYY-MM-DDTHH:mm or ISO string) in local wall time.
 */
export function formatScheduledAt(raw?: string): string {
  const trimmed = raw?.trim();
  if (!trimmed) return '';
  const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  const date = m
    ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]))
    : new Date(trimmed);
  if (Number.isNaN(date.getTime())) return trimmed;
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getPlayerRoles(player: Pick<Player, 'role' | 'stats'>): PlayerRole[] {
  const secondary = player.stats?.secondaryRoles ?? [];
  const roles: PlayerRole[] = [player.role];
  for (const r of secondary) {
    if (r && !roles.includes(r)) roles.push(r);
  }
  return roles;
}

export function playerHasRole(
  player: Pick<Player, 'role' | 'stats'>,
  targetRole: string
): boolean {
  const target = targetRole.trim().toLowerCase();
  return getPlayerRoles(player).some((r) => r.toLowerCase() === target);
}

export function formatPlayerRoles(player: Pick<Player, 'role' | 'stats'>): string {
  return getPlayerRoles(player).join(' + ');
}

export function buildTeamShareText(
  auction: Auction,
  team: Team,
  players: Player[]
): string {
  const squad = players.filter((p) => p.status === 'sold' && p.soldToTeamId === team.id);
  const spent = squad.reduce((sum, p) => sum + (p.soldPrice ?? 0), 0);
  const cur = auction.currencyLabel ? `${auction.currencyLabel} ` : '';
  const lines = [
    `*${auction.name}*`,
    `Team: *${team.name} (${team.shortCode})*`,
    `Owner: ${team.ownerName || '-'}`,
    `Squad: ${squad.length}/${auction.maxSquadSize} | Spent: ${cur}${spent.toLocaleString('en-IN')} | Remaining: ${cur}${team.remainingPurse.toLocaleString('en-IN')}`,
    '',
    '*Players:*',
    ...(squad.length > 0
      ? squad.map(
          (p, i) =>
            `${i + 1}. ${p.name} (${formatPlayerRoles(p)}) - ${cur}${(p.soldPrice ?? 0).toLocaleString('en-IN')}`
        )
      : ['No players bought yet.']),
  ];
  return lines.join('\n');
}
