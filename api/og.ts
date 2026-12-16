interface VercelRequestLike {
  query?: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponseLike {
  setHeader(name: string, value: string): void;
  status(code: number): VercelResponseLike;
  send(body: string): void;
}

export type OgRouteKind = 'home' | 'screen' | 'live' | 'watch' | 'stream';

export interface SupabaseAuctionMetaRow {
  id: string;
  name: string;
  tagline: string;
  main_sponsors: string | null;
  logo_url: string | null;
  scheduled_at: string | null;
  status: string;
}

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface ResolvedOgMetadata {
  title: string;
  description: string;
  imageUrl: string;
  imageType?: 'image/jpeg' | 'image/png';
  imageWidth?: number;
  imageHeight?: number;
  canonicalUrl: string;
  redirectPath: string;
}

const DEFAULT_TITLE = 'CricBid Pro — Live Cricket Auction';
const DEFAULT_DESCRIPTION =
  'Watch the live cricket player auction — follow real-time bidding, team purses, and squad updates.';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getParam(
  query: Record<string, string | string[] | undefined> | undefined,
  key: string
): string {
  const raw = query?.[key];
  if (Array.isArray(raw)) return (raw[0] ?? '').trim();
  return typeof raw === 'string' ? raw.trim() : '';
}

function getHeader(
  headers: Record<string, string | string[] | undefined>,
  key: string
): string {
  const raw = headers[key] ?? headers[key.toLowerCase()];
  if (Array.isArray(raw)) return (raw[0] ?? '').trim();
  return typeof raw === 'string' ? raw.trim() : '';
}

function inferImageType(url: string): 'image/jpeg' | 'image/png' | undefined {
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  if (clean.endsWith('.png')) return 'image/png';
  return undefined;
}

export function computeLogoVersionToken(logoUrl: string): string {
  const clean = logoUrl.split('?')[0];
  const filePart = clean.split('/').pop() ?? '';
  const numericPrefix = filePart.match(/^\d{6,}/)?.[0];
  if (numericPrefix) return numericPrefix;
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return String(hash);
}

/**
 * Extracts width and height from PNG IHDR or JPEG SOF0/SOF2 headers cleanly without image libraries.
 */
export function parseImageDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 11) return null;

  // PNG signature: 89 50 4E 47 0D 0A 1A 0A, IHDR width@16, height@20
  if (
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const width = view.getUint32(16, false);
    const height = view.getUint32(20, false);
    if (width > 0 && height > 0) return { width, height };
    return null;
  }

  // JPEG signature: FF D8
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 8 <= bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      while (offset < bytes.length && bytes[offset] === 0xff) {
        offset += 1;
      }
      if (offset >= bytes.length) break;
      const marker = bytes[offset];
      offset += 1;

      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }
      if (marker === 0xd9 || marker === 0xda) break;

      if (offset + 2 > bytes.length) break;
      const segLen = (bytes[offset] << 8) | bytes[offset + 1];
      if (segLen < 2) break;

      const isSof =
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc;
      if (isSof && offset + 7 <= bytes.length) {
        const height = (bytes[offset + 3] << 8) | bytes[offset + 4];
        const width = (bytes[offset + 5] << 8) | bytes[offset + 6];
        if (width > 0 && height > 0) return { width, height };
      }

      offset += segLen;
    }
  }

  return null;
}

/**
 * Resolves a clean extensioned same-origin og:image URL (ending in /logo.jpg or /logo.png)
 * so WhatsApp/Android scrapers treat it as a static image and avoid Supabase bot headers.
 */
export function resolveShareImageUrl(
  rawLogoUrl: string | null | undefined,
  origin: string,
  auctionId?: string
): string {
  const fallback = `${origin}/og-default.jpg`;
  const trimmed = rawLogoUrl?.trim();
  if (!trimmed) return fallback;

  const lower = trimmed.toLowerCase();
  if (lower.startsWith('data:') || lower.includes('.svg')) {
    return fallback;
  }

  if ((lower.startsWith('https://') || lower.startsWith('http://')) && auctionId?.trim()) {
    const version = computeLogoVersionToken(trimmed);
    const ext = inferImageType(trimmed) === 'image/png' ? 'png' : 'jpg';
    return `${origin}/share-logo/${encodeURIComponent(auctionId.trim())}/${version}/logo.${ext}`;
  }

  if (lower.startsWith('https://')) {
    return trimmed;
  }

  if (lower.startsWith('http://')) {
    return `https://${trimmed.slice(7)}`;
  }

  if (trimmed.startsWith('/')) {
    return `${origin}${trimmed}`;
  }

  return fallback;
}

export function formatScheduledLabel(iso: string | null | undefined): string {
  if (!iso) return '';
  const trimmed = iso.trim();
  if (!trimmed) return '';
  // HTML <input type="datetime-local"> values lack timezone offsets; default them to IST (+05:30).
  const normalized =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed) ? `${trimmed}+05:30` : trimmed;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    }).format(date);
  } catch {
    return '';
  }
}

export function normalizeOgRoute(rawRoute: string): OgRouteKind {
  if (
    rawRoute === 'screen' ||
    rawRoute === 'live' ||
    rawRoute === 'watch' ||
    rawRoute === 'stream'
  ) {
    return rawRoute;
  }
  return 'home';
}

