import { checkPreviewAction, realPreview } from './real-preview';
import {catalogChanged} from './catalogRevision';
import { BrowserWindow, ipcMain } from 'electron';
import { IPC_CHANNELS } from '../shared/ipc-channels';
import { prisma } from './db';

async function validateOwner(channel: string, input: unknown) {
  const data: Record<string, unknown> =
    input && typeof input === 'object' ? Object.fromEntries(Object.entries(input)) : {};
  const id = typeof input === 'string' ? input : data.id;
  const playlist =
    channel.startsWith('playlist:') &&
    !['playlist:import', 'playlist:create', 'playlist:get-all'].includes(channel);
  const folder = [
    'folder:create-playlist',
    'folder:rescan',
    'folder:delete',
    'folder:toggle-watcher',
    'folder-health:relocate',
  ].includes(channel);
  const tag = ['tag:delete', 'tag:link', 'tag:unlink'].includes(channel);
  const video = [
    'video:update-media-type',
    'missing-files:relink',
    'duplicates:action',
    'tag:link',
    'tag:unlink',
  ].includes(channel);
  if (!playlist && !folder && !tag && !video && channel !== 'tag:bulk') return;
  const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 'global_settings' } });
  const profileId = settings.activeProfileId;
  if (!profileId) throw new Error('Please select a workspace');
  function key(value: unknown) {
    if (typeof value !== 'string' || !value.length || value.length > 256)
      throw new Error('Invalid catalog ID');
    return value;
  }
  if (playlist)
    await prisma.playlist.findFirstOrThrow({
      where: { id: key(data.playlistId ?? id), profileId },
      select: { id: true },
    });
  if (folder)
    await prisma.folder.findFirstOrThrow({
      where: { id: key(data.folderId ?? id), profileId },
      select: { id: true },
    });
  if (tag)
    await prisma.tag.findFirstOrThrow({
      where: { id: key(data.tagId ?? id), profileId },
      select: { id: true },
    });
  if (video)
    await prisma.video.findFirstOrThrow({
      where: { id: key(data.videoId ?? data.duplicateId ?? id), profileId },
      select: { id: true },
    });
  if (channel === 'tag:bulk') {
    if (!Array.isArray(data.videoIds)) throw new Error('Invalid tag selection');
    const ids = [...new Set(data.videoIds.map(key))];
    if ((await prisma.video.count({ where: { profileId, id: { in: ids } } })) !== ids.length)
      throw new Error('Selection outside workspace');
  }
}

let progressTail=Promise.resolve<unknown>(undefined);
const progressWrites = new Set<Promise<unknown>>();
let closing = false;
export async function drainProgress() {
  closing = true;
  await Promise.allSettled([...progressWrites]);
}

let owner: BrowserWindow | null = null;
export function setIpcOwner(window: BrowserWindow) {
  owner = window;
}
export function handle(channel: string, listener: Parameters<typeof ipcMain.handle>[1]) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (
      !owner ||
      owner.isDestroyed() ||
      event.sender !== owner.webContents ||
      event.senderFrame !== owner.webContents.mainFrame
    )
      throw new Error('Invalid LocalFlix window');
    if (realPreview && channel === 'app:show-notification') return false;
    if (realPreview) checkPreviewAction(channel, channel === 'workspace:documents' ? args[1] : args[0]);
    if (channel === IPC_CHANNELS.SAVE_PROGRESS||channel==='workspace:started'||channel==='workspace:time'||channel==='workspace:mark') {
      if (closing) return { success: false };
      const write=progressTail.then(()=>listener(event,...args)).then(result=>{catalogChanged();return result});
      progressTail=write.catch(()=>undefined);
      progressWrites.add(write);
      try {
        return await write;
      } finally {
        progressWrites.delete(write);
      }
    }
    if(channel==='profile:set-active')await progressTail;
    await validateOwner(channel, args[0]);
    const result=await listener(event,...args);
    if(/^(?:profile:|playlist:|folder:|tag:|video:|media:toggle-favorite|missing-files:|duplicates:action|folder-health:relocate)/.test(channel)&&!channel.includes(':get'))catalogChanged();
    return result;
  });
}
