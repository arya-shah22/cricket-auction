import type { Player } from '../engine/types';

interface PlayerRadarChartProps {
  player: Player;
}

const AXES = [
  { key: 'bowling', label: 'Bowling' },
  { key: 'form', label: 'Form' },
  { key: 'economy', label: 'Economy' },
  { key: 'fielding', label: 'Fielding' },
  { key: 'fitness', label: 'Fitness' },
  { key: 'experience', label: 'Experience' },
] as const;

export function PlayerRadarChart({ player }: PlayerRadarChartProps) {
  const radar = player.stats.radar ?? {
    batting: 70,
    bowling: 65,
    form: 75,
    experience: 72,
    fitness: 80,
    fielding: 74,
  };

  const values: Record<string, number> = {
    bowling: player.role === 'Batsman' || player.role === 'Wicketkeeper' ? radar.batting : radar.bowling,
    form: radar.form,
    economy: player.role === 'Batsman' || player.role === 'Wicketkeeper' ? radar.batting : Math.min(95, Math.round(100 - (player.stats.economy ?? 7.5) * 2 + 10)),
    fielding: radar.fielding,
    fitness: radar.fitness,
    experience: radar.experience,
  };

  const labels =
    player.role === 'Batsman' || player.role === 'Wicketkeeper'
      ? ['Batting', 'Form', 'Strike Rate', 'Fielding', 'Fitness', 'Experience']
      : AXES.map((a) => a.label);

  const cx = 110;
  const cy = 95;
  const maxR = 62;

  const pointAt = (index: number, pct: number) => {
    const angle = (Math.PI * 2 * index) / 6 - Math.PI / 2;
    const r = (pct / 100) * maxR;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)] as const;
  };

  const rings = [25, 50, 75, 100];
  const avgPoints = AXES.map((_, i) => pointAt(i, 66).join(',')).join(' ');
  const playerPoints = AXES.map((a, i) => pointAt(i, values[a.key] ?? 70).join(',')).join(' ');

  return (
    <div className="rounded-xl bg-[#0b0f18] border border-white/10 p-3 flex flex-col justify-between">
      <div className="text-xs font-bold text-slate-200 truncate mb-1">
        Player Insights — {player.name}
      </div>
      <svg viewBox="0 0 220 190" className="w-full max-w-[230px] mx-auto overflow-visible">
        {rings.map((ring) => {
          const pts = AXES.map((_, i) => pointAt(i, ring).join(',')).join(' ');
          return (
            <polygon
              key={ring}
              points={pts}
              fill="none"
              stroke="rgba(148,163,184,0.18)"
              strokeWidth="1"
            />
          );
        })}

        {AXES.map((_, i) => {
          const [x, y] = pointAt(i, 100);
          return (
            <line
              key={i}
              x1={cx}
              y1={cy}
              x2={x}
              y2={y}
              stroke="rgba(148,163,184,0.16)"
              strokeWidth="1"
            />
          );
        })}

        {/* League Average */}
        <polygon
          points={avgPoints}
          fill="rgba(148, 163, 184, 0.14)"
          stroke="rgba(148, 163, 184, 0.45)"
          strokeWidth="1.2"
        />

        {/* Active Player */}
        <polygon
          points={playerPoints}
          fill="rgba(220, 38, 38, 0.28)"
          stroke="#ef4444"
          strokeWidth="2"
        />

        {AXES.map((a, i) => {
          const [lx, ly] = pointAt(i, 125);
          const val = values[a.key] ?? 70;
          return (
            <g key={a.key}>
              <text
                x={lx}
                y={ly - 3}
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="8.5"
                fontWeight="600"
              >
                {labels[i]}
              </text>
              <text
                x={lx}
                y={ly + 7}
                textAnchor="middle"
                fill="#f8fafc"
                fontSize="9"
                fontWeight="700"
              >
                {val}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="flex items-center justify-center gap-4 text-[10px] text-slate-400 mt-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-red-500" />
          {player.name}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-slate-400" />
          League Avg.
        </span>
      </div>
    </div>
  );
}
