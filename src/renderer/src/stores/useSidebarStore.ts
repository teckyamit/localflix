import { create } from 'zustand';

export const SIDEBAR_STORAGE_KEY = 'localflix_sidebar_collapsed_v1';
export const SIDEBAR_EXPANDED_WIDTH = 220;
export const SIDEBAR_COLLAPSED_WIDTH = 72;
export const SIDEBAR_AUTO_COLLAPSE_BREAKPOINT = 960;

export function readSidebarCollapsed(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeSidebarCollapsed(collapsed: boolean): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? 'true' : 'false');
  } catch {
    // Ignore storage quota or sandbox errors cleanly
  }
}

function applySidebarDomState(collapsed: boolean): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-sidebar-collapsed', collapsed ? 'true' : 'false');
}

export function resolveEffectiveCollapsed(
  persistedCollapsed: boolean,
  isNarrowWindow: boolean,
  legacyCompactMode: boolean = false
): boolean {
  return persistedCollapsed || isNarrowWindow || legacyCompactMode;
}

export function getSidebarWidthPx(collapsed: boolean): number {
  return collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_EXPANDED_WIDTH;
}

export interface SidebarStoreState {
  isSidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;
}

const initialCollapsed = readSidebarCollapsed();
applySidebarDomState(initialCollapsed);

/**
 * Single source of truth for global persistent sidebar collapse state.
 * Intentionally shared across all profiles (Entertainment & Study) and never
 * reset by navigation, profile switches, folder scans, playlist sync, or playback.
 */
export const useSidebarStore = create<SidebarStoreState>((set) => ({
  isSidebarCollapsed: initialCollapsed,

  setSidebarCollapsed: (collapsed) => {
    const next = Boolean(collapsed);
    writeSidebarCollapsed(next);
    applySidebarDomState(next);
    set({ isSidebarCollapsed: next });
  },

  toggleSidebar: () => {
    set((state) => {
      const next = !state.isSidebarCollapsed;
      writeSidebarCollapsed(next);
      applySidebarDomState(next);
      return { isSidebarCollapsed: next };
    });
  },
}));
