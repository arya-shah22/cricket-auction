import { useState } from 'react';
import { Plus, X } from 'lucide-react';

interface SponsorsEditorProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
}

export function parseSponsorList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function SponsorsEditor({
  value,
  onChange,
  placeholder = 'Add sponsor name (e.g. ABC Group)',
}: SponsorsEditorProps) {
  const [draft, setDraft] = useState('');
  const sponsors = parseSponsorList(value);

  const commitDraft = () => {
    const incoming = parseSponsorList(draft);
    if (incoming.length === 0) return;
    const merged = [...sponsors];
    for (const item of incoming) {
      if (!merged.some((s) => s.toLowerCase() === item.toLowerCase())) {
        merged.push(item);
      }
    }
    onChange(merged.join(', '));
    setDraft('');
  };

  const removeAt = (idx: number) => {
    const next = sponsors.filter((_, i) => i !== idx);
    onChange(next.join(', '));
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraft();
            }
          }}
          placeholder={placeholder}
          className="flex-1 rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-xs text-white focus:border-red-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={commitDraft}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add
        </button>
      </div>
      {sponsors.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {sponsors.map((s, idx) => (
            <span
              key={`${s}-${idx}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30"
            >
              {s}
              <button
                type="button"
                onClick={() => removeAt(idx)}
                className="text-amber-200/70 hover:text-white cursor-pointer"
                aria-label={`Remove ${s}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
