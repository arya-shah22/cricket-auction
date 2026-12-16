// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useStreamViewerCount } from '../useStreamViewerCount';

afterEach(() => {
  cleanup();
});

describe('useStreamViewerCount', () => {
  it('counts self when trackSelf is true for public viewers', () => {
    const { result } = renderHook(() =>
      useStreamViewerCount({
        auctionId: 'bpl4-r2ki',
        trackSelf: true,
        enabled: true,
        liveKitViewerCount: 0,
      })
    );
    expect(result.current).toBe(1);
  });

  it('observes LiveKit viewer count without self-counting on Director / Camera panels', () => {
    const { result, rerender } = renderHook(
      ({ lk }: { lk: number }) =>
        useStreamViewerCount({
          auctionId: 'bpl4-r2ki',
          trackSelf: false,
          enabled: true,
          liveKitViewerCount: lk,
        }),
      { initialProps: { lk: 0 } }
    );
    expect(result.current).toBe(0);

    rerender({ lk: 14 });
    expect(result.current).toBe(14);
  });

  it('returns 0 when disabled', () => {
    const { result } = renderHook(() =>
      useStreamViewerCount({
        auctionId: 'bpl4-r2ki',
        trackSelf: true,
        enabled: false,
        liveKitViewerCount: 5,
      })
    );
    expect(result.current).toBe(0);
  });
});
