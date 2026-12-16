export type PlayerRole = 'Batsman' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';

export const ALL_PLAYER_ROLES: readonly PlayerRole[] = [
  'Batsman',
  'Bowler',
  'All-Rounder',
  'Wicketkeeper',
];

export type PlayerStatus = 'pending' | 'active' | 'sold' | 'unsold';

export type HammerStatus = 'idle' | 'bidding' | 'sold' | 'unsold' | 'break';

export type AuctionLifecycleStatus = 'draft' | 'live' | 'paused' | 'completed';

export type WalletMode = 'shared' | 'category';

export interface CategoryConfig {
  name: string;
  budgetPerTeam: number;
  minPlayers: number;
  maxPlayers: number;
  lowestBasePrice: number;
}

export interface CategoryWalletBalance {
  initial: number;
  remaining: number;
}

export interface IncrementTier {
  upTo: number | null; // null means infinity (no upper bound)
  increment: number;
}

export interface Auction {
  id: string;
  name: string;
  tagline: string;
  mainSponsors?: string;
  scheduledAt?: string;
  logoUrl: string | null;
  currencyLabel: string;
  defaultPurse: number;
  minSquadSize: number;
  maxSquadSize: number;
  lowestBasePrice: number;
  incrementRules: IncrementTier[];
  timerSeconds: number;
  status: AuctionLifecycleStatus;
  walletMode?: WalletMode;
  rolloverCategoryBalance?: boolean;
  categoryConfigs?: CategoryConfig[];
  adminPin: string;
  createdAt: string;
}

export interface Team {
  id: string;
  auctionId: string;
  name: string;
  shortCode: string;
  colorHex: string;
  tshirtColor?: string;
  logoUrl: string | null;
  ownerName: string;
  initialPurse: number;
  remainingPurse: number;
  categoryWallets?: Record<string, CategoryWalletBalance>;
  shareToken: string;
}

export interface PlayerRadar {
  batting: number;
  bowling: number;
  form: number;
  experience: number;
  fitness: number;
  fielding: number;
}

export interface PlayerStats {
  secondaryRoles?: PlayerRole[];
  srNo?: number;
  formNo?: number;
  villageName?: string;
  mobileNo?: string;
  age?: number;
  battingStyle?: string;
  bowlingStyle?: string;
  matches?: number;
  runs?: number;
  wickets?: number;
  economy?: number;
  average?: number;
  strikeRate?: number;
  best?: string;
  recentForm?: string[];
  strengths?: string[];
  radar?: PlayerRadar;
  city?: string;
}

export interface Player {
  id: string;
  auctionId: string;
  name: string;
  role: PlayerRole;
  categorySet: string;
  basePrice: number;
  photoUrl: string | null;
  stats: PlayerStats;
  status: PlayerStatus;
  soldPrice: number | null;
  soldToTeamId: string | null;
  sortOrder: number;
}

export interface AuctionState {
  auctionId: string;
  currentPlayerId: string | null;
  currentBid: number;
  leadingTeamId: string | null;
  hammerStatus: HammerStatus;
  activeCategory?: string | null;
  breakMessage?: string | null;
  timerEndsAt: string | null;
  updatedAt: string;
}

export interface BidLog {
  id: string;
  auctionId: string;
  playerId: string;
  teamId: string;
  amount: number;
  createdAt: string;
}

export interface WalletTransaction {
  id: string;
  auctionId: string;
  teamId: string;
  amountDelta: number;
  reason: string;
  createdAt: string;
}

export interface AuctionBundle {
  auction: Auction;
  teams: Team[];
  players: Player[];
  state: AuctionState;
  bidsLog: BidLog[];
  walletTransactions: WalletTransaction[];
}

export type StreamViewMode = 'live' | 'screen' | 'break' | 'ended';

export interface StreamState {
  auctionId: string;
  viewMode: StreamViewMode;
  cameraLive: boolean;
  micEnabled: boolean;
  breakMessage: string;
  updatedAt: string;
}
