import { useCallback, useEffect, useRef, useState } from 'react';
import { Howl, Howler } from 'howler';

export type PromoAudioState = 'playing' | 'blocked' | 'muted';

let sharedAnthem: Howl | null = null;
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

/**
 * Manages the looping stadium anthem and scene-change stingers for Upcoming Auction Promo mode,
 * with cross-platform iOS Safari / Android Chrome autoplay unlock handling.
 */
export function usePromoAudio(
  active: boolean,
  soundEnabled: boolean,
  sceneKey: string | number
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
    const anthem = getAnthem();
    if (!anthem) return;

    try {
      Howler.autoUnlock = true;
      const ctx = Howler.ctx as AudioContext | undefined;
      if (ctx && ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      if (!isAudioContextRunning()) {
        setAudioState('blocked');
        return;
      }

      if (!anthem.playing()) {
        anthem.volume(0);
        anthem.play();
        anthem.fade(0, 0.52, 750);
      } else {
        anthem.fade(anthem.volume(), 0.52, 350);
      }
      setAudioState('playing');
    } catch {
      setAudioState('blocked');
    }
  }, [active, soundEnabled]);

  useEffect(() => {
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }

    if (!active || !soundEnabled) {
      const anthem = sharedAnthem;
      if (anthem && anthem.playing()) {
        anthem.fade(anthem.volume(), 0, 350);
        fadeTimerRef.current = window.setTimeout(() => {
          if (sharedAnthem && (!active || !soundEnabled)) {
            sharedAnthem.stop();
          }
        }, 380);
      }
      setAudioState(soundEnabled ? 'playing' : 'muted');
      return;
    }

    const anthem = getAnthem();
    if (anthem) {
      const onPlayError = () => setAudioState('blocked');
      const onUnlock = () => {
        void attemptStart();
      };
      anthem.on('playerror', onPlayError);
      anthem.on('unlock', onUnlock);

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
        anthem.off('playerror', onPlayError);
        anthem.off('unlock', onUnlock);
        window.removeEventListener('pointerdown', onGesture);
        window.removeEventListener('touchstart', onGesture);
        window.removeEventListener('keydown', onGesture);
        document.removeEventListener('visibilitychange', onVisibility);
      };
    }
  }, [active, soundEnabled, attemptStart]);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
      }
      if (sharedAnthem && sharedAnthem.playing()) {
        sharedAnthem.stop();
      }
    };
  }, []);

  useEffect(() => {
    if (prevSceneRef.current === sceneKey) return;
    prevSceneRef.current = sceneKey;
    if (!active || !soundEnabled || !isAudioContextRunning()) return;
    const whoosh = getWhoosh();
    if (!whoosh) return;
    try {
      whoosh.stop();
      whoosh.play();
    } catch {
      // ignore prior to unlock
    }
  }, [active, soundEnabled, sceneKey]);

  const unlockAndPlay = useCallback(() => {
    void attemptStart();
  }, [attemptStart]);

  return { audioState, unlockAndPlay };
}
