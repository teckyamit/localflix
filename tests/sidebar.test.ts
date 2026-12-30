import { describe, expect, it, beforeEach, vi } from 'vitest';
import {
  SIDEBAR_ANIMATION_DURATION,
  SIDEBAR_ANIMATION_EASING,
  SIDEBAR_AUTO_COLLAPSE_BREAKPOINT,
  SIDEBAR_COLLAPSED_WIDTH,
  SIDEBAR_EXPANDED_WIDTH,
  SIDEBAR_STORAGE_KEY,
  getSidebarWidthPx,
  readSidebarCollapsed,
  resolveEffectiveCollapsed,
  useSidebarStore,
} from '../src/renderer/src/stores/useSidebarStore';
import { sidebarMotion } from '../src/renderer/src/hooks/useSidebarMotion';
import { clampTooltipPosition } from '../src/renderer/src/components/common/SidebarTooltip';
import { getProfileConfig } from '../src/renderer/src/config/profileConfig';
import { switchAppearance } from '../src/renderer/src/stores/useAppearanceStore';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => {
      map.clear();
    },
  };
}

describe('Global collapsible sidebar store & layout helpers', () => {
  const storage = createMemoryStorage();

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', storage);
    useSidebarStore.setState({ isSidebarCollapsed: false });
  });

  it('defaults to expanded and persists collapse/expand toggles safely', () => {
    expect(readSidebarCollapsed()).toBe(false);
    expect(getSidebarWidthPx(false)).toBe(SIDEBAR_EXPANDED_WIDTH);
    expect(getSidebarWidthPx(true)).toBe(SIDEBAR_COLLAPSED_WIDTH);
    expect(SIDEBAR_EXPANDED_WIDTH).toBe(220);
    expect(SIDEBAR_ANIMATION_DURATION).toBe(155);
    expect(SIDEBAR_ANIMATION_EASING).toBe('cubic-bezier(0.2, 0, 0, 1)');
    expect(SIDEBAR_COLLAPSED_WIDTH).toBe(72);
    expect(SIDEBAR_AUTO_COLLAPSE_BREAKPOINT).toBe(960);

    useSidebarStore.getState().toggleSidebar();
    expect(useSidebarStore.getState().isSidebarCollapsed).toBe(true);
    expect(storage.getItem(SIDEBAR_STORAGE_KEY)).toBe('true');
    expect(readSidebarCollapsed()).toBe(true);

    // Rapid repeated toggles settle deterministically in valid boolean state
    for (let i = 0; i < 7; i++) {
      useSidebarStore.getState().toggleSidebar();
    }
    expect(useSidebarStore.getState().isSidebarCollapsed).toBe(false);
    expect(storage.getItem(SIDEBAR_STORAGE_KEY)).toBe('false');
  });

  it('falls back safely to expanded when stored value is missing or invalid', () => {
    expect(readSidebarCollapsed()).toBe(false);
    storage.setItem(SIDEBAR_STORAGE_KEY, '{corrupted');
    expect(readSidebarCollapsed()).toBe(false);
    storage.setItem(SIDEBAR_STORAGE_KEY, '1');
    expect(readSidebarCollapsed()).toBe(false);
    storage.setItem(SIDEBAR_STORAGE_KEY, 'TRUE');
    expect(readSidebarCollapsed()).toBe(false);
    storage.setItem(SIDEBAR_STORAGE_KEY, 'true');
    expect(readSidebarCollapsed()).toBe(true);
  });

  it('applies temporary narrow-window collapse without overwriting persisted state', () => {
    useSidebarStore.getState().setSidebarCollapsed(false);
    expect(resolveEffectiveCollapsed(false, true, false)).toBe(true);
    expect(resolveEffectiveCollapsed(false, false, false)).toBe(false);
    expect(resolveEffectiveCollapsed(true, false, false)).toBe(true);
    expect(resolveEffectiveCollapsed(false, false, true)).toBe(true);
    expect(storage.getItem(SIDEBAR_STORAGE_KEY)).toBe('false');
  });

  it('preserves global sidebar preference across profile switches', () => {
    useSidebarStore.getState().setSidebarCollapsed(true);
    switchAppearance('entertainment-profile-id');
    expect(useSidebarStore.getState().isSidebarCollapsed).toBe(true);
    expect(readSidebarCollapsed()).toBe(true);

    switchAppearance('study-profile-id');
    expect(useSidebarStore.getState().isSidebarCollapsed).toBe(true);
    expect(readSidebarCollapsed()).toBe(true);
  });

  it('clamps right-side tooltip coordinates strictly inside the viewport', () => {
    const mid = clampTooltipPosition({ top: 120, right: 72, height: 44 }, 1280, 720, 140, 32);
    expect(mid.left).toBe(82);
    expect(mid.top).toBe(126);

    const nearBottom = clampTooltipPosition({ top: 705, right: 72, height: 44 }, 1280, 720, 140, 32);
    expect(nearBottom.top).toBeLessThanOrEqual(720 - 32 - 8);

    const nearTop = clampTooltipPosition({ top: -10, right: 72, height: 20 }, 1280, 720, 140, 32);
    expect(nearTop.top).toBeGreaterThanOrEqual(8);

    const narrow = clampTooltipPosition({ top: 100, right: 72, height: 44 }, 200, 720, 160, 32);
    expect(narrow.left).toBeLessThanOrEqual(200 - 160 - 8);
  });

  it('keeps Entertainment and Study profile navigation destinations isolated and intact', () => {
    const ent = getProfileConfig(
      { id: 'ent', name: 'Entertainment', avatar: '🎬', isDefault: false, kind: 'entertainment' },
      null
    );
    expect(ent.nav.home).toBe(true);
    expect(ent.nav.movies).toBe(true);
    expect(ent.nav.tvShows).toBe(true);
    expect(ent.nav.music).toBe(true);
    expect(ent.nav.search).toBe(true);
    expect(ent.nav.library).toBe(true);
    expect(ent.nav.playlists).toBe(true);
    expect(ent.nav.tags).toBe(true);
    expect(ent.nav.statistics).toBe(true);
    expect(ent.nav.settings).toBe(true);
    expect(ent.nav.learningHub).toBe(false);

    const study = getProfileConfig(
      { id: 'study', name: 'Study', avatar: '📚', isDefault: true, kind: 'study' },
      null
    );
    expect(study.nav.home).toBe(true);
    expect(study.nav.search).toBe(true);
    expect(study.nav.library).toBe(true);
    expect(study.nav.playlists).toBe(true);
    expect(study.nav.learningHub).toBe(true);
    expect(study.nav.tags).toBe(true);
    expect(study.nav.statistics).toBe(true);
    expect(study.nav.settings).toBe(true);
    expect(study.nav.movies).toBe(false);
    expect(study.nav.tvShows).toBe(false);
    expect(study.nav.music).toBe(false);
    expect(study.labels.library).toBe('Course Library');
    expect(study.labels.playlists).toBe('Learning Paths');
  });
});

