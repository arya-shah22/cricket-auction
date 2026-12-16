export interface ShareTournamentLinkOptions {
  auctionName: string;
  tagline?: string;
  linkLabel: string;
  pathOrUrl: string;
}

export type ShareOutcome = 'shared' | 'whatsapp' | 'copied' | 'cancelled' | 'failed';

export function resolveAbsoluteShareUrl(pathOrUrl: string, origin?: string): string {
  const trimmed = pathOrUrl.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const baseOrigin =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${baseOrigin}${normalizedPath}`;
}

export function buildSharePayload(options: ShareTournamentLinkOptions, origin?: string): {
  title: string;
  text: string;
  url: string;
} {
  const url = resolveAbsoluteShareUrl(options.pathOrUrl, origin);
  const name = options.auctionName.trim() || 'Live Cricket Auction';
  const tagline = options.tagline?.trim();
  const title = `${name} — ${options.linkLabel}`;
  const text = `${name}${tagline ? ` (${tagline})` : ''} • ${options.linkLabel}`;
  return { title, text, url };
}

export function buildWhatsAppShareHref(text: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
}

/**
 * Shares a tournament route link cleanly via Web Share API (preserving rich OG preview on mobile)
 * or opens WhatsApp + copies URL on desktop browsers without navigator.share.
 */
export async function shareTournamentLink(
  options: ShareTournamentLinkOptions
): Promise<ShareOutcome> {
  const payload = buildSharePayload(options);

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share(payload);
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to WhatsApp/clipboard when Web Share is rejected by desktop/WebView
    }
  }

  let copied = false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(payload.url);
      copied = true;
    } catch {
      copied = false;
    }
  }

  if (typeof window !== 'undefined' && typeof window.open === 'function') {
    const popup = window.open(
      buildWhatsAppShareHref(payload.text, payload.url),
      '_blank',
      'noopener,noreferrer'
    );
    if (popup) {
      return 'whatsapp';
    }
  }

  return copied ? 'copied' : 'failed';
}
