import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GraduationCap, ListMusic, MoreVertical, Plus, Search, X } from 'lucide-react';
import { SIDEBAR_COLLAPSED_WIDTH, SIDEBAR_PANEL_GAP } from '../../stores/useSidebarStore';
import type { Playlist } from '../../stores/useMediaStore';
import { PlaylistCoverCollage } from '../../pages/Playlists';
import { formatPlaylistSubtitle, getSubjectColorTheme } from '../../utils/mediaUtils';

export const QUICK_PLAYLISTS_WIDTH = 300;
export const QUICK_PLAYLISTS_MIN_WIDTH = 220;
export const QUICK_PLAYLISTS_MAX_HEIGHT_RATIO = 0.72;
export const QUICK_PLAYLISTS_MIN_HEIGHT = 200;
export const QUICK_PLAYLISTS_SEARCH_THRESHOLD = 5;

const PANEL_GAP_PX = SIDEBAR_PANEL_GAP;
const VIEWPORT_MARGIN_PX = 8;
const HEADER_CLEARANCE_PX = 80;
const BASE_PANEL_CHROME_HEIGHT = 128;
const SEARCH_ROW_HEIGHT = 46;
const PLAYLIST_ROW_HEIGHT = 58;
const EMPTY_BODY_HEIGHT = 140;

