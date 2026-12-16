import { describe, expect, it } from 'vitest';
import {
  buildSharePayload,
  buildWhatsAppShareHref,
  computeShareVersionToken,
  resolveAbsoluteShareUrl,
} from '../shareLink';

describe('shareLink helpers', () => {
  it('resolves relative screen and player routes with optional cache-busting logo version token', () => {
    expect(resolveAbsoluteShareUrl('/screen/bpl4-r2ki', 'https://bpl4.vercel.app')).toBe(
      'https://bpl4.vercel.app/screen/bpl4-r2ki'
    );
    expect(
      resolveAbsoluteShareUrl('/live/bpl4-r2ki', 'https://bpl4.vercel.app', '1797356500371')
    ).toBe('https://bpl4.vercel.app/live/bpl4-r2ki?v=1797356500371');
    expect(
      computeShareVersionToken(
        'https://ogblrtyrfmzimxdoolxn.supabase.co/storage/v1/object/public/auction-media/logos/1797356500371-BPL_LOGO.jpeg'
      )
    ).toBe('1797356500371');
  });

  it('builds status-aware WhatsApp invitation messages with cache-fresh watch URL', () => {
    const origin = 'https://bpl4-cricket-auction.vercel.app';

    const upcoming = buildSharePayload(
      {
        auctionName: 'BPL4',
        tagline: 'BARGAM PREMIER LEAGUE - 4',
        logoUrl:
          'https://ogblrtyrfmzimxdoolxn.supabase.co/storage/v1/object/public/auction-media/logos/1797356500371-BPL_LOGO.jpeg',
        scheduledAt: '2026-12-16T19:00',
        auctionStatus: 'draft',
        linkLabel: 'Live Big Screen',
        pathOrUrl: '/screen/bpl4-r2ki',
      },
      origin
    );
    expect(upcoming.title).toBe('BPL4 — Live Big Screen');
    expect(upcoming.text).toContain('🏏 BPL4 — BARGAM PREMIER LEAGUE - 4');
    expect(upcoming.text).toContain('📅');
    expect(upcoming.text).toContain('Upcoming Cricket Player Auction');
    expect(upcoming.text).toContain('👇 Watch Live Big Screen:');
    expect(upcoming.url).toBe(`${origin}/screen/bpl4-r2ki?v=1797356500371`);

    const live = buildSharePayload(
      {
        auctionName: 'BPL4',
        auctionStatus: 'live',
        hammerStatus: 'bidding',
        linkLabel: 'Live Player Bids',
        pathOrUrl: '/live/bpl4-r2ki',
      },
      origin
    );
    expect(live.text).toContain('LIVE now');
    expect(live.url).toBe(`${origin}/live/bpl4-r2ki?v=bpl2`);

    const breakPayload = buildSharePayload(
      {
        auctionName: 'BPL4',
        auctionStatus: 'live',
        hammerStatus: 'break',
        breakMessage: 'Dinner Break',
        linkLabel: 'Live Big Screen',
        pathOrUrl: '/screen/bpl4-r2ki',
      },
      origin
    );
    expect(breakPayload.text).toContain('Dinner Break');
    expect(breakPayload.text).toContain('resumes shortly');

    const waHref = buildWhatsAppShareHref(live.text, live.url);
    expect(waHref).toContain('https://wa.me/?text=');
    expect(decodeURIComponent(waHref)).toContain(live.text);
    expect(decodeURIComponent(waHref)).toContain(live.url);
  });
});
