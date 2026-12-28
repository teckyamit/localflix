import { describe, it, expect } from 'vitest';
import type { DetailedScanProgress } from '../src/shared/media-contracts';
import { acceptsScan, activeScan, scanCard, scanDisplay } from '../src/shared/scan-progress';

const scan: DetailedScanProgress = {
  current: 59,
  total: 59,
  folderId: 'net',
  profileId: 'study',
  sessionId: 'b',
  sequence: 8,
  status: 'GENERATING_THUMBNAILS',
  committed: true,
  thumbnailsGenerated: 42,
  thumbnailsQueued: 59,
  totalBytes: 200,
};
const net = { id: 'net', totalFiles: 0, totalSize: 0 };
describe('scoped scan events', () => {
  it.each([111, 2])('keeps %i idle files and their persisted bytes', (totalFiles) => {
    const card = scanCard({ id: 'other', totalFiles, totalSize: 9843 }, scan, 'study');
    expect(card).toEqual({
      active: false,
      files: totalFiles + ' files',
      bytes: 9843,
      label: 'Idle',
    });
  });
  it('shows committed counts only for the current folder and profile', () => {
    expect(scanCard(net, scan, 'study')).toEqual({
      active: true,
      files: '59 files',
      bytes: 200,
      label: 'Generating thumbnails',
    });
    expect(scanCard(net, scan, 'other').active).toBe(false);
    expect(acceptsScan(scan, { ...scan, profileId: 'other', sequence: 9 }, 'study')).toBe(false);
  });
  it('rejects late snapshots, duplicate updates and mismatched folders', () => {
    expect(acceptsScan(scan, { ...scan, sequence: 7, sessionId: 'a' }, 'study')).toBe(false);
    expect(acceptsScan(scan, scan, 'study')).toBe(false);
    expect(acceptsScan(scan, { ...scan, sequence: 9, folderId: 'other' }, 'study')).toBe(false);
    expect(
      acceptsScan(scan, { ...scan, sequence: 9, folderId: 'other', sessionId: 'c' }, 'study')
    ).toBe(true);
  });
  it.each(['FAILED', 'CANCELLED', 'COMPLETED'] as const)(
    'ends %s without lingering badges',
    (status) => {
      const terminal = { ...scan, status };
      expect(activeScan(terminal)).toBe(false);
      expect(acceptsScan(terminal, { ...scan, sequence: 9 }, 'study')).toBe(false);
      expect(scanCard(net, terminal, 'study').active).toBe(false);
      expect(scanDisplay(terminal).percent).toBe(status === 'COMPLETED' ? 100 : null);
    }
  );
});
describe('stage progress', () => {
  it('keeps unknown totals and sizes indeterminate and preserves saved size', () => {
    const discovering: DetailedScanProgress = {
      ...scan,
      current: 0,
      total: 0,
      status: 'DISCOVERING',
      committed: false,
    };
    expect(scanDisplay(discovering).percent).toBeNull();
    expect(scanCard(net, discovering, 'study').bytes).toBeUndefined();
    expect(scanCard({ ...net, totalSize: 22 }, discovering, 'study').bytes).toBe(22);
    expect(scanDisplay({ ...discovering, status: 'COMPLETED' }).percent).toBe(100);
  });
  it('separates a complete metadata stage from thumbnail work', () => {
    expect(
      scanDisplay({ ...scan, status: 'EXTRACTING_METADATA', discoveryComplete: true }).percent
    ).toBe(100);
    expect(scanDisplay({ ...scan, status: 'SYNCING_PLAYLIST' }).percent).toBeNull();
    expect(scanDisplay(scan)).toMatchObject({ percent: 71, text: '42 / 59 thumbnails' });
  });
  it('counts failures and skips as settled, excludes hits and clamps late results', () => {
    const settled = { ...scan, thumbnailsFailed: 10, thumbnailsSkipped: 7, cacheHits: 111 };
    expect(scanDisplay(settled)).toMatchObject({ percent: 100, failed: 10, skipped: 7 });
    expect(scanDisplay({ ...settled, thumbnailsGenerated: 60 }).percent).toBe(100);
  });
  it('distinguishes playback deferral and manual pause', () => {
    const waiting = { ...scan, waitingForPlayback: true };
    expect(scanDisplay(waiting).label).toBe('Waiting for playback to pause');
    expect(scanDisplay({ ...waiting, status: 'PAUSED', stage: scan.status })).toMatchObject({
      label: 'Paused',
      percent: 71,
    });
  });
});
