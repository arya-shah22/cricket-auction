import type { IncomingMessage, ServerResponse } from 'node:http';

interface ImageProxyRequest extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
}

const MAX_OG_IMAGE_BYTES = 550 * 1024;

function getParam(
  query: Record<string, string | string[] | undefined> | undefined,
  url: string | undefined,
  key: string
): string {
  const fromQuery = query?.[key];
  if (Array.isArray(fromQuery)) return (fromQuery[0] ?? '').trim();
  if (typeof fromQuery === 'string') return fromQuery.trim();
  if (url) {
    try {
      const parsed = new URL(url, 'https://localhost');
      return (parsed.searchParams.get(key) ?? '').trim();
    } catch {
      return '';
    }
  }
  return '';
}

function getHeader(
  headers: Record<string, string | string[] | undefined>,
  key: string
): string {
  const raw = headers[key] ?? headers[key.toLowerCase()];
  if (Array.isArray(raw)) return (raw[0] ?? '').trim();
  return typeof raw === 'string' ? raw.trim() : '';
}

export function isFetchableShareLogo(rawLogoUrl: string | null | undefined): string | null {
  const trimmed = rawLogoUrl?.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('data:') || lower.includes('.svg')) return null;
  if (lower.startsWith('https://')) return trimmed;
  if (lower.startsWith('http://')) return `https://${trimmed.slice(7)}`;
  return null;
}

async function fetchWithTimeout(url: string, headers: Record<string, string> = {}, ms = 2500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { headers, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAuctionLogoUrl(auctionId: string): Promise<string | null> {
  if (!auctionId) return null;

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const supabaseKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (!supabaseUrl || !supabaseKey) return null;

  try {
    const queryUrl = `${supabaseUrl}/rest/v1/auctions?id=eq.${encodeURIComponent(
      auctionId
    )}&select=logo_url&limit=1`;
    const res = await fetchWithTimeout(queryUrl, {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ logo_url?: string | null }>;
    if (!Array.isArray(rows) || rows.length === 0) return null;
    return isFetchableShareLogo(rows[0].logo_url);
  } catch {
    return null;
  }
}

async function downloadPublicImage(
  url: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  try {
    const res = await fetchWithTimeout(url, { Accept: 'image/jpeg,image/png,image/*,*/*' }, 3500);
    if (!res.ok) return null;

    const rawType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!rawType.startsWith('image/') || rawType.includes('svg')) return null;

    const arrayBuf = await res.arrayBuffer();
    if (!arrayBuf.byteLength || arrayBuf.byteLength > MAX_OG_IMAGE_BYTES) return null;

    return {
      buffer: Buffer.from(arrayBuf),
      contentType: rawType,
    };
  } catch {
    return null;
  }
}

/**
 * Same-origin Open Graph image proxy for WhatsApp/Meta crawlers.
 * Strips Supabase's `x-robots-tag: none`, `cache-control: private`, and Cloudflare bot cookies.
 */
export default async function handler(req: ImageProxyRequest, res: ServerResponse) {
  const host = getHeader(req.headers, 'x-forwarded-host') || getHeader(req.headers, 'host');
  const rawProto = getHeader(req.headers, 'x-forwarded-proto') || 'https';
  const proto = rawProto.split(',')[0].trim() || 'https';
  const origin = host ? `${proto}://${host}` : 'https://bpl4-cricket-auction.vercel.app';

  const auctionId = getParam(req.query, req.url, 'id');
  const logoUrl = auctionId ? await fetchAuctionLogoUrl(auctionId) : null;

  const asset =
    (logoUrl ? await downloadPublicImage(logoUrl) : null) ??
    (await downloadPublicImage(`${origin}/og-default.jpg`));

  if (!asset) {
    res.statusCode = 302;
    res.setHeader('Location', `${origin}/og-default.jpg`);
    res.end();
    return;
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', asset.contentType);
  res.setHeader('Content-Length', String(asset.buffer.length));
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300, stale-while-revalidate=600');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(asset.buffer);
}
