import React from 'react';
import { LucideIcon } from 'lucide-react';
import { useProfileStore } from '../../stores/useProfileStore';
import { getProfileConfig } from '../../config/profileConfig';

export interface FilterChipProps {
  label: string;
  count?: number | null;
  active: boolean;
  onClick: () => void;
  icon?: LucideIcon;
  variant?: 'emerald' | 'amber' | 'blue' | 'purple' | 'rose' | 'zinc';
  className?: string;
}

export const FilterChip: React.FC<FilterChipProps> = ({
  label,
  count,
  active,
  onClick,
  icon: Icon,
  variant = 'emerald',
  className = ''
}) => {
  const activeProfile = useProfileStore((state) => state.activeProfile);
  const profileConfig = getProfileConfig(activeProfile);
  const isStudy = profileConfig.branding.type === 'education';

  const activeStyles = {
    emerald: isStudy
      ? 'bg-emerald-600 text-white border-transparent shadow-md shadow-emerald-950/20'
      : 'bg-emerald-600/10 border-emerald-500/30 text-emerald-400',
    amber: 'bg-amber-600/10 border-amber-500/30 text-amber-400',
    blue: 'bg-blue-600/10 border-blue-500/30 text-blue-400',
    purple: 'bg-purple-600/10 border-purple-500/30 text-purple-400',
    rose: 'bg-rose-600/10 border-rose-500/30 text-rose-400',
    zinc: 'bg-zinc-800 border-zinc-700 text-zinc-200',
  };

  const defaultActive = isStudy
    ? 'bg-emerald-600 text-white border-transparent'
    : 'bg-[#E50914] text-white border-transparent';

  const appliedActiveStyle = active
    ? activeStyles[variant] || defaultActive
    : 'border-zinc-800/80 text-zinc-400 hover:border-zinc-700 hover:text-white bg-transparent';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-all duration-150 active:scale-95 cursor-pointer ${appliedActiveStyle} ${className}`}
    >
      {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
      <span>{label}</span>
      {count !== undefined && count !== null && (
        <span className="text-[10px] opacity-75 font-mono font-semibold">({count})</span>
      )}
    </button>
  );
};

export default FilterChip;
