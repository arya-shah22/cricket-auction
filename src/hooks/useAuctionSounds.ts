import { useEffect, useRef } from 'react';
import type { AuctionBundle, HammerStatus } from '../engine/types';
import {
  playBidSound,
  playCategoryDoneSound,
  playPlayerEnterSound,
  playSoldSound,
  playUndoSound,
  playUnsoldSound,
  startBreakLoop,
  stopBreakLoop,
  unlockAudio,
} from '../utils/soundEffects';

export function useAuctionSounds(
  bundle: AuctionBundle | null,
  enabled: boolean,
  skipBreakLoop = false
): void {
  const prevRef = useRef<{
    playerId: string | null;
    currentBid: number;
    leadingTeamId: string | null;
    hammerStatus: HammerStatus;
    activeCategory: string | null | undefined;
  } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    unlockAudio().catch(() => {});
    const onInteract = () => {
      unlockAudio().catch(() => {});
    };
    window.addEventListener('pointerdown', onInteract, { passive: true });
    window.addEventListener('touchstart', onInteract, { passive: true });
    window.addEventListener('keydown', onInteract, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onInteract);
      window.removeEventListener('touchstart', onInteract);
      window.removeEventListener('keydown', onInteract);
    };
  }, [enabled]);

  useEffect(() => {
    if (!bundle) return;
    const { currentPlayerId, currentBid, leadingTeamId, hammerStatus, activeCategory } = bundle.state;

    if (!prevRef.current) {
      prevRef.current = {
        playerId: currentPlayerId,
        currentBid,
        leadingTeamId,
        hammerStatus,
        activeCategory,
      };
      return;
    }

    const prev = prevRef.current;
    prevRef.current = {
      playerId: currentPlayerId,
      currentBid,
      leadingTeamId,
      hammerStatus,
      activeCategory,
    };

    if (!enabled) {
      stopBreakLoop();
      return;
    }

    if (hammerStatus === 'break') {
      if (!skipBreakLoop) startBreakLoop();
      return;
    } else {
      stopBreakLoop();
    }

    if (
      activeCategory &&
      prev.activeCategory &&
      activeCategory !== prev.activeCategory &&
      !currentPlayerId
    ) {
      playCategoryDoneSound();
      return;
    }

    if (currentPlayerId && currentPlayerId !== prev.playerId) {
      playPlayerEnterSound();
      return;
    }

    if (prev.hammerStatus !== hammerStatus) {
      if (hammerStatus === 'sold') {
        playSoldSound();
        return;
      }
      if (hammerStatus === 'unsold') {
        playUnsoldSound();
        return;
      }
    }

    if (hammerStatus === 'bidding' && currentBid < prev.currentBid && currentPlayerId === prev.playerId) {
      playUndoSound();
      return;
    }

    if (
      hammerStatus === 'bidding' &&
      leadingTeamId !== null &&
      (currentBid !== prev.currentBid || leadingTeamId !== prev.leadingTeamId)
    ) {
      playBidSound();
    }
  }, [bundle, enabled, skipBreakLoop]);

  useEffect(() => {
    if (!enabled || skipBreakLoop || bundle?.state.hammerStatus !== 'break') {
      stopBreakLoop();
    }
    return () => {
      stopBreakLoop();
    };
  }, [bundle?.state.hammerStatus, enabled, skipBreakLoop]);
}
