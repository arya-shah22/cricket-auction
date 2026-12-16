import { Eye } from 'lucide-react';

interface ViewerCountBadgeProps {
  count: number;
  compact?: boolean;
  tone?: 'dark' | 'highlight';
}

/**
 * Shared live viewer count pill displayed on the Director panel, Camera view, and Public Live Stream.
 */
export function ViewerCountBadge({
  count,
  compact = false,
  tone = 'dark',
}: ViewerCountBadgeProps) {
  const safeCount = Math.max(0, Math.floor(count));
  const toneCls =
    tone === 'highlight'
      ? 'bg-rose-500/20 border-rose-400/40 text-rose-200'
      : 'bg-white/5 border-white/15 text-slate-200';

  return (
    <span
      aria-label={`${safeCount} watching live stream`}
      className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap tabular-nums ${toneCls}`}
    >
      <Eye className="w-3.5 h-3.5 text-rose-400 shrink-0" />
      <span>{safeCount}</span>
      {!compact && <span className="hidden sm:inline text-slate-300 font-semibold">watching</span>}
    </span>
  );
}
