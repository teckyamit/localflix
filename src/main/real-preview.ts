import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');

// Baked into the dedicated unpacked build. Launch flags cannot turn off isolation.
declare const __REAL_LIBRARY_PREVIEW__: boolean;
export const realPreview =
  typeof __REAL_LIBRARY_PREVIEW__ !== 'undefined' && __REAL_LIBRARY_PREVIEW__;

export function checkPreviewDirectory(base: string, directory: string) {
  const session = path.dirname(directory);
  if (
    !path.isAbsolute(directory) ||
    path.dirname(session) !== base ||
    !/^Session-[a-zA-Z0-9_-]+$/.test(path.basename(session)) ||
    path.basename(directory) !== 'Data'
  )
    throw new Error('Use Preview-LocalFlix-Real-Library.bat to select a private session.');
  const file = path.join(directory, 'database.db');
  const marker = path.join(session, 'real-library.json');
  for (const item of [base, session, directory, file, marker]) {
    const stat = fs.lstatSync(item);
    if (
      stat.isSymbolicLink() ||
      (stat.isFile() && stat.nlink !== 1) ||
      fs.realpathSync.native(item).toLowerCase() !== path.resolve(item).toLowerCase()
    )
      throw new Error('Unsafe preview path');
  }
  const info = JSON.parse(fs.readFileSync(marker, 'utf8'));
  if (info.kind !== 'localflix-real-v1' || info.id !== path.basename(session))
    throw new Error('Unrecognized preview session');
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    if (
      db.prepare('PRAGMA user_version').get()?.user_version !== 3 ||
      db.prepare('SELECT 1 FROM Folder WHERE watcherEnabled <> 0').get()
    )
      throw new Error('Incompatible preview data. Refresh through the real library launcher.');
  } finally {
    db.close();
  }
}

// Only catalog operations inside the isolated profile and read-only media operations.
// Never expose folder mutation, external exports, restore/reset, shell launch or repair.
const permitted = new Set(
  `
  ipc:ping media:get-library media:get-thumbnail media:thumbnail-metrics media:scan-status
  media:verify-files media:toggle-favorite media:get-favorites folder:get-all
  store:get-progress store:save-progress playback:stop-compat playback:notify-state
  workspace:art workspace:files workspace:time workspace:days workspace:mark workspace:started
  profile:get-all profile:get-active profile:set-active profile:set-default
  settings:get settings:update statistics:get app:hide-to-tray app:restore-window app:exit-app
  playlist:sequence playlist:create playlist:get-all playlist:get-by-id playlist:add-video
  playlist:remove-video playlist:rename playlist:delete playlist:duplicate playlist:toggle-pin
  playlist:toggle-favorite playlist:update-order playlist:add-videos
  video:update-media-type tag:get-all tag:create tag:delete tag:link tag:unlink tag:bulk
  collections:get-auto course:get-all analytics:get-library-dashboard duplicates:get
  search:universal-query search:get-suggestions search:get-history search:add-history
  search:pin-query search:delete-history search:clear-history search:get-analytics
  player:edit-bookmark player:get-bookmarks player:add-bookmark player:delete-bookmark
  player:get-notes player:add-note player:update-note player:delete-note
  player:get-video-settings player:save-video-settings player:save-screenshot
`
    .trim()
    .split(/\s+/)
);

export function checkPreviewAction(channel: string, input: unknown) {
  if (channel === 'workspace:documents' && !input) return;
  if (!permitted.has(channel))
    throw new Error('This action is disabled in the real library preview.');
  if (channel === 'settings:update' && input && typeof input === 'object') {
    Object.assign(input, { autoScan: false, startupScan: false });
  }
}

if (realPreview) {
  const flags = process.argv.filter((value) => value.startsWith('--user-data-dir='));
  const data = app.getPath('userData');
  if (
    !app.isPackaged ||
    !process.env.LOCALAPPDATA ||
    flags.length !== 1 ||
    path.resolve(flags[0].slice('--user-data-dir='.length)) !== path.resolve(data)
  )
    throw new Error('Real library preview requires its isolated launcher.');
  checkPreviewDirectory(
    path.join(process.env.LOCALAPPDATA, 'LocalFlix-Real-Library', 'sessions'),
    data
  );
  app.setPath('sessionData', data);
  app.setAppLogsPath(path.join(data, 'Logs'));
}
