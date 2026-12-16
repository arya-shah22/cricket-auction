import {
  DEFAULT_INCREMENT_RULES,
  canTeamBid,
  findCategoryConfig,
  getNextBidAmount,
} from '../engine/auctionMath';
import type { ParsedPlayerInput } from '../engine/excelUtils';
import type {
  Auction,
  AuctionBundle,
  AuctionLifecycleStatus,
  BidLog,
  CategoryConfig,
  CategoryWalletBalance,
  Player,
  Team,
  WalletMode,
  WalletTransaction,
} from '../engine/types';
import { createDemoBundle } from './demoData';
import { compressImageForUpload } from '../utils/imageCompression';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

const STORAGE_PREFIX = 'cricbid_auction_v1_';
const INDEX_KEY = 'cricbid_auction_index_v1';
const CHANNEL_NAME = 'cricbid_realtime_channel';

function uid(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32) || 'auction'
  );
}

const channel =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;

const localListeners = new Map<string, Set<(bundle: AuctionBundle) => void>>();

function readLocalBundle(auctionId: string): AuctionBundle | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${auctionId}`);
    if (!raw) return null;
    return JSON.parse(raw) as AuctionBundle;
  } catch {
    return null;
  }
}

function writeLocalBundle(bundle: AuctionBundle): void {
  const id = bundle.auction.id;
  localStorage.setItem(`${STORAGE_PREFIX}${id}`, JSON.stringify(bundle));

  try {
    const rawIdx = localStorage.getItem(INDEX_KEY);
    const ids: string[] = rawIdx ? (JSON.parse(rawIdx) as string[]) : [];
    if (!ids.includes(id)) {
      ids.unshift(id);
      localStorage.setItem(INDEX_KEY, JSON.stringify(ids));
    }
  } catch {
    // ignore index update failures
  }

  channel?.postMessage({ auctionId: id, bundle });
  const set = localListeners.get(id);
  if (set) {
    set.forEach((cb) => cb(bundle));
  }

  if (typeof fetch === 'function' && typeof window !== 'undefined' && window.location?.origin) {
    fetch(`/__local_sync/auctions/${encodeURIComponent(id)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bundle),
    }).catch(() => {
      // ignore when running outside Vite dev server
    });
  }
}

if (channel) {
  channel.onmessage = (event: MessageEvent<{ auctionId: string; bundle: AuctionBundle }>) => {
    const { auctionId, bundle } = event.data || {};
    if (!auctionId || !bundle) return;
    const set = localListeners.get(auctionId);
    if (set) {
      set.forEach((cb) => cb(bundle));
    }
  };
}

export interface CreateAuctionInput {
  name: string;
  tagline?: string;
  mainSponsors?: string;
  scheduledAt?: string;
  logoUrl?: string | null;
  currencyLabel: string;
  defaultPurse: number;
  minSquadSize: number;
  maxSquadSize: number;
  lowestBasePrice: number;
  timerSeconds?: number;
  walletMode?: WalletMode;
  rolloverCategoryBalance?: boolean;
  categoryConfigs?: CategoryConfig[];
  adminPin: string;
}

function buildInitialCategoryWallets(
  configs: CategoryConfig[] | undefined
): Record<string, CategoryWalletBalance> {
  const wallets: Record<string, CategoryWalletBalance> = {};
  for (const cfg of configs ?? []) {
    wallets[cfg.name] = { initial: cfg.budgetPerTeam, remaining: cfg.budgetPerTeam };
  }
  return wallets;
}

export interface FetchBundleOptions {
  skipBidsLog?: boolean;
  skipWalletTransactions?: boolean;
  bidsLimit?: number;
}

