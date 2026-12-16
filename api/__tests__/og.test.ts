import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildOgHtml,
  buildOgMetadata,
  escapeHtml,
  formatScheduledLabel,
  parseImageDimensions,
  resolveShareImageUrl,
} from '../og';
import { isFetchableShareLogo } from '../og-image';

describe('Dynamic Open Graph generator (api/og & api/og-image)', () => {
  const origin = 'https://bpl4-cricket-auction.vercel.app';

  it('routes external HTTPS tournament logos through extensioned /share-logo/.../logo.jpg URL', () => {
    const logoUrl =
      'https://ogblrtyrfmzimxdoolxn.supabase.co/storage/v1/object/public/auction-media/logos/1797356500371-BPL_LOGO.jpeg';
    expect(resolveShareImageUrl(logoUrl, origin, 'bpl4-r2ki')).toBe(
      `${origin}/share-logo/bpl4-r2ki/1797356500371/logo.jpg`
    );
    expect(
      resolveShareImageUrl('https://cdn.example.com/123456-badge.png', origin, 'bpl4-r2ki')
    ).toBe(`${origin}/share-logo/bpl4-r2ki/123456/logo.png`);
    expect(resolveShareImageUrl('/custom-logo.png', origin, 'bpl4-r2ki')).toBe(
      `${origin}/custom-logo.png`
    );
    expect(isFetchableShareLogo(logoUrl)).toBe(logoUrl);
    expect(isFetchableShareLogo('data:image/png;base64,AAA')).toBeNull();
    expect(isFetchableShareLogo('https://example.com/badge.svg')).toBeNull();
  });

  it('falls back to /og-default.jpg when logo is missing, data URI, or SVG', () => {
    const fallback = `${origin}/og-default.jpg`;
    expect(resolveShareImageUrl(null, origin, 'bpl4-r2ki')).toBe(fallback);
    expect(resolveShareImageUrl('', origin, 'bpl4-r2ki')).toBe(fallback);
    expect(resolveShareImageUrl('data:image/png;base64,AAA', origin, 'bpl4-r2ki')).toBe(fallback);
    expect(resolveShareImageUrl('https://example.com/badge.svg', origin, 'bpl4-r2ki')).toBe(
      fallback
    );
  });

  it('parses dimensions from PNG IHDR and progressive/baseline JPEG SOF headers', () => {
    // Minimal PNG IHDR (800 x 600)
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    const pngView = new DataView(png.buffer);
    pngView.setUint32(16, 800, false);
    pngView.setUint32(20, 600, false);
    expect(parseImageDimensions(png)).toEqual({ width: 800, height: 600 });

    // Minimal Progressive JPEG SOF2 (0xFFC2) (1254 x 1254)
    const jpg = new Uint8Array([
      0xff, 0xd8, // SOI
      0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, // APP0 dummy 4-byte segment
      0xff, 0xc2, 0x00, 0x0b, 0x08, 0x04, 0xe6, 0x04, 0xe6, // SOF2: 1254 (0x04E6) x 1254 (0x04E6)
    ]);
    expect(parseImageDimensions(jpg)).toEqual({ width: 1254, height: 1254 });

    const ogDefaultBytes = fs.readFileSync(path.resolve(process.cwd(), 'public/og-default.jpg'));
    expect(parseImageDimensions(ogDefaultBytes)).toEqual({ width: 600, height: 600 });
  });

  it('parses datetime-local scheduled_at strings in IST instead of shifting from UTC', () => {
    const label = formatScheduledLabel('2026-12-16T19:00');
    expect(label).toContain('16 Dec 2026');
    expect(label.toLowerCase()).toContain('7:00 pm');
  });

  it('builds dynamic tournament Open Graph metadata with width/height and no meta refresh', () => {
    const auction = {
      id: 'bpl4-r2ki',
      name: 'BPL4',
      tagline: 'BARGAM PREMIER LEAGUE - 4',
      main_sponsors: 'Sponsor One | Sponsor Two',
      logo_url:
        'https://ogblrtyrfmzimxdoolxn.supabase.co/storage/v1/object/public/auction-media/logos/1797356500371-BPL_LOGO.jpeg',
      scheduled_at: '2026-12-16T19:00',
      status: 'draft',
    };

    const liveMeta = buildOgMetadata({
      route: 'live',
      auctionId: 'bpl4-r2ki',
      origin,
      auction,
      dimensions: { width: 1254, height: 1254 },
      requestedQuerySuffix: '?v=1797356500371',
    });
    expect(liveMeta.title).toBe('BPL4 — Live Player Bids');
    expect(liveMeta.imageUrl).toBe(`${origin}/share-logo/bpl4-r2ki/1797356500371/logo.jpg`);
    expect(liveMeta.imageType).toBe('image/jpeg');
    expect(liveMeta.imageWidth).toBe(1254);
    expect(liveMeta.imageHeight).toBe(1254);
    expect(liveMeta.canonicalUrl).toBe(`${origin}/live/bpl4-r2ki?v=1797356500371`);

    const html = buildOgHtml(liveMeta);
    expect(html).toContain('<meta property="og:image:width" content="1254" />');
    expect(html).toContain('<meta property="og:image:height" content="1254" />');
    expect(html).not.toContain('http-equiv="refresh"');
    expect(html).not.toContain('window.location.replace');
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
  });

  it('marks Open Graph share title & description as expired when auction status is completed', () => {
    const expiredMeta = buildOgMetadata({
      route: 'watch',
      auctionId: 'bpl4-r2ki',
      origin,
      auction: {
        id: 'bpl4-r2ki',
        name: 'BPL4',
        tagline: 'BARGAM PREMIER LEAGUE - 4',
        main_sponsors: null,
        logo_url: null,
        scheduled_at: null,
        status: 'completed',
      },
    });
    expect(expiredMeta.title).toBe('BPL4 — Link Expired');
    expect(expiredMeta.description).toContain('Shared links for BPL4 have expired.');
  });
});
