import { Lock } from 'lucide-react';
import { AvatarBadge } from './AvatarBadge';

interface ExpiredLinkScreenProps {
  auctionName: string;
  logoUrl: string | null;
  message: string;
  badgeLabel?: string;
  subtitle?: string;
}

/**
 * Shared expired/ended screen displayed on all public & stream links once an auction is completed.
 */
export function ExpiredLinkScreen({
  auctionName,
  logoUrl,
  message,
  badgeLabel = 'Link Expired',
  subtitle,
}: ExpiredLinkScreenProps) {
  return (
    <div className="min-h-screen broadcast-bg text-white flex flex-col items-center justify-center p-6 text-center">
      <div className="broadcast-panel-crimson rounded-3xl p-8 sm:p-10 max-w-lg w-full space-y-4">
        <div className="flex justify-center">
          <AvatarBadge src={logoUrl} name={auctionName} colorHex="#ef4444" size="lg" />
        </div>
        <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-red-600/20 border border-red-500/40 text-red-300 text-xs font-extrabold uppercase tracking-widest">
          <Lock className="w-3.5 h-3.5" />
          {badgeLabel}
        </div>
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-black text-white">{auctionName}</h1>
          {subtitle && <p className="text-xs font-semibold text-amber-300">{subtitle}</p>}
        </div>
        <p className="text-sm text-slate-300">{message}</p>
      </div>
    </div>
  );
}