export function buildOgMetadata(params: {
  route: OgRouteKind;
  auctionId: string;
  origin: string;
  auction: SupabaseAuctionMetaRow | null;
  dimensions?: ImageDimensions | null;
  requestedQuerySuffix?: string;
}): ResolvedOgMetadata {
  const { route, auctionId, origin, auction, dimensions, requestedQuerySuffix } = params;
  const safeId = auctionId.trim();
  const redirectPath =
    route !== 'home' && safeId ? `/${route}/${encodeURIComponent(safeId)}` : '/';
  const canonicalUrl = `${origin}${redirectPath}${requestedQuerySuffix ?? ''}`;

  if (!auction) {
    const fallbackImg = `${origin}/og-default.jpg`;
    return {
      title: DEFAULT_TITLE,
      description: DEFAULT_DESCRIPTION,
      imageUrl: fallbackImg,
      imageType: 'image/jpeg',
      imageWidth: 600,
      imageHeight: 600,
      canonicalUrl,
      redirectPath,
    };
  }

  const isCompleted = auction.status === 'completed';

  const routeSuffix =
    route === 'screen'
      ? 'Live Big Screen'
      : route === 'live'
        ? 'Live Player Bids'
        : route === 'watch'
          ? 'Team Squads & Tracker'
          : route === 'stream'
            ? 'Live Video Stream'
            : 'Live Cricket Auction';

  const title = isCompleted
    ? `${auction.name} — Link Expired`
    : `${auction.name} — ${routeSuffix}`;

  const descParts: string[] = [];
  if (auction.tagline?.trim()) {
    descParts.push(auction.tagline.trim());
  }
  const when = formatScheduledLabel(auction.scheduled_at);
  if (when) {
    descParts.push(when);
  }
  descParts.push(
    isCompleted
      ? `This auction has ended. Shared links for ${auction.name} have expired.`
      : 'Watch the live cricket auction & player bids!'
  );

  const description = descParts.join(' • ');
  const imageUrl = resolveShareImageUrl(auction.logo_url, origin, auction.id);
  const usingFallback = imageUrl.endsWith('/og-default.jpg');

  return {
    title,
    description,
    imageUrl,
    imageType: usingFallback
      ? 'image/jpeg'
      : (inferImageType(auction.logo_url ?? '') ?? 'image/jpeg'),
    imageWidth: usingFallback ? 600 : dimensions?.width,
    imageHeight: usingFallback ? 600 : dimensions?.height,
    canonicalUrl,
    redirectPath,
  };
}

export function buildOgHtml(meta: ResolvedOgMetadata): string {
  const safeTitle = escapeHtml(meta.title);
  const safeDesc = escapeHtml(meta.description);
  const safeImage = escapeHtml(meta.imageUrl);
  const safeUrl = escapeHtml(meta.canonicalUrl);
  const safeRedirect = escapeHtml(meta.redirectPath);

  const extraImageMeta = [
    meta.imageType ? `    <meta property="og:image:type" content="${meta.imageType}" />` : '',
    meta.imageWidth ? `    <meta property="og:image:width" content="${meta.imageWidth}" />` : '',
    meta.imageHeight ? `    <meta property="og:image:height" content="${meta.imageHeight}" />` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDesc}" />
    <meta property="og:site_name" content="CricBid Pro" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${safeUrl}" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDesc}" />
    <meta property="og:image" content="${safeImage}" />
    <meta property="og:image:secure_url" content="${safeImage}" />
${extraImageMeta ? `${extraImageMeta}\n` : ''}    <meta property="og:image:alt" content="${safeTitle}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDesc}" />
    <meta name="twitter:image" content="${safeImage}" />
  </head>
  <body>
    <main>
      <h1>${safeTitle}</h1>
      <p>${safeDesc}</p>
      <p><a href="${safeRedirect}">Open ${safeTitle}</a></p>
    </main>
  </body>
</html>`;
}

async function fetchAuctionMetadata(auctionId: string): Promise<SupabaseAuctionMetaRow | null> {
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

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const queryUrl = `${supabaseUrl}/rest/v1/auctions?id=eq.${encodeURIComponent(
      auctionId
    )}&select=id,name,tagline,main_sponsors,logo_url,scheduled_at,status&limit=1`;

    const response = await fetch(queryUrl, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
      signal: controller.signal,
    });
    if (!response.ok) return null;

    const rows = (await response.json()) as SupabaseAuctionMetaRow[];
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchRemoteImageDimensions(logoUrl: string | null | undefined): Promise<ImageDimensions | null> {
  const trimmed = logoUrl?.trim();
  if (!trimmed || !trimmed.toLowerCase().startsWith('https://')) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1400);
  try {
    const res = await fetch(trimmed, {
      headers: { Range: 'bytes=0-65535' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    return parseImageDimensions(new Uint8Array(buf));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  const host = getHeader(req.headers, 'x-forwarded-host') || getHeader(req.headers, 'host');
  const rawProto = getHeader(req.headers, 'x-forwarded-proto') || 'https';
  const proto = rawProto.split(',')[0].trim() || 'https';
  const origin = host ? `${proto}://${host}` : 'https://bpl4-cricket-auction.vercel.app';

  const route = normalizeOgRoute(getParam(req.query, 'route'));
  const auctionId = getParam(req.query, 'id');
  const vParam = getParam(req.query, 'v');
  const requestedQuerySuffix = vParam ? `?v=${encodeURIComponent(vParam)}` : '';

  const auction = route !== 'home' && auctionId ? await fetchAuctionMetadata(auctionId) : null;
  const dimensions = auction?.logo_url
    ? await fetchRemoteImageDimensions(auction.logo_url)
    : null;
  const meta = buildOgMetadata({
    route,
    auctionId,
    origin,
    auction,
    dimensions,
    requestedQuerySuffix,
  });

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
  return res.status(200).send(buildOgHtml(meta));
}
