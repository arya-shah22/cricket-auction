import { describe, expect, it } from 'vitest';
import {
  buildOgHtml,
  buildOgMetadata,
  escapeHtml,
  resolveShareImageUrl,
} from '../og';

describe('Dynamic Open Graph generator (api/og)', () => {
  const origin = 'https://bpl4-cricket-auction.vercel.app';

  it('keeps HTTPS Supabase JPEG/PNG tournament logos cleanly for WhatsApp previews', () => {
    const logoUrl = 'https://ogblrtyrfmzimxdoolxn.supabase.co/storage/v1/object/public/auction-media/logos/bpl4.jpeg';
    expect(resolveShareImageUrl(logoUrl, origin)).toBe(logoUrl);
    expect(resolveShareImageUrl('http://cdn.example.com/logo.png', origin)).toBe(
      'https://cdn.example.com/logo.png'
    );
    expect(resolveShareImageUrl('/custom-logo.png', origin)).toBe(`${origin}/custom-logo.png`);
  });

  it('falls back to /og-default.jpg when logo is missing, data URI, or SVG', () => {
    const fallback = `${origin}/og-default.jpg`;
    expect(resolveShareImageUrl(null, origin)).toBe(fallback);
    expect(resolveShareImageUrl('', origin)).toBe(fallback);
    expect(resolveShareImageUrl('data:image/png;base64,AAA', origin)).toBe(fallback);
    expect(resolveShareImageUrl('https://example.com/badge.svg', origin)).toBe(fallback);
  });

  it('builds dynamic tournament Open Graph metadata per route (/screen vs /live)', () => {
    const auction = {
      id: 'bpl4-r2ki',
      name: 'BPL4',
      tagline: 'BARGAM PREMIER LEAGUE - 4',
      main_sponsors: 'Sponsor One | Sponsor Two',
      logo_url: 'https://ogblrtyrfmzimxdoolxn.supabase.co/storage/v1/object/public/auction-media/logos/bpl4.jpeg',
      scheduled_at: '2026-12-16T13:30:00.000Z',
      status: 'draft',
    };

    const screenMeta = buildOgMetadata({
      route: 'screen',
      auctionId: 'bpl4-r2ki',
      origin,
      auction,
    });
    expect(screenMeta.title).toBe('BPL4 — Live Big Screen');
    expect(screenMeta.imageUrl).toBe(auction.logo_url);
    expect(screenMeta.imageType).toBe('image/jpeg');
    expect(screenMeta.canonicalUrl).toBe(`${origin}/screen/bpl4-r2ki`);
    expect(screenMeta.description).toContain('BARGAM PREMIER LEAGUE - 4');
    expect(screenMeta.description).toContain('Sponsors: Sponsor One • Sponsor Two');

    const liveMeta = buildOgMetadata({
      route: 'live',
      auctionId: 'bpl4-r2ki',
      origin,
      auction,
    });
    expect(liveMeta.title).toBe('BPL4 — Live Player Bids');
    expect(liveMeta.canonicalUrl).toBe(`${origin}/live/bpl4-r2ki`);
  });

  it('escapes untrusted characters cleanly in generated HTML meta tags', () => {
    expect(escapeHtml(`A & "B" <C> 'D'`)).toBe('A &amp; &quot;B&quot; &lt;C&gt; &#39;D&#39;');
    const html = buildOgHtml(
      buildOgMetadata({
        route: 'screen',
        auctionId: 'x1',
        origin,
        auction: {
          id: 'x1',
          name: 'Cup "2027" <Pro>',
          tagline: 'Big & Bold',
          main_sponsors: null,
          logo_url: null,
          scheduled_at: null,
          status: 'live',
        },
      })
    );
    expect(html).toContain('Cup &quot;2027&quot; &lt;Pro&gt; — Live Big Screen');
    expect(html).toContain(`content="${origin}/og-default.jpg"`);
    expect(html).toContain('window.location.replace("/screen/x1")');
  });
});
