import { useCallback, useEffect, useState } from 'react';
import type { AuctionBundle } from '../engine/types';
import { auctionService } from '../services/auctionService';

export function useAuctionBundle(auctionId: string | undefined) {
  const [bundle, setBundle] = useState<AuctionBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!auctionId) return;
    try {
      const data = await auctionService.getAuctionBundle(auctionId);
      setBundle(data);
      setError(data ? null : 'Auction not found');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load auction');
    } finally {
      setLoading(false);
    }
  }, [auctionId]);

  useEffect(() => {
    setLoading(true);
    reload();
    if (!auctionId) return;
    const unsub = auctionService.subscribeToAuction(auctionId, (updated) => {
      setBundle(updated);
      setError(null);
    });
    return unsub;
  }, [auctionId, reload]);

  return { bundle, setBundle, loading, error, reload };
}
