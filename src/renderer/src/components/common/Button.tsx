import React from 'react';
import { LucideIcon, Loader2 } from 'lucide-react';
import { useProfileStore } from '../../stores/useProfileStore';
import { getProfileConfig } from '../../config/profileConfig';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'icon';
  size?: 'sm' | 'md' | 'lg';
  icon?: LucideIcon;
  loading?: boolean;
  children?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  icon: Icon,
  loading = false,
  children,
  className = '',
  disabled,
  ...props
}) => {
  const activeProfile = useProfileStore((state) => state.activeProfile);
  const profileConfig = getProfileConfig(activeProfile);
  const isStudy = profileConfig.branding.type === 'education';

  const baseStyles = 'rounded-xl font-extrabold flex items-center justify-center gap-2 transition-all duration-150 active:scale-95 cursor-pointer outline-none focus:ring-2 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100';

  const sizeStyles = {
    sm: 'text-[11px] px-3 py-1.5',
    md: 'text-xs px-4 py-2',
    lg: 'text-sm px-5 py-2.5',
  };

  const primaryClass = isStudy
    ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-950/30 focus:ring-emerald-500/50'
    : 'bg-[#E50914] hover:bg-red-700 text-white shadow-lg shadow-red-950/30 focus:ring-red-500/50';

  const variantStyles = {
    primary: primaryClass,
    secondary: 'bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800 focus:ring-zinc-700',
    ghost: 'bg-transparent hover:bg-zinc-850 text-zinc-400 hover:text-white border border-transparent focus:ring-zinc-700',
    danger: 'bg-rose-900/30 hover:bg-rose-900/50 text-rose-400 border border-rose-800/40 focus:ring-rose-500/50',
    icon: 'p-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-850 rounded-xl focus:ring-zinc-700',
  };

  const style = variantStyles[variant] || variantStyles.primary;

  return (
    <button
      disabled={disabled || loading}
      className={`${baseStyles} ${variant === 'icon' ? '' : sizeStyles[size]} ${style} ${className}`}
      {...props}
    >
      {loading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
      ) : Icon ? (
        <Icon className="w-3.5 h-3.5 shrink-0" />
      ) : null}
      {children}
    </button>
  );
};

export default Button;
