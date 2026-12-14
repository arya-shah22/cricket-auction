import { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';

export function CountdownBadge({ timerEndsAt }: { timerEndsAt: string | null }) {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!timerEndsAt) {
      setSecondsLeft(null);
      return;
    }

    const update = () => {
      const diff = Math.max(
        0,
        Math.ceil((new Date(timerEndsAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(diff);
    };

    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [timerEndsAt]);

  if (secondsLeft === null) return null;

  const urgent = secondsLeft <= 5;
  return (
    <div
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-bold tabular-nums border ${
        urgent
          ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse'
          : 'bg-slate-800/90 text-slate-200 border-slate-700'
      }`}
    >
      <Timer className="w-4 h-4" />
      <span>{secondsLeft}s</span>
    </div>
  );
}
