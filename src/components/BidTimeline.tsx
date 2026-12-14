import { Clock, Gavel } from 'lucide-react';
import { formatCurrency } from '../engine/auctionMath';
import type { AuctionState, BidLog, Player, Team } from '../engine/types';

interface BidTimelineProps {
  player: Player | null;
  state: AuctionState;
  bidsLog: BidLog[];
  teams: Team[];
  currencyLabel: string;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export function BidTimeline({
  player,
  state,
  bidsLog,
  teams,
  currencyLabel,
}: BidTimelineProps) {
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const playerBids = player
    ? bidsLog.filter((b) => b.playerId === player.id).slice(0, 6)
    : [];

  return (
    <div className="broadcast-panel rounded-2xl p-4 space-y-3">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-200">
        <Clock className="w-4 h-4 text-red-400" />
        Bid Timeline
      </div>

      {!player ? (
        <p className="text-xs text-slate-500 py-4 text-center">
          Timeline activates when a player enters the block.
        </p>
      ) : (
        <div className="space-y-2.5">
          {state.hammerStatus === 'sold' && (
            <div className="rounded-xl border border-emerald-500/45 bg-emerald-500/12 p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gavel className="w-4 h-4 text-emerald-400" />
                <div>
                  <div className="text-xs font-extrabold text-emerald-300">Sold</div>
                  <div className="text-[11px] text-slate-300">
                    Hammer dropped •{' '}
                    {state.leadingTeamId ? teamMap.get(state.leadingTeamId)?.name : ''}
                  </div>
                </div>
              </div>
              <span className="text-[10px] text-slate-400 tabular-nums">
                {formatTime(state.updatedAt)}
              </span>
            </div>
          )}

          {state.hammerStatus === 'unsold' && (
            <div className="rounded-xl border border-red-500/45 bg-red-500/12 p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gavel className="w-4 h-4 text-red-400" />
                <div>
                  <div className="text-xs font-extrabold text-red-300">Unsold</div>
                  <div className="text-[11px] text-slate-300">Hammer dropped</div>
                </div>
              </div>
              <span className="text-[10px] text-slate-400 tabular-nums">
                {formatTime(state.updatedAt)}
              </span>
            </div>
          )}

          {playerBids.map((b, idx) => {
            const t = teamMap.get(b.teamId);
            const isOpening = idx === playerBids.length - 1;
            return (
              <div
                key={b.id}
                className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${
                  idx === 0 && state.hammerStatus === 'bidding'
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-white/8 bg-[#0b0f18]'
                }`}
              >
                <div>
                  <div className="text-xs font-bold text-white tabular-nums">
                    {formatCurrency(b.amount, currencyLabel)}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {isOpening ? 'Opening bid' : 'Raised bid'} • {t?.name ?? 'Team'}
                  </div>
                </div>
                <span className="text-[10px] text-slate-500 tabular-nums">
                  {formatTime(b.createdAt)}
                </span>
              </div>
            );
          })}

          <div className="rounded-xl border border-white/8 bg-[#0b0f18] p-2.5 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-200">Player On Block</div>
              <div className="text-[11px] text-slate-400">{player.name}</div>
            </div>
            <span className="text-[10px] text-slate-500">{player.categorySet}</span>
          </div>
        </div>
      )}
    </div>
  );
}
