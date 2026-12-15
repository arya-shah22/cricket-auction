import { useEffect, useState } from 'react';
import { getInitials } from '../engine/auctionMath';

interface PlayerPortraitProps {
  src?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_MAP = {
  sm: 'w-20 h-24',
  md: 'w-28 h-32 sm:w-32 sm:h-36',
  lg: 'w-44 h-52 sm:w-52 sm:h-64',
  xl: 'w-56 h-68 sm:w-72 sm:h-84 lg:w-80 lg:h-96',
};

export function PlayerPortrait({ src, name, size = 'md' }: PlayerPortraitProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  if (src && !imgFailed) {
    return (
      <div
        className={`${SIZE_MAP[size]} shrink-0 rounded-2xl overflow-hidden border-2 border-red-500/50 bg-gradient-to-b from-red-900/50 to-slate-950 shadow-2xl`}
      >
        <img
          src={src}
          alt={name}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      </div>
    );
  }

  return (
    <div
      className={`${SIZE_MAP[size]} shrink-0 relative rounded-xl overflow-hidden border border-red-500/40 bg-gradient-to-b from-red-800/60 via-red-950/70 to-[#090d16] flex flex-col items-center justify-end shadow-lg select-none`}
    >
      {/* Stylized Broadcast Athlete Silhouette */}
      <svg
        viewBox="0 0 120 140"
        className="w-full h-full text-slate-950/85"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="spot" cx="50%" cy="25%" r="60%">
            <stop offset="0%" stopColor="rgba(239,68,68,0.45)" />
            <stop offset="100%" stopColor="rgba(15,23,42,0)" />
          </radialGradient>
        </defs>
        <rect width="120" height="140" fill="url(#spot)" />
        <circle cx="60" cy="44" r="21" fill="rgba(15,23,42,0.88)" stroke="rgba(248,113,113,0.45)" strokeWidth="1.5" />
        <path
          d="M16 140 C18 96, 36 80, 60 80 C84 80, 102 96, 104 140 Z"
          fill="rgba(15,23,42,0.92)"
          stroke="rgba(248,113,113,0.35)"
          strokeWidth="1.5"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center pb-5">
        <span className="text-xl sm:text-2xl font-black tracking-wider text-white/90 drop-shadow">
          {getInitials(name)}
        </span>
      </div>
      <div className="absolute bottom-1.5 inset-x-1.5 text-center">
        <span className="inline-block px-2 py-0.5 rounded bg-black/60 border border-white/10 text-[9px] font-bold uppercase tracking-widest text-red-300">
          On Block
        </span>
      </div>
    </div>
  );
}
