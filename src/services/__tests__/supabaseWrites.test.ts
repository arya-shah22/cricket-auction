import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuctionBundle } from '../../engine/types';

type TableCall = {
  table: string;
  op: string;
  payload?: unknown;
  filters: Record<string, unknown>;
};

const { state } = vi.hoisted(() => ({
  state: {
    bundleToFetch: null as AuctionBundle | null,
    calls: [] as TableCall[],
    failOp: null as { table: string; op: string; message: string } | null,
    channelHandlers: {} as {
      broadcast?: (msg: { payload: AuctionBundle }) => void;
      postgresTables: string[];
      postgresRefresh?: () => void;
      subscribeStatus?: (status: string) => void;
      sent: unknown[];
    },
  },
}));

vi.mock('../supabaseClient', () => {
  const buildChain = (table: string, op: string, payload?: unknown) => {
    const record: TableCall = { table, op, payload, filters: {} };
    state.calls.push(record);

    const resolveResult = () => {
      if (state.failOp && state.failOp.table === table && state.failOp.op === op) {
        return { data: null, error: { message: state.failOp.message } };
      }
      const b = state.bundleToFetch;
      if (!b || op !== 'select') {
        return { data: null, error: null };
      }
      if (table === 'auctions') {
        return {
          data: {
            id: b.auction.id,
            name: b.auction.name,
            tagline: b.auction.tagline,
            main_sponsors: b.auction.mainSponsors ?? null,
            scheduled_at: b.auction.scheduledAt ?? null,
            logo_url: b.auction.logoUrl,
            currency_label: b.auction.currencyLabel,
            default_purse: b.auction.defaultPurse,
            min_squad_size: b.auction.minSquadSize,
            max_squad_size: b.auction.maxSquadSize,
            lowest_base_price: b.auction.lowestBasePrice,
            increment_rules: b.auction.incrementRules,
            timer_seconds: b.auction.timerSeconds,
            status: b.auction.status,
            wallet_mode: b.auction.walletMode,
            rollover_category_balance: b.auction.rolloverCategoryBalance,
            category_configs: b.auction.categoryConfigs ?? [],
            admin_pin: b.auction.adminPin,
            created_at: b.auction.createdAt,
          },
          error: null,
        };
      }
      if (table === 'teams') {
        return {
          data: b.teams.map((t) => ({
            id: t.id,
            auction_id: t.auctionId,
            name: t.name,
            short_code: t.shortCode,
            color_hex: t.colorHex,
            logo_url: t.logoUrl,
            owner_name: t.ownerName,
            initial_purse: t.initialPurse,
            remaining_purse: t.remainingPurse,
            category_wallets: t.categoryWallets ?? {},
            share_token: t.shareToken,
          })),
          error: null,
        };
      }
      if (table === 'players') {
        return {
          data: b.players.map((p) => ({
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
          })),
          error: null,
        };
      }
      if (table === 'auction_state') {
        return {
          data: {
            auction_id: b.state.auctionId,
            current_player_id: b.state.currentPlayerId,
            current_bid: b.state.currentBid,
            leading_team_id: b.state.leadingTeamId,
            hammer_status: b.state.hammerStatus,
            active_category: b.state.activeCategory ?? null,
            break_message: b.state.breakMessage ?? null,
            timer_ends_at: b.state.timerEndsAt,
            updated_at: b.state.updatedAt,
          },
          error: null,
        };
      }
      if (table === 'bids_log') {
        return {
          data: b.bidsLog.map((bid) => ({
            id: bid.id,
            auction_id: bid.auctionId,
            player_id: bid.playerId,
            team_id: bid.teamId,
            amount: bid.amount,
            created_at: bid.createdAt,
          })),
          error: null,
        };
      }
      return { data: [], error: null };
    };

    const chain: Record<string, unknown> = {
      eq(col: string, val: unknown) {
        record.filters[col] = val;
        return chain;
      },
      in(col: string, val: unknown) {
        record.filters[col] = val;
        return chain;
      },
      order() {
        return chain;
      },
      limit() {
        return chain;
      },
      maybeSingle() {
        return Promise.resolve(resolveResult());
      },
      then(onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) {
        return Promise.resolve(resolveResult()).then(onFulfilled, onRejected);
      },
    };
    return chain;
  };

  const mockClient = {
    from(table: string) {
      return {
        select: () => buildChain(table, 'select'),
        insert: (payload: unknown) => buildChain(table, 'insert', payload),
        upsert: (payload: unknown) => buildChain(table, 'upsert', payload),
        update: (payload: unknown) => buildChain(table, 'update', payload),
        delete: () => buildChain(table, 'delete'),
      };
    },
    channel() {
      state.channelHandlers = { postgresTables: [], sent: [] };
      const ch = {
        on(type: string, opts: { table?: string }, cb: (arg?: unknown) => void) {
          if (type === 'broadcast') {
            state.channelHandlers.broadcast = cb as (msg: { payload: AuctionBundle }) => void;
          } else if (type === 'postgres_changes' && opts.table) {
            state.channelHandlers.postgresTables.push(opts.table);
            state.channelHandlers.postgresRefresh = cb as () => void;
          }
          return ch;
        },
        subscribe(cb?: (status: string) => void) {
          state.channelHandlers.subscribeStatus = cb;
          cb?.('SUBSCRIBED');
          return ch;
        },
        send(payload: unknown) {
          state.channelHandlers.sent.push(payload);
          return Promise.resolve('ok');
        },
      };
      return ch;
    },
    removeChannel: vi.fn(),
  };

  return {
    isSupabaseConfigured: true,
    getSupabaseClient: () => mockClient,
  };
});

