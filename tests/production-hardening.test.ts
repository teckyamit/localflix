import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { formatByteSize, formatPlural } from '../src/shared/format';
import { isValidMediaType, sanitizeWindowState } from '../src/main/window-state';
import { initializeStorage, restoreStorage } from '../src/main/storage';
import { APP_VERSION_INFO } from '../src/shared/version';

const require = createRequire(import.meta.url);
const pkg = require('../package.json');
const { isSafeResumeDir, PREVIEW_PREFIX } = require('../scripts/preview-1.2.0-rc1.cjs');

describe('Phase 4 production hardening & safety guarantees', () => {
  it('keeps package.json and APP_VERSION_INFO versions synchronized', () => {
    expect(pkg.version).toBe('1.2.0');
    expect(APP_VERSION_INFO.version).toBe(pkg.version);
    expect(pkg.build.nsis.deleteAppDataOnUninstall).toBe(false);
    expect(pkg.build.appId).toBe('com.localflix.app');
  });

  it('formats byte sizes across B/KB/MB/GB/TB and singular/plural counts accurately', () => {
    expect(formatByteSize(0)).toBe('0 B');
    expect(formatByteSize(-10)).toBe('0 B');
    expect(formatByteSize(Number.NaN)).toBe('0 B');
    expect(formatByteSize(512)).toBe('512 B');
    expect(formatByteSize(4096)).toBe('4 KB');
    expect(formatByteSize(4.2 * 1024 * 1024)).toBe('4.2 MB');
    expect(formatByteSize(240 * 1024 * 1024)).toBe('240 MB');
    expect(formatByteSize(2.5 * 1024 * 1024 * 1024)).toBe('2.50 GB');
    expect(formatPlural(0, 'item')).toBe('0 items');
    expect(formatPlural(1, 'item')).toBe('1 item');
    expect(formatPlural(2, 'item')).toBe('2 items');
    expect(formatPlural(1, 'folder')).toBe('1 folder');
    expect(formatPlural(3, 'folder')).toBe('3 folders');
  });

  it('validates allowed mediaType values strictly', () => {
    for (const valid of ['MOVIE', 'TV_SHOW', 'MUSIC', 'MUSIC_VIDEO', 'COURSE', 'HOME_VIDEO', 'OTHER_VIDEO']) {
      expect(isValidMediaType(valid)).toBe(true);
    }
    expect(isValidMediaType('INVALID')).toBe(false);
    expect(isValidMediaType('')).toBe(false);
    expect(isValidMediaType(null)).toBe(false);
    expect(isValidMediaType('movie')).toBe(false);
  });

  it('sanitizes window bounds, preserves maximized state, and rejects off-screen positions', () => {
    const displays = [{ x: 0, y: 0, width: 1920, height: 1080 }];
    expect(sanitizeWindowState(null, displays)).toEqual({ width: 1280, height: 850, isMaximized: false });
    expect(sanitizeWindowState({ width: 200, height: 100, x: 50, y: 50, isMaximized: true }, displays)).toEqual({
      width: 1280,
      height: 850,
      x: 50,
      y: 50,
      isMaximized: true,
    });
    // Off-screen coordinates (e.g. disconnected external monitor) drop x/y safely
    expect(sanitizeWindowState({ width: 1400, height: 900, x: 3500, y: 200, isMaximized: false }, displays)).toEqual({
      width: 1400,
      height: 900,
      isMaximized: false,
    });
    // Valid on-screen coordinates preserved
    expect(sanitizeWindowState({ width: 1366, height: 768, x: 100, y: 80, isMaximized: false }, displays)).toEqual({
      width: 1366,
      height: 768,
      x: 100,
      y: 80,
      isMaximized: false,
    });
  });

  it('refuses to overwrite a corrupted database and rejects unsafe restore fixtures without touching originals', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'LocalFlix-DBSafety-'));
    try {
      const corrupt = path.join(dir, 'corrupt.db');
      const sentinel = Buffer.from('NOT-A-SQLITE-DATABASE-BYTES');
      fs.writeFileSync(corrupt, sentinel);
      const schemaPath = path.resolve('prisma/runtime.sql');

      expect(() => initializeStorage(corrupt, schemaPath)).toThrow();
      expect(fs.readFileSync(corrupt).equals(sentinel)).toBe(true);

      // Valid DB stays untouched if restore source is invalid
      const validDb = path.join(dir, 'valid.db');
      initializeStorage(validDb, schemaPath);
      const before = fs.readFileSync(validDb);
      expect(() => restoreStorage(validDb, corrupt, schemaPath)).toThrow();
      expect(fs.readFileSync(validDb).equals(before)).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('restricts RC1 resume paths strictly to isolated %TEMP% preview directories', () => {
    const valid = path.join(os.tmpdir(), `${PREVIEW_PREFIX}clean-1234`, 'userData');
    expect(isSafeResumeDir(valid)).toBe(true);
    expect(isSafeResumeDir(path.join(process.env.APPDATA || 'C:/AppData', 'LocalFlix'))).toBe(false);
    expect(
      isSafeResumeDir(path.join(process.env.LOCALAPPDATA || 'C:/LocalAppData', 'LocalFlix-Recovery', 'sample-recovery-session'))
    ).toBe(false);
    expect(isSafeResumeDir(path.join(os.tmpdir(), 'Other-App-Dir', 'userData'))).toBe(false);
    expect(isSafeResumeDir('')).toBe(false);
  });
});
