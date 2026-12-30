import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
import { checkPreviewAction, checkPreviewDirectory } from '../src/main/real-preview';

vi.mock('electron', () => ({ app: {} }));

describe('real library preview isolation', () => {
  let base: string;
  let session: string;
  let data: string;
  beforeEach(() => {
    base = fs.realpathSync.native(
      fs.mkdtempSync(path.join(os.tmpdir(), 'LocalFlix-preview-guard-'))
    );
    session = path.join(base, 'Session-unittest');
    data = path.join(session, 'Data');
    fs.mkdirSync(data, { recursive: true });
  });
  afterEach(() => {
    if (
      path.basename(base).startsWith('LocalFlix-preview-guard-') &&
      path.dirname(base) === fs.realpathSync.native(os.tmpdir())
    )
      fs.rmSync(base, { recursive: true });
  });
  it('fails closed on the wrong root, absent session marker, incompatible DB or active watchers', () => {
    expect(() => checkPreviewDirectory(base, path.join(base, 'LocalFlix'))).toThrow();
    const file = path.join(data, 'database.db');
    const db = new DatabaseSync(file);
    try {
      db.exec('CREATE TABLE Folder(watcherEnabled INTEGER)');
      expect(() => checkPreviewDirectory(base, data)).toThrow();
      fs.writeFileSync(
        path.join(session, 'real-library.json'),
        JSON.stringify({ kind: 'localflix-real-v1', id: path.basename(session) })
      );
      expect(() => checkPreviewDirectory(base, data)).toThrow();
      db.exec('PRAGMA user_version=3; INSERT INTO Folder VALUES (1)');
      expect(() => checkPreviewDirectory(base, data)).toThrow();
      db.exec('UPDATE Folder SET watcherEnabled=0');
      expect(() => checkPreviewDirectory(base, data)).not.toThrow();
    } finally {
      db.close();
    }
  });
  it('allows private playback and playlist work while blocking external or destructive actions', () => {
    for (const key of [
      'store:save-progress',
      'playlist:sequence',
      'media:get-library',
      'workspace:art',
    ])
      expect(() => checkPreviewAction(key, undefined)).not.toThrow();
    for (const key of [
      'folder:delete',
      'media:scan-folder',
      'duplicates:action',
      'db:restore',
      'settings:set-startup',
      'app:reset',
      'playlist:export',
      'missing-files:relink',
      'future:write',
    ])
      expect(() => checkPreviewAction(key, undefined)).toThrow(/disabled/);
    expect(() => checkPreviewAction('workspace:documents', 'test.pdf')).toThrow(/disabled/);
    const update = { autoScan: true, startupScan: true };
    checkPreviewAction('settings:update', update);
    expect(update).toEqual({ autoScan: false, startupScan: false });
  });
});
