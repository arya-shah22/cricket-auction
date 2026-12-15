import { useCallback, useEffect, useRef, useState } from 'react';
import { Howl, Howler } from 'howler';

export type PromoAudioState = 'playing' | 'blocked' | 'muted';
export type PromoAudioMode = 'upcoming' | 'break';

let sharedAnthem: Howl | null = null;
let sharedBreak: Howl | null = null;
let sharedWhoosh: Howl | null = null;

function isAudioContextRunning(): boolean {
  const ctx = Howler.ctx as AudioContext | undefined;
  return Boolean(ctx && ctx.state === 'running');
}

function getAnthem(): Howl | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAnthem) {
    sharedAnthem = new Howl({
      src: ['/sounds/promo-anthem.m4a', '/sounds/promo-anthem.wav'],
      loop: true,
      volume: 0,
      preload: true,
    });
  }
  return sharedAnthem;
}

function getBreakTrack(): Howl | null {
  if (typeof window === 'undefined') return null;
  if (!sharedBreak) {
    sharedBreak = new Howl({
      src: ['/sounds/break.wav'],
      loop: true,
      volume: 0,
      preload: true,
    });
  }
  return sharedBreak;
}

function getWhoosh(): Howl | null {
  if (typeof window === 'undefined') return null;
  if (!sharedWhoosh) {
    sharedWhoosh = new Howl({
      src: ['/sounds/promo-whoosh.wav'],
      loop: false,
      volume: 0.34,
      preload: true,
    });
  }
  return sharedWhoosh;
}

function stopTrack(howl: Howl | null) {
  if (howl && howl.playing()) {
    howl.stop();
  }
}

/**
 * Manages the looping audio track (Stadium Anthem for Upcoming Promo, calm cute loop for Dinner Break)
 * and scene-change stingers with cross-platform iOS Safari / Android Chrome unlock handling.
 */
export function usePromoAudio(
  active: boolean,
  soundEnabled: boolean,
  sceneKey: string | number,
  mode: PromoAudioMode = 'upcoming'
): {
  audioState: PromoAudioState;
  unlockAndPlay: () => void;
} {
  const [audioState, setAudioState] = useState<PromoAudioState>(() =>
    !soundEnabled ? 'muted' : isAudioContextRunning() ? 'playing' : 'blocked'
  );
  const prevSceneRef = useRef<string | number>(sceneKey);
  const fadeTimerRef = useRef<number | null>(null);

  const attemptStart = useCallback(async () => {
    if (!active || !soundEnabled) return;
    const target = mode === 'break' ? getBreakTrack() : getAnthem();
    const other = mode === 'break' ? sharedAnthem : sharedBreak;
    if (!target) return;

    try {
      stopTrack(other);
      Howler.autoUnlock = true;
      const ctx = Howler.ctx as AudioContext | undefined;
      if (ctx && ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      if (!isAudioContextRunning()) {
        setAudioState('blocked');
        return;
      }

      const targetVol = mode === 'break' ? 0.45 : 0.52;
      if (!target.playing()) {
        target.volume(0);
        target.play();
        target.fade(0, targetVol, 700);
      } else {
        target.fade(target.volume(), targetVol, 350);
      }
      setAudioState('playing');
    } catch {
      setAudioState('blocked');
    }
  }, [active, soundEnabled, mode]);

  useEffect(() => {
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }

    if (!active || !soundEnabled) {
      for (const track of [sharedAnthem, sharedBreak]) {
        if (track && track.playing()) {
          track.fade(track.volume(), 0, 320);
        }
      }
      fadeTimerRef.current = window.setTimeout(() => {
        if (!active || !soundEnabled) {
          stopTrack(sharedAnthem);
          stopTrack(sharedBreak);
        }
      }, 350);
      setAudioState(soundEnabled ? 'playing' : 'muted');
      return;
    }

    const activeTrack = mode === 'break' ? getBreakTrack() : getAnthem();
    if (activeTrack) {
      const onPlayError = () => setAudioState('blocked');
      const onUnlock = () => {
        void attemptStart();
      };
      activeTrack.on('playerror', onPlayError);
      activeTrack.on('unlock', onUnlock);

      void attemptStart();

      const onGesture = () => {
        void attemptStart();
      };
      window.addEventListener('pointerdown', onGesture, { passive: true });
      window.addEventListener('touchstart', onGesture, { passive: true });
      window.addEventListener('keydown', onGesture, { passive: true });

      const onVisibility = () => {
        if (document.visibilityState === 'visible') {
          void attemptStart();
        }
      };
      document.addEventListener('visibilitychange', onVisibility);

      return () => {
        activeTrack.off('playerror', onPlayError);
        activeTrack.off('unlock', onUnlock);
        window.removeEventListener('pointerdown', onGesture);
        window.removeEventListener('touchstart', onGesture);
        window.removeEventListener('keydown', onGesture);
        document.removeEventListener('visibilitychange', onVisibility);
      };
    }
  }, [active, soundEnabled, mode, attemptStart]);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
      }
      stopTrack(sharedAnthem);
      stopTrack(sharedBreak);
    };
  }, []);

  useEffect(() => {
    if (prevSceneRef.current === sceneKey) return;
    prevSceneRef.current = sceneKey;
    if (!active || !soundEnabled || mode === 'break' || !isAudioContextRunning()) return;
    const whoosh = getWhoosh();
    if (!whoosh) return;
    try {
      whoosh.stop();
      whoosh.play();
    } catch {
      // ignore prior to unlock
    }
  }, [active, soundEnabled, mode, sceneKey]);

  const unlockAndPlay = useCallback(() => {
    void attemptStart();
  }, [attemptStart]);

  return { audioState, unlockAndPlay };
}
