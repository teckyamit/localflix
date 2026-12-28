import type { DetailedScanProgress as Progress, PipelineState } from './media-contracts';

const labels: Record<PipelineState, string> = {
  IDLE: 'Idle',
  QUEUED: 'Queued',
  PREPARING: 'Preparing',
  DISCOVERING: 'Scanning folder',
  SCANNING: 'Scanning folder',
  EXTRACTING_METADATA: 'Reading video information',
  UPDATING_DATABASE: 'Saving videos',
  SYNCING_PLAYLIST: 'Updating playlist',
  GENERATING_THUMBNAILS: 'Generating thumbnails',
  FINALIZING: 'Finalizing',
  WATCHING_FOLDER: 'Watching folder',
  COMPLETED: 'Completed',
  FAILED: 'Failed',
  PAUSED: 'Paused',
  CANCELLED: 'Cancelled',
  RETRYING: 'Retrying',
};
export function activeScan(p: Progress) {
  return (
    !!p.status &&
    !['IDLE', 'FAILED', 'CANCELLED', 'COMPLETED', 'WATCHING_FOLDER'].includes(p.status)
  );
}
export function acceptsScan(previous: Progress, p: Progress, profileId: string) {
  if (!profileId || p.profileId !== profileId || !p.sessionId || !p.folderId || !p.sequence)
    return false;
  if (previous.profileId !== profileId) return true;
  if ((previous.sequence ?? 0) >= p.sequence) return false;
  return (
    previous.sessionId !== p.sessionId || (activeScan(previous) && previous.folderId === p.folderId)
  );
}
const count = (n?: number) => (Number.isFinite(n) ? Math.max(0, n ?? 0) : 0);
export function scanDisplay(p: Progress) {
  const status = p.status ?? 'IDLE',
    stage = p.stage ?? status;
  const thumbs = stage === 'GENERATING_THUMBNAILS';
  const found = count(p.videosFound ?? p.total);
  const processed = count(p.metadataProcessed ?? p.current);
  const failed = count(p.thumbnailsFailed);
  const skipped = count(p.thumbnailsSkipped);
  const total = thumbs ? count(p.thumbnailsQueued) : found;
  const done = thumbs ? count(p.thumbnailsGenerated) + failed + skipped : processed;
  const known = thumbs || p.discoveryComplete;
  const ratio = total > 0 ? Math.min(1, done / total) : 0;
  const measured =
    activeScan(p) &&
    known &&
    (thumbs || stage === 'EXTRACTING_METADATA' || stage === 'SCANNING') &&
    total > 0;
  const percent = status === 'COMPLETED' ? 100 : measured ? Math.floor(100 * ratio) : null;
  const label =
    p.waitingForPlayback && activeScan(p) && status !== 'PAUSED'
      ? 'Waiting for playback to pause'
      : labels[status];
  const text = thumbs
    ? Math.min(done, total) + ' / ' + total + ' thumbnails'
    : p.committed
      ? found + ' videos scanned'
      : known
        ? processed + ' / ' + found + ' videos'
        : found + ' found · ' + processed + ' read';
  return {
    label,
    text,
    percent,
    percentText: percent === null ? '' : percent + '%',
    failed,
    skipped,
    thumbs,
  };
}

export function scanCard(
  folder: {
    id: string;
    totalFiles: number;
    totalSize: number;
    lastScan?: string | null;
    status?: string;
  },
  p: Progress,
  profileId?: string
) {
  const active =
    activeScan(p) && p.folderId === folder.id && !!profileId && profileId === p.profileId;
  const saved = !!folder.lastScan || folder.totalFiles > 0 || folder.totalSize > 0;
  const found = count(p.videosFound ?? p.total);
  const fileCount = (n: number) => n + (n === 1 ? ' file' : ' files');
  const files = !active
    ? fileCount(folder.totalFiles)
    : p.committed
      ? fileCount(found)
      : p.discoveryComplete
        ? count(p.metadataProcessed ?? p.current) + ' / ' + fileCount(found)
        : found
          ? found + ' found'
          : saved
            ? fileCount(folder.totalFiles)
            : '…';
  const bytes = active && p.committed ? p.totalBytes : !saved ? undefined : folder.totalSize;
  const state = folder.status;
  return {
    active,
    files,
    bytes,
    label: active
      ? scanDisplay(p).label
      : state === 'ERROR' || state === 'FAILED'
        ? 'Failed'
        : state === 'COMPLETED'
          ? 'Completed'
          : 'Idle',
  };
}
