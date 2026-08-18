import React from 'react';
import { Search, X } from 'lucide-react';
import { useProfileStore } from '../../stores/useProfileStore';
import { getProfileConfig } from '../../config/profileConfig';

export interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChange,
  placeholder,
  className = '',
  autoFocus = false
}) => {
  const activeProfile = useProfileStore((state) => state.activeProfile);
  const profileConfig = getProfileConfig(activeProfile);
  const isStudy = profileConfig.branding.type === 'education';

  const defaultPlaceholder = profileConfig.labels.searchPlaceholder;

  return (
    <div className={`relative w-full ${className}`}>
      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500 shrink-0" />
      <input
        type="text"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder || defaultPlaceholder}
        className={`w-full bg-[#121212] border border-zinc-850 hover:border-zinc-700 text-xs font-bold text-white placeholder-zinc-500 rounded-xl py-2 pl-10 pr-8 outline-none transition-all duration-150 ${
          isStudy
            ? 'focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500/50'
            : 'focus:ring-2 focus:ring-red-500/30 focus:border-red-500/50'
        }`}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white p-1 transition-colors"
          title="Clear search"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

export default SearchBar;
