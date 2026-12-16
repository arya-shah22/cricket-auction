import { useEffect, useRef, useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import type { AuctionLifecycleStatus, HammerStatus } from '../engine/types';
import { shareTournamentLink, type ShareOutcome } from '../utils/shareLink';

interface ShareLinkButtonProps {
  auctionName: string;
  tagline?: string;
  logoUrl?: string | null;
  scheduledAt?: string;
  auctionStatus?: AuctionLifecycleStatus;
  hammerStatus?: HammerStatus;
  breakMessage?: string | null;
  linkLabel: string;
  pathOrUrl: string;
  variant?: 'pill' | 'button';
  label?: string;
  onShareOutcome?: (outcome: ShareOutcome) => void;
}

export function ShareLinkButton({
  auctionName,
  tagline,
  logoUrl,
  scheduledAt,
  auctionStatus,
  hammerStatus,
  breakMessage,
  linkLabel,
  pathOrUrl,
  variant = 'pill',
  label = 'Share',
  onShareOutcome,
}: ShareLinkButtonProps) {
  const [feedback, setFeedback] = useState<'shared' | 'copied' | 'failed' | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const showFeedback = (next: 'shared' | 'copied' | 'failed') => {
    setFeedback(next);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setFeedback(null);
      timerRef.current = null;
    }, 2000);
  };

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const outcome = await shareTournamentLink({
      auctionName,
      tagline,
      logoUrl,
      scheduledAt,
      auctionStatus,
      hammerStatus,
      breakMessage,
      linkLabel,
      pathOrUrl,
    });
    onShareOutcome?.(outcome);

    if (outcome === 'shared' || outcome === 'whatsapp') {
      showFeedback('shared');
    } else if (outcome === 'copied') {
      showFeedback('copied');
    } else if (outcome === 'failed') {
      showFeedback('failed');
    }
  };

  const statusText =
    feedback === 'shared'
      ? 'Shared'
      : feedback === 'copied'
        ? 'Copied'
        : feedback === 'failed'
          ? 'Failed'
          : label;

  const liveAnnouncement =
    feedback === 'shared'
      ? `${linkLabel} ready to share`
      : feedback === 'copied'
        ? `${linkLabel} link copied`
        : feedback === 'failed'
          ? 'Share unavailable'
          : '';

  const isPill = variant === 'pill';

  return (
    <span className="inline-flex items-center shrink-0">
      <button
        type="button"
        onClick={(e) => void handleClick(e)}
        title={`Share ${linkLabel}`}
        className={
          isPill
            ? 'inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition bg-amber-500/15 text-amber-300 border-amber-500/40 hover:bg-amber-500/25'
            : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition bg-emerald-600/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-600 hover:text-white'
        }
      >
        {feedback === 'shared' || feedback === 'copied' ? (
          <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Share2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        )}
        <span>{statusText}</span>
        <span className="sr-only"> {linkLabel}</span>
      </button>
      <span className="sr-only" role="status">
        {liveAnnouncement}
      </span>
    </span>
  );
}
