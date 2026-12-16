import { useState } from 'react';
import { Pause, Play } from 'lucide-react';

export const DEVELOPER_CREDIT_NAME = 'Arya Ajay Shah (Moriya)';
export const DEVELOPER_CREDIT_NAME_GU = 'આર્ય અજય શાહ (મોરિયા)';
const TRACK_ITEM_INDICES = [0, 1, 2, 3] as const;

function CreditTickerItem({ clone = false }: { clone?: boolean }) {
  return (
    <span
      aria-hidden={clone || undefined}
      className={`dev-ticker-item px-8 sm:px-14 text-[11px] sm:text-xs font-medium tracking-wide text-slate-300 ${
        clone ? 'dev-ticker-clone' : ''
      }`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0"
        aria-hidden="true"
      />
      <span>Developed by</span>
      <strong className="font-extrabold text-amber-300">{DEVELOPER_CREDIT_NAME}</strong>
      <span className="text-amber-500/50" aria-hidden="true">
        |
      </span>
      <strong lang="gu" className="font-bold text-amber-200">
        {DEVELOPER_CREDIT_NAME_GU}
      </strong>
    </span>
  );
}

/**
 * Full-width top broadcast ticker crediting the developer across desktop and mobile routes.
 */
export function DeveloperCreditBar() {
  const [paused, setPaused] = useState(false);

  return (
    <div
      role="region"
      aria-label="Developer credit"
      className="dev-ticker-bar relative z-40 w-full min-h-7 sm:min-h-8 bg-[#050811] border-b border-amber-500/25 flex items-center overflow-hidden select-none shrink-0"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-6 z-10 bg-gradient-to-r from-[#050811] to-transparent"
      />

      <div className={`dev-ticker-viewport flex-1 min-w-0 overflow-hidden ${paused ? 'is-paused' : ''}`}>
        <div className="dev-ticker-track">
          <div className="dev-ticker-group">
            {TRACK_ITEM_INDICES.map((idx) => (
              <CreditTickerItem key={`a-${idx}`} clone={idx > 0} />
            ))}
          </div>

          <div className="dev-ticker-group dev-ticker-clone" aria-hidden="true">
            {TRACK_ITEM_INDICES.map((idx) => (
              <CreditTickerItem key={`b-${idx}`} />
            ))}
          </div>
        </div>
      </div>

      <div className="relative z-10 flex items-center h-full pl-5 pr-2 bg-gradient-to-l from-[#050811] via-[#050811] to-transparent">
        <button
          type="button"
          onClick={() => setPaused((prev) => !prev)}
          aria-label={paused ? 'Resume developer credit scroll' : 'Pause developer credit scroll'}
          className="h-5 w-5 rounded flex items-center justify-center text-slate-400 hover:text-amber-300 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amber-400 transition-colors cursor-pointer"
        >
          {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
        </button>
      </div>
    </div>
  );
}