import { auctionService } from '../auctionService';

function makeBundle(): AuctionBundle {
  const now = new Date().toISOString();
  return {
    auction: {
      id: 'auc-1',
      name: 'Test Cup',
      tagline: '',
      logoUrl: null,
      currencyLabel: 'Pts',
      defaultPurse: 10000,
      minSquadSize: 1,
      maxSquadSize: 5,
      lowestBasePrice: 100,
      incrementRules: [{ upTo: null, increment: 100 }],
      timerSeconds: 30,
      status: 'live',
      walletMode: 'category',
      rolloverCategoryBalance: false,
      categoryConfigs: [
        { name: 'Marquee', budgetPerTeam: 5000, minPlayers: 1, maxPlayers: 2, lowestBasePrice: 500 },
      ],
      adminPin: '1234',
      createdAt: now,
    },
    teams: [
      {
        id: 't1',
        auctionId: 'auc-1',
        name: 'Team 1',
        shortCode: 'T1',
        colorHex: '#ef4444',
        logoUrl: null,
        ownerName: 'O1',
        initialPurse: 5000,
        remainingPurse: 5000,
        categoryWallets: { Marquee: { initial: 5000, remaining: 4000 } },
        shareToken: 'own-1',
      },
      {
        id: 't2',
        auctionId: 'auc-1',
        name: 'Team 2',
        shortCode: 'T2',
        colorHex: '#3b82f6',
        logoUrl: null,
        ownerName: 'O2',
        initialPurse: 5000,
        remainingPurse: 5000,
        categoryWallets: { Marquee: { initial: 5000, remaining: 5000 } },
        shareToken: 'own-2',
      },
    ],
    players: [
      {
        id: 'p1',
        auctionId: 'auc-1',
        name: 'Virat',
        role: 'Batsman',
        categorySet: 'Marquee',
        basePrice: 500,
        photoUrl: null,
        stats: {},
        status: 'active',
        soldPrice: null,
        soldToTeamId: null,
        sortOrder: 1,
      },
    ],
    state: {
      auctionId: 'auc-1',
      currentPlayerId: 'p1',
      currentBid: 600,
      leadingTeamId: 't2',
      hammerStatus: 'bidding',
      activeCategory: 'Marquee',
      timerEndsAt: null,
      updatedAt: now,
    },
    bidsLog: [
      { id: 'bid-2', auctionId: 'auc-1', playerId: 'p1', teamId: 't2', amount: 600, createdAt: now },
      { id: 'bid-1', auctionId: 'auc-1', playerId: 'p1', teamId: 't1', amount: 500, createdAt: now },
    ],
    walletTransactions: [],
  };
}

