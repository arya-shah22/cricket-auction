import { useEffect, useState } from 'react';
import { getInitials } from '../engine/auctionMath';

interface AvatarBadgeProps {
  src?: string | null;
  name: string;
  colorHex?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  rounded?: 'full' | 'xl';
}

const SIZE_CLASSES: Record<NonNullable<AvatarBadgeProps['size']>, string> = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-28 w-28 text-3xl sm:h-36 sm:w-36 sm:text-4xl',
};

export function AvatarBadge({
  src,
  name,
  colorHex = '#10b981',
  size = 'md',
  rounded = 'xl',
}: AvatarBadgeProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const radius = rounded === 'full' ? 'rounded-full' : 'rounded-xl';
  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={name}
        onError={() => setImgFailed(true)}
        className={`${SIZE_CLASSES[size]} ${radius} shrink-0 object-cover border border-white/15 bg-slate-900`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      style={{
        backgroundColor: `${colorHex}22`,
        borderColor: `${colorHex}66`,
        color: colorHex,
      }}
      className={`${SIZE_CLASSES[size]} ${radius} shrink-0 border-2 flex items-center justify-center font-bold tracking-wide select-none`}
    >
      {getInitials(name)}
    </div>
  );
}
