import { formatCurrency, formatPlayerRoles } from '../engine/auctionMath';
import type { Player } from '../engine/types';

interface PlayerComparisonTableProps {
  players: Player[];
  currencyLabel: string;
}

export function PlayerComparisonTable({ players, currencyLabel }: PlayerComparisonTableProps) {
  const compared = players.slice(0, 3);
  if (compared.length === 0) {
    return (
      <div className="p-6 text-center text-xs text-slate-400">
        No players available to compare.
      </div>
    );
  }

  const maxMatches = Math.max(...compared.map((p) => p.stats.matches ?? 0));
  const maxRuns = Math.max(...compared.map((p) => p.stats.runs ?? 0));
  const maxWickets = Math.max(...compared.map((p) => p.stats.wickets ?? 0));
  const maxSr = Math.max(...compared.map((p) => p.stats.strikeRate ?? 0));

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs border-collapse">
        <thead>
          <tr className="border-b border-white/10 text-slate-400">
            <th className="py-2.5 px-3 font-semibold">Attribute</th>
            {compared.map((p) => (
              <th key={p.id} className="py-2.5 px-3 font-bold text-white min-w-[120px]">
                <div className="truncate">{p.name}</div>
                <div className="text-[10px] font-normal text-slate-400">
                  {formatPlayerRoles(p)} • {p.categorySet}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5 tabular-nums">
          <tr>
            <td className="py-2 px-3 text-slate-400">Base Price</td>
            {compared.map((p) => (
              <td key={p.id} className="py-2 px-3 font-semibold text-amber-300">
                {formatCurrency(p.basePrice, currencyLabel)}
              </td>
            ))}
          </tr>
          <tr>
            <td className="py-2 px-3 text-slate-400">T20 Matches</td>
            {compared.map((p) => (
              <td
                key={p.id}
                className={`py-2 px-3 font-semibold ${
                  (p.stats.matches ?? 0) === maxMatches && maxMatches > 0
                    ? 'bg-emerald-500/10 text-emerald-300'
                    : 'text-slate-200'
                }`}
              >
                {p.stats.matches ?? '—'}
              </td>
            ))}
          </tr>
          <tr>
            <td className="py-2 px-3 text-slate-400">Runs</td>
            {compared.map((p) => (
              <td
                key={p.id}
                className={`py-2 px-3 font-semibold ${
                  (p.stats.runs ?? 0) === maxRuns && maxRuns > 0
                    ? 'bg-emerald-500/10 text-emerald-300'
                    : 'text-slate-200'
                }`}
              >
                {p.stats.runs ?? '—'}
              </td>
            ))}
          </tr>
          <tr>
            <td className="py-2 px-3 text-slate-400">Wickets</td>
            {compared.map((p) => (
              <td
                key={p.id}
                className={`py-2 px-3 font-semibold ${
                  (p.stats.wickets ?? 0) === maxWickets && maxWickets > 0
                    ? 'bg-emerald-500/10 text-emerald-300'
                    : 'text-slate-200'
                }`}
              >
                {p.stats.wickets ?? '—'}
              </td>
            ))}
          </tr>
          <tr>
            <td className="py-2 px-3 text-slate-400">Economy</td>
            {compared.map((p) => (
              <td key={p.id} className="py-2 px-3 font-semibold text-slate-200">
                {p.stats.economy ?? '—'}
              </td>
            ))}
          </tr>
          <tr>
            <td className="py-2 px-3 text-slate-400">Strike Rate</td>
            {compared.map((p) => (
              <td
                key={p.id}
                className={`py-2 px-3 font-semibold ${
                  (p.stats.strikeRate ?? 0) === maxSr && maxSr > 0
                    ? 'bg-emerald-500/10 text-emerald-300'
                    : 'text-slate-200'
                }`}
              >
                {p.stats.strikeRate ?? '—'}
              </td>
            ))}
          </tr>
          <tr>
            <td className="py-2 px-3 text-slate-400">Best</td>
            {compared.map((p) => (
              <td key={p.id} className="py-2 px-3 font-semibold text-slate-200">
                {p.stats.best ?? '—'}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