describe('Supabase Error Checking & Surgical Writes', () => {
  beforeEach(() => {
    state.calls = [];
    state.failOp = null;
    state.bundleToFetch = makeBundle();
  });

  it('throws instead of silently succeeding when placeBid write fails', async () => {
    state.failOp = { table: 'bids_log', op: 'insert', message: 'network timeout' };
    await expect(
      auctionService.placeBid('auc-1', 't1', undefined, state.bundleToFetch!)
    ).rejects.toThrow('Supabase place bid error: network timeout');
  });

  it('throws instead of silently succeeding when markSold write fails', async () => {
    state.failOp = { table: 'players', op: 'update', message: 'db locked' };
    await expect(
      auctionService.markSold('auc-1', state.bundleToFetch!)
    ).rejects.toThrow('Supabase mark sold error: db locked');
  });

  it('deletes the undone bid row from Supabase bids_log on undoLastBid', async () => {
    const res = await auctionService.undoLastBid('auc-1', state.bundleToFetch!);
    expect(res.state.currentBid).toBe(500);
    expect(res.state.leadingTeamId).toBe('t1');

    const deleteCall = state.calls.find((c) => c.table === 'bids_log' && c.op === 'delete');
    expect(deleteCall).toBeDefined();
    expect(deleteCall!.filters).toEqual({ id: 'bid-2', auction_id: 'auc-1' });

    // Surgical update should NOT upsert all 77 players or teams
    expect(state.calls.some((c) => c.table === 'players' && c.op === 'upsert')).toBe(false);
    expect(state.calls.some((c) => c.table === 'teams' && c.op === 'upsert')).toBe(false);
  });

  it('matches existing category wallets case-insensitively in updateCategorySettings', async () => {
    const updated = await auctionService.updateCategorySettings('auc-1', {
      walletMode: 'category',
      rolloverCategoryBalance: false,
      categoryConfigs: [
        { name: 'marquee', budgetPerTeam: 6000, minPlayers: 1, maxPlayers: 2, lowestBasePrice: 500 },
      ],
    });
    // t1 had initial 5000, remaining 4000 -> +1000 budget delta should yield remaining 5000 (not reset to 6000)
    const t1 = updated.teams.find((t) => t.id === 't1')!;
    expect(t1.categoryWallets?.marquee).toEqual({ initial: 6000, remaining: 5000 });
  });

  it('subscribes to auctions/state tables, suppresses echo DB polls after broadcast, and resyncs on reconnect', async () => {
    const received: AuctionBundle[] = [];
    const unsub = auctionService.subscribeToAuction('auc-1', (b) => received.push(b));

    expect(state.channelHandlers.postgresTables).toEqual(
      expect.arrayContaining(['auctions', 'auction_state', 'teams', 'players', 'bids_log'])
    );

    // Local broadcast sends bundle and records local broadcast timestamp, suppressing redundant postgres_changes fetch
    await auctionService.placeBid('auc-1', 't1', undefined, state.bundleToFetch!);
    expect(state.channelHandlers.sent).toHaveLength(1);
    const selectsBefore = state.calls.filter((c) => c.op === 'select').length;
    state.channelHandlers.postgresRefresh?.();
    await new Promise((r) => setTimeout(r, 600));
    const selectsAfter = state.calls.filter((c) => c.op === 'select').length;
    expect(selectsAfter).toBe(selectsBefore);

    // Reconnect (second SUBSCRIBED event) triggers immediate DB resync
    state.channelHandlers.subscribeStatus?.('SUBSCRIBED');
    await new Promise((r) => setTimeout(r, 150));
    expect(received.length).toBeGreaterThanOrEqual(1);
    expect(state.calls.filter((c) => c.op === 'select').length).toBeGreaterThan(selectsAfter);

    unsub();
  });

  it('skips bids_log and wallet_transactions queries when skipBidsLog and skipWalletTransactions are true', async () => {
    const bundle = await auctionService.getAuctionBundle('auc-1', {
      skipBidsLog: true,
      skipWalletTransactions: true,
    });
    expect(bundle).not.toBeNull();
    expect(bundle!.bidsLog).toEqual([]);
    expect(bundle!.walletTransactions).toEqual([]);
    const tablesQueried = state.calls.filter((c) => c.op === 'select').map((c) => c.table);
    expect(tablesQueried).toEqual(expect.arrayContaining(['auctions', 'teams', 'players', 'auction_state']));
    expect(tablesQueried).not.toContain('bids_log');
    expect(tablesQueried).not.toContain('wallet_transactions');
  });
});
