import { describe, expect, it } from 'vitest';
import {
  buildOgHtml,
  buildOgMetadata,
  escapeHtml,
  formatScheduledLabel,
  resolveShareImageUrl,
} from '../og';
import { isFetchableShareLogo } from '../og-image';

describe('Dynamic Open Graph generator (api/og & api/og-image)', () => {
  const origin = 'https://bpl4-cricket-auction.vercel.app';

  it('routes external HTTPS tournament logos through same-origin /api/og-image with version tag', () => {
    const logoUrl =
      'https://ogblrtyrfmzimxdoolxn.supabase.co/storage/v1/object/public/auction-media/logos/1797356500371-BPL_LOGO.jpeg';
    expect(resolveShareImageUrl(logoUrl, origin, 'bpl4-r2ki')).toBe(
      `${origin}/api/og-image?id=bpl4-r2ki&v=1797356500371`
    );
    expect(resolveShareImageUrl('/custom-logo.png', origin, 'bpl4-r2ki')).toBe(
      `${origin}/custom-logo.png`
    );
    expect(isFetchableShareLogo(logoUrl)).toBe(logoUrl);
    expect(isFetchableShareLogo('http://cdn.example.com/logo.png')).toBe(
      'https://cdn.example.com/logo.png'
    );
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

  it('parses datetime-local scheduled_at strings in IST instead of shifting from UTC', () => {
    const label = formatScheduledLabel('2026-12-16T19:00');
    expect(label).toContain('16 Dec 2026');
    expect(label.toLowerCase()).toContain('7:00 pm');
  });

  it('builds dynamic tournament Open Graph metadata per route (/screen vs /live) without meta refresh', () => {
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

    const screenMeta = buildOgMetadata({
      route: 'screen',
      auctionId: 'bpl4-r2ki',
      origin,
      auction,
    });
    expect(screenMeta.title).toBe('BPL4 — Live Big Screen');
    expect(screenMeta.imageUrl).toBe(`${origin}/api/og-image?id=bpl4-r2ki&v=1797356500371`);
    expect(screenMeta.imageType).toBe('image/jpeg');
    expect(screenMeta.canonicalUrl).toBe(`${origin}/screen/bpl4-r2ki`);
    expect(screenMeta.description).toContain('BARGAM PREMIER LEAGUE - 4');
    expect(screenMeta.description).toContain('16 Dec 2026');
    expect(screenMeta.description).toContain('Watch the live cricket auction');

    const liveMeta = buildOgMetadata({
      route: 'live',
      auctionId: 'bpl4-r2ki',
      origin,
      auction,
    });
    expect(liveMeta.title).toBe('BPL4 — Live Player Bids');
    expect(liveMeta.canonicalUrl).toBe(`${origin}/live/bpl4-r2ki`);

    const html = buildOgHtml(liveMeta);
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
});
