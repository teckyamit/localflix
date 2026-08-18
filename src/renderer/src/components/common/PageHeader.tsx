import React from 'react';
import { LucideIcon } from 'lucide-react';
import SearchBar from './SearchBar';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  searchPlaceholder?: string;
  actions?: React.ReactNode;
  filters?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  icon: Icon,
  searchQuery,
  onSearchChange,
  searchPlaceholder,
  actions,
  filters,
  className = ''
}) => {
  return (
    <div className={`space-y-4 mb-6 ${className}`}>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {Icon && (
            <div className="p-3 bg-zinc-900 border border-zinc-800 rounded-2xl text-emerald-400 shrink-0">
              <Icon className="w-6 h-6 stroke-[2]" />
            </div>
          )}
          <div>
            <h1 className="text-2xl md:text-3xl font-black text-white font-outfit tracking-tight leading-tight">{title}</h1>
            {subtitle && <p className="text-xs text-zinc-400 font-medium mt-0.5">{subtitle}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {onSearchChange !== undefined && searchQuery !== undefined && (
            <SearchBar
              value={searchQuery}
              onChange={onSearchChange}
              placeholder={searchPlaceholder}
              className="w-full md:w-64"
            />
          )}
          {actions}
        </div>
      </div>

      {filters && (
        <div className="pt-2 border-t border-zinc-900/80 flex flex-wrap items-center gap-2">
          {filters}
        </div>
      )}
    </div>
  );
};

export default PageHeader;
