import { useEffect, useRef, useState } from 'react';
import { AvatarBadge } from './AvatarBadge';

interface BroadcastTransitionProps {
  playerId: string | null;
  tournamentName: string;
  tagline?: string;
  logoUrl?: string | null;
}

/**
 * TV-broadcast stinger overlay: when a new player enters the block,
 * sweeps the tournament logo from left -> zoom center -> right.
 */
export function BroadcastTransition({
  playerId,
  tournamentName,
  tagline,
  logoUrl,
}: BroadcastTransitionProps) {
  const prevPlayerIdRef = useRef<string | null | undefined>(undefined);
  const [stingerKey, setStingerKey] = useState<string | null>(null);

  useEffect(() => {
    if (prevPlayerIdRef.current === undefined) {
      prevPlayerIdRef.current = playerId;
      return;
    }

    const prev = prevPlayerIdRef.current;
    prevPlayerIdRef.current = playerId;

    if (playerId && playerId !== prev) {
      const key = `${playerId}-${Date.now()}`;
      setStingerKey(key);
      const timer = window.setTimeout(() => {
        setStingerKey((curr) => (curr === key ? null : curr));
      }, 1250);
      return () => window.clearTimeout(timer);
    }
  }, [playerId]);

  if (!stingerKey) return null;

  return (
    <div
      key={stingerKey}
      aria-hidden="true"
      className="fixed inset-0 z-40 pointer-events-none flex items-center justify-center bg-[#070a10]/85 backdrop-blur-md animate-stinger-backdrop overflow-hidden"
    >
      <div className="animate-stinger-sweep flex flex-col items-center text-center gap-4 px-6">
        <div className="p-3 rounded-3xl bg-gradient-to-br from-red-600/30 to-amber-500/20 border border-red-500/50 shadow-2xl shadow-red-600/30">
          <AvatarBadge
            src={logoUrl}
            name={tournamentName}
            colorHex="#ef4444"
            size="xl"
          />
        </div>
        <div>
          <div className="text-2xl sm:text-4xl font-black tracking-tight text-white uppercase drop-shadow">
            {tournamentName}
          </div>
          {tagline && (
            <div className="text-xs sm:text-sm text-amber-300 font-semibold mt-1 tracking-wider uppercase">
              {tagline}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
