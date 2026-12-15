import { describe, expect, it } from 'vitest';
import {
  DEFAULT_INCREMENT_RULES,
  calculateMaxAllowedBid,
  canTeamBid,
  formatPlayerRoles,
  formatScheduledAt,
  getNextBidAmount,
  getPlayerRoles,
  playerHasRole,
} from '../auctionMath';
import type { Team } from '../types';

const makeTeam = (purse: number): Team => ({
  id: 't1',
  auctionId: 'a1',
  name: 'Test Team',
  shortCode: 'TST',
  colorHex: '#10b981',
  logoUrl: null,
  ownerName: 'Owner',
  initialPurse: 10000,
  remainingPurse: purse,
  shareToken: 'tok-1',
});

describe('calculateMaxAllowedBid (Reserve Guard)', () => {
  it('reserves lowestBasePrice for remaining min squad slots', () => {
    // minSquad = 5, currentSquad = 1, lowestBase = 200
    // Buying 1 player now leaves 3 slots needed => 3 * 200 = 600 reserved
    expect(calculateMaxAllowedBid(5000, 1, 5, 200)).toBe(4400);
  });

  it('reserves 0 when minSquad is already met or 1 away', () => {
    expect(calculateMaxAllowedBid(5000, 4, 5, 200)).toBe(5000);
    expect(calculateMaxAllowedBid(5000, 5, 5, 200)).toBe(5000);
  });

  it('never returns negative max bid', () => {
    expect(calculateMaxAllowedBid(300, 0, 5, 200)).toBe(0);
  });
});

describe('getNextBidAmount (Dynamic Increments)', () => {
  it('returns basePrice when no bids placed yet', () => {
    expect(getNextBidAmount(500, 500, false, DEFAULT_INCREMENT_RULES)).toBe(500);
  });

  it('applies tiered increments as bid rises', () => {
    expect(getNextBidAmount(500, 500, true, DEFAULT_INCREMENT_RULES)).toBe(550);
    expect(getNextBidAmount(1000, 500, true, DEFAULT_INCREMENT_RULES)).toBe(1100);
    expect(getNextBidAmount(5000, 500, true, DEFAULT_INCREMENT_RULES)).toBe(5250);
    expect(getNextBidAmount(15000, 500, true, DEFAULT_INCREMENT_RULES)).toBe(15500);
  });
});

describe('canTeamBid', () => {
  const rules = { minSquadSize: 4, maxSquadSize: 6, lowestBasePrice: 200 };

  it('blocks team that is already leading', () => {
    const res = canTeamBid(makeTeam(5000), 1000, 't1', 1, rules);
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('Already leading');
  });

  it('blocks team with full squad', () => {
    const res = canTeamBid(makeTeam(5000), 1000, null, 6, rules);
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('Squad full');
  });

  it('blocks bid exceeding Reserve Guard even if purse >= nextBid', () => {
    // Purse = 1000, squad = 0, min = 4 => needs 3 more after this => reserve 600 => maxBid = 400
    const res = canTeamBid(makeTeam(1000), 500, null, 0, rules);
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('Reserve guard limit');
    expect(res.maxAllowedBid).toBe(400);
  });

  it('allows valid bid within reserve guard', () => {
    const res = canTeamBid(makeTeam(1000), 400, null, 0, rules);
    expect(res.allowed).toBe(true);
  });

  it('formats scheduledAt datetime strings and falls back gracefully', () => {
    expect(formatScheduledAt(undefined)).toBe('');
    const formatted = formatScheduledAt('2026-12-20T19:00');
    expect(formatted).toContain('2026');
    expect(formatted).toContain('20');
    expect(formatScheduledAt('Sunday Evening 7 PM')).toBe('Sunday Evening 7 PM');
  });

  it('uses custom per-player jump override only once bidding has started', () => {
    expect(getNextBidAmount(100000, 100000, false, DEFAULT_INCREMENT_RULES, 5000)).toBe(100000);
    expect(getNextBidAmount(12000, 5000, true, DEFAULT_INCREMENT_RULES, 5000)).toBe(17000);
    expect(getNextBidAmount(17000, 5000, true, DEFAULT_INCREMENT_RULES, 2000)).toBe(19000);
    expect(getNextBidAmount(12000, 5000, true, DEFAULT_INCREMENT_RULES, null)).toBe(12250);
  });

  it('deduplicates, matches, and formats multi-role players cleanly', () => {
    const dual = {
      role: 'Batsman' as const,
      stats: { secondaryRoles: ['Wicketkeeper' as const, 'Batsman' as const] },
    };
    expect(getPlayerRoles(dual)).toEqual(['Batsman', 'Wicketkeeper']);
    expect(formatPlayerRoles(dual)).toBe('Batsman + Wicketkeeper');
    expect(playerHasRole(dual, 'Wicketkeeper')).toBe(true);
    expect(playerHasRole(dual, 'Bowler')).toBe(false);
  });
});
