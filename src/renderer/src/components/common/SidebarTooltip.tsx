import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface TooltipCoords {
  top: number;
  left: number;
}

const TOOLTIP_GAP_PX = 10;
const VIEWPORT_MARGIN_PX = 8;
const HOVER_DELAY_MS = 120;
const ESTIMATED_TOOLTIP_HEIGHT = 32;
const ESTIMATED_TOOLTIP_MAX_WIDTH = 200;

export function clampTooltipPosition(
  anchorRect: Pick<DOMRect, 'top' | 'right' | 'height'>,
  viewportWidth: number,
  viewportHeight: number,
  tooltipWidth: number = ESTIMATED_TOOLTIP_MAX_WIDTH,
  tooltipHeight: number = ESTIMATED_TOOLTIP_HEIGHT
): TooltipCoords {
  const preferredLeft = anchorRect.right + TOOLTIP_GAP_PX;
  const maxLeft = Math.max(VIEWPORT_MARGIN_PX, viewportWidth - tooltipWidth - VIEWPORT_MARGIN_PX);
  const left = Math.min(Math.max(VIEWPORT_MARGIN_PX, preferredLeft), maxLeft);

  const centeredTop = anchorRect.top + anchorRect.height / 2 - tooltipHeight / 2;
  const maxTop = Math.max(VIEWPORT_MARGIN_PX, viewportHeight - tooltipHeight - VIEWPORT_MARGIN_PX);
  const top = Math.min(Math.max(VIEWPORT_MARGIN_PX, centeredTop), maxTop);

  return { top: Math.round(top), left: Math.round(left) };
}

interface SidebarTooltipProps {
  label: string;
  enabled: boolean;
  className?: string;
  children: React.ReactElement;
}

/**
 * Lightweight portal tooltip rendered to the right of collapsed sidebar items
 * so labels never clip behind overflow containers or leave the viewport.
 */
export default function SidebarTooltip({
  label,
  enabled,
  className = 'relative flex justify-center w-full',
  children,
}: SidebarTooltipProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    clearTimer();
    setCoords(null);
  }, [clearTimer]);

  const showNow = () => {
    if (!enabled || !wrapperRef.current || typeof window === 'undefined') return;
    const rect = wrapperRef.current.getBoundingClientRect();
    const edge=wrapperRef.current.closest('aside')?.getBoundingClientRect().right ?? rect.right;
    setCoords(clampTooltipPosition({right:Math.max(edge,rect.right),top:rect.top,height:rect.height}, window.innerWidth, window.innerHeight));
  };

  const scheduleShow = () => {
    if (!enabled) return;
    clearTimer();
    timerRef.current = setTimeout(showNow, HOVER_DELAY_MS);
  };

  useEffect(() => {
    if (!enabled) hide();
  }, [enabled, hide]);

  useEffect(() => {
    if (!coords) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll',hide,true);
    window.addEventListener('resize',hide);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll',hide,true);
      window.removeEventListener('resize',hide);
    };
  }, [coords, hide]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  return (
    <div
      ref={wrapperRef}
      className={className}
      onMouseEnter={scheduleShow}
      onMouseLeave={hide}
      onFocus={showNow}
      onBlur={hide}
      onClick={hide}
    >
      {children}
      {enabled &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            data-testid="sidebar-tooltip"
            style={{
              top: `${coords.top}px`,
              maxHeight:'calc(100vh - 16px)',
              left: `${coords.left}px`,
              backgroundColor: 'var(--tooltip-bg)',
              borderColor: 'var(--tooltip-border)',
              color: 'var(--tooltip-text)',
            }}
            className="fixed z-[70] pointer-events-none px-2.5 py-1.5 rounded-lg border text-xs font-semibold max-w-[min(200px,calc(100vw-16px))] break-words whitespace-normal shadow-xl select-none transition-opacity duration-100 motion-reduce:transition-none"
          >
            {label}
          </div>,
          document.body
        )}
    </div>
  );
}
