import { expect, it, vi } from 'vitest';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
const temporary = () => mkdtempSync(path.join(os.tmpdir(), 'LocalFlix-isolation-'));

it('keeps CLI commands and repeated seeds away from archives and inherited URLs', () => {
  const dir = temporary();
  const unused = path.join(dir, 'database.db');
  const schema = readFileSync('prisma/schema.prisma', 'utf8');
  expect(schema).toMatch(/url\s*=\s*"file:\.\/sandbox\.db"/);
  for (const name of ['seed.js', 'sandbox.cjs', 'runtime.sql']) {
    copyFileSync(path.join('prisma', name), path.join(dir, name));
  }
  const seed = () =>
    execFileSync(process.execPath, ['seed.js'], {
      cwd: dir,
      env: { ...process.env, DATABASE_URL: 'file:' + unused },
      windowsHide: true,
    });
  seed();
  const file = path.join(dir, 'sandbox.db');
  const db = new DatabaseSync(file);
  try {
    db.exec("UPDATE Settings SET language='hi'");
    seed();
    expect(db.prepare('SELECT language FROM Settings').get()?.language).toBe('hi');
  } finally {
    db.close();
  }
  expect(existsSync(unused)).toBe(false);
  expect(existsSync(path.join(dir, 'dev.db'))).toBe(false);
});

it('starts unpackaged Electron with private session storage and an empty development library', async () => {
  const root = temporary();
  mkdirSync(path.join(root, 'prisma'));
  copyFileSync('prisma/runtime.sql', path.join(root, 'prisma', 'runtime.sql'));
  const paths: Record<string, string> = { appData: root, userData: path.join(root, 'LocalFlix') };
  const app = {
    isPackaged: false,
    getAppPath: () => root,
    getPath: (key: string) => paths[key],
    setPath: (key: string, value: string) => {
      paths[key] = value;
    },
  };
  vi.doMock('electron', () => ({ app }));
  vi.doMock('@prisma/client', () => ({
    PrismaClient: class {
      constructor(public options: { datasourceUrl: string }) {}
      $connect = vi.fn();
      settings = { findFirst: vi.fn() };
      video = { findFirst: vi.fn() };
    },
  }));
  try {
    const runtime = await import('../src/main/db');
    const dir = path.join(root, 'LocalFlix-Development');
    expect(paths.userData).toBe(dir);
    expect(paths.sessionData).toBe(dir);
    expect(runtime.databaseFile).toBe(path.join(dir, 'development.db'));
    expect(runtime.prisma).toMatchObject({
      options: { datasourceUrl: 'file:' + runtime.databaseFile },
    });
    await runtime.initializeAndVerifyDatabaseSchema();
    const db = new DatabaseSync(runtime.databaseFile, { readOnly: true });
    try {
      expect(db.prepare('SELECT COUNT(*) AS n FROM Video').get()?.n).toBe(0);
    } finally {
      db.close();
    }
    expect(existsSync(path.join(root, 'LocalFlix'))).toBe(false);
  } finally {
    vi.doUnmock('electron');
    vi.doUnmock('@prisma/client');
    vi.resetModules();
  }
});
