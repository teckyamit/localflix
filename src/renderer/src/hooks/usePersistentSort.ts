import { useState, useEffect, useCallback } from 'react';

/**
 * Custom hook to manage persistent sort options per storageKey and with a global fallback.
 * Whenever a user selects a sort option or direction, it fixes/saves it as the default.
 */
export function usePersistentSort<T extends string>(
  storageKey: string,
  defaultOption: T,
  defaultAsc: boolean = true,
  profileId?: string | { id?: string } | null,
  isolated = false
) {
  const profileKey = typeof profileId === 'object' && profileId !== null ? (profileId.id || 'entertainment') : (profileId || 'entertainment');
  const effectiveKey = `${profileKey}-${storageKey}`;

  const [sortOption, setSortOptionState] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(`localflix-sort-option-${effectiveKey}`);
      if (saved) return saved as T;
      const globalSaved = isolated ? null : localStorage.getItem(`localflix-sort-option-default-${defaultOption}`);
      if (globalSaved) return globalSaved as T;
    } catch (e) {
      console.warn('Failed to read sort option from localStorage', e);
    }
    return defaultOption;
  });

  const [sortAsc, setSortAscState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(`localflix-sort-asc-${effectiveKey}`);
      if (saved !== null) return saved === 'true';
      const globalSaved = isolated ? null : localStorage.getItem('localflix-sort-asc-default');
      if (globalSaved !== null) return globalSaved === 'true';
    } catch (e) {
      console.warn('Failed to read sort asc from localStorage', e);
    }
    return defaultAsc;
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`localflix-sort-option-${effectiveKey}`);
      if (saved) {
        setSortOptionState(saved as T);
      } else {
        const globalSaved = isolated ? null : localStorage.getItem(`localflix-sort-option-default-${defaultOption}`);
        if (globalSaved) {
          setSortOptionState(globalSaved as T);
        } else {
          setSortOptionState(defaultOption);
        }
      }

      const savedAsc = localStorage.getItem(`localflix-sort-asc-${effectiveKey}`);
      if (savedAsc !== null) {
        setSortAscState(savedAsc === 'true');
      } else {
        const globalSaved = isolated ? null : localStorage.getItem('localflix-sort-asc-default');
        if (globalSaved !== null) {
          setSortAscState(globalSaved === 'true');
        } else {
          setSortAscState(defaultAsc);
        }
      }
    } catch (e) {
      console.warn('Error reading persistent sort state:', e);
    }
  }, [isolated, effectiveKey, defaultOption, defaultAsc]);

  const setSortOption = useCallback(
    (option: T) => {
      setSortOptionState(option);
      try {
        localStorage.setItem(`localflix-sort-option-${effectiveKey}`, option);
        if(!isolated)localStorage.setItem(`localflix-sort-option-default-${defaultOption}`, option);
      } catch (e) {
        console.warn('Failed to write sort option to localStorage', e);
      }
    },
    [isolated, effectiveKey, defaultOption]
  );

  const setSortAsc = useCallback(
    (asc: boolean | ((prev: boolean) => boolean)) => {
      setSortAscState((prev) => {
        const next = typeof asc === 'function' ? asc(prev) : asc;
        try {
          localStorage.setItem(`localflix-sort-asc-${effectiveKey}`, String(next));
          if(!isolated)localStorage.setItem('localflix-sort-asc-default', String(next));
        } catch (e) {
          console.warn('Failed to write sort asc to localStorage', e);
        }
        return next;
      });
    },
    [isolated, effectiveKey]
  );

  return { sortOption, setSortOption, sortAsc, setSortAsc };
}
