/**
 * Pure main-process validation and window-bounds sanitization helpers.
 * Kept Electron-free so Vitest can verify edge cases directly.
 */
export interface WindowState {
  width: number;
  height: number;
  x?: number;
  y?: number;
  isMaximized?: boolean;
}

export interface DisplayWorkArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const ALLOWED_MEDIA_TYPES = new Set([
  'MOVIE',
  'TV_SHOW',
  'MUSIC',
  'MUSIC_VIDEO',
  'COURSE',
  'HOME_VIDEO',
  'OTHER_VIDEO',
]);

export function isValidMediaType(value: unknown): value is string {
  return typeof value === 'string' && ALLOWED_MEDIA_TYPES.has(value);
}

export function sanitizeWindowState(
  raw: unknown,
  workAreas: DisplayWorkArea[],
  minWidth = 1024,
  minHeight = 700
): WindowState {
  const defaultState: WindowState = { width: 1280, height: 850, isMaximized: false };
  if (!raw || typeof raw !== 'object') return defaultState;
  const candidate = raw as Record<string, unknown>;
  const width =
    typeof candidate.width === 'number' && Number.isFinite(candidate.width) && candidate.width >= minWidth
      ? Math.round(candidate.width)
      : defaultState.width;
  const height =
    typeof candidate.height === 'number' && Number.isFinite(candidate.height) && candidate.height >= minHeight
      ? Math.round(candidate.height)
      : defaultState.height;
  const isMaximized = Boolean(candidate.isMaximized);

  if (
    typeof candidate.x !== 'number' ||
    typeof candidate.y !== 'number' ||
    !Number.isFinite(candidate.x) ||
    !Number.isFinite(candidate.y)
  ) {
    return { width, height, isMaximized };
  }

  const x = Math.round(candidate.x);
  const y = Math.round(candidate.y);
  const visibleOnAnyDisplay = workAreas.some(
    (area) =>
      x + 120 > area.x &&
      x < area.x + area.width - 120 &&
      y + 80 > area.y &&
      y < area.y + area.height - 80
  );
  if (!visibleOnAnyDisplay) {
    return { width, height, isMaximized };
  }
  return { width, height, x, y, isMaximized };
}
