import React from 'react';

export type StatusBadgeVariant = 'completed' | 'in_progress' | 'not_started' | 'watching' | 'idle' | 'scanning' | 'custom';

export interface StatusBadgeProps {
  status: StatusBadgeVariant | string;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  label,
  size = 'sm',
  className = ''
}) => {
  let displayLabel = label;
  let colorClass = 'bg-zinc-800 text-zinc-400 border-zinc-700';

  const normalized = status.toLowerCase();

  if (normalized === 'completed') {
    displayLabel = label || 'Completed';
    colorClass = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
  } else if (normalized === 'in_progress' || normalized === 'in progress') {
    displayLabel = label || 'In Progress';
    colorClass = 'bg-amber-500/10 text-amber-400 border-amber-500/20';
  } else if (normalized === 'not_started' || normalized === 'not started') {
    displayLabel = label || 'Not Started';
    colorClass = 'bg-zinc-800/80 text-zinc-450 border-zinc-700/50';
  } else if (normalized === 'watching') {
    displayLabel = label || 'Watching';
    colorClass = 'bg-blue-500/10 text-blue-400 border-blue-500/20';
  } else if (normalized === 'idle') {
    displayLabel = label || 'Idle';
    colorClass = 'bg-zinc-800/80 text-zinc-400 border-zinc-700';
  } else if (normalized === 'scanning') {
    displayLabel = label || 'Scanning';
    colorClass = 'bg-purple-500/10 text-purple-400 border-purple-500/20 animate-pulse';
  } else if (!label) {
    displayLabel = status;
  }

  const sizeClass = size === 'sm'
    ? 'text-[9px] px-2 py-0.5'
    : 'text-xs px-2.5 py-1';

  return (
    <span className={`font-black uppercase tracking-wider rounded-full border inline-flex items-center gap-1 ${sizeClass} ${colorClass} ${className}`}>
      {displayLabel}
    </span>
  );
};

export default StatusBadge;
