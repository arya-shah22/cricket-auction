import { formatScheduledAt } from '../engine/auctionMath';
import type { AuctionLifecycleStatus, HammerStatus } from '../engine/types';

export interface ShareTournamentLinkOptions {
  auctionName: string;
  tagline?: string;
  scheduledAt?: string;
  auctionStatus?: AuctionLifecycleStatus;
  hammerStatus?: HammerStatus;
  breakMessage?: string | null;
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
  const url = resolveAbsoluteShareUrl(options.pathOrUrl, origin);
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
