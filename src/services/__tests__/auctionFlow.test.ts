import { beforeEach, describe, expect, it } from 'vitest';
import { auctionService } from '../../services/auctionService';

describe('Full Auction Lifecycle Integration', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('runs complete auction lifecycle: create, teams, players, bid, undo, sold, undo sale, wallet adjust, accelerated round', async () => {
    // 1. Create auction
    const created = await auctionService.createAuction({
      name: 'Test Cup 2026',
      currencyLabel: 'Pts',
      defaultPurse: 5000,
      minSquadSize: 2,
      maxSquadSize: 4,
      lowestBasePrice: 200,
      adminPin: '9999',
    });
    const id = created.auction.id;

    // 2. Add 2 teams
    await auctionService.upsertTeam(id, {
      name: 'Alpha XI',
      shortCode: 'ALX',
      colorHex: '#3b82f6',
      logoUrl: null,
      ownerName: 'Owner A',
      initialPurse: 5000,
    });
    const afterTeams = await auctionService.upsertTeam(id, {
      name: 'Beta XI',
      shortCode: 'BTX',
      colorHex: '#ef4444',
      logoUrl: null,
      ownerName: 'Owner B',
      initialPurse: 5000,
    });
    const [teamA, teamB] = afterTeams.teams;

    // 3. Import 2 players
    const afterImport = await auctionService.importPlayers(id, [
      { name: 'Player One', role: 'Batsman', categorySet: 'Gold', basePrice: 500, photoUrl: null, stats: {} },
      { name: 'Player Two', role: 'Bowler', categorySet: 'Gold', basePrice: 400, photoUrl: null, stats: {} },
    ]);
    expect(afterImport.players).toHaveLength(2);

    // 4. Bring Player One to block & place bids
    await auctionService.bringPlayerToBlock(id);
    await auctionService.placeBid(id, teamA.id); // 500
    const afterBid2 = await auctionService.placeBid(id, teamB.id); // 550
    expect(afterBid2.state.currentBid).toBe(550);
    expect(afterBid2.state.leadingTeamId).toBe(teamB.id);

    // 5. Undo last bid -> back to teamA at 500
    const afterUndoBid = await auctionService.undoLastBid(id);
    expect(afterUndoBid.state.currentBid).toBe(500);
    expect(afterUndoBid.state.leadingTeamId).toBe(teamA.id);

    // 6. Mark SOLD -> teamA purse deducted by 500
    const afterSold = await auctionService.markSold(id);
    const updatedTeamA = afterSold.teams.find((t) => t.id === teamA.id)!;
    expect(updatedTeamA.remainingPurse).toBe(4500);
    expect(afterSold.state.hammerStatus).toBe('sold');

    // 7. Undo Last Sale -> teamA purse refunded to 5000
    const afterUndoSale = await auctionService.undoLastSale(id);
    expect(afterUndoSale.teams.find((t) => t.id === teamA.id)!.remainingPurse).toBe(5000);
    expect(afterUndoSale.state.hammerStatus).toBe('bidding');

    // 8. Re-sell to teamA, then manual wallet +1000
    await auctionService.markSold(id);
    const afterWallet = await auctionService.adjustTeamWallet(id, teamA.id, 1000, 'Sponsor bonus');
    expect(afterWallet.teams.find((t) => t.id === teamA.id)!.remainingPurse).toBe(5500);

    // 9. Bring Player Two, mark UNSOLD, then queue Accelerated Round with 50% discount
    const p2 = afterWallet.players.find((p) => p.name === 'Player Two')!;
    await auctionService.bringPlayerToBlock(id, p2.id);
    const afterUnsold = await auctionService.markUnsold(id);
    expect(afterUnsold.players.find((p) => p.id === p2.id)!.status).toBe('unsold');

    const afterAccel = await auctionService.queueAcceleratedRound(id, [p2.id], 50);
    const p2Accel = afterAccel.players.find((p) => p.id === p2.id)!;
    expect(p2Accel.status).toBe('pending');
    expect(p2Accel.basePrice).toBe(200);

    // 10. Custom bid validation & Reserve Guard enforcement
    await auctionService.bringPlayerToBlock(id, p2Accel.id);
    // Team B has 5000 purse, squad 0, minSquad 2 => reserves 200 => maxAllowedBid = 4800
    await expect(auctionService.placeBid(id, teamB.id, 4900)).rejects.toThrow(
      'Reserve guard limit'
    );
    const afterCustom = await auctionService.placeBid(id, teamB.id, 1500);
    expect(afterCustom.state.currentBid).toBe(1500);
    await expect(auctionService.placeBid(id, teamA.id, 1400)).rejects.toThrow(
      'Custom bid must be higher than 1500'
    );

    // 11. Dinner Break start & end
    const onBreak = await auctionService.startBreak(id, 'Dinner Break');
    expect(onBreak.auction.status).toBe('paused');
    expect(onBreak.state.hammerStatus).toBe('break');
    expect(onBreak.state.breakMessage).toBe('Dinner Break');

    const resumed = await auctionService.endBreak(id);
    expect(resumed.auction.status).toBe('live');
    expect(resumed.state.hammerStatus).toBe('idle');
    expect(resumed.state.breakMessage).toBeNull();

    // 12. End Auction & Reopen
    const ended = await auctionService.endAuction(id);
    expect(ended.auction.status).toBe('completed');
    expect(ended.state.currentPlayerId).toBeNull();

    const reopened = await auctionService.reopenAuction(id);
    expect(reopened.auction.status).toBe('live');

    // 13. Upcoming Promo Mode resets active player & returns status to draft
    await auctionService.importPlayers(id, [
      { name: 'Player Three', role: 'Wicketkeeper', categorySet: 'Gold', basePrice: 300, photoUrl: null, stats: {} },
    ]);
    await auctionService.bringPlayerToBlock(id);
    const inPromo = await auctionService.setUpcomingPromoMode(id);
    expect(inPromo.auction.status).toBe('draft');
    expect(inPromo.state.currentPlayerId).toBeNull();
    expect(inPromo.state.hammerStatus).toBe('idle');
    expect(inPromo.players.some((p) => p.status === 'active')).toBe(false);
    expect(inPromo.players.find((p) => p.name === 'Player Three')!.status).toBe('pending');

    // 14. Delete player & delete team
    const p3Id = inPromo.players.find((p) => p.name === 'Player Three')!.id;
    const afterDelPlayer = await auctionService.deletePlayer(id, p3Id);
    expect(afterDelPlayer.players.some((p) => p.id === p3Id)).toBe(false);

    const afterDelTeam = await auctionService.deleteTeam(id, teamB.id);
    expect(afterDelTeam.teams.some((t) => t.id === teamB.id)).toBe(false);
  });
});
