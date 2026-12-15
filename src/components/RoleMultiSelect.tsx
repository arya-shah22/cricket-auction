import { Check } from 'lucide-react';
import { ALL_PLAYER_ROLES, type PlayerRole } from '../engine/types';
import { ROLE_STYLES } from './RoleBadge';

interface RoleMultiSelectProps {
  selectedRoles: PlayerRole[];
  onChange: (next: PlayerRole[]) => void;
  compact?: boolean;
}

/**
 * Toggle pill bar allowing organizers to select one or multiple roles for a player
 * (for example: Batsman + Wicketkeeper). Always preserves at least one selected role.
 */
export function RoleMultiSelect({
  selectedRoles,
  onChange,
  compact = false,
}: RoleMultiSelectProps) {
  const toggleRole = (clicked: PlayerRole) => {
    const exists = selectedRoles.includes(clicked);
    if (exists) {
      if (selectedRoles.length <= 1) return;
      onChange(selectedRoles.filter((r) => r !== clicked));
      return;
    }
    onChange([...selectedRoles, clicked]);
  };

  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Select player roles">
      {ALL_PLAYER_ROLES.map((r) => {
        const active = selectedRoles.includes(r);
        return (
          <button
            key={r}
            type="button"
            aria-pressed={active}
            onClick={() => toggleRole(r)}
            className={`inline-flex items-center gap-1 rounded-lg border font-semibold cursor-pointer transition ${
              compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
            } ${
              active
                ? `${ROLE_STYLES[r]} shadow-sm ring-1 ring-white/25`
                : 'bg-[#070a10] border-white/12 text-slate-400 hover:text-slate-200 hover:border-white/25'
            }`}
          >
            {active && <Check className="w-3 h-3 shrink-0" />}
            <span>{r}</span>
          </button>
        );
      })}
    </div>
  );
}
