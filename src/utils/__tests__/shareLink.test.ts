import { describe, expect, it } from 'vitest';
import {
  buildSharePayload,
  buildWhatsAppShareHref,
  resolveAbsoluteShareUrl,
} from '../shareLink';

describe('shareLink helpers', () => {
  it('resolves relative screen and player routes cleanly against origin', () => {
    expect(resolveAbsoluteShareUrl('/screen/bpl4-r2ki', 'https://bpl4.vercel.app')).toBe(
      'https://bpl4.vercel.app/screen/bpl4-r2ki'
    );
    expect(resolveAbsoluteShareUrl('live/bpl4-r2ki', 'https://bpl4.vercel.app')).toBe(
      'https://bpl4.vercel.app/live/bpl4-r2ki'
    );
    expect(resolveAbsoluteShareUrl('https://custom.app/screen/a1', 'https://ignored')).toBe(
      'https://custom.app/screen/a1'
    );
  });

  it('builds structured WhatsApp-friendly share payloads and fallback href', () => {
    const payload = buildSharePayload(
      {
        auctionName: 'BPL4',
        tagline: 'BARGAM PREMIER LEAGUE - 4',
        linkLabel: 'Live Big Screen',
        pathOrUrl: '/screen/bpl4-r2ki',
      },
      'https://bpl4-cricket-auction.vercel.app'
    );

    expect(payload.title).toBe('BPL4 — Live Big Screen');
    expect(payload.text).toBe('BPL4 (BARGAM PREMIER LEAGUE - 4) • Live Big Screen');
    expect(payload.url).toBe('https://bpl4-cricket-auction.vercel.app/screen/bpl4-r2ki');

    const waHref = buildWhatsAppShareHref(payload.text, payload.url);
    expect(waHref).toContain('https://wa.me/?text=');
    expect(decodeURIComponent(waHref)).toContain(payload.url);
  });
});
