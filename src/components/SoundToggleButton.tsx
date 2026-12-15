import { Volume2, VolumeX } from 'lucide-react';
import { unlockAudio } from '../utils/soundEffects';

interface SoundToggleButtonProps {
  enabled: boolean;
  onToggle: (next: boolean) => void;
}

export function SoundToggleButton({ enabled, onToggle }: SoundToggleButtonProps) {
  const handleClick = async () => {
    if (!enabled) {
      await unlockAudio();
      onToggle(true);
    } else {
      onToggle(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={enabled}
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition ${
        enabled
          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
          : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
      }`}
    >
      {enabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
      <span>{enabled ? 'Sound On' : 'Muted'}</span>
    </button>
  );
}
