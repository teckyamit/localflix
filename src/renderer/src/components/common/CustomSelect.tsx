import React, { useState, useRef, useEffect, useCallback, useMemo, useId } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { useProfileStore } from '../../stores/useProfileStore';
import { getProfileConfig } from '../../config/profileConfig';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  description?: string;
  disabled?: boolean;
}

export interface CustomSelectProps<T extends string = string> {
  options: (SelectOption<T> | T)[];
  value: T;
  onChange: (value: T) => void;
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  align?: 'left' | 'right';
  disabled?: boolean;
  icon?: React.ReactNode;
  ariaLabel?: string;
}

export default function CustomSelect<T extends string = string>({
  options,
  value,
  onChange,
  placeholder = 'Select option...',
  className = '',
  buttonClassName = '',
  menuClassName = '',
  align = 'left',
  disabled = false,
  icon,
  ariaLabel = 'Select option'
}: CustomSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxRef = useRef<HTMLUListElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const id = useId();

  const activeProfile = useProfileStore((state) => state.activeProfile);
  const profileConfig = useMemo(() => getProfileConfig(activeProfile), [activeProfile]);
  const isStudy = profileConfig.branding.type === 'education';

  // Normalize options array into SelectOption format
  const normalizedOptions: SelectOption<T>[] = useMemo(() => {
    return options.map((opt) => {
      if (typeof opt === 'string') {
        return { value: opt as T, label: opt };
      }
      return opt;
    });
  }, [options]);

  const selectedOption = normalizedOptions.find((opt) => opt.value === value);

  // Accent styling based on profile
  const activeAccentText = isStudy ? 'text-emerald-400' : 'text-red-400';
  const activeAccentBg = isStudy ? 'bg-emerald-500/10' : 'bg-red-500/10';

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isOpen]);

  // Set initial focused index when dropdown opens
  useEffect(() => {
    if (isOpen) {
      const idx = normalizedOptions.findIndex((opt) => opt.value === value);
      setFocusedIndex(idx >= 0 ? idx : 0);
    }
  }, [isOpen, normalizedOptions, value]);

  // Scroll focused option into view during keyboard navigation
  useEffect(() => {
    if (isOpen && focusedIndex >= 0 && listboxRef.current) {
      const item = listboxRef.current.children[focusedIndex] as HTMLElement;
      if (item) {
        item.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [focusedIndex, isOpen]);

  const handleToggle = () => {
    if (!disabled) {
      setIsOpen((prev) => !prev);
    }
  };

  const handleSelect = useCallback(
    (optionValue: T) => {
      onChange(optionValue);
      setIsOpen(false);
      triggerRef.current?.focus();
    },
    [onChange]
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;

    switch (e.key) {
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (!isOpen) {
          setIsOpen(true);
        } else if (focusedIndex >= 0 && focusedIndex < normalizedOptions.length) {
          const opt = normalizedOptions[focusedIndex];
          if (!opt.disabled) {
            handleSelect(opt.value);
          }
        }
        break;

      case 'ArrowDown':
        e.preventDefault();
        if (!isOpen) {
          setIsOpen(true);
        } else {
          setFocusedIndex((prev) => (prev + 1) % normalizedOptions.length);
        }
        break;

      case 'ArrowUp':
        e.preventDefault();
        if (!isOpen) {
          setIsOpen(true);
        } else {
          setFocusedIndex((prev) => (prev - 1 + normalizedOptions.length) % normalizedOptions.length);
        }
        break;

      case 'Escape':
      case 'Tab':
        if (isOpen) {
          setIsOpen(false);
          triggerRef.current?.focus();
        }
        break;

      case 'Home':
        if (isOpen) {
          e.preventDefault();
          setFocusedIndex(0);
        }
        break;

      case 'End':
        if (isOpen) {
          e.preventDefault();
          setFocusedIndex(normalizedOptions.length - 1);
        }
        break;

      default:
        break;
    }
  };

  return (
    <div ref={containerRef} className={`relative inline-block text-left ${className}`}>
      {/* Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        id={`select-trigger-${id}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        className={`w-full bg-[#121212] hover:bg-[#181818] border border-zinc-850 hover:border-zinc-700 text-xs font-bold text-white px-3.5 py-2 rounded-xl flex items-center justify-between gap-2 transition-all duration-150 outline-none focus:ring-2 ${
          isStudy ? 'focus:ring-emerald-500/40 focus:border-emerald-500/50' : 'focus:ring-red-500/40 focus:border-red-500/50'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${buttonClassName}`}
      >
        <div className="flex items-center gap-2 truncate">
          {icon && <span className="text-zinc-400 shrink-0">{icon}</span>}
          <span className="truncate">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </div>
        <ChevronDown className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180 text-white' : ''}`} />
      </button>

      {/* Dropdown Menu Popover */}
      {isOpen && (
        <ul
          ref={listboxRef}
          id={`select-menu-${id}`}
          role="listbox"
          aria-labelledby={`select-trigger-${id}`}
          tabIndex={-1}
          onKeyDown={handleKeyDown}
          className={`absolute z-50 mt-1.5 min-w-[200px] max-h-60 overflow-y-auto bg-[#181818]/95 backdrop-blur-xl border border-zinc-800 shadow-2xl rounded-xl p-1 text-xs select-none custom-scrollbar transition-all duration-150 animate-fade-in ${
            align === 'right' ? 'right-0' : 'left-0'
          } ${menuClassName}`}
        >
          {normalizedOptions.map((option, idx) => {
            const isSelected = option.value === value;
            const isFocused = idx === focusedIndex;

            return (
              <li
                key={option.value}
                id={`option-${id}-${idx}`}
                role="option"
                aria-selected={isSelected}
                aria-disabled={option.disabled}
                onClick={() => !option.disabled && handleSelect(option.value)}
                onMouseEnter={() => setFocusedIndex(idx)}
                className={`px-3 py-2 rounded-lg flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  option.disabled
                    ? 'opacity-40 cursor-not-allowed text-zinc-600'
                    : isSelected
                    ? `${activeAccentBg} ${activeAccentText} font-black`
                    : isFocused
                    ? 'bg-zinc-800/80 text-white font-bold'
                    : 'text-zinc-300 hover:text-white hover:bg-zinc-800/50 font-medium'
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  {option.icon && <span className="shrink-0">{option.icon}</span>}
                  <div className="flex flex-col min-w-0">
                    <span className="truncate">{option.label}</span>
                    {option.description && (
                      <span className="text-[10px] text-zinc-500 font-normal truncate">{option.description}</span>
                    )}
                  </div>
                </div>

                {isSelected && <Check className={`w-3.5 h-3.5 shrink-0 ${activeAccentText}`} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