export interface QuickPlaylistsLayout {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

/**
 * Single source of truth for sidebar playlist ordering, shared between
 * the expanded sidebar section and the collapsed Quick Playlists panel.
 */
export function orderSidebarPlaylists(playlists: Playlist[], savedOrderRaw: string | null): Playlist[] {
  const list = [...playlists];
  if (savedOrderRaw) {
    try {
      const orderIds: unknown = JSON.parse(savedOrderRaw);
      if (Array.isArray(orderIds)) {
        list.sort((a, b) => {
          const idxA = orderIds.indexOf(a.id);
          const idxB = orderIds.indexOf(b.id);
          if (idxA !== -1 && idxB !== -1) return idxA - idxB;
          if (idxA !== -1) return -1;
          if (idxB !== -1) return 1;
          return a.name.localeCompare(b.name);
        });
        return list;
      }
    } catch {
      // Fallback to default sorting when stored order JSON is invalid
    }
  }

  return list.sort((a, b) => {
    if (a.isPinned && !b.isPinned) return -1;
    if (!a.isPinned && b.isPinned) return 1;
    return a.name.localeCompare(b.name);
  });
}

export function shouldShowQuickPlaylistSearch(playlistCount: number): boolean {
  return playlistCount > QUICK_PLAYLISTS_SEARCH_THRESHOLD;
}

export function filterPlaylistsByQuery(playlists: Playlist[], query: string): Playlist[] {
  const normalizedQuery = query.normalize('NFC').trim().toLocaleLowerCase();
  if (!normalizedQuery) return playlists;
  return playlists.filter((playlist) =>
    playlist.name.normalize('NFC').toLocaleLowerCase().includes(normalizedQuery)
  );
}

export function hasRenderablePlaylistArtwork(playlist: Playlist): boolean {
  if (typeof localStorage !== 'undefined') {
    try {
      if (localStorage.getItem(`playlist-cover-${playlist.id}`)) return true;
    } catch {
      // Ignore storage access errors
    }
  }
  return Boolean(
    playlist.videos?.some((entry) => Boolean(entry.video?.posterPath || entry.video?.thumbnail))
  );
}

export function estimateQuickPlaylistsHeight(visibleCount: number, hasSearch: boolean): number {
  const bodyHeight = visibleCount > 0 ? visibleCount * PLAYLIST_ROW_HEIGHT : EMPTY_BODY_HEIGHT;
  return BASE_PANEL_CHROME_HEIGHT + (hasSearch ? SEARCH_ROW_HEIGHT : 0) + bodyHeight;
}

/**
 * Computes viewport-aware floating coordinates directly right of the collapsed
 * sidebar rail, shifting upward when space below the trigger is limited.
 */
export function computeQuickPlaylistsPosition(
  anchorRect: Pick<DOMRect, 'top' | 'bottom' | 'right' | 'height'>,
  viewportWidth: number,
  viewportHeight: number,
  estimatedHeight: number = 420
): QuickPlaylistsLayout {
  const availableWidth = Math.max(120, viewportWidth - VIEWPORT_MARGIN_PX * 2);
  const width = Math.min(
    QUICK_PLAYLISTS_WIDTH,
    Math.max(Math.min(QUICK_PLAYLISTS_MIN_WIDTH, availableWidth), availableWidth)
  );

  const maxAllowedHeight = Math.max(120, viewportHeight - VIEWPORT_MARGIN_PX * 2);
  const maxHeight = Math.min(
    maxAllowedHeight,
    Math.max(
      Math.min(QUICK_PLAYLISTS_MIN_HEIGHT, maxAllowedHeight),
      Math.round(viewportHeight * QUICK_PLAYLISTS_MAX_HEIGHT_RATIO)
    )
  );

  const effectiveHeight = Math.min(Math.max(120, estimatedHeight), maxHeight);
  const preferredLeft = anchorRect.right + PANEL_GAP_PX;
  const maxLeft = Math.max(VIEWPORT_MARGIN_PX, viewportWidth - width - VIEWPORT_MARGIN_PX);
  const left = Math.min(Math.max(VIEWPORT_MARGIN_PX, preferredLeft), maxLeft);

  const maxTop = Math.max(VIEWPORT_MARGIN_PX, viewportHeight - effectiveHeight - VIEWPORT_MARGIN_PX);
  const minTop = Math.min(
    maxTop,
    Math.max(
      VIEWPORT_MARGIN_PX,
      viewportHeight >= 460 ? HEADER_CLEARANCE_PX : VIEWPORT_MARGIN_PX
    )
  );

  let top = anchorRect.top;
  if (top + effectiveHeight > viewportHeight - VIEWPORT_MARGIN_PX) {
    top = anchorRect.bottom - effectiveHeight;
  }
  top = Math.min(Math.max(minTop, top), maxTop);

  return {
    top: Math.round(top),
    left: Math.round(left),
    width: Math.round(width),
    maxHeight: Math.round(maxHeight),
  };
}

interface QuickPlaylistsPanelProps {
  isOpen: boolean;
  anchorRef: React.RefObject<HTMLButtonElement | null>;
  playlists: Playlist[];
  selectedPlaylistId: string | null;
  isOnPlaylistsRoute: boolean;
  isStudyProfile: boolean;
  isKidsProfile: boolean;
  viewAllLabel: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSelectPlaylist: (playlistId: string) => void;
  onCreatePlaylist: () => void;
  onViewAll: () => void;
  onOpenContextMenu: (e: React.MouseEvent<HTMLButtonElement>, playlist: Playlist) => void;
  onClose: (restoreFocus?: boolean) => void;
  isContextMenuOpen: boolean;
  onCloseContextMenu: () => void;
}

export default function QuickPlaylistsPanel({
  isOpen,
  anchorRef,
  playlists,
  selectedPlaylistId,
  isOnPlaylistsRoute,
  isStudyProfile,
  isKidsProfile,
  viewAllLabel,
  searchQuery,
  onSearchChange,
  onSelectPlaylist,
  onCreatePlaylist,
  onViewAll,
  onOpenContextMenu,
  onClose,
  isContextMenuOpen,
  onCloseContextMenu,
}: QuickPlaylistsPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<QuickPlaylistsLayout>({
    top: HEADER_CLEARANCE_PX,
    left: SIDEBAR_COLLAPSED_WIDTH + PANEL_GAP_PX,
    width: QUICK_PLAYLISTS_WIDTH,
    maxHeight: 500,
  });

  const showSearch = shouldShowQuickPlaylistSearch(playlists.length);
  const filteredPlaylists = useMemo(
    () => (showSearch ? filterPlaylistsByQuery(playlists, searchQuery) : playlists),
    [playlists, searchQuery, showSearch]
  );

  const recomputeLayout = useCallback(() => {
    if (typeof window === 'undefined' || !anchorRef.current) return;
    const btnRect = anchorRef.current.getBoundingClientRect();
    // Anchor horizontally to the collapsed sidebar rail edge (shared with the profile menu)
    const railRect = anchorRef.current.closest('#app-sidebar-nav')?.getBoundingClientRect();
    const anchorRect = {
      top: btnRect.top,
      bottom: btnRect.bottom,
      right: railRect ? railRect.right : btnRect.right,
      height: btnRect.height,
    };
    // Anchor height against full profile playlist count so typing in search never shifts the input
    const estimated = estimateQuickPlaylistsHeight(playlists.length, showSearch);
    setLayout(computeQuickPlaylistsPosition(anchorRect, window.innerWidth, window.innerHeight, estimated));
  }, [anchorRef, playlists.length, showSearch]);

  useEffect(() => {
    if (!isOpen) return undefined;
    recomputeLayout();
    window.addEventListener('resize', recomputeLayout);
    return () => window.removeEventListener('resize', recomputeLayout);
  }, [isOpen, recomputeLayout]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      // Preserve panel when interacting with a portaled playlist context menu
      if (target.closest?.('[data-context-menu="true"]')) return;
      onClose(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isContextMenuOpen) {
        onCloseContextMenu();
        return;
      }
      e.preventDefault();
      onClose(true);
    };
    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, anchorRef, isContextMenuOpen, onClose, onCloseContextMenu]);

  if (!isOpen || typeof document === 'undefined') return null;

  const accentBorderClass = isStudyProfile
    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
    : isKidsProfile
      ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
      : 'bg-accent-subtle border-accent/40 text-app-text';

  const footerAccentClass = isStudyProfile
    ? 'text-emerald-400 hover:bg-emerald-500/10'
    : isKidsProfile
      ? 'text-amber-400 hover:bg-amber-500/10'
      : 'text-accent hover:bg-accent-subtle';

  const focusRingClass = isStudyProfile
    ? 'focus-visible:ring-emerald-400'
    : isKidsProfile
      ? 'focus-visible:ring-amber-400'
      : 'focus-visible:ring-accent';

  return createPortal(
    <div
      ref={panelRef}
      id="quick-playlists-panel"
      data-testid="quick-playlists-panel"
      role="dialog"
      aria-modal="false"
      aria-label="Quick Playlists"
      style={{
        top: `${layout.top}px`,
        left: `${layout.left}px`,
        width: `${layout.width}px`,
        maxHeight: `${layout.maxHeight}px`,
      }}
      className="fixed z-[45] flex flex-col overflow-hidden rounded-2xl bg-app-surface border border-app-border shadow-2xl text-app-text font-sans"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-app-border-subtle shrink-0">
        <span className="text-[11px] font-black uppercase tracking-wider text-zinc-400">
          My Playlists
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="quick-playlists-create"
            onClick={onCreatePlaylist}
            title="Create Playlist"
            aria-label="Create Playlist"
            className={`w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-app-text hover:bg-zinc-800/70 transition-colors focus:outline-none focus-visible:ring-2 ${focusRingClass}`}
          >
            <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="quick-playlists-close"
            onClick={() => onClose(true)}
            title="Close Quick Playlists"
            aria-label="Close Quick Playlists"
            className={`w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-app-text hover:bg-zinc-800/70 transition-colors focus:outline-none focus-visible:ring-2 ${focusRingClass}`}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Conditional local search */}
      {showSearch && (
        <div className="px-3 pt-2.5 pb-1 shrink-0">
          <div className="relative flex items-center">
            <Search
              className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              data-testid="quick-playlists-search"
              aria-label="Search playlists"
              placeholder="Search playlists..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className={`w-full pl-8 pr-7 py-1.5 rounded-lg bg-app-input border border-app-border text-xs text-app-text placeholder-zinc-500 focus:outline-none focus:ring-2 ${focusRingClass}`}
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear playlist search"
                onClick={() => onSearchChange('')}
                className="w-5 h-5 rounded flex items-center justify-center text-zinc-500 hover:text-app-text absolute right-1.5 transition-colors"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Scrollable list or empty states */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-2 space-y-1">
        {playlists.length === 0 ? (
          <div
            data-testid="quick-playlists-empty"
            className="flex flex-col items-center justify-center text-center py-6 px-3 gap-2.5"
          >
            <div className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-500">
              {isStudyProfile ? (
                <GraduationCap className="w-5 h-5" aria-hidden="true" />
              ) : (
                <ListMusic className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <p className="text-xs font-semibold text-zinc-400">No playlists yet</p>
            <button
              type="button"
              onClick={onCreatePlaylist}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors focus:outline-none focus-visible:ring-2 ${focusRingClass} ${
                isStudyProfile
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                  : 'bg-accent-subtle border-accent/40 text-app-text hover:bg-accent'
              }`}
            >
              Create Playlist
            </button>
          </div>
        ) : filteredPlaylists.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-6 px-3 gap-2">
            <p className="text-xs font-semibold text-zinc-400">No matching playlists</p>
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="text-[11px] font-semibold text-zinc-300 hover:text-app-text underline underline-offset-2"
            >
              Clear search
            </button>
          </div>
        ) : (
          filteredPlaylists.map((playlist, idx) => {
            const isActive =
              selectedPlaylistId === playlist.id ||
              (isOnPlaylistsRoute && !selectedPlaylistId && idx === 0);
            const showCollage = !isStudyProfile && hasRenderablePlaylistArtwork(playlist);
            const subjectTheme = isStudyProfile ? getSubjectColorTheme(playlist.name) : null;

            return (
              <div
                key={playlist.id}
                data-testid="quick-playlist-row"
                data-active={isActive ? 'true' : 'false'}
                className={`group flex items-center gap-1 rounded-xl border transition-colors ${
                  isActive
                    ? accentBorderClass
                    : 'border-transparent hover:bg-zinc-900/70 text-zinc-300 hover:text-app-text'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectPlaylist(playlist.id)}
                  title={playlist.name}
                  aria-current={isActive ? 'true' : undefined}
                  className={`flex-1 min-w-0 flex items-center gap-2.5 p-2 rounded-xl text-left focus:outline-none focus-visible:ring-2 ${focusRingClass}`}
                >
                  {showCollage ? (
                    <PlaylistCoverCollage
                      videos={playlist.videos || []}
                      size="small"
                      playlistId={playlist.id}
                      playlistName={playlist.name}
                    />
                  ) : (
                    <div
                      className={`w-10 h-10 rounded-lg border shrink-0 flex items-center justify-center ${
                        isStudyProfile && subjectTheme
                          ? `bg-gradient-to-br ${subjectTheme.gradient} ${subjectTheme.borderColor} ${subjectTheme.textColor}`
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      {isStudyProfile ? (
                        <GraduationCap className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <ListMusic className="w-4 h-4" aria-hidden="true" />
                      )}
                    </div>
                  )}

                  <div className="flex-1 min-w-0 flex flex-col justify-center">
                    <span className="text-xs font-bold truncate text-app-text">
                      {playlist.name}
                    </span>
                    <span className="text-[10px] text-zinc-400 mt-0.5 font-semibold truncate">
                      {formatPlaylistSubtitle(playlist.videos, isStudyProfile)}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="quick-playlist-more"
                  aria-label={`Playlist options for ${playlist.name}`}
                  title="Playlist options"
                  onClick={(e) => onOpenContextMenu(e, playlist)}
                  className={`w-7 h-7 mr-1 shrink-0 rounded-lg flex items-center justify-center text-zinc-500 hover:text-app-text hover:bg-zinc-800/80 opacity-80 group-hover:opacity-100 focus-visible:opacity-100 transition-colors focus:outline-none focus-visible:ring-2 ${focusRingClass}`}
                >
                  <MoreVertical className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Footer action */}
      <div className="px-2 py-2 border-t border-app-border-subtle shrink-0">
        <button
          type="button"
          data-testid="quick-playlists-view-all"
          onClick={onViewAll}
          className={`w-full py-2 px-3 rounded-xl text-xs font-bold text-center transition-colors focus:outline-none focus-visible:ring-2 ${focusRingClass} ${footerAccentClass}`}
        >
          {viewAllLabel}
        </button>
      </div>
    </div>,
    document.body
  );
}