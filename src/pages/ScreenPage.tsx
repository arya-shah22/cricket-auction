import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { AuctionScreenStage } from '../components/AuctionScreenStage';
import { AvatarBadge } from '../components/AvatarBadge';
import { useAuctionBundle } from '../hooks/useAuctionBundle';
import { useAuctionSounds } from '../hooks/useAuctionSounds';
import { usePlayerPhotoPreload } from '../hooks/usePlayerPhotoPreload';

export function ScreenPage() {
  const { auctionId } = useParams<{ auctionId: string }>();
  const { bundle, loading, error } = useAuctionBundle(auctionId, {
    skipBidsLog: true,
    skipWalletTransactions: true,
  });
  const [soundEnabled, setSoundEnabled] = useState(true);

  useAuctionSounds(bundle, soundEnabled, true);
  const resolvePhotoUrl = usePlayerPhotoPreload(bundle);

  if (loading) {
    return (
      <div className="min-h-screen broadcast-bg flex items-center justify-center text-slate-300">
        Loading broadcast stage...
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <div className="min-h-screen broadcast-bg flex items-center justify-center text-red-400">
        {error || 'Auction not found'}
      </div>
    );
  }

  const { auction } = bundle;

  if (auction.status === 'completed') {
    return (
      <div className="min-h-screen broadcast-bg text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="broadcast-panel-crimson rounded-3xl p-10 max-w-xl w-full space-y-4">
          <div className="flex justify-center">
            <AvatarBadge src={auction.logoUrl} name={auction.name} colorHex="#ef4444" size="lg" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-red-600/20 border border-red-500/40 text-red-300 text-xs font-extrabold uppercase tracking-widest">
            <Lock className="w-3.5 h-3.5" />
            Link Expired
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-white">{auction.name}</h1>
          <p className="text-sm sm:text-base text-slate-300">
            This Big Screen broadcast link has expired because the auction has ended. Thank you for
            joining!
          </p>
        </div>
      </div>
    );
  }

  return (
    <AuctionScreenStage
      bundle={bundle}
      soundEnabled={soundEnabled}
      onToggleSound={setSoundEnabled}
      resolvePhotoUrl={resolvePhotoUrl}
    />
  );
}
