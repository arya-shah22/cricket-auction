import { describe, expect, it } from 'vitest';
import type { AuctionBundle } from '../../engine/types';
import { getUpcomingPreloadUrls } from '../usePlayerPhotoPreload';

function makeBundle(overrides?: Partial<AuctionBundle['state']>): AuctionBundle {
  const now = new Date().toISOString();
  return {
    auction: {
      id: 'a1',
      name: 'BPL4',
      tagline: '',
      logoUrl: null,
      currencyLabel: 'Pts',
      defaultPurse: 10000,
      minSquadSize: 1,
      maxSquadSize: 11,
      lowestBasePrice: 0,
      incrementRules: [],
      timerSeconds: 30,
      status: 'live',
      walletMode: 'shared',
      rolloverCategoryBalance: false,
      categoryConfigs: [],
      adminPin: '1234',
      createdAt: now,
    },
    teams: [],
    players: [
      {
        id: 'p1',
        auctionId: 'a1',
        name: 'Player 1',
        role: 'Batsman',
        categorySet: 'A',
        basePrice: 100,
        photoUrl: 'https://img/p1.jpg',
        stats: {},
        status: 'active',
        soldPrice: null,
        soldToTeamId: null,
        sortOrder: 1,
      },
      {
        id: 'p2',
        auctionId: 'a1',
        name: 'Player 2',
        role: 'Bowler',
        categorySet: 'A',
        basePrice: 100,
        photoUrl: 'https://img/p2.jpg',
        stats: {},
        status: 'pending',
        soldPrice: null,
        soldToTeamId: null,
        sortOrder: 2,
      },
      {
        id: 'p3-no-photo',
        auctionId: 'a1',
        name: 'Player 3',
        role: 'Bowler',
        categorySet: 'A',
        basePrice: 100,
        photoUrl: null,
        stats: {},
        status: 'pending',
        soldPrice: null,
        soldToTeamId: null,
        sortOrder: 3,
      },
      {
        id: 'p4',
        auctionId: 'a1',
        name: 'Player 4',
        role: 'All-Rounder',
        categorySet: 'A',
        basePrice: 100,
        photoUrl: 'https://img/p4.jpg',
        stats: {},
        status: 'pending',
        soldPrice: null,
        soldToTeamId: null,
        sortOrder: 4,
      },
      {
        id: 'p5',
        auctionId: 'a1',
        name: 'Player 5',
        role: 'Batsman',
        categorySet: 'A',
        basePrice: 100,
        photoUrl: 'https://img/p5.jpg',
        stats: {},
        status: 'pending',
        soldPrice: null,
        soldToTeamId: null,
        sortOrder: 5,
      },
      {
        id: 'b1',
        auctionId: 'a1',
        name: 'B1',
        role: 'Wicketkeeper',
        categorySet: 'B',
        basePrice: 50,
        photoUrl: 'https://img/b1.jpg',
        stats: {},
        status: 'pending',
        soldPrice: null,
        soldToTeamId: null,
        sortOrder: 6,
      },
    ],
    state: {
      auctionId: 'a1',
      currentPlayerId: 'p1',
      currentBid: 100,
      leadingTeamId: null,
      hammerStatus: 'bidding',
      activeCategory: 'A',
      timerEndsAt: null,
      updatedAt: now,
      ...overrides,
    },
    bidsLog: [],
    walletTransactions: [],
  };
}

describe('getUpcomingPreloadUrls', () => {
  it('returns first 2 pending player photos before auction starts (idle/upcoming)', () => {
    const bundle = makeBundle({ currentPlayerId: null, hammerStatus: 'idle' });
    expect(getUpcomingPreloadUrls(bundle, 2)).toEqual([
      'https://img/p2.jpg',
      'https://img/p4.jpg',
    ]);
  });

  it('returns next 2 upcoming pending players in active category while skipping null photos', () => {
    const bundle = makeBundle({ currentPlayerId: 'p1', activeCategory: 'A' });
    expect(getUpcomingPreloadUrls(bundle, 2)).toEqual([
      'https://img/p2.jpg',
      'https://img/p4.jpg',
    ]);
  });

  it('peeks into the next category when fewer than 2 players remain in active category', () => {
    const bundle = makeBundle({ currentPlayerId: 'p4', activeCategory: 'A' });
    bundle.players = bundle.players.filter((p) => ['p4', 'p5', 'b1'].includes(p.id));
    expect(getUpcomingPreloadUrls(bundle, 2)).toEqual([
      'https://img/p5.jpg',
      'https://img/b1.jpg',
    ]);
  });
});
