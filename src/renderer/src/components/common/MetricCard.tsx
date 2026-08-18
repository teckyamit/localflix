import React from 'react';
import { LucideIcon } from 'lucide-react';
import { useProfileStore } from '../../stores/useProfileStore';
import { getProfileConfig } from '../../config/profileConfig';

export interface MetricCardProps {
  title: string;
  value: string | number;
  subtext?: string;
  icon?: LucideIcon;
  variant?: 'emerald' | 'amber' | 'blue' | 'purple' | 'zinc' | 'accent' | 'red';
  badgeText?: string;
  className?: string;
  onClick?: () => void;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  subtext,
  icon: Icon,
  variant = 'emerald',
  badgeText,
  className = '',
  onClick
}) => {
  const activeProfile = useProfileStore((state) => state.activeProfile);
  const profileConfig = getProfileConfig(activeProfile);
  const isStudy = profileConfig.branding.type === 'education';

  const variantStyles = {
    emerald: {
      border: 'border-l-emerald-500 hover:border-emerald-500/40',
      iconBg: 'bg-emerald-500/10 text-emerald-400',
      valueText: 'text-emerald-400',
      badgeBg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    },
    amber: {
      border: 'border-l-amber-500 hover:border-amber-500/40',
      iconBg: 'bg-amber-500/10 text-amber-400',
      valueText: 'text-amber-400',
      badgeBg: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    },
    blue: {
      border: 'border-l-blue-500 hover:border-blue-500/40',
      iconBg: 'bg-blue-500/10 text-blue-400',
      valueText: 'text-blue-400',
      badgeBg: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    },
    purple: {
      border: 'border-l-purple-500 hover:border-purple-500/40',
      iconBg: 'bg-purple-500/10 text-purple-400',
      valueText: 'text-purple-400',
      badgeBg: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
    },
    accent: {
      border: isStudy ? 'border-l-emerald-500 hover:border-emerald-500/40' : 'border-l-red-500 hover:border-red-500/40',
      iconBg: isStudy ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-500',
      valueText: isStudy ? 'text-emerald-400' : 'text-red-500',
      badgeBg: isStudy ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-red-500/10 text-red-500 border-red-500/20',
    },
    red: {
      border: 'border-l-red-500 hover:border-red-500/40',
      iconBg: 'bg-red-500/10 text-red-400',
      valueText: 'text-red-400',
      badgeBg: 'bg-red-500/10 text-red-400 border-red-500/20',
    },
    zinc: {
      border: 'border-l-zinc-700 hover:border-zinc-600',
      iconBg: 'bg-zinc-800 text-zinc-400',
      valueText: 'text-white',
      badgeBg: 'bg-zinc-800 text-zinc-400 border-zinc-700',
    }
  };

  const style = variantStyles[variant] || variantStyles.emerald;

  return (
    <div
      onClick={onClick}
      className={`bg-[#141414] border border-zinc-800/80 border-l-4 ${style.border} p-4 rounded-2xl flex items-center justify-between gap-3 transition-all duration-200 ${
        onClick ? 'cursor-pointer hover:bg-[#181818] active:scale-[0.99]' : ''
      } ${className}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        {Icon && (
          <div className={`p-2.5 rounded-xl shrink-0 ${style.iconBg}`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
        <div className="min-w-0">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 truncate">{title}</p>
          <p className={`text-lg font-black font-outfit tracking-tight leading-tight mt-0.5 truncate ${style.valueText}`}>
            {value}
          </p>
          {subtext && <p className="text-[10px] font-semibold text-zinc-500 truncate mt-0.5">{subtext}</p>}
        </div>
      </div>

      {badgeText && (
        <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border shrink-0 ${style.badgeBg}`}>
          {badgeText}
        </span>
      )}
    </div>
  );
};

export default MetricCard;
