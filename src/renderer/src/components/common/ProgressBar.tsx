import React from 'react';
import { useProfileStore } from '../../stores/useProfileStore';
import { getProfileConfig } from '../../config/profileConfig';

export interface ProgressBarProps {
  progress: number; // 0 - 100
  label?: string;
  showPercentage?: boolean;
  variant?: 'emerald' | 'amber' | 'blue' | 'purple' | 'accent';
  height?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  progress,
  label,
  showPercentage = true,
  variant = 'emerald',
  height = 'md',
  className = ''
}) => {
  const activeProfile = useProfileStore((state) => state.activeProfile);
  const profileConfig = getProfileConfig(activeProfile);
  const isStudy = profileConfig.branding.type === 'education';

  const clampedProgress = Math.min(100, Math.max(0, Math.round(progress)));

  const variantColors = {
    emerald: 'bg-emerald-500',
    amber: 'bg-amber-500',
    blue: 'bg-blue-500',
    purple: 'bg-purple-500',
    accent: isStudy ? 'bg-emerald-500' : 'bg-red-600',
  };

  const heightClasses = {
    sm: 'h-1',
    md: 'h-1.5',
    lg: 'h-2.5',
  };

  const barColor = variantColors[variant] || variantColors.emerald;

  return (
    <div className={`w-full space-y-1 ${className}`}>
      {(label || showPercentage) && (
        <div className="flex items-center justify-between text-xs font-extrabold">
          {label && <span className="text-zinc-400 uppercase text-[9px] tracking-wider">{label}</span>}
          {showPercentage && (
            <span className={`text-[10px] font-mono font-bold ${variant === 'amber' ? 'text-amber-400' : isStudy ? 'text-emerald-400' : 'text-red-400'}`}>
              {clampedProgress}%
            </span>
          )}
        </div>
      )}
      <div className={`w-full bg-zinc-900 rounded-full ${heightClasses[height]} overflow-hidden border border-zinc-850/40`}>
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${clampedProgress}%` }}
        />
      </div>
    </div>
  );
};

export default ProgressBar;
