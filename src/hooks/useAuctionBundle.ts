import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AuctionBundle } from '../engine/types';
import { type FetchBundleOptions, auctionService } from '../services/auctionService';

const CACHE_PREFIX = 'cricbid_bundle_cache_v1_';
const FETCH_TIMEOUT_MS = 8000;

function readCachedBundle(auctionId: string | undefined): AuctionBundle | null {
  if (!auctionId || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${auctionId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuctionBundle;
    return parsed?.auction?.id === auctionId ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedBundle(bundle: AuctionBundle): void {
  if (typeof localStorage === 'undefined') return;
  try {
    // Store slim snapshot for instant reload paint (exclude wallet ledger to stay compact)
    const slim: AuctionBundle = {
      ...bundle,
      bidsLog: bundle.bidsLog.slice(0, 20),
      walletTransactions: [],
    };
    localStorage.setItem(`${CACHE_PREFIX}${bundle.auction.id}`, JSON.stringify(slim));
  } catch {
    // Ignore storage quota / private-browsing errors
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Request timed out')), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export function useAuctionBundle(
  auctionId: string | undefined,
  options?: FetchBundleOptions
) {
  const skipBidsLog = Boolean(options?.skipBidsLog);
  const skipWalletTransactions = Boolean(options?.skipWalletTransactions);
  const bidsLimit = options?.bidsLimit;

  const stableOptions = useMemo<FetchBundleOptions | undefined>(
    () =>
      skipBidsLog || skipWalletTransactions || bidsLimit !== undefined
        ? { skipBidsLog, skipWalletTransactions, bidsLimit }
        : undefined,
    [skipBidsLog, skipWalletTransactions, bidsLimit]
  );

  const initialCache = readCachedBundle(auctionId);
  const [bundle, setBundle] = useState<AuctionBundle | null>(initialCache);
  const [loading, setLoading] = useState<boolean>(() => !initialCache);
  const [error, setError] = useState<string | null>(null);
  const lastCacheWriteAtRef = useRef(0);

  const cacheThrottled = useCallback((next: AuctionBundle) => {
    const now = Date.now();
    if (now - lastCacheWriteAtRef.current < 1500) return;
    lastCacheWriteAtRef.current = now;
    writeCachedBundle(next);
  }, []);

  const reload = useCallback(async () => {
    if (!auctionId) return;
    try {
      let data: AuctionBundle | null;
      try {
        data = await withTimeout(
          auctionService.getAuctionBundle(auctionId, stableOptions),
          FETCH_TIMEOUT_MS
        );
      } catch {
        // Retry once automatically if initial mobile network socket stalled
        data = await withTimeout(
          auctionService.getAuctionBundle(auctionId, stableOptions),
          FETCH_TIMEOUT_MS
        );
      }
      setBundle(data);
      if (data) {
        writeCachedBundle(data);
        setError(null);
      } else {
        setError('Auction not found');
      }
    } catch (err) {
      // If a cached snapshot is already visible on screen, keep it live cleanly instead of breaking UI
      setBundle((prev) => {
        if (!prev) {
          setError(err instanceof Error ? err.message : 'Failed to load auction');
        }
        return prev;
      });
    } finally {
      setLoading(false);
    }
  }, [auctionId, stableOptions]);

  useEffect(() => {
    const cached = readCachedBundle(auctionId);
    if (cached) {
      setBundle(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    void reload();
    if (!auctionId) return;
    const unsub = auctionService.subscribeToAuction(
      auctionId,
      (updated) => {
        setBundle(updated);
        cacheThrottled(updated);
        setError(null);
        setLoading(false);
      },
      stableOptions
    );
    return unsub;
  }, [auctionId, reload, stableOptions, cacheThrottled]);

  const brandingName = bundle?.auction.name;
  const brandingLogoUrl = bundle?.auction.logoUrl;

  useEffect(() => {
    if (typeof document === 'undefined' || !brandingName) return;
    const prevTitle = document.title;
    document.title = `${brandingName} — CricBid Pro`;

    const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    const appleLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    const ogImgMeta = document.querySelector<HTMLMetaElement>('meta[property="og:image"]');
    const prevIcon = iconLink?.getAttribute('href') ?? '/og-default.jpg';
    const prevApple = appleLink?.getAttribute('href') ?? '/og-default.jpg';
    const prevOgImg = ogImgMeta?.getAttribute('content') ?? '/og-default.jpg';

    if (brandingLogoUrl) {
      iconLink?.setAttribute('href', brandingLogoUrl);
      appleLink?.setAttribute('href', brandingLogoUrl);
      ogImgMeta?.setAttribute('content', brandingLogoUrl);
    }

    return () => {
      document.title = prevTitle;
      iconLink?.setAttribute('href', prevIcon);
      appleLink?.setAttribute('href', prevApple);
      ogImgMeta?.setAttribute('content', prevOgImg);
    };
  }, [brandingName, brandingLogoUrl]);

  return { bundle, setBundle, loading, error, reload };
}
