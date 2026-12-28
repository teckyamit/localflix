import { PrismaClient } from '@prisma/client';
import path from 'node:path';
import fs from 'node:fs';
import { app } from 'electron';
import { initializeStorage } from './storage';

// Isolate Chromium storage, notes, search history and thumbnail writes as well as SQLite.
if (!app.isPackaged) {
  const sandbox = path.join(app.getPath('appData'), 'LocalFlix-Development');
  fs.mkdirSync(sandbox, { recursive: true });
  app.setPath('userData', sandbox);
  app.setPath('sessionData', sandbox);
}
const directory = app.getPath('userData');
export const databaseFile = path.join(directory, app.isPackaged ? 'database.db' : 'development.db');
export const schemaFile = path.join(app.getAppPath(), 'prisma', 'runtime.sql');
if (app.isPackaged) {
  process.env.PRISMA_QUERY_ENGINE_LIBRARY = path.join(
    process.resourcesPath,
    'app.asar.unpacked',
    'node_modules',
    '.prisma',
    'client',
    'query_engine-windows.dll.node'
  );
}
export const prisma = new PrismaClient({ datasourceUrl: 'file:' + databaseFile });

export async function initializeAndVerifyDatabaseSchema() {
  initializeStorage(databaseFile, schemaFile);
  await prisma.$connect();
  await prisma.settings.findFirst();
  await prisma.video.findFirst();
}
