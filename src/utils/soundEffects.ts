import { Howl, Howler } from 'howler';

export type SoundEventKey =
  | 'player-enter'
  | 'bid'
  | 'tick'
  | 'sold'
  | 'unsold'
  | 'undo'
  | 'break'
  | 'category-done'
  | 'promo-anthem'
  | 'promo-whoosh';

export const SOUND_CATALOG: { key: SoundEventKey; label: string; file: string }[] = [
  { key: 'player-enter', label: 'New Player Enters (Stinger)', file: '/sounds/player-enter.wav' },
  { key: 'bid', label: 'Bid Placed', file: '/sounds/bid.wav' },
  { key: 'tick', label: 'Countdown Tick (Last 5s)', file: '/sounds/tick.wav' },
  { key: 'sold', label: 'Player SOLD! (Gavel + Cheer)', file: '/sounds/sold.wav' },
  { key: 'unsold', label: 'Player UNSOLD', file: '/sounds/unsold.wav' },
  { key: 'undo', label: 'Undo Bid / Sale', file: '/sounds/undo.wav' },
  { key: 'break', label: 'Dinner Break', file: '/sounds/break.wav' },
  { key: 'category-done', label: 'Category Complete', file: '/sounds/category-done.wav' },
  { key: 'promo-anthem', label: 'Upcoming Promo Anthem', file: '/sounds/promo-anthem.m4a' },
  { key: 'promo-whoosh', label: 'Promo Scene Whoosh', file: '/sounds/promo-whoosh.wav' },
];

const howlCache = new Map<SoundEventKey, Howl>();

function getHowl(key: SoundEventKey, loop = false, volume = 0.85): Howl | null {
  if (typeof window === 'undefined') return null;
  let sound = howlCache.get(key);
  if (!sound) {
    const entry = SOUND_CATALOG.find((s) => s.key === key);
    if (!entry) return null;
    const src =
      key === 'promo-anthem'
        ? ['/sounds/promo-anthem.m4a', '/sounds/promo-anthem.wav']
        : [entry.file];
    sound = new Howl({
      src,
      loop,
      volume,
      preload: key !== 'promo-anthem',
    });
    howlCache.set(key, sound);
  }
  return sound;
}

/**
 * Unlocks the shared Web Audio AudioContext inside a user gesture so iOS Safari,
 * Android Chrome, macOS, and Windows play subsequent real-time auction SFX reliably.
 */
export async function unlockAudio(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  Howler.autoUnlock = true;
  const ctx = Howler.ctx as AudioContext | undefined;
  if (ctx && ctx.state === 'suspended') {
    await ctx.resume().catch(() => {});
  }
  // Preload core short auction SFX so first bid/sold has zero decode lag
  for (const item of SOUND_CATALOG) {
    if (item.key !== 'promo-anthem') {
      getHowl(item.key);
    }
  }
  return Boolean((Howler.ctx as AudioContext | undefined)?.state === 'running');
}

export function playSound(key: SoundEventKey): void {
  const sound = getHowl(key);
  if (!sound) return;
  try {
    const ctx = Howler.ctx as AudioContext | undefined;
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    if (key === 'promo-anthem') {
      sound.stop();
    }
    sound.play();
  } catch {
    // Ignore autoplay blocks prior to first user interaction
  }
}

export function playPlayerEnterSound(): void {
  playSound('player-enter');
}

export function playBidSound(): void {
  playSound('bid');
}

export function playTickSound(): void {
  playSound('tick');
}

export function playSoldSound(): void {
  playSound('sold');
}

export function playUnsoldSound(): void {
  playSound('unsold');
}

export function playUndoSound(): void {
  playSound('undo');
}

export function playBreakSound(): void {
  playSound('break');
}

export function startBreakLoop(): void {
  const sound = getHowl('break', true, 0.45);
  if (!sound) return;
  try {
    sound.loop(true);
    sound.volume(0.45);
    if (!sound.playing()) {
      sound.play();
    }
  } catch {
    // ignore
  }
}

export function stopBreakLoop(): void {
  const sound = howlCache.get('break');
  if (!sound) return;
  try {
    if (sound.playing()) {
      sound.stop();
    }
  } catch {
    // ignore
  }
}

export function playCategoryDoneSound(): void {
  playSound('category-done');
}
