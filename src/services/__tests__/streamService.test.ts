import { beforeEach, describe, expect, it } from 'vitest';
import { auctionService } from '../auctionService';
import {
  DEFAULT_STREAM_BREAK_MESSAGE,
  createDefaultStreamState,
  fetchStreamState,
  updateStreamState,
} from '../streamService';

describe('Isolated Stream State Service (streamService)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('defaults to Screen View with mic enabled and Dinner Break fallback text', async () => {
    const def = createDefaultStreamState('bpl4-r2ki');
    expect(def.auctionId).toBe('bpl4-r2ki');
    expect(def.viewMode).toBe('screen');
    expect(def.cameraLive).toBe(false);
    expect(def.micEnabled).toBe(true);
    expect(def.breakMessage).toBe(DEFAULT_STREAM_BREAK_MESSAGE);

    const fetched = await fetchStreamState('bpl4-r2ki');
    expect(fetched.viewMode).toBe('screen');
  });

  it('persists Director mode transitions cleanly without altering auction_state', async () => {
    const created = await auctionService.createAuction({
      name: 'Isolation Cup',
      currencyLabel: 'Pts',
      defaultPurse: 10000,
      minSquadSize: 2,
      maxSquadSize: 5,
      lowestBasePrice: 100,
      adminPin: '2468',
    });
    const auctionId = created.auction.id;

    await auctionService.upsertTeam(auctionId, {
      name: 'Titans',
      shortCode: 'TTN',
      colorHex: '#ef4444',
      logoUrl: null,
      ownerName: 'Owner T',
      initialPurse: 10000,
    });
    await auctionService.importPlayers(auctionId, [
      { name: 'Star Allrounder', role: 'All-Rounder', categorySet: 'A', basePrice: 500, photoUrl: null, stats: {} },
    ]);
    await auctionService.bringPlayerToBlock(auctionId);
    const activeBefore = await auctionService.getAuctionBundle(auctionId);
    expect(activeBefore?.state.hammerStatus).toBe('bidding');
    expect(activeBefore?.state.currentBid).toBe(500);

    // Director switches output to live video, mutes mic, goes to Dinner Break, then ends stream
    const s1 = await updateStreamState(auctionId, { viewMode: 'live', cameraLive: true, micEnabled: true });
    expect(s1.viewMode).toBe('live');
    expect(s1.cameraLive).toBe(true);

    const s2 = await updateStreamState(auctionId, { micEnabled: false }, s1);
    expect(s2.micEnabled).toBe(false);

    const s3 = await updateStreamState(
      auctionId,
      { viewMode: 'break', breakMessage: '' },
      s2
    );
    expect(s3.viewMode).toBe('break');
    expect(s3.breakMessage).toBe(DEFAULT_STREAM_BREAK_MESSAGE);

    const s4 = await updateStreamState(auctionId, { viewMode: 'ended', cameraLive: false }, s3);
    expect(s4.viewMode).toBe('ended');
    expect(s4.cameraLive).toBe(false);

    const persisted = await fetchStreamState(auctionId);
    expect(persisted.viewMode).toBe('ended');

    // Laptop 1 auction_state remains completely untouched
    const activeAfter = await auctionService.getAuctionBundle(auctionId);
    expect(activeAfter?.state.hammerStatus).toBe('bidding');
    expect(activeAfter?.state.currentBid).toBe(500);
    expect(activeAfter?.state.currentPlayerId).toBe(activeBefore?.state.currentPlayerId);
  });
});
