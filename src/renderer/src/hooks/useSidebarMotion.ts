import { useLayoutEffect, useRef } from 'react';
import {
  applySidebarDomState,
  SIDEBAR_ANIMATION_DURATION,
  SIDEBAR_ANIMATION_EASING,
  SIDEBAR_COLLAPSED_WIDTH,
  SIDEBAR_EXPANDED_WIDTH,
} from '../stores/useSidebarStore';

const travel = SIDEBAR_EXPANDED_WIDTH - SIDEBAR_COLLAPSED_WIDTH;
const reduced = '(prefers-reduced-motion: reduce)';

// Keep the wider content surface during the slide. Only the rail and one page
// surface move, so the grid lays out once when the wider viewport is needed.
export function sidebarMotion(rail: HTMLElement) {
  let active: Animation[] = [];
  const clear = () => {
    for (const track of active) {
      track.onfinish = null;
      track.oncancel = null;
      track.cancel();
    }
    active = [];
    rail.removeAttribute('data-sliding');
  };

  function move(collapsed: boolean, enabled: boolean) {
    const main = rail.nextElementSibling;
    const edge = rail.querySelector<HTMLElement>('[data-sidebar-edge]');
    if (!enabled || !main?.hasAttribute('data-sidebar-content') || !edge) {
      clear();
      return;
    }
    // All tracks share a document timeline. Reverse the existing tracks in place
    // so a second click never goes back to the original endpoint.
    if (active.length) {
      for (const track of active) track.reverse();
      return;
    }
    rail.setAttribute('data-sliding', '');
    const slide = (node: Element, property: string, from: string, to: string, name: string) => {
      const frames = collapsed ? [to, from] : [from, to];
      const track = node.animate(
        { [property]: frames },
        {
          id: 'sidebar-' + name,
          duration: SIDEBAR_ANIMATION_DURATION,
          easing: SIDEBAR_ANIMATION_EASING,
          fill: 'both',
        }
      );
      track.oncancel = clear;
      active.push(track);
      return track;
    };
    // Translating a fixed descendant's ancestor changes its containing block.
    // Keep dialogs and fixed toolbars viewport-relative with a positional offset.
    const fixed = main.querySelector('.fixed, dialog[open], [style*="position: fixed"]');
    const property = fixed ? 'left' : 'translate';
    const animation = slide(main, property, '0px', travel + 'px', 'content');
    // Let the moving opaque page cover the panel. The rail and page can never
    // expose a blank strip, even when a renderer frame is late.
    main.querySelectorAll('[data-sidebar-pinned]').forEach((pinned, index) => {
      slide(pinned, 'translate', '0px', -travel + 'px', 'pinned-' + index);
    });
    slide(edge, 'translate', '0px', travel + 'px', 'edge');
    animation.onfinish = () => {
      if (active.includes(animation) && animation.playState === 'finished') clear();
    };
  }
  return { move, clear };
}

export function useSidebarMotion(collapsed: boolean, enabled: boolean, profileId?: string, route?: string) {
  const ref = useRef<HTMLElement>(null);
  const motion = useRef<ReturnType<typeof sidebarMotion>>();
  const previous = useRef({ collapsed, profileId, route });
  useLayoutEffect(() => {
    const controller = sidebarMotion(ref.current!);
    motion.current = controller;
    const query = window.matchMedia(reduced);
    query.addEventListener('change', controller.clear);
    window.addEventListener('resize', controller.clear);
    return () => {
      query.removeEventListener('change', controller.clear);
      window.removeEventListener('resize', controller.clear);
      controller.clear();
    };
  }, []);
  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = { collapsed, profileId, route };
    applySidebarDomState(collapsed);
    if (!enabled || old.route !== route || old.profileId !== profileId || window.matchMedia(reduced).matches)
      motion.current?.clear();
    else if (old.collapsed !== collapsed) motion.current?.move(collapsed, true);
  }, [collapsed, enabled, profileId, route]);
  return ref;
}
