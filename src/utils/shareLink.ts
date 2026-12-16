import { formatScheduledAt } from '../engine/auctionMath';
import type { AuctionLifecycleStatus, HammerStatus } from '../engine/types';

export interface ShareTournamentLinkOptions {
  auctionName: string;
  tagline?: string;
  logoUrl?: string | null;
  scheduledAt?: string;
  auctionStatus?: AuctionLifecycleStatus;
  hammerStatus?: HammerStatus;
  breakMessage?: string | null;
  linkLabel: string;
  pathOrUrl: string;
}

export type ShareOutcome = 'shared' | 'whatsapp' | 'copied' | 'cancelled' | 'failed';

export function computeShareVersionToken(logoUrl?: string | null): string {
  const clean = logoUrl?.trim().split('?')[0];
  if (!clean) return 'bpl2';
  const filePart = clean.split('/').pop() ?? '';
  const numericPrefix = filePart.match(/^\d{6,}/)?.[0];
  if (numericPrefix) return numericPrefix;
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return String(hash);
}

export function resolveAbsoluteShareUrl(
  pathOrUrl: string,
  origin?: string,
  versionToken?: string
): string {
  const trimmed = pathOrUrl.trim();
  let resolved: string;
  if (/^https?:\/\//i.test(trimmed)) {
    resolved = trimmed;
  } else {
    const baseOrigin = origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
    const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    resolved = `${baseOrigin}${normalizedPath}`;
  }

  if (!versionToken) return resolved;
  const separator = resolved.includes('?') ? '&' : '?';
  return `${resolved}${separator}v=${encodeURIComponent(versionToken)}`;
}

function buildInviteCallout(options: ShareTournamentLinkOptions): string {
  if (options.hammerStatus === 'break') {
    const breakLabel = options.breakMessage?.trim() || 'a short break';
    return `We're currently on ${breakLabel} — live bidding resumes shortly! Watch the auction here:`;
  }

  switch (options.auctionStatus) {
    case 'draft':
      return 'Upcoming Cricket Player Auction! Open the link below to watch the live auction, teams & bidding:';
    case 'paused':
      return 'The cricket auction resumes shortly! Stay tuned and watch every player bid live:';
    case 'completed':
      return 'The cricket auction has concluded! Open the link below to check final team squads & results:';
    case 'live':
    default:
      return 'The Cricket Auction is LIVE now! Open the link below to watch every player bid in real time:';
  }
}

export function buildSharePayload(options: ShareTournamentLinkOptions, origin?: string): {
  title: string;
  text: string;
  url: string;
} {
  const versionToken = computeShareVersionToken(options.logoUrl);
  const url = resolveAbsoluteShareUrl(options.pathOrUrl, origin, versionToken);
  const name = options.auctionName.trim() || 'Live Cricket Auction';
  const tagline = options.tagline?.trim();
  const scheduled = formatScheduledAt(options.scheduledAt);

  const title = `${name} — ${options.linkLabel}`;
  const headerLine = `🏏 ${name}${tagline ? ` — ${tagline}` : ''}`;
  const lines = [headerLine];
  if (scheduled) {
    lines.push(`📅 ${scheduled}`);
  }
  lines.push(buildInviteCallout(options));
  lines.push(`👇 Watch ${options.linkLabel}:`);

  return {
    title,
    text: lines.join('\n'),
    url,
  };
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
