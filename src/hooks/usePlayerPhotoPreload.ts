import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { AuctionBundle } from '../engine/types';

const PRELOAD_LOOKAHEAD_COUNT = 2;
const REVEAL_QUIET_DELAY_MS = 350;

/**
 * Selects up to `lookaheadCount` (default 2) upcoming pending player photo URLs
 * in strict auction queue order (scoped to activeCategory, peeking next category if <2 remain).
 */
export function getUpcomingPreloadUrls(
  bundle: AuctionBundle | null,
  lookaheadCount = PRELOAD_LOOKAHEAD_COUNT
): string[] {
  if (!bundle) return [];

  const currentPlayerId = bundle.state.currentPlayerId;
  const activeCat = bundle.state.activeCategory?.trim().toLowerCase() || null;

  const sortedPending = [...bundle.players]
    .filter((p) => p.status === 'pending' && p.id !== currentPlayerId && Boolean(p.photoUrl))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const primaryQueue = activeCat
    ? sortedPending.filter((p) => p.categorySet.trim().toLowerCase() === activeCat)
    : sortedPending;

  const urls: string[] = [];
  for (const p of primaryQueue) {
    if (urls.length >= lookaheadCount) break;
    if (p.photoUrl && !urls.includes(p.photoUrl)) {
      urls.push(p.photoUrl);
    }
  }

  // If fewer than `lookaheadCount` remain in activeCategory, peek ahead into next categories
  if (activeCat && urls.length < lookaheadCount) {
    const otherCats = sortedPending.filter(
      (p) => p.categorySet.trim().toLowerCase() !== activeCat
    );
    for (const p of otherCats) {
      if (urls.length >= lookaheadCount) break;
      if (p.photoUrl && !urls.includes(p.photoUrl)) {
        urls.push(p.photoUrl);
      }
    }
  }

  return urls;
}

/**
 * Quietly preloads ONLY the next 2 pending player photos sequentially (one at a time)
 * after a 350ms settle delay following each player change, keeping animations & live bids lag-free.
 */
export function usePlayerPhotoPreload(bundle: AuctionBundle | null) {
  const cacheRef = useRef<Map<string, string>>(new Map());
  const inFlightRef = useRef<Set<string>>(new Set());

  const currentPhotoUrl = useMemo(() => {
    if (!bundle?.state.currentPlayerId) return null;
    return (
      bundle.players.find((p) => p.id === bundle.state.currentPlayerId)?.photoUrl ?? null
    );
  }, [bundle]);

  const upcomingUrls = useMemo(
    () => getUpcomingPreloadUrls(bundle, PRELOAD_LOOKAHEAD_COUNT),
    [bundle]
  );
  const upcomingKey = upcomingUrls.join('\n');

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const urlsToPreload = upcomingKey ? upcomingKey.split('\n').filter(Boolean) : [];
    const keepSet = new Set<string>(urlsToPreload);
    if (currentPhotoUrl) keepSet.add(currentPhotoUrl);

    // Free finished players' blob URLs so browser memory never grows past ~3 small images
    for (const [remoteUrl, objectUrl] of cacheRef.current.entries()) {
      if (!keepSet.has(remoteUrl)) {
        URL.revokeObjectURL(objectUrl);
        cacheRef.current.delete(remoteUrl);
      }
    }

    if (urlsToPreload.length === 0) return;

    let cancelled = false;
    const controller = new AbortController();

    const startTimer = window.setTimeout(async () => {
      for (const url of urlsToPreload) {
        if (cancelled) break;
        if (cacheRef.current.has(url) || inFlightRef.current.has(url)) continue;

        inFlightRef.current.add(url);
        try {
          const res = await fetch(url, { signal: controller.signal });
          if (!res.ok || cancelled) continue;

          const blob = await res.blob();
          if (cancelled) continue;

          const objectUrl = URL.createObjectURL(blob);
          if (cancelled) {
            URL.revokeObjectURL(objectUrl);
            break;
          }

          if (typeof Image !== 'undefined') {
            const warmImg = new Image();
            warmImg.src = objectUrl;
            await warmImg.decode?.().catch(() => {});
          }

          if (cancelled) {
            URL.revokeObjectURL(objectUrl);
            break;
          }

          cacheRef.current.set(url, objectUrl);
        } catch {
          // Graceful fallback to normal URL (e.g. offline, aborted, or non-CORS URL)
        } finally {
          inFlightRef.current.delete(url);
        }
      }
    }, REVEAL_QUIET_DELAY_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      controller.abort();
    };
  }, [upcomingKey, currentPhotoUrl]);

  // Revoke any cached blob URLs when unmounting
  useEffect(() => {
    const map = cacheRef.current;
    return () => {
      for (const objectUrl of map.values()) {
        URL.revokeObjectURL(objectUrl);
      }
      map.clear();
    };
  }, []);

  return useCallback((url: string | null | undefined): string | null => {
    if (!url) return null;
    return cacheRef.current.get(url) ?? url;
  }, []);
}
