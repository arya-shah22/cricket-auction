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

const audioCache = new Map<SoundEventKey, HTMLAudioElement>();
let unlocked = false;

function getAudio(key: SoundEventKey): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  let el = audioCache.get(key);
  if (!el) {
    const entry = SOUND_CATALOG.find((s) => s.key === key);
    if (!entry) return null;
    el = new Audio(entry.file);
    el.preload = 'auto';
    audioCache.set(key, el);
  }
  return el;
}

export async function unlockAudio(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  unlocked = true;
  // Preload all sound clips
  for (const item of SOUND_CATALOG) {
    getAudio(item.key);
  }
  return unlocked;
}

export function playSound(key: SoundEventKey): void {
  const el = getAudio(key);
  if (!el) return;
  try {
    el.currentTime = 0;
    void el.play().catch(() => {
      // Ignore browser autoplay block prior to first user gesture
    });
  } catch {
    // ignore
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
  const el = getAudio('break');
  if (!el) return;
  try {
    el.loop = true;
    el.volume = 0.45;
    if (el.paused) {
      el.currentTime = 0;
      void el.play().catch(() => {});
    }
  } catch {
    // ignore
  }
}

export function stopBreakLoop(): void {
  const el = audioCache.get('break');
  if (!el) return;
  try {
    el.loop = false;
    el.pause();
    el.currentTime = 0;
  } catch {
    // ignore
  }
}

export function playCategoryDoneSound(): void {
  playSound('category-done');
}
