import { beforeEach, describe, expect, it } from 'vitest';
import { canTeamBid } from '../../engine/auctionMath';
import { auctionService } from '../auctionService';

describe('Category-Wise Wallets & Sequential Category Flow', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('enforces sequential category flow in Shared Wallet mode', async () => {
    const created = await auctionService.createAuction({
      name: 'Shared Seq Cup',
      currencyLabel: 'Pts',
      defaultPurse: 5000,
      minSquadSize: 2,
      maxSquadSize: 4,
      lowestBasePrice: 200,
      walletMode: 'shared',
      categoryConfigs: [
        { name: 'Marquee', budgetPerTeam: 5000, minPlayers: 1, maxPlayers: 2, lowestBasePrice: 500 },
        { name: 'Gold', budgetPerTeam: 5000, minPlayers: 1, maxPlayers: 2, lowestBasePrice: 200 },
      ],
      adminPin: '1234',
    });
    const id = created.auction.id;

    await auctionService.upsertTeam(id, {
      name: 'Team A',
      shortCode: 'TMA',
      colorHex: '#3b82f6',
      logoUrl: null,
      ownerName: 'A',
      initialPurse: 5000,
    });
    const withTeams = await auctionService.upsertTeam(id, {
      name: 'Team B',
      shortCode: 'TMB',
      colorHex: '#ef4444',
      logoUrl: null,
      ownerName: 'B',
      initialPurse: 5000,
    });
    const [teamA] = withTeams.teams;

    await auctionService.importPlayers(id, [
      { name: 'Marquee One', role: 'Batsman', categorySet: 'Marquee', basePrice: 500, photoUrl: null, stats: {} },
      { name: 'Gold One', role: 'Bowler', categorySet: 'Gold', basePrice: 300, photoUrl: null, stats: {} },
    ]);

    // Active category starts at Marquee -> brings Marquee One
    const b1 = await auctionService.bringPlayerToBlock(id);
    expect(b1.players.find((p) => p.id === b1.state.currentPlayerId)?.name).toBe('Marquee One');
    await auctionService.placeBid(id, teamA.id);
    await auctionService.markSold(id);

    // No more Marquee players left -> should block bringing Gold One until advancing
    await expect(auctionService.bringPlayerToBlock(id)).rejects.toThrow(
      'No pending players left in category "Marquee"'
    );

    // Advance to Gold -> now brings Gold One
    await auctionService.advanceToNextCategory(id, 'Gold');
    const b2 = await auctionService.bringPlayerToBlock(id);
    expect(b2.players.find((p) => p.id === b2.state.currentPlayerId)?.name).toBe('Gold One');
  });

  it('enforces Category-Wise Wallets, Category Reserve Guard, Category Max Cap, Undo Sale, and Rollover', async () => {
    const created = await auctionService.createAuction({
      name: 'Category Wallet Cup',
      currencyLabel: 'Pts',
      defaultPurse: 3500,
      minSquadSize: 2,
      maxSquadSize: 6,
      lowestBasePrice: 200,
      walletMode: 'category',
      rolloverCategoryBalance: true,
      categoryConfigs: [
        { name: 'Marquee', budgetPerTeam: 2000, minPlayers: 2, maxPlayers: 2, lowestBasePrice: 200 },
        { name: 'Gold', budgetPerTeam: 1500, minPlayers: 1, maxPlayers: 3, lowestBasePrice: 200 },
      ],
      adminPin: '1234',
    });
    const id = created.auction.id;

    await auctionService.upsertTeam(id, {
      name: 'Alpha',
      shortCode: 'ALP',
      colorHex: '#3b82f6',
      logoUrl: null,
      ownerName: 'O1',
      initialPurse: 3500,
    });
    const withTeams = await auctionService.upsertTeam(id, {
      name: 'Beta',
      shortCode: 'BET',
      colorHex: '#ef4444',
      logoUrl: null,
      ownerName: 'O2',
      initialPurse: 3500,
    });
    const [alpha, beta] = withTeams.teams;
    expect(alpha.categoryWallets?.Marquee.remaining).toBe(2000);
    expect(alpha.categoryWallets?.Gold.remaining).toBe(1500);

    await auctionService.importPlayers(id, [
      { name: 'M1', role: 'Batsman', categorySet: 'Marquee', basePrice: 500, photoUrl: null, stats: {} },
      { name: 'M2', role: 'Bowler', categorySet: 'Marquee', basePrice: 500, photoUrl: null, stats: {} },
      { name: 'M3', role: 'All-Rounder', categorySet: 'Marquee', basePrice: 500, photoUrl: null, stats: {} },
      { name: 'G1', role: 'Wicketkeeper', categorySet: 'Gold', basePrice: 300, photoUrl: null, stats: {} },
    ]);

    // 1. Category Reserve Guard: Marquee wallet = 2000, minPlayers = 2, lowestBase = 200 => maxBid = 1800
    await auctionService.bringPlayerToBlock(id);
    await expect(auctionService.placeBid(id, alpha.id, 1900)).rejects.toThrow(
      'Cat. reserve limit'
    );

    // 2. Valid bid & SOLD deducts Marquee wallet only, leaving Gold at 1500
    await auctionService.placeBid(id, alpha.id, 1000);
    const afterSold1 = await auctionService.markSold(id);
    const alpha1 = afterSold1.teams.find((t) => t.id === alpha.id)!;
    expect(alpha1.categoryWallets?.Marquee.remaining).toBe(1000);
    expect(alpha1.categoryWallets?.Gold.remaining).toBe(1500);

    // 3. Undo Last Sale refunds Marquee wallet back to 2000
    const afterUndo = await auctionService.undoLastSale(id);
    expect(afterUndo.teams.find((t) => t.id === alpha.id)!.categoryWallets?.Marquee.remaining).toBe(
      2000
    );

    // Re-sell M1 to Alpha for 1000
    await auctionService.markSold(id);

    // 4. Sell M2 to Alpha for 500 -> Alpha now has 2/2 Marquee players (category full) & 500 left
    await auctionService.bringPlayerToBlock(id);
    await auctionService.placeBid(id, alpha.id, 500);
    const afterSold2 = await auctionService.markSold(id);
    const alpha2 = afterSold2.teams.find((t) => t.id === alpha.id)!;
    expect(alpha2.categoryWallets?.Marquee.remaining).toBe(500);

    // M3 comes up -> Alpha has 2/2 Marquee players -> blocked by 'Category full'
    await auctionService.bringPlayerToBlock(id);
    const elig = canTeamBid(alpha2, 500, null, 2, afterSold2.auction, 'Marquee', 2);
    expect(elig.allowed).toBe(false);
    expect(elig.reason).toBe('Category full');

    // Beta buys M3 for 500
    await auctionService.placeBid(id, beta.id, 500);
    await auctionService.markSold(id);

    // 5. Advance to Gold with rolloverCategoryBalance: true
    // Alpha's unspent 500 from Marquee rolls over into Gold (1500 + 500 = 2000)
    const afterAdvance = await auctionService.advanceToNextCategory(id, 'Gold');
    const alphaGold = afterAdvance.teams.find((t) => t.id === alpha.id)!;
    expect(alphaGold.categoryWallets?.Marquee.remaining).toBe(0);
    expect(alphaGold.categoryWallets?.Gold.remaining).toBe(2000);

    // 5b. Dinner Break & Resume preserve activeCategory
    const onBreak = await auctionService.startBreak(id, 'Dinner Break');
    expect(onBreak.state.activeCategory).toBe('Gold');
    const afterResume = await auctionService.endBreak(id);
    expect(afterResume.state.activeCategory).toBe('Gold');

    // 6. Category-specific manual wallet adjustment (+500 to Gold)
    const afterManual = await auctionService.adjustTeamWallet(
      id,
      alpha.id,
      500,
      'Sponsor boost',
      'Gold'
    );
    expect(afterManual.teams.find((t) => t.id === alpha.id)!.categoryWallets?.Gold.remaining).toBe(
      2500
    );

    // 7. Accelerated Round uses overall remaining wallet after categories finish
    await auctionService.bringPlayerToBlock(id); // G1
    await auctionService.markUnsold(id);
    const afterAccel = await auctionService.queueAcceleratedRound(id, [
      afterManual.players.find((p) => p.name === 'G1')!.id,
    ]);
    expect(afterAccel.state.activeCategory).toBeNull();
    await auctionService.bringPlayerToBlock(id);
    // Alpha has total remainingPurse = 2000 + 500 (Gold boost) = 4500? Wait: 3500 - 1000 - 500 + 500 = 2500
    await auctionService.placeBid(id, alpha.id, 1000);
    const afterAccelSold = await auctionService.markSold(id);
    expect(afterAccelSold.teams.find((t) => t.id === alpha.id)!.remainingPurse).toBe(1500);

    // 8. Undo sale in Accelerated Round restores both overall purse and categoryWallets sum
    const afterAccelUndo = await auctionService.undoLastSale(id);
    const alphaRestored = afterAccelUndo.teams.find((t) => t.id === alpha.id)!;
    expect(alphaRestored.remainingPurse).toBe(2500);
    const sumCatRestored = Object.values(alphaRestored.categoryWallets ?? {}).reduce(
      (s, w) => s + w.remaining,
      0
    );
    expect(sumCatRestored).toBe(2500);

    // 9. Updating category budget in settings applies delta cleanly to existing teams & syncs pending player base price
    await auctionService.importPlayers(id, [
      { name: 'G2', role: 'Bowler', categorySet: 'Gold', basePrice: 200, photoUrl: null, stats: {} },
    ]);
    const afterBudgetUpdate = await auctionService.updateCategorySettings(id, {
      walletMode: 'category',
      rolloverCategoryBalance: true,
      categoryConfigs: [
        { name: 'Marquee', budgetPerTeam: 2000, minPlayers: 2, maxPlayers: 2, lowestBasePrice: 500 },
        { name: 'Gold', budgetPerTeam: 2000, minPlayers: 1, maxPlayers: 3, lowestBasePrice: 400 },
      ],
    });
    const alphaUpdated = afterBudgetUpdate.teams.find((t) => t.id === alpha.id)!;
    expect(alphaUpdated.categoryWallets?.Gold.initial).toBe(2000);
    // Gold remaining was 2500 (including +500 rollover +500 boost) + 500 delta = 3000
    expect(alphaUpdated.categoryWallets?.Gold.remaining).toBe(3000);
    expect(afterBudgetUpdate.players.find((p) => p.name === 'G2')!.basePrice).toBe(400);
  });
});
