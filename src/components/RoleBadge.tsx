import type { PlayerRole } from '../engine/types';

export const ROLE_STYLES: Record<PlayerRole, string> = {
  Batsman: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  Bowler: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  'All-Rounder': 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Wicketkeeper: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
};

export function RoleBadge({
  role,
  secondaryRoles,
  size = 'sm',
}: {
  role: PlayerRole;
  secondaryRoles?: PlayerRole[];
  size?: 'sm' | 'lg';
}) {
  const sizeClass =
    size === 'lg' ? 'px-4 py-1 text-base sm:text-lg' : 'px-2.5 py-0.5 text-xs';
  const roles = [role, ...(secondaryRoles ?? []).filter((r) => r && r !== role)];

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {roles.map((r) => (
        <span
          key={r}
          className={`inline-flex items-center rounded-full font-semibold border ${sizeClass} ${ROLE_STYLES[r]}`}
        >
          {r}
        </span>
      ))}
    </span>
  );
}
