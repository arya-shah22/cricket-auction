import { useCallback, useEffect, useState } from 'react';
import type { StreamState } from '../engine/types';
import {
  createDefaultStreamState,
  fetchStreamState,
  subscribeToStreamState,
  updateStreamState,
} from '../services/streamService';

export function useStreamState(auctionId: string | undefined) {
  const [streamState, setStreamState] = useState<StreamState>(() =>
    createDefaultStreamState(auctionId ?? 'default')
  );
  const [streamLoading, setStreamLoading] = useState(Boolean(auctionId));

  useEffect(() => {
    if (!auctionId) return;
    let active = true;
    setStreamLoading(true);
    void fetchStreamState(auctionId)
      .then((initial) => {
        if (active) {
          setStreamState(initial);
          setStreamLoading(false);
        }
      })
      .catch(() => {
        if (active) setStreamLoading(false);
      });

    const unsubscribe = subscribeToStreamState(auctionId, (next) => {
      if (active) {
        setStreamState(next);
        setStreamLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [auctionId]);

  const patchStreamState = useCallback(
    async (patch: Partial<Omit<StreamState, 'auctionId' | 'updatedAt'>>) => {
      if (!auctionId) return null;
      return updateStreamState(auctionId, patch, streamState, setStreamState);
    },
    [auctionId, streamState]
  );

  return { streamState, streamLoading, patchStreamState };
}