describe('Sidebar motion lifecycle', () => {
  function setup(fixed = false) {
    const tracks: {
      reverse: ReturnType<typeof vi.fn>;
      cancel: ReturnType<typeof vi.fn>;
      onfinish: (() => void) | null;
      playState: string;
    }[] = [];
    const animate = vi.fn((_frames: Keyframe[], _timing: KeyframeAnimationOptions) => {
      const track = { reverse: vi.fn(), cancel: vi.fn(), onfinish: null, playState: 'running' };
      tracks.push(track);
      return track;
    });
    const rail = {
      nextElementSibling: {
        querySelectorAll: () => [{ animate }],
        animate,
        hasAttribute: () => true,
        querySelector: (selector: string) => selector.startsWith('.fixed') && fixed,
      },
      querySelector: () => ({ animate }),
      setAttribute: vi.fn(),
      removeAttribute: vi.fn(),
    };
    return { tracks, rail, animate, controller: sidebarMotion(rail as unknown as HTMLElement) };
  }

  it('reverses three synchronized tracks in place and releases all on completion', () => {
    const { controller, tracks, animate, rail } = setup();
    for (let i = 0; i < 30; i++) controller.move(i % 2 === 0, true);
    expect(animate).toHaveBeenCalledTimes(3);
    expect(animate.mock.calls[0][0]).toEqual({ translate: ['148px', '0px'] });
    for (const [, timing] of animate.mock.calls) expect(timing.duration).toBe(155);
    tracks[0].playState = 'finished';
    tracks[0].onfinish!();
    for (const track of tracks) {
      expect(track.reverse).toHaveBeenCalledTimes(29);
      expect(track.cancel).toHaveBeenCalledOnce();
      expect(track.onfinish).toBeNull();
    }
    expect(rail.removeAttribute).toHaveBeenCalledWith('data-sliding');
  });

  it('skips disabled motion and ignores stale completions after cleanup or unmount', () => {
    const { controller, tracks } = setup();
    controller.move(true, false);
    expect(tracks).toHaveLength(0);
    controller.move(false, true);
    const stale = tracks[0].onfinish!;
    controller.clear();
    controller.move(true, true);
    tracks[0].playState = 'finished';
    stale();
    expect(tracks[3].cancel).not.toHaveBeenCalled();
    controller.clear();
    controller.clear();
    for (const track of tracks) expect(track.cancel).toHaveBeenCalledOnce();
  });

  it('keeps fixed children viewport-relative', () => {
    const { controller, animate } = setup(true);
    controller.move(false, true);
    expect(animate.mock.calls[0][0]).toEqual({ left: ['0px', '148px'] });
    controller.clear();
  });
});