export const auctionService = {
  isCloudMode(): boolean {
    return isSupabaseConfigured;
  },

  async listLocalAuctions(): Promise<Auction[]> {
    if (isSupabaseConfigured) {
      const sb = getSupabaseClient()!;
      const { data, error } = await sb
        .from('auctions')
        .select('*')
        .order('created_at', { ascending: false });
      assertSupabaseResult({ error }, 'list auctions');
      return (data ?? []).map(mapAuctionFromDb);
    }

    const byId = new Map<string, Auction>();
    try {
      const rawIdx = localStorage.getItem(INDEX_KEY);
      const ids: string[] = rawIdx ? (JSON.parse(rawIdx) as string[]) : [];
      for (const id of ids) {
        const b = readLocalBundle(id);
        if (b?.auction) byId.set(b.auction.id, b.auction);
      }
    } catch {
      // ignore
    }

    if (typeof fetch === 'function' && typeof window !== 'undefined' && window.location?.origin) {
      try {
        const res = await fetch('/__local_sync/auctions');
        if (res.ok) {
          const remote = (await res.json()) as Auction[];
          for (const a of remote) {
            if (!byId.has(a.id)) byId.set(a.id, a);
          }
        }
      } catch {
        // ignore outside Vite dev server
      }
    }

    return Array.from(byId.values());
  },

  async ensureDemoAuction(): Promise<AuctionBundle> {
    const demoId = 'demo-premier-league';
    const existing = await this.getAuctionBundle(demoId);
    if (existing) return existing;
    const demo = createDemoBundle(demoId);
    if (isSupabaseConfigured) {
      await saveBundleToSupabase(demo);
    } else {
      writeLocalBundle(demo);
    }
    return demo;
  },

  async createAuction(input: CreateAuctionInput): Promise<AuctionBundle> {
    const id = `${slugify(input.name)}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const bundle: AuctionBundle = {
      auction: {
        id,
        name: input.name.trim(),
        tagline: input.tagline?.trim() ?? '',
        mainSponsors: input.mainSponsors?.trim() || undefined,
        scheduledAt: input.scheduledAt?.trim() || undefined,
        logoUrl: input.logoUrl ?? null,
        currencyLabel: input.currencyLabel.trim() || 'Pts',
        defaultPurse: input.defaultPurse,
        minSquadSize: input.minSquadSize,
        maxSquadSize: input.maxSquadSize,
        lowestBasePrice: input.lowestBasePrice,
        incrementRules: DEFAULT_INCREMENT_RULES,
        timerSeconds: input.timerSeconds ?? 30,
        status: 'draft',
        walletMode: input.walletMode ?? 'shared',
        rolloverCategoryBalance: input.rolloverCategoryBalance ?? false,
        categoryConfigs: input.categoryConfigs ?? [],
        adminPin: input.adminPin.trim() || '1234',
        createdAt: now,
      },
      teams: [],
      players: [],
      state: {
        auctionId: id,
        currentPlayerId: null,
        currentBid: 0,
        leadingTeamId: null,
        hammerStatus: 'idle',
        activeCategory: input.categoryConfigs?.[0]?.name ?? null,
        timerEndsAt: null,
        updatedAt: now,
      },
      bidsLog: [],
      walletTransactions: [],
    };

    if (isSupabaseConfigured) {
      await saveBundleToSupabase(bundle);
    } else {
      writeLocalBundle(bundle);
    }
    return bundle;
  },

  async getAuctionBundle(
    auctionId: string,
    options?: FetchBundleOptions
  ): Promise<AuctionBundle | null> {
    if (isSupabaseConfigured) {
      return fetchBundleFromSupabase(auctionId, options);
    }
    const local = readLocalBundle(auctionId);
    if (local) {
      // Push existing localStorage auction to dev-server sync so phone/tunnel can read it
      if (typeof fetch === 'function' && typeof window !== 'undefined' && window.location?.origin) {
        fetch(`/__local_sync/auctions/${encodeURIComponent(auctionId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(local),
        }).catch(() => {});
      }
      return local;
    }

    if (typeof fetch === 'function' && typeof window !== 'undefined' && window.location?.origin) {
      try {
        const res = await fetch(`/__local_sync/auctions/${encodeURIComponent(auctionId)}`);
        if (res.ok) {
          return (await res.json()) as AuctionBundle;
        }
      } catch {
        // ignore outside Vite dev server
      }
    }
    return null;
  },

  async updateAuctionSettings(
    auctionId: string,
    patch: Partial<Omit<Auction, 'id' | 'createdAt'>>,
    existingBundle?: AuctionBundle,
    onOptimistic?: (bundle: AuctionBundle) => void
  ): Promise<AuctionBundle> {
    const bundle = existingBundle ?? (await mustGetBundle(auctionId));
    const updated: AuctionBundle = {
      ...bundle,
      auction: { ...bundle.auction, ...patch },
    };
    onOptimistic?.(updated);
    if (isSupabaseConfigured) {
      const sb = getSupabaseClient()!;
      await runSupabaseOps(
        [sb.from('auctions').upsert(toAuctionRow(updated.auction))],
        'update auction settings'
      );
      broadcastToSupabaseChannel(auctionId, updated);
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async setAuctionStatus(
    auctionId: string,
    status: AuctionLifecycleStatus
  ): Promise<AuctionBundle> {
    return this.updateAuctionSettings(auctionId, { status });
  },

  async deleteAuction(auctionId: string): Promise<void> {
    if (isSupabaseConfigured) {
      const sb = getSupabaseClient()!;
      const { error } = await sb.from('auctions').delete().eq('id', auctionId);
      if (error) throw new Error(`Failed to delete auction: ${error.message}`);
      return;
    }

    localStorage.removeItem(`${STORAGE_PREFIX}${auctionId}`);
    try {
      const rawIdx = localStorage.getItem(INDEX_KEY);
      const ids: string[] = rawIdx ? (JSON.parse(rawIdx) as string[]) : [];
      localStorage.setItem(
        INDEX_KEY,
        JSON.stringify(ids.filter((id) => id !== auctionId))
      );
    } catch {
      // ignore
    }
  },

  async updateCategorySettings(
    auctionId: string,
    settings: {
      walletMode: WalletMode;
      rolloverCategoryBalance: boolean;
      categoryConfigs: CategoryConfig[];
    }
  ): Promise<AuctionBundle> {
    const bundle = await mustGetBundle(auctionId);
    const totalCatBudget = settings.categoryConfigs.reduce(
      (sum, c) => sum + c.budgetPerTeam,
      0
    );

    const teams = bundle.teams.map((t) => {
      if (settings.walletMode !== 'category') return t;
      const existingWallets = t.categoryWallets ?? {};
      const nextWallets: Record<string, CategoryWalletBalance> = {};
      for (const cfg of settings.categoryConfigs) {
        const prevEntry = Object.entries(existingWallets).find(
          ([k]) => k.trim().toLowerCase() === cfg.name.trim().toLowerCase()
        );
        const prev = prevEntry?.[1];
        if (!prev) {
          nextWallets[cfg.name] = {
            initial: cfg.budgetPerTeam,
            remaining: cfg.budgetPerTeam,
          };
        } else {
          const delta = cfg.budgetPerTeam - prev.initial;
          nextWallets[cfg.name] = {
            initial: cfg.budgetPerTeam,
            remaining: Math.max(0, prev.remaining + delta),
          };
        }
      }
      const nextRemaining =
        Object.values(nextWallets).reduce((s, w) => s + w.remaining, 0) || t.remainingPurse;
      return {
        ...t,
        initialPurse: totalCatBudget > 0 ? totalCatBudget : t.initialPurse,
        remainingPurse: nextRemaining,
        categoryWallets: nextWallets,
      };
    });

    const catPriceMap = new Map(
      settings.categoryConfigs.map((c) => [c.name.trim().toLowerCase(), c.lowestBasePrice])
    );

    const changedPlayers: Player[] = [];
    const players = bundle.players.map((p) => {
      if (p.status === 'sold') return p;
      const baseCat = p.categorySet.replace(/\s*\(Accelerated\)\s*$/i, '').trim().toLowerCase();
      const groupBase = catPriceMap.get(baseCat);
      if (groupBase === undefined || groupBase < 0 || groupBase === p.basePrice) return p;
      const nextPlayer = { ...p, basePrice: groupBase };
      changedPlayers.push(nextPlayer);
      return nextPlayer;
    });

    const currentPlayer = bundle.state.currentPlayerId
      ? players.find((p) => p.id === bundle.state.currentPlayerId)
      : undefined;
    const nextBid =
      currentPlayer && bundle.state.hammerStatus === 'bidding' && !bundle.state.leadingTeamId
        ? currentPlayer.basePrice
        : bundle.state.currentBid;
    const nextActiveCategory =
      bundle.state.activeCategory ?? settings.categoryConfigs[0]?.name ?? null;
    const now = new Date().toISOString();

    const updated: AuctionBundle = {
      ...bundle,
      auction: {
        ...bundle.auction,
        walletMode: settings.walletMode,
        rolloverCategoryBalance: settings.rolloverCategoryBalance,
        categoryConfigs: settings.categoryConfigs,
      },
      teams,
      players,
      state: {
        ...bundle.state,
        currentBid: nextBid,
        activeCategory: nextActiveCategory,
        updatedAt: now,
      },
    };
    if (isSupabaseConfigured) {
      const sb = getSupabaseClient()!;
      const ops: PromiseLike<SupabaseResult>[] = [
        sb
          .from('auctions')
          .update({
            wallet_mode: updated.auction.walletMode,
            rollover_category_balance: updated.auction.rolloverCategoryBalance,
            category_configs: updated.auction.categoryConfigs ?? [],
          })
          .eq('id', auctionId),
        sb
          .from('auction_state')
          .update({
            current_bid: nextBid,
            active_category: nextActiveCategory,
            updated_at: now,
          })
          .eq('auction_id', auctionId),
      ];
      if (settings.walletMode === 'category' && teams.length > 0) {
        await upsertTeamsWithCompat(sb, teams, 'update category settings');
      }
      if (changedPlayers.length > 0) {
        ops.push(sb.from('players').upsert(changedPlayers.map(toPlayerRow)));
      }
      await runSupabaseOps(ops, 'update category settings');
      broadcastToSupabaseChannel(auctionId, updated);
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async setActiveCategory(
    auctionId: string,
    categoryName: string | null,
    existingBundle?: AuctionBundle,
    onOptimistic?: (bundle: AuctionBundle) => void
  ): Promise<AuctionBundle> {
    const bundle = existingBundle ?? (await mustGetBundle(auctionId));
    const now = new Date().toISOString();
    const updated: AuctionBundle = {
      ...bundle,
      state: {
        ...bundle.state,
        activeCategory: categoryName,
        updatedAt: now,
      },
    };
    onOptimistic?.(updated);
    if (isSupabaseConfigured) {
      broadcastToSupabaseChannel(auctionId, updated);
      const sb = getSupabaseClient()!;
      await runSupabaseOps(
        [
          sb
            .from('auction_state')
            .update({ active_category: categoryName, updated_at: now })
            .eq('auction_id', auctionId),
        ],
        'set active category'
      );
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async advanceToNextCategory(
    auctionId: string,
    nextCategoryName: string,
    existingBundle?: AuctionBundle,
    onOptimistic?: (bundle: AuctionBundle) => void
  ): Promise<AuctionBundle> {
    const bundle = existingBundle ?? (await mustGetBundle(auctionId));
    const prevCategory = bundle.state.activeCategory;
    const now = new Date().toISOString();
    let teams = bundle.teams;
    const updatedTeams: Team[] = [];
    const extraTx: WalletTransaction[] = [];

    if (
      bundle.auction.walletMode === 'category' &&
      bundle.auction.rolloverCategoryBalance &&
      prevCategory &&
      prevCategory !== nextCategoryName
    ) {
      teams = bundle.teams.map((t) => {
        const wallets = { ...(t.categoryWallets ?? {}) };
        const prevW = wallets[prevCategory];
        const nextW = wallets[nextCategoryName];
        if (prevW && nextW && prevW.remaining > 0) {
          const rollover = prevW.remaining;
          wallets[prevCategory] = { ...prevW, remaining: 0 };
          wallets[nextCategoryName] = {
            ...nextW,
            remaining: nextW.remaining + rollover,
          };
          extraTx.push({
            id: uid('wtx'),
            auctionId,
            teamId: t.id,
            amountDelta: rollover,
            reason: `Rollover from ${prevCategory} to ${nextCategoryName}`,
            createdAt: now,
          });
          const nextTeam = { ...t, categoryWallets: wallets };
          updatedTeams.push(nextTeam);
          return nextTeam;
        }
        return t;
      });
    }

    const updated: AuctionBundle = {
      ...bundle,
      teams,
      state: {
        ...bundle.state,
        activeCategory: nextCategoryName,
        currentPlayerId: null,
        currentBid: 0,
        leadingTeamId: null,
        hammerStatus: 'idle',
        updatedAt: now,
      },
      walletTransactions: [...extraTx, ...bundle.walletTransactions],
    };
    onOptimistic?.(updated);
    if (isSupabaseConfigured) {
      broadcastToSupabaseChannel(auctionId, updated);
      const sb = getSupabaseClient()!;
      const ops: PromiseLike<SupabaseResult>[] = [
        sb
          .from('auction_state')
          .update({
            active_category: nextCategoryName,
            current_player_id: null,
            current_bid: 0,
            leading_team_id: null,
            hammer_status: 'idle',
            updated_at: now,
          })
          .eq('auction_id', auctionId),
      ];
      if (updatedTeams.length > 0) {
        await upsertTeamsWithCompat(sb, updatedTeams, 'advance category');
      }
      if (extraTx.length > 0) {
        ops.push(sb.from('wallet_transactions').insert(extraTx.map(toWalletTxRow)));
      }
      await runSupabaseOps(ops, 'advance category');
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async upsertTeam(
    auctionId: string,
    teamInput: Omit<Team, 'id' | 'auctionId' | 'shareToken' | 'remainingPurse'> & {
      id?: string;
      remainingPurse?: number;
    }
  ): Promise<AuctionBundle> {
    const bundle = await mustGetBundle(auctionId);
    const existing = teamInput.id
      ? bundle.teams.find((t) => t.id === teamInput.id)
      : undefined;

    const isCatMode = bundle.auction.walletMode === 'category';
    const initCatWallets = isCatMode
      ? buildInitialCategoryWallets(bundle.auction.categoryConfigs)
      : undefined;
    const catTotal = initCatWallets
      ? Object.values(initCatWallets).reduce((s, w) => s + w.initial, 0)
      : 0;

    const normalizedTshirt = teamInput.tshirtColor?.trim() || undefined;
    const team: Team = existing
      ? {
          ...existing,
          ...teamInput,
          tshirtColor:
            teamInput.tshirtColor !== undefined ? normalizedTshirt : existing.tshirtColor,
          remainingPurse: teamInput.remainingPurse ?? existing.remainingPurse,
        }
      : {
          id: uid('team'),
          auctionId,
          name: teamInput.name.trim(),
          shortCode: teamInput.shortCode.trim().toUpperCase().slice(0, 4),
          colorHex: teamInput.colorHex || '#10b981',
          tshirtColor: normalizedTshirt,
          logoUrl: teamInput.logoUrl ?? null,
          ownerName: teamInput.ownerName.trim(),
          initialPurse: isCatMode && catTotal > 0 ? catTotal : teamInput.initialPurse,
          remainingPurse:
            teamInput.remainingPurse ??
            (isCatMode && catTotal > 0 ? catTotal : teamInput.initialPurse),
          categoryWallets: initCatWallets,
          shareToken: uid('own'),
        };

    const teams = existing
      ? bundle.teams.map((t) => (t.id === team.id ? team : t))
      : [...bundle.teams, team];

    const updated: AuctionBundle = { ...bundle, teams };
    if (isSupabaseConfigured) {
      const sb = getSupabaseClient()!;
      await upsertTeamsWithCompat(sb, [team], 'save team');
      broadcastToSupabaseChannel(auctionId, updated);
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async deleteTeam(auctionId: string, teamId: string): Promise<AuctionBundle> {
    const bundle = await mustGetBundle(auctionId);
    const updated: AuctionBundle = {
      ...bundle,
      teams: bundle.teams.filter((t) => t.id !== teamId),
      players: bundle.players.map((p) =>
        p.soldToTeamId === teamId ? { ...p, soldToTeamId: null } : p
      ),
      state:
        bundle.state.leadingTeamId === teamId
          ? { ...bundle.state, leadingTeamId: null }
          : bundle.state,
      bidsLog: bundle.bidsLog.filter((b) => b.teamId !== teamId),
      walletTransactions: bundle.walletTransactions.filter((w) => w.teamId !== teamId),
    };
    if (isSupabaseConfigured) {
      const sb = getSupabaseClient()!;
      const { error } = await sb
        .from('teams')
        .delete()
        .eq('id', teamId)
        .eq('auction_id', auctionId);
      if (error) throw new Error(`Failed to delete team: ${error.message}`);
      broadcastToSupabaseChannel(auctionId, updated);
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async adjustTeamWallet(
    auctionId: string,
    teamId: string,
    amountDelta: number,
    reason: string,
    categoryName?: string
  ): Promise<AuctionBundle> {
    const bundle = await mustGetBundle(auctionId);
    const team = bundle.teams.find((t) => t.id === teamId);
    if (!team) throw new Error('Team not found');

    const newPurse = Math.max(0, team.remainingPurse + amountDelta);
    const actualDelta = newPurse - team.remainingPurse;
    const wallets = team.categoryWallets ? { ...team.categoryWallets } : undefined;
    if (wallets && categoryName && wallets[categoryName]) {
      const catNew = Math.max(0, wallets[categoryName].remaining + amountDelta);
      wallets[categoryName] = { ...wallets[categoryName], remaining: catNew };
    }

    const tx: WalletTransaction = {
      id: uid('wtx'),
      auctionId,
      teamId,
      amountDelta: actualDelta,
      reason: categoryName
        ? `[${categoryName}] ${reason.trim() || 'Manual organizer adjustment'}`
        : reason.trim() || 'Manual organizer adjustment',
      createdAt: new Date().toISOString(),
    };

    const updatedTeam = {
      ...team,
      remainingPurse: newPurse,
      ...(wallets ? { categoryWallets: wallets } : {}),
    };
    const updated: AuctionBundle = {
      ...bundle,
      teams: bundle.teams.map((t) => (t.id === teamId ? updatedTeam : t)),
      walletTransactions: [tx, ...bundle.walletTransactions],
    };
    if (isSupabaseConfigured) {
      const sb = getSupabaseClient()!;
      await runSupabaseOps(
        [
          sb
            .from('teams')
            .update({
              remaining_purse: updatedTeam.remainingPurse,
              category_wallets: updatedTeam.categoryWallets ?? {},
            })
            .eq('id', teamId)
            .eq('auction_id', auctionId),
          sb.from('wallet_transactions').insert(toWalletTxRow(tx)),
        ],
        'adjust team wallet'
      );
      broadcastToSupabaseChannel(auctionId, updated);
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async importPlayers(
    auctionId: string,
    inputs: ParsedPlayerInput[]
  ): Promise<AuctionBundle> {
    const bundle = await mustGetBundle(auctionId);
    let maxOrder = bundle.players.reduce((m, p) => Math.max(m, p.sortOrder), 0);

    const newPlayers: Player[] = inputs.map((p) => {
      maxOrder += 1;
      const catCfg = findCategoryConfig(bundle.auction, p.categorySet);
      const resolvedBase =
        catCfg && catCfg.lowestBasePrice > 0 ? catCfg.lowestBasePrice : p.basePrice;
      return {
        id: uid('pl'),
        auctionId,
        name: p.name,
        role: p.role,
        categorySet: p.categorySet,
        basePrice: resolvedBase,
        photoUrl: p.photoUrl,
        stats: p.stats,
        status: 'pending',
        soldPrice: null,
        soldToTeamId: null,
        sortOrder: maxOrder,
      };
    });

    const updated: AuctionBundle = {
      ...bundle,
      players: [...bundle.players, ...newPlayers],
    };
    if (isSupabaseConfigured) {
      if (newPlayers.length > 0) {
        const sb = getSupabaseClient()!;
        await runSupabaseOps(
          [sb.from('players').insert(newPlayers.map(toPlayerRow))],
          'import players'
        );
      }
      broadcastToSupabaseChannel(auctionId, updated);
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async upsertPlayer(
    auctionId: string,
    input: ParsedPlayerInput & { id?: string }
  ): Promise<AuctionBundle> {
    const bundle = await mustGetBundle(auctionId);
    const existing = input.id
      ? bundle.players.find((p) => p.id === input.id)
      : undefined;

    const catCfg = findCategoryConfig(bundle.auction, input.categorySet);
    const resolvedBase =
      catCfg && catCfg.lowestBasePrice > 0 ? catCfg.lowestBasePrice : input.basePrice;

    const player: Player = existing
      ? {
          ...existing,
          name: input.name,
          role: input.role,
          categorySet: input.categorySet,
          basePrice: resolvedBase,
          photoUrl: input.photoUrl,
          stats: input.stats,
        }
      : {
          id: uid('pl'),
          auctionId,
          name: input.name,
          role: input.role,
          categorySet: input.categorySet,
          basePrice: resolvedBase,
          photoUrl: input.photoUrl,
          stats: input.stats,
          status: 'pending',
          soldPrice: null,
          soldToTeamId: null,
          sortOrder: bundle.players.reduce((m, p) => Math.max(m, p.sortOrder), 0) + 1,
        };

    const players = existing
      ? bundle.players.map((p) => (p.id === player.id ? player : p))
      : [...bundle.players, player];

    const updated: AuctionBundle = {
      ...bundle,
      players,
    };
    if (isSupabaseConfigured) {
      const sb = getSupabaseClient()!;
      await runSupabaseOps([sb.from('players').upsert(toPlayerRow(player))], 'save player');
      broadcastToSupabaseChannel(auctionId, updated);
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async deletePlayer(auctionId: string, playerId: string): Promise<AuctionBundle> {
    const bundle = await mustGetBundle(auctionId);
    const updated: AuctionBundle = {
      ...bundle,
      players: bundle.players.filter((p) => p.id !== playerId),
      state:
        bundle.state.currentPlayerId === playerId
          ? {
              ...bundle.state,
              currentPlayerId: null,
              currentBid: 0,
              leadingTeamId: null,
              hammerStatus: 'idle',
              timerEndsAt: null,
            }
          : bundle.state,
      bidsLog: bundle.bidsLog.filter((b) => b.playerId !== playerId),
    };
    if (isSupabaseConfigured) {
      const sb = getSupabaseClient()!;
      const { error } = await sb
        .from('players')
        .delete()
        .eq('id', playerId)
        .eq('auction_id', auctionId);
      if (error) throw new Error(`Failed to delete player: ${error.message}`);
      broadcastToSupabaseChannel(auctionId, updated);
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async bringPlayerToBlock(
    auctionId: string,
    playerId?: string,
    existingBundle?: AuctionBundle,
    onOptimistic?: (bundle: AuctionBundle) => void
  ): Promise<AuctionBundle> {
    const bundle = existingBundle ?? (await mustGetBundle(auctionId));
    const activeCat = bundle.state.activeCategory;
    const sortedPending = [...bundle.players]
      .filter((p) => {
        if (p.status !== 'pending') return false;
        if (!playerId && activeCat) {
          return p.categorySet.trim().toLowerCase() === activeCat.trim().toLowerCase();
        }
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const target = playerId
      ? bundle.players.find((p) => p.id === playerId)
      : sortedPending[0];

    if (!target) {
      throw new Error(
        activeCat
          ? `No pending players left in category "${activeCat}"`
          : 'No pending players available'
      );
    }

    const now = new Date();
    const timerEndsAt =
      bundle.auction.timerSeconds > 0
        ? new Date(now.getTime() + bundle.auction.timerSeconds * 1000).toISOString()
        : null;

    const players = bundle.players.map((p) => {
      if (p.id === target.id) return { ...p, status: 'active' as const };
      if (p.status === 'active') return { ...p, status: 'pending' as const };
      return p;
    });

    const updated: AuctionBundle = {
      ...bundle,
      auction: { ...bundle.auction, status: 'live' },
      players,
      state: {
        auctionId,
        currentPlayerId: target.id,
        currentBid: target.basePrice,
        leadingTeamId: null,
        hammerStatus: 'bidding',
        activeCategory: activeCat ?? null,
        breakMessage: null,
        timerEndsAt,
        updatedAt: now.toISOString(),
      },
    };
    onOptimistic?.(updated);
    if (isSupabaseConfigured) {
      broadcastToSupabaseChannel(auctionId, updated);
      const sb = getSupabaseClient()!;
      const prevActiveIds = bundle.players
        .filter((p) => p.status === 'active' && p.id !== target.id)
        .map((p) => p.id);

      const ops: PromiseLike<SupabaseResult>[] = [
        sb.from('auctions').update({ status: 'live' }).eq('id', auctionId),
        sb.from('players').update({ status: 'active' }).eq('id', target.id),
        sb.from('auction_state').upsert({
          auction_id: auctionId,
          current_player_id: target.id,
          current_bid: target.basePrice,
          leading_team_id: null,
          hammer_status: 'bidding',
          active_category: activeCat ?? null,
          break_message: null,
          timer_ends_at: timerEndsAt,
          updated_at: now.toISOString(),
        }),
      ];
      if (prevActiveIds.length > 0) {
        ops.push(sb.from('players').update({ status: 'pending' }).in('id', prevActiveIds));
      }
      await runSupabaseOps(ops, 'bring player to block');
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async placeBid(
    auctionId: string,
    teamId: string,
    customAmount?: number,
    existingBundle?: AuctionBundle,
    onOptimistic?: (bundle: AuctionBundle) => void
  ): Promise<AuctionBundle> {
    const bundle = existingBundle ?? (await mustGetBundle(auctionId));
    const currentPlayer = bundle.players.find(
      (p) => p.id === bundle.state.currentPlayerId
    );
    if (!currentPlayer || bundle.state.hammerStatus !== 'bidding') {
      throw new Error('No active player in bidding');
    }

    const team = bundle.teams.find((t) => t.id === teamId);
    if (!team) throw new Error('Team not found');

    const hasBids = bundle.state.leadingTeamId !== null;
    const minValidBid = getNextBidAmount(
      bundle.state.currentBid,
      currentPlayer.basePrice,
      hasBids,
      bundle.auction.incrementRules
    );

    const nextBid =
      customAmount !== undefined ? Math.round(customAmount) : minValidBid;

    if (customAmount !== undefined) {
      if (hasBids && nextBid <= bundle.state.currentBid) {
        throw new Error(`Custom bid must be higher than ${bundle.state.currentBid}`);
      }
      if (!hasBids && nextBid < currentPlayer.basePrice) {
        throw new Error(`Custom bid must be at least base price ${currentPlayer.basePrice}`);
      }
    }

    const squadCount = bundle.players.filter(
      (p) => p.status === 'sold' && p.soldToTeamId === teamId
    ).length;

    const catConfig = findCategoryConfig(bundle.auction, currentPlayer.categorySet);
    const catSquadCount = catConfig
      ? bundle.players.filter(
          (p) =>
            p.status === 'sold' &&
            p.soldToTeamId === teamId &&
            p.categorySet.trim().toLowerCase() === catConfig.name.trim().toLowerCase()
        ).length
      : 0;

    const eligibility = canTeamBid(
      team,
      nextBid,
      bundle.state.leadingTeamId,
      squadCount,
      bundle.auction,
      currentPlayer.categorySet,
      catSquadCount
    );

    if (!eligibility.allowed) {
      throw new Error(eligibility.reason || 'Team cannot bid');
    }

    const now = new Date();
    const timerEndsAt =
      bundle.auction.timerSeconds > 0
        ? new Date(now.getTime() + bundle.auction.timerSeconds * 1000).toISOString()
        : null;

    const bidLog: BidLog = {
      id: uid('bid'),
      auctionId,
      playerId: currentPlayer.id,
      teamId,
      amount: nextBid,
      createdAt: now.toISOString(),
    };

    const updated: AuctionBundle = {
      ...bundle,
      state: {
        ...bundle.state,
        currentBid: nextBid,
        leadingTeamId: teamId,
        hammerStatus: 'bidding',
        timerEndsAt,
        updatedAt: now.toISOString(),
      },
      bidsLog: [bidLog, ...bundle.bidsLog],
    };
    onOptimistic?.(updated);
    if (isSupabaseConfigured) {
      broadcastToSupabaseChannel(auctionId, updated);
      const sb = getSupabaseClient()!;
      await runSupabaseOps(
        [
          sb.from('auction_state').upsert({
            auction_id: auctionId,
            current_player_id: currentPlayer.id,
            current_bid: nextBid,
            leading_team_id: teamId,
            hammer_status: 'bidding',
            active_category: bundle.state.activeCategory ?? null,
            break_message: null,
            timer_ends_at: timerEndsAt,
            updated_at: now.toISOString(),
          }),
          sb.from('bids_log').insert(toBidRow(bidLog)),
        ],
        'place bid'
      );
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async markSold(
    auctionId: string,
    existingBundle?: AuctionBundle,
    onOptimistic?: (bundle: AuctionBundle) => void
  ): Promise<AuctionBundle> {
    const bundle = existingBundle ?? (await mustGetBundle(auctionId));
    const { currentPlayerId, leadingTeamId, currentBid } = bundle.state;
    if (!currentPlayerId || !leadingTeamId) {
      throw new Error('Cannot mark SOLD without a leading bid');
    }

    const player = bundle.players.find((p) => p.id === currentPlayerId);
    const team = bundle.teams.find((t) => t.id === leadingTeamId);
    if (!player || !team) throw new Error('Player or team not found');

    const now = new Date().toISOString();
    const tx: WalletTransaction = {
      id: uid('wtx'),
      auctionId,
      teamId: team.id,
      amountDelta: -currentBid,
      reason: `Bought ${player.name}`,
      createdAt: now,
    };

    const catConfig =
      bundle.auction.walletMode === 'category'
        ? findCategoryConfig(bundle.auction, player.categorySet)
        : undefined;

    const updated: AuctionBundle = {
      ...bundle,
      teams: bundle.teams.map((t) => {
        if (t.id !== team.id) return t;
        const wallets = t.categoryWallets ? { ...t.categoryWallets } : undefined;
        if (wallets && catConfig && wallets[catConfig.name]) {
          wallets[catConfig.name] = {
            ...wallets[catConfig.name],
            remaining: Math.max(0, wallets[catConfig.name].remaining - currentBid),
          };
        } else if (wallets && bundle.auction.walletMode === 'category') {
          // Accelerated round: deduct from remaining category wallets
          let toDeduct = currentBid;
          for (const key of Object.keys(wallets)) {
            if (toDeduct <= 0) break;
            const avail = wallets[key].remaining;
            if (avail > 0) {
              const take = Math.min(avail, toDeduct);
              wallets[key] = { ...wallets[key], remaining: avail - take };
              toDeduct -= take;
            }
          }
        }
        return {
          ...t,
          remainingPurse: Math.max(0, t.remainingPurse - currentBid),
          ...(wallets ? { categoryWallets: wallets } : {}),
        };
      }),
      players: bundle.players.map((p) =>
        p.id === player.id
          ? {
              ...p,
              status: 'sold',
              soldPrice: currentBid,
              soldToTeamId: team.id,
            }
          : p
      ),
      state: {
        ...bundle.state,
        hammerStatus: 'sold',
        timerEndsAt: null,
        updatedAt: now,
      },
      walletTransactions: [tx, ...bundle.walletTransactions],
    };
    onOptimistic?.(updated);
    if (isSupabaseConfigured) {
      broadcastToSupabaseChannel(auctionId, updated);
      const sb = getSupabaseClient()!;
      const updatedTeam = updated.teams.find((t) => t.id === team.id)!;
      await runSupabaseOps(
        [
          sb
            .from('teams')
            .update({
              remaining_purse: updatedTeam.remainingPurse,
              category_wallets: updatedTeam.categoryWallets ?? {},
            })
            .eq('id', team.id),
          sb
            .from('players')
            .update({
              status: 'sold',
              sold_price: currentBid,
              sold_to_team_id: team.id,
            })
            .eq('id', player.id),
          sb
            .from('auction_state')
            .update({
              hammer_status: 'sold',
              timer_ends_at: null,
              updated_at: now,
            })
            .eq('auction_id', auctionId),
          sb.from('wallet_transactions').insert(toWalletTxRow(tx)),
        ],
        'mark sold'
      );
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async markUnsold(
    auctionId: string,
    existingBundle?: AuctionBundle,
    onOptimistic?: (bundle: AuctionBundle) => void
  ): Promise<AuctionBundle> {
    const bundle = existingBundle ?? (await mustGetBundle(auctionId));
    const { currentPlayerId } = bundle.state;
    if (!currentPlayerId) throw new Error('No active player');

    const now = new Date().toISOString();
    const updated: AuctionBundle = {
      ...bundle,
      players: bundle.players.map((p) =>
        p.id === currentPlayerId
          ? { ...p, status: 'unsold', soldPrice: null, soldToTeamId: null }
          : p
      ),
      state: {
        ...bundle.state,
        hammerStatus: 'unsold',
        leadingTeamId: null,
        timerEndsAt: null,
        updatedAt: now,
      },
    };
    onOptimistic?.(updated);
    if (isSupabaseConfigured) {
      broadcastToSupabaseChannel(auctionId, updated);
      const sb = getSupabaseClient()!;
      await runSupabaseOps(
        [
          sb
            .from('players')
            .update({ status: 'unsold', sold_price: null, sold_to_team_id: null })
            .eq('id', currentPlayerId),
          sb
            .from('auction_state')
            .update({
              hammer_status: 'unsold',
              leading_team_id: null,
              timer_ends_at: null,
              updated_at: now,
            })
            .eq('auction_id', auctionId),
        ],
        'mark unsold'
      );
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async skipPlayer(
    auctionId: string,
    existingBundle?: AuctionBundle,
    onOptimistic?: (bundle: AuctionBundle) => void
  ): Promise<AuctionBundle> {
    const bundle = existingBundle ?? (await mustGetBundle(auctionId));
    const { currentPlayerId } = bundle.state;
    if (!currentPlayerId) throw new Error('No active player');

    const maxOrder = bundle.players.reduce((m, p) => Math.max(m, p.sortOrder), 0);
    const nextOrder = maxOrder + 1;
    const now = new Date().toISOString();
    const updated: AuctionBundle = {
      ...bundle,
      players: bundle.players.map((p) =>
        p.id === currentPlayerId
          ? { ...p, status: 'pending', sortOrder: nextOrder }
          : p
      ),
      state: {
        ...bundle.state,
        auctionId,
        currentPlayerId: null,
        currentBid: 0,
        leadingTeamId: null,
        hammerStatus: 'idle',
        timerEndsAt: null,
        updatedAt: now,
      },
    };
    onOptimistic?.(updated);
    if (isSupabaseConfigured) {
      broadcastToSupabaseChannel(auctionId, updated);
      const sb = getSupabaseClient()!;
      await runSupabaseOps(
        [
          sb
            .from('players')
            .update({ status: 'pending', sort_order: nextOrder })
            .eq('id', currentPlayerId)
            .eq('auction_id', auctionId),
          sb
            .from('auction_state')
            .update({
              current_player_id: null,
              current_bid: 0,
              leading_team_id: null,
              hammer_status: 'idle',
              timer_ends_at: null,
              updated_at: now,
            })
            .eq('auction_id', auctionId),
        ],
        'skip player'
      );
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async undoLastBid(
    auctionId: string,
    existingBundle?: AuctionBundle,
    onOptimistic?: (bundle: AuctionBundle) => void
  ): Promise<AuctionBundle> {
    const bundle = existingBundle ?? (await mustGetBundle(auctionId));
    const { currentPlayerId, hammerStatus } = bundle.state;
    if (!currentPlayerId || hammerStatus !== 'bidding') {
      throw new Error('Can only undo bids while bidding is active');
    }

    const playerBids = bundle.bidsLog.filter((b) => b.playerId === currentPlayerId);
    if (playerBids.length === 0) {
      throw new Error('No bids to undo');
    }

    const [removedBid, ...remainingPlayerBids] = playerBids;
    const player = bundle.players.find((p) => p.id === currentPlayerId)!;
    const prevBid = remainingPlayerBids[0];
    const now = new Date().toISOString();
    const nextBidAmount = prevBid ? prevBid.amount : player.basePrice;
    const nextLeadingTeamId = prevBid ? prevBid.teamId : null;

    const updated: AuctionBundle = {
      ...bundle,
      bidsLog: bundle.bidsLog.filter((b) => b.id !== removedBid.id),
      state: {
        ...bundle.state,
        currentBid: nextBidAmount,
        leadingTeamId: nextLeadingTeamId,
        updatedAt: now,
      },
    };
    onOptimistic?.(updated);
    if (isSupabaseConfigured) {
      broadcastToSupabaseChannel(auctionId, updated);
      const sb = getSupabaseClient()!;
      await runSupabaseOps(
        [
          sb
            .from('bids_log')
            .delete()
            .eq('id', removedBid.id)
            .eq('auction_id', auctionId),
          sb
            .from('auction_state')
            .update({
              current_bid: nextBidAmount,
              leading_team_id: nextLeadingTeamId,
              updated_at: now,
            })
            .eq('auction_id', auctionId),
        ],
        'undo last bid'
      );
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async undoLastSale(
    auctionId: string,
    existingBundle?: AuctionBundle,
    onOptimistic?: (bundle: AuctionBundle) => void
  ): Promise<AuctionBundle> {
    const bundle = existingBundle ?? (await mustGetBundle(auctionId));
    const { currentPlayerId, hammerStatus } = bundle.state;
    if (!currentPlayerId || hammerStatus !== 'sold') {
      throw new Error('Can only undo the just-completed sale');
    }

    const player = bundle.players.find((p) => p.id === currentPlayerId);
    if (!player || player.status !== 'sold' || !player.soldToTeamId || !player.soldPrice) {
      throw new Error('No sale found to undo');
    }

    const now = new Date().toISOString();
    const refundTx: WalletTransaction = {
      id: uid('wtx'),
      auctionId,
      teamId: player.soldToTeamId,
      amountDelta: player.soldPrice,
      reason: `Undo sale of ${player.name}`,
      createdAt: now,
    };

    const catConfig =
      bundle.auction.walletMode === 'category'
        ? findCategoryConfig(bundle.auction, player.categorySet)
        : undefined;

    const updated: AuctionBundle = {
      ...bundle,
      teams: bundle.teams.map((t) => {
        if (t.id !== player.soldToTeamId) return t;
        const wallets = t.categoryWallets ? { ...t.categoryWallets } : undefined;
        if (wallets && catConfig && wallets[catConfig.name]) {
          wallets[catConfig.name] = {
            ...wallets[catConfig.name],
            remaining: wallets[catConfig.name].remaining + (player.soldPrice ?? 0),
          };
        } else if (wallets && bundle.auction.walletMode === 'category') {
          let toRefund = player.soldPrice ?? 0;
          const baseCatName = player.categorySet.replace(/\s*\(Accelerated\)\s*$/i, '').trim();
          const baseCfg = findCategoryConfig(bundle.auction, baseCatName);
          const allKeys = Object.keys(wallets);
          const orderedKeys =
            baseCfg && wallets[baseCfg.name]
              ? [baseCfg.name, ...allKeys.filter((k) => k !== baseCfg.name)]
              : allKeys;

          for (const key of orderedKeys) {
            if (toRefund <= 0) break;
            if (key === baseCfg?.name) {
              // Refund accelerated player's base category first
              const give = toRefund;
              wallets[key] = { ...wallets[key], remaining: wallets[key].remaining + give };
              toRefund -= give;
              break;
            }
          }
          if (toRefund > 0 && orderedKeys.length > 0) {
            const first = orderedKeys[0];
            wallets[first] = { ...wallets[first], remaining: wallets[first].remaining + toRefund };
          }
        }
        return {
          ...t,
          remainingPurse: t.remainingPurse + (player.soldPrice ?? 0),
          ...(wallets ? { categoryWallets: wallets } : {}),
        };
      }),
      players: bundle.players.map((p) =>
        p.id === player.id
          ? { ...p, status: 'active', soldPrice: null, soldToTeamId: null }
          : p
      ),
      state: {
        ...bundle.state,
        hammerStatus: 'bidding',
        updatedAt: now,
      },
      walletTransactions: [refundTx, ...bundle.walletTransactions],
    };
    onOptimistic?.(updated);
    if (isSupabaseConfigured) {
      broadcastToSupabaseChannel(auctionId, updated);
      const sb = getSupabaseClient()!;
      const refundedTeam = updated.teams.find((t) => t.id === player.soldToTeamId)!;
      await runSupabaseOps(
        [
          sb
            .from('teams')
            .update({
              remaining_purse: refundedTeam.remainingPurse,
              category_wallets: refundedTeam.categoryWallets ?? {},
            })
            .eq('id', refundedTeam.id)
            .eq('auction_id', auctionId),
          sb
            .from('players')
            .update({ status: 'active', sold_price: null, sold_to_team_id: null })
            .eq('id', player.id)
            .eq('auction_id', auctionId),
          sb
            .from('auction_state')
            .update({ hammer_status: 'bidding', updated_at: now })
            .eq('auction_id', auctionId),
          sb.from('wallet_transactions').insert(toWalletTxRow(refundTx)),
        ],
        'undo last sale'
      );
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async queueAcceleratedRound(
    auctionId: string,
    playerIds: string[],
    discountPercent = 0
  ): Promise<AuctionBundle> {
    const bundle = await mustGetBundle(auctionId);
    const idSet = new Set(playerIds);
    const factor = Math.max(0, Math.min(100, discountPercent)) / 100;
    const now = new Date().toISOString();

    const requeuedPlayers: Player[] = [];
    const players = bundle.players.map((p) => {
      if (!idSet.has(p.id)) return p;
      const discounted = Math.max(
        bundle.auction.lowestBasePrice,
        Math.round(p.basePrice * (1 - factor))
      );
      const nextP: Player = {
        ...p,
        status: 'pending',
        basePrice: factor > 0 ? discounted : p.basePrice,
        categorySet: p.categorySet.includes('Accelerated')
          ? p.categorySet
          : `${p.categorySet} (Accelerated)`,
      };
      requeuedPlayers.push(nextP);
      return nextP;
    });

    const updated: AuctionBundle = {
      ...bundle,
      players,
      state: {
        ...bundle.state,
        activeCategory: null,
        updatedAt: now,
      },
    };
    if (isSupabaseConfigured) {
      const sb = getSupabaseClient()!;
      const ops: PromiseLike<SupabaseResult>[] = [
        sb
          .from('auction_state')
          .update({ active_category: null, updated_at: now })
          .eq('auction_id', auctionId),
      ];
      if (requeuedPlayers.length > 0) {
        ops.push(sb.from('players').upsert(requeuedPlayers.map(toPlayerRow)));
      }
      await runSupabaseOps(ops, 'queue accelerated round');
      broadcastToSupabaseChannel(auctionId, updated);
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async startBreak(
    auctionId: string,
    message = 'Dinner Break',
    existingBundle?: AuctionBundle,
    onOptimistic?: (bundle: AuctionBundle) => void
  ): Promise<AuctionBundle> {
    const bundle = existingBundle ?? (await mustGetBundle(auctionId));
    const now = new Date().toISOString();
    const updated: AuctionBundle = {
      ...bundle,
      auction: { ...bundle.auction, status: 'paused' },
      state: {
        ...bundle.state,
        auctionId,
        currentPlayerId: null,
        currentBid: 0,
        leadingTeamId: null,
        hammerStatus: 'break',
        breakMessage: message,
        timerEndsAt: null,
        updatedAt: now,
      },
    };
    onOptimistic?.(updated);
    if (isSupabaseConfigured) {
      broadcastToSupabaseChannel(auctionId, updated);
      const sb = getSupabaseClient()!;
      await runSupabaseOps(
        [
          sb.from('auctions').update({ status: 'paused' }).eq('id', auctionId),
          sb
            .from('auction_state')
            .update({
              current_player_id: null,
              current_bid: 0,
              leading_team_id: null,
              hammer_status: 'break',
              break_message: message,
              timer_ends_at: null,
              updated_at: now,
            })
            .eq('auction_id', auctionId),
        ],
        'start break'
      );
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async endBreak(
    auctionId: string,
    existingBundle?: AuctionBundle,
    onOptimistic?: (bundle: AuctionBundle) => void
  ): Promise<AuctionBundle> {
    const bundle = existingBundle ?? (await mustGetBundle(auctionId));
    const now = new Date().toISOString();
    const updated: AuctionBundle = {
      ...bundle,
      auction: { ...bundle.auction, status: 'live' },
      state: {
        ...bundle.state,
        hammerStatus: 'idle',
        breakMessage: null,
        updatedAt: now,
      },
    };
    onOptimistic?.(updated);
    if (isSupabaseConfigured) {
      broadcastToSupabaseChannel(auctionId, updated);
      const sb = getSupabaseClient()!;
      await runSupabaseOps(
        [
          sb.from('auctions').update({ status: 'live' }).eq('id', auctionId),
          sb
            .from('auction_state')
            .update({
              hammer_status: 'idle',
              break_message: null,
              updated_at: now,
            })
            .eq('auction_id', auctionId),
        ],
        'end break'
      );
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async endAuction(
    auctionId: string,
    existingBundle?: AuctionBundle,
    onOptimistic?: (bundle: AuctionBundle) => void
  ): Promise<AuctionBundle> {
    const bundle = existingBundle ?? (await mustGetBundle(auctionId));
    const now = new Date().toISOString();
    const updated: AuctionBundle = {
      ...bundle,
      auction: { ...bundle.auction, status: 'completed' },
      state: {
        auctionId,
        currentPlayerId: null,
        currentBid: 0,
        leadingTeamId: null,
        hammerStatus: 'idle',
        activeCategory: null,
        breakMessage: null,
        timerEndsAt: null,
        updatedAt: now,
      },
    };
    onOptimistic?.(updated);
    if (isSupabaseConfigured) {
      broadcastToSupabaseChannel(auctionId, updated);
      const sb = getSupabaseClient()!;
      await runSupabaseOps(
        [
          sb.from('auctions').update({ status: 'completed' }).eq('id', auctionId),
          sb
            .from('auction_state')
            .update({
              current_player_id: null,
              current_bid: 0,
              leading_team_id: null,
              hammer_status: 'idle',
              active_category: null,
              break_message: null,
              timer_ends_at: null,
              updated_at: now,
            })
            .eq('auction_id', auctionId),
        ],
        'end auction'
      );
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async reopenAuction(
    auctionId: string,
    existingBundle?: AuctionBundle,
    onOptimistic?: (bundle: AuctionBundle) => void
  ): Promise<AuctionBundle> {
    const bundle = existingBundle ?? (await mustGetBundle(auctionId));
    const now = new Date().toISOString();
    const updated: AuctionBundle = {
      ...bundle,
      auction: { ...bundle.auction, status: 'live' },
      state: {
        ...bundle.state,
        updatedAt: now,
      },
    };
    onOptimistic?.(updated);
    if (isSupabaseConfigured) {
      broadcastToSupabaseChannel(auctionId, updated);
      const sb = getSupabaseClient()!;
      await runSupabaseOps(
        [sb.from('auctions').update({ status: 'live' }).eq('id', auctionId)],
        'reopen auction'
      );
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  async setUpcomingPromoMode(
    auctionId: string,
    existingBundle?: AuctionBundle,
    onOptimistic?: (bundle: AuctionBundle) => void
  ): Promise<AuctionBundle> {
    const bundle = existingBundle ?? (await mustGetBundle(auctionId));
    const now = new Date().toISOString();
    const players = bundle.players.map((p) =>
      p.status === 'active' ? { ...p, status: 'pending' as const } : p
    );
    const updated: AuctionBundle = {
      ...bundle,
      auction: { ...bundle.auction, status: 'draft' },
      players,
      state: {
        ...bundle.state,
        currentPlayerId: null,
        currentBid: 0,
        leadingTeamId: null,
        hammerStatus: 'idle',
        breakMessage: null,
        timerEndsAt: null,
        updatedAt: now,
      },
    };
    onOptimistic?.(updated);
    if (isSupabaseConfigured) {
      broadcastToSupabaseChannel(auctionId, updated);
      const sb = getSupabaseClient()!;
      const activeIds = bundle.players.filter((p) => p.status === 'active').map((p) => p.id);
      const ops: PromiseLike<SupabaseResult>[] = [
        sb.from('auctions').update({ status: 'draft' }).eq('id', auctionId),
        sb
          .from('auction_state')
          .update({
            current_player_id: null,
            current_bid: 0,
            leading_team_id: null,
            hammer_status: 'idle',
            break_message: null,
            timer_ends_at: null,
            updated_at: now,
          })
          .eq('auction_id', auctionId),
      ];
      if (activeIds.length > 0) {
        ops.push(sb.from('players').update({ status: 'pending' }).in('id', activeIds));
      }
      await runSupabaseOps(ops, 'enter promo mode');
    } else {
      writeLocalBundle(updated);
    }
    return updated;
  },

  subscribeToAuction(
    auctionId: string,
    callback: (bundle: AuctionBundle) => void,
    options?: FetchBundleOptions
  ): () => void {
    if (isSupabaseConfigured) {
      const sb = getSupabaseClient()!;
      let timer: number | null = null;
      let lastBroadcastAt = 0;
      let fetchSeq = 0;
      let hasSubscribedOnce = false;
      let hiddenAt = 0;

      const latestBroadcastAt = () =>
        Math.max(lastBroadcastAt, lastLocalBroadcastAt.get(auctionId) ?? 0);

      const runFetch = async () => {
        const seq = ++fetchSeq;
        try {
          const b = await fetchBundleFromSupabase(auctionId, options);
          // Drop stale DB fetch if a newer broadcast or fetch completed while in flight
          if (b && seq === fetchSeq) {
            callback(b);
          }
        } catch {
          // Ignore transient network blips; next broadcast/reconnect resyncs
        }
      };

      const refresh = () => {
        if (Date.now() - latestBroadcastAt() < 2500) return;
        if (timer !== null) clearTimeout(timer);
        // Jitter fallback DB fetch so spectators don't stampede Postgres simultaneously
        const delayMs = 250 + Math.floor(Math.random() * 250);
        timer = Number(
          setTimeout(() => {
            if (Date.now() - latestBroadcastAt() < 2500) return;
            void runFetch();
          }, delayMs)
        );
      };

      const syncNow = () => {
        if (timer !== null) clearTimeout(timer);
        timer = Number(
          setTimeout(() => {
            void runFetch();
          }, 80)
        );
      };

      let channelBuilder = sb
        .channel(`auction-${auctionId}`)
        .on('broadcast', { event: 'bundle' }, (msg) => {
          const payload = msg.payload as AuctionBundle | undefined;
          if (payload?.auction?.id === auctionId) {
            fetchSeq += 1;
            lastBroadcastAt = Date.now();
            callback(payload);
          }
        })
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'auctions', filter: `id=eq.${auctionId}` },
          refresh
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'auction_state', filter: `auction_id=eq.${auctionId}` },
          refresh
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'teams', filter: `auction_id=eq.${auctionId}` },
          refresh
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'players', filter: `auction_id=eq.${auctionId}` },
          refresh
        );

      if (!options?.skipBidsLog) {
        channelBuilder = channelBuilder.on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'bids_log', filter: `auction_id=eq.${auctionId}` },
          refresh
        );
      }

      const sub = channelBuilder.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          if (hasSubscribedOnce) syncNow();
          hasSubscribedOnce = true;
        }
      });

      const onVisibilityChange = () => {
        if (typeof document === 'undefined') return;
        if (document.visibilityState === 'hidden') {
          hiddenAt = Date.now();
        } else if (document.visibilityState === 'visible') {
          if (hiddenAt > 0 && Date.now() - hiddenAt > 1500) {
            syncNow();
          }
          hiddenAt = 0;
        }
      };

      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', onVisibilityChange);
      }
      window.addEventListener?.('online', syncNow);

      activeSupabaseChannels.set(auctionId, sub);

      return () => {
        if (timer !== null) clearTimeout(timer);
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', onVisibilityChange);
        }
        window.removeEventListener?.('online', syncNow);
        activeSupabaseChannels.delete(auctionId);
        lastLocalBroadcastAt.delete(auctionId);
        sb.removeChannel(sub);
      };
    }

    let set = localListeners.get(auctionId);
    if (!set) {
      set = new Set();
      localListeners.set(auctionId, set);
    }
    set.add(callback);

    const onStorage = (e: StorageEvent) => {
      if (e.key === `${STORAGE_PREFIX}${auctionId}` && e.newValue) {
        try {
          callback(JSON.parse(e.newValue) as AuctionBundle);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', onStorage);

    let eventSource: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      try {
        eventSource = new EventSource(`/__local_sync/events/${encodeURIComponent(auctionId)}`);
        eventSource.onmessage = (ev) => {
          try {
            const bundle = JSON.parse(ev.data) as AuctionBundle;
            callback(bundle);
          } catch {
            // ignore
          }
        };
      } catch {
        // ignore
      }
    }

    return () => {
      set?.delete(callback);
      window.removeEventListener('storage', onStorage);
      eventSource?.close();
    };
  },

  async uploadMedia(file: File, folder: string): Promise<string> {
    const processed = await compressImageForUpload(file, {
      shareSafeFormat: folder === 'logos',
    });

    if (isSupabaseConfigured) {
      const sb = getSupabaseClient()!;
      const path = `${folder}/${Date.now()}-${processed.name.replace(/[^a-z0-9.]/gi, '_')}`;
      const { error } = await sb.storage.from('auction-media').upload(path, processed, {
        upsert: true,
        contentType: processed.type || undefined,
      });
      if (error) throw new Error(`Upload failed: ${error.message}`);
      const { data } = sb.storage.from('auction-media').getPublicUrl(path);
      return data.publicUrl;
    }

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.readAsDataURL(processed);
    });
  },

  broadcastSnapshot(bundle: AuctionBundle): void {
    if (isSupabaseConfigured) {
      broadcastToSupabaseChannel(bundle.auction.id, bundle);
    }
  },
};

interface SupabaseResult {
  error: { message: string } | null;
}

function assertSupabaseResult(res: SupabaseResult | null | undefined, context: string): void {
  if (res?.error) {
    throw new Error(`Supabase ${context} error: ${res.error.message}`);
  }
}

async function runSupabaseOps(
  ops: readonly PromiseLike<SupabaseResult>[],
  context: string
): Promise<void> {
  const results = await Promise.all(ops);
  for (const res of results) {
    assertSupabaseResult(res, context);
  }
}

function toAuctionRow(a: Auction) {
  return {
    id: a.id,
    name: a.name,
    tagline: a.tagline,
    main_sponsors: a.mainSponsors || null,
    scheduled_at: a.scheduledAt || null,
    logo_url: a.logoUrl,
    currency_label: a.currencyLabel,
    default_purse: a.defaultPurse,
    min_squad_size: a.minSquadSize,
    max_squad_size: a.maxSquadSize,
    lowest_base_price: a.lowestBasePrice,
    increment_rules: a.incrementRules,
    timer_seconds: a.timerSeconds,
    status: a.status,
    wallet_mode: a.walletMode ?? 'shared',
    rollover_category_balance: a.rolloverCategoryBalance ?? false,
    category_configs: a.categoryConfigs ?? [],
    admin_pin: a.adminPin,
    created_at: a.createdAt,
  };
}

function toTeamRow(t: Team, includeTshirtColor = true) {
  return {
    id: t.id,
    auction_id: t.auctionId,
    name: t.name,
    short_code: t.shortCode,
    color_hex: t.colorHex,
    ...(includeTshirtColor ? { tshirt_color: t.tshirtColor ?? '' } : {}),
    logo_url: t.logoUrl,
    owner_name: t.ownerName,
    initial_purse: t.initialPurse,
    remaining_purse: t.remainingPurse,
    category_wallets: t.categoryWallets ?? {},
    share_token: t.shareToken,
  };
}

async function upsertTeamsWithCompat(
  sb: NonNullable<ReturnType<typeof getSupabaseClient>>,
  teams: Team[],
  label: string
): Promise<void> {
  if (teams.length === 0) return;
  const firstRes = await sb.from('teams').upsert(teams.map((t) => toTeamRow(t, true)));
  if (!firstRes.error) return;
  const msg = firstRes.error.message || '';
  if (msg.includes('tshirt_color')) {
    const hasTshirtValue = teams.some((t) => Boolean(t.tshirtColor?.trim()));
    if (!hasTshirtValue) {
      await runSupabaseOps(
        [sb.from('teams').upsert(teams.map((t) => toTeamRow(t, false)))],
        label
      );
      return;
    }
    throw new Error(
      'Run "alter table public.teams add column if not exists tshirt_color text not null default \'\';" in Supabase SQL Editor to save Team T-Shirt Colour.'
    );
  }
  throw new Error(`Failed to ${label}: ${msg}`);
}

function toPlayerRow(p: Player) {
  return {
    id: p.id,
    auction_id: p.auctionId,
    name: p.name,
    role: p.role,
    category_set: p.categorySet,
    base_price: p.basePrice,
    photo_url: p.photoUrl,
    stats: p.stats,
    status: p.status,
    sold_price: p.soldPrice,
    sold_to_team_id: p.soldToTeamId,
    sort_order: p.sortOrder,
  };
}

function toBidRow(b: BidLog) {
  return {
    id: b.id,
    auction_id: b.auctionId,
    player_id: b.playerId,
    team_id: b.teamId,
    amount: b.amount,
    created_at: b.createdAt,
  };
}

function toWalletTxRow(tx: WalletTransaction) {
  return {
    id: tx.id,
    auction_id: tx.auctionId,
    team_id: tx.teamId,
    amount_delta: tx.amountDelta,
    reason: tx.reason,
    created_at: tx.createdAt,
  };
}

async function mustGetBundle(auctionId: string): Promise<AuctionBundle> {
  const bundle = await auctionService.getAuctionBundle(auctionId);
  if (!bundle) throw new Error('Auction not found');
  return bundle;
}

const activeSupabaseChannels = new Map<string, ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']>>();
const lastLocalBroadcastAt = new Map<string, number>();

function broadcastToSupabaseChannel(auctionId: string, bundle: AuctionBundle): void {
  const ch = activeSupabaseChannels.get(auctionId);
  if (!ch) return;
  lastLocalBroadcastAt.set(auctionId, Date.now());
  void ch.send({
    type: 'broadcast',
    event: 'bundle',
    payload: bundle,
  });
}

function mapAuctionFromDb(row: Record<string, unknown>): Auction {
  return {
    id: String(row.id),
    name: String(row.name),
    tagline: String(row.tagline ?? ''),
    mainSponsors: row.main_sponsors ? String(row.main_sponsors) : undefined,
    scheduledAt: row.scheduled_at ? String(row.scheduled_at) : undefined,
    logoUrl: (row.logo_url as string | null) ?? null,
    currencyLabel: String(row.currency_label ?? 'Pts'),
    defaultPurse: Number(row.default_purse ?? 10000),
    minSquadSize: Number(row.min_squad_size ?? 11),
    maxSquadSize: Number(row.max_squad_size ?? 15),
    lowestBasePrice: Number(row.lowest_base_price ?? 200),
    incrementRules: (row.increment_rules as Auction['incrementRules']) ?? DEFAULT_INCREMENT_RULES,
    timerSeconds: Number(row.timer_seconds ?? 30),
    status: (row.status as AuctionLifecycleStatus) ?? 'draft',
    walletMode: (row.wallet_mode as WalletMode) ?? 'shared',
    rolloverCategoryBalance: Boolean(row.rollover_category_balance ?? false),
    categoryConfigs: (row.category_configs as CategoryConfig[]) ?? [],
    adminPin: String(row.admin_pin ?? '1234'),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

async function fetchBundleFromSupabase(
  auctionId: string,
  options?: FetchBundleOptions
): Promise<AuctionBundle | null> {
  const sb = getSupabaseClient()!;
  const skipBids = Boolean(options?.skipBidsLog);
  const skipTx = Boolean(options?.skipWalletTransactions);
  const bidsLimit = options?.bidsLimit ?? 100;

  const emptyListRes = Promise.resolve({ data: [] as never[], error: null });

  const [auctionRes, teamsRes, playersRes, stateRes, bidsRes, txRes] = await Promise.all([
    sb.from('auctions').select('*').eq('id', auctionId).maybeSingle(),
    sb.from('teams').select('*').eq('auction_id', auctionId),
    sb.from('players').select('*').eq('auction_id', auctionId).order('sort_order'),
    sb.from('auction_state').select('*').eq('auction_id', auctionId).maybeSingle(),
    skipBids
      ? emptyListRes
      : sb
          .from('bids_log')
          .select('*')
          .eq('auction_id', auctionId)
          .order('created_at', { ascending: false })
          .limit(bidsLimit),
    skipTx
      ? emptyListRes
      : sb
          .from('wallet_transactions')
          .select('*')
          .eq('auction_id', auctionId)
          .order('created_at', { ascending: false })
          .limit(100),
  ]);

  assertSupabaseResult(auctionRes, 'fetch auction');
  if (!auctionRes.data) return null;
  const auctionRow = auctionRes.data;

  assertSupabaseResult(teamsRes, 'fetch teams');
  assertSupabaseResult(playersRes, 'fetch players');
  assertSupabaseResult(stateRes, 'fetch state');
  assertSupabaseResult(bidsRes, 'fetch bids');
  assertSupabaseResult(txRes, 'fetch wallet transactions');

  return {
    auction: mapAuctionFromDb(auctionRow),
    teams: (teamsRes.data ?? []).map((r) => ({
      id: r.id,
      auctionId: r.auction_id,
      name: r.name,
      shortCode: r.short_code,
      colorHex: r.color_hex,
      tshirtColor: r.tshirt_color ? String(r.tshirt_color) : undefined,
      logoUrl: r.logo_url,
      ownerName: r.owner_name,
      initialPurse: r.initial_purse,
      remainingPurse: r.remaining_purse,
      categoryWallets: r.category_wallets ?? undefined,
      shareToken: r.share_token,
    })),
    players: (playersRes.data ?? []).map((r) => ({
      id: r.id,
      auctionId: r.auction_id,
      name: r.name,
      role: r.role,
      categorySet: r.category_set,
      basePrice: r.base_price,
      photoUrl: r.photo_url,
      stats: r.stats ?? {},
      status: r.status,
      soldPrice: r.sold_price,
      soldToTeamId: r.sold_to_team_id,
      sortOrder: r.sort_order,
    })),
    state: stateRes.data
      ? {
          auctionId: stateRes.data.auction_id,
          currentPlayerId: stateRes.data.current_player_id,
          currentBid: stateRes.data.current_bid,
          leadingTeamId: stateRes.data.leading_team_id,
          hammerStatus: stateRes.data.hammer_status,
          activeCategory: stateRes.data.active_category ?? null,
          breakMessage: stateRes.data.break_message ?? null,
          timerEndsAt: stateRes.data.timer_ends_at,
          updatedAt: stateRes.data.updated_at,
        }
      : {
          auctionId,
          currentPlayerId: null,
          currentBid: 0,
          leadingTeamId: null,
          hammerStatus: 'idle',
          timerEndsAt: null,
          updatedAt: new Date().toISOString(),
        },
    bidsLog: (bidsRes.data ?? []).map((r) => ({
      id: r.id,
      auctionId: r.auction_id,
      playerId: r.player_id,
      teamId: r.team_id,
      amount: r.amount,
      createdAt: r.created_at,
    })),
    walletTransactions: (txRes.data ?? []).map((r) => ({
      id: r.id,
      auctionId: r.auction_id,
      teamId: r.team_id,
      amountDelta: r.amount_delta,
      reason: r.reason,
      createdAt: r.created_at,
    })),
  };
}

async function saveBundleToSupabase(bundle: AuctionBundle): Promise<void> {
  const sb = getSupabaseClient()!;
  assertSupabaseResult(await sb.from('auctions').upsert(toAuctionRow(bundle.auction)), 'auctions');

  const ops: PromiseLike<SupabaseResult>[] = [
    sb.from('auction_state').upsert({
      auction_id: bundle.state.auctionId,
      current_player_id: bundle.state.currentPlayerId,
      current_bid: bundle.state.currentBid,
      leading_team_id: bundle.state.leadingTeamId,
      hammer_status: bundle.state.hammerStatus,
      active_category: bundle.state.activeCategory ?? null,
      break_message: bundle.state.breakMessage ?? null,
      timer_ends_at: bundle.state.timerEndsAt,
      updated_at: bundle.state.updatedAt,
    }),
  ];

  if (bundle.players.length > 0) {
    ops.push(sb.from('players').upsert(bundle.players.map(toPlayerRow)));
  }
  if (bundle.bidsLog.length > 0) {
    ops.push(sb.from('bids_log').upsert(bundle.bidsLog.slice(0, 20).map(toBidRow)));
  }
  if (bundle.walletTransactions.length > 0) {
    ops.push(
      sb.from('wallet_transactions').upsert(bundle.walletTransactions.slice(0, 20).map(toWalletTxRow))
    );
  }

  await runSupabaseOps(ops, 'save bundle');
  if (bundle.teams.length > 0) {
    await upsertTeamsWithCompat(sb, bundle.teams, 'save teams');
  }
}
