interface VercelRequestLike {
  query?: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponseLike {
  setHeader(name: string, value: string): void;
  status(code: number): VercelResponseLike;
  send(body: string): void;
}

export type OgRouteKind = 'home' | 'screen' | 'live' | 'watch';

export interface SupabaseAuctionMetaRow {
  id: string;
  name: string;
  tagline: string;
  main_sponsors: string | null;
  logo_url: string | null;
  scheduled_at: string | null;
  status: string;
}

export interface ResolvedOgMetadata {
  title: string;
  description: string;
  imageUrl: string;
  imageType?: 'image/jpeg' | 'image/png';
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

function computeLogoVersionToken(logoUrl: string): string {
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
 * Resolves a WhatsApp-friendly same-origin og:image URL so Meta/WhatsApp scrapers
 * avoid Supabase's `x-robots-tag: none`, `cache-control: private`, and bot cookies.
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
    return `${origin}/api/og-image?id=${encodeURIComponent(auctionId.trim())}&v=${version}`;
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
  if (rawRoute === 'screen' || rawRoute === 'live' || rawRoute === 'watch') {
    return rawRoute;
  }
  return 'home';
}

export function buildOgMetadata(params: {
  route: OgRouteKind;
  auctionId: string;
  origin: string;
  auction: SupabaseAuctionMetaRow | null;
}): ResolvedOgMetadata {
  const { route, auctionId, origin, auction } = params;
  const safeId = auctionId.trim();
  const redirectPath =
    route !== 'home' && safeId ? `/${route}/${encodeURIComponent(safeId)}` : '/';
  const canonicalUrl = `${origin}${redirectPath}`;

  if (!auction) {
    const fallbackImg = `${origin}/og-default.jpg`;
    return {
      title: DEFAULT_TITLE,
      description: DEFAULT_DESCRIPTION,
      imageUrl: fallbackImg,
      imageType: 'image/jpeg',
      canonicalUrl,
      redirectPath,
    };
  }

  const routeSuffix =
    route === 'screen'
      ? 'Live Big Screen'
      : route === 'live'
        ? 'Live Player Bids'
        : route === 'watch'
          ? 'Team Squads & Tracker'
          : 'Live Cricket Auction';

  const title = `${auction.name} — ${routeSuffix}`;

  const descParts: string[] = [];
  if (auction.tagline?.trim()) {
    descParts.push(auction.tagline.trim());
  }
  const when = formatScheduledLabel(auction.scheduled_at);
  if (when) {
    descParts.push(when);
  }
  descParts.push('Watch the live cricket auction & player bids!');

  const description = descParts.join(' • ');
  const imageUrl = resolveShareImageUrl(auction.logo_url, origin, auction.id);
  const imageType =
    imageUrl.includes('/api/og-image')
      ? inferImageType(auction.logo_url ?? '') ?? 'image/jpeg'
      : inferImageType(imageUrl);

  return {
    title,
    description,
    imageUrl,
    imageType,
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

  const typeMeta = meta.imageType
    ? `\n    <meta property="og:image:type" content="${meta.imageType}" />`
    : '';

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
    <meta property="og:image:secure_url" content="${safeImage}" />${typeMeta}
    <meta property="og:image:alt" content="${safeTitle}" />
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

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  const host = getHeader(req.headers, 'x-forwarded-host') || getHeader(req.headers, 'host');
  const rawProto = getHeader(req.headers, 'x-forwarded-proto') || 'https';
  const proto = rawProto.split(',')[0].trim() || 'https';
  const origin = host ? `${proto}://${host}` : 'https://bpl4-cricket-auction.vercel.app';

  const route = normalizeOgRoute(getParam(req.query, 'route'));
  const auctionId = getParam(req.query, 'id');

  const auction = route !== 'home' && auctionId ? await fetchAuctionMetadata(auctionId) : null;
  const meta = buildOgMetadata({ route, auctionId, origin, auction });

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
  return res.status(200).send(buildOgHtml(meta));
}
