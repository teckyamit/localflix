import sharp from 'sharp';
import { app, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { prisma } from './db';
import { handle } from './ipc';
import { combine, covered, type Interval, type Kind } from '../shared/organization';
import { VIDEO_EXTENSIONS } from '../shared/services/mediaClassifier';
import {
  ARTWORK_BOUNDS,
  cacheFileNameForRole,
  checkValidCacheFile,
  normalizeArtworkRole,
} from './services/thumbnail.service';
import { SearchHistoryAnalyticsService } from './services/search-history-analytics.service';

const folder = (id: string) => {
  const dir = path.join(
    app.getPath('userData'),
    'profiles',
    createHash('sha256').update(id).digest('hex')
  );
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};
function save(file: string, data: unknown) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
}
export function describeProfile<T extends { id: string; avatar: string; name: string }>(
  user: T,
  kind?: Kind
) {
  const file = path.join(folder(user.id), 'kind.json');
  const type: Kind = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, 'utf8'))
    : kind ||
      (/📚|🎓|📖/.test(user.avatar) || /study|learn|course|education/i.test(user.name)
        ? 'study'
        : 'entertainment');
  if (!fs.existsSync(file)) save(file, type);
  return { ...user, kind: type };
}
export async function currentProfile() {
  const row = await prisma.settings.findUniqueOrThrow({ where: { id: 'global_settings' } });
  if (!row.activeProfileId) throw Error('Select a profile');
  return row.activeProfileId;
}
export async function ownedVideo(id: string) {
  if (!id) throw Error('Missing video');
  return prisma.video.findFirstOrThrow({ where: { id, profileId: await currentProfile() } });
}
export async function searchForProfile(id?: string) {
  return new SearchHistoryAnalyticsService(folder(id ?? (await currentProfile())));
}
type RecordData = { ranges: Interval[]; days: Record<string, number>; manual?: boolean };
const records = new Map<string, RecordData>();
function activity(pid: string, id: string) {
  const file = path.join(folder(pid), createHash('sha256').update(id).digest('hex') + '.json');
  if (!records.has(file))
    records.set(
      file,
      fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { ranges: [], days: {} }
    );
  return { file, data: records.get(file)! };
}
export function completion(pid: string, id: string, duration: number, prior: boolean) {
  const { data } = activity(pid, id);
  return data.manual ?? (prior || (duration > 0 && covered(data.ranges) >= duration * 0.95));
}
export const documentType = /\.(pdf|pptx?|docx?|txt|md|png|jpg|jpeg|webp)$/i;
async function listDocuments(file: string) {
  const dir = path.dirname(file);
  return (await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []))
    .filter((e) => e.isFile() && !e.isSymbolicLink() && documentType.test(e.name))
    .map((e) => e.name);
}
async function isSoleVideoInDirectory(file: string): Promise<boolean> {
  const dir = path.dirname(file);
  const entries = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []);
  let videoCount = 0;
  for (const e of entries) {
    if (!e.isFile() || e.isSymbolicLink()) continue;
    if (VIDEO_EXTENSIONS.has(path.extname(e.name).toLowerCase())) {
      videoCount++;
      if (videoCount > 1) return false;
    }
  }
  return videoCount === 1;
}
async function localArt(id: string, role: string) {
  const v = await ownedVideo(id);
  const normalizedRole = normalizeArtworkRole(role);
  const bounds = ARTWORK_BOUNDS[normalizedRole];
  const dir = path.dirname(v.filePath),
    stem = path.parse(v.filePath).name.toLowerCase();
  const soleVideo = normalizedRole === 'cover' ? false : await isSoleVideoInDirectory(v.filePath);
  const candidates =
    normalizedRole === 'hero'
      ? [
          stem + '-fanart',
          stem + '-backdrop',
          stem + '-banner',
          ...(soleVideo ? ['backdrop', 'fanart'] : []),
        ]
      : normalizedRole === 'cover'
        ? [stem + '-cover', stem + '-poster', stem, 'cover', 'folder']
        : normalizedRole === 'poster'
          ? [stem + '-poster', stem, ...(soleVideo ? ['poster', 'cover'] : [])]
          : [stem + '-thumb', stem + '-landscape', stem, ...(soleVideo ? ['cover', 'folder'] : [])];
  const cache = path.join(app.getPath('userData'), 'thumbnails');
  const names = await listDocuments(v.filePath);
  for (const base of candidates) {
    const match = names.find(
      (n) => /\.(jpg|jpeg|png|webp)$/i.test(n) && path.parse(n).name.toLowerCase() === base
    );
    if (!match) continue;
    const source = path.join(dir, match);
    if ((await fs.promises.realpath(source)).toLowerCase() !== path.resolve(source).toLowerCase())
      continue;
    const st = await fs.promises.stat(source);
    if (st.size > 32 * 1024 * 1024) continue;
    const key = createHash('sha256')
      .update([source, st.mtimeMs, normalizedRole, bounds.width, bounds.height].join('|'))
      .digest('hex');
    await fs.promises.mkdir(cache, { recursive: true });
    const file = path.join(cache, key + '.jpg');
    if (!fs.existsSync(file)) {
      const bytes = await sharp(source, { limitInputPixels: 36000000 })
        .rotate()
        .resize({
          width: bounds.width,
          height: bounds.height,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .jpeg({ quality: normalizedRole === 'hero' ? 88 : 85 })
        .toBuffer();
      await fs.promises.writeFile(file, bytes, { flag: 'wx' }).catch((e) => {
        if (e.code !== 'EEXIST') throw e;
      });
    }
    return file;
  }
  // Return valid already-cached frame inside the active userData/thumbnails directory
  const roleCache = path.join(cache, cacheFileNameForRole(id, normalizedRole));
  if (await checkValidCacheFile(roleCache, cache)) return roleCache;
  if (normalizedRole !== 'hero' && (await checkValidCacheFile(v.thumbnail, cache))) {
    return v.thumbnail;
  }
  return null;
}
export async function availability(profileId: string, ids?: string[]) {
  const rows = await prisma.video.findMany({
    where: { profileId, ...(ids ? { id: { in: ids } } : {}) },
    select: { id: true, filePath: true },
  });
  return checkRows(rows);
}
export async function missingIds(rows: { id: string; filePath: string }[]) {
  const result = await checkRows(rows);
  return new Set(Object.keys(result).filter((id) => !result[id]));
}
async function checkRows(rows: { id: string; filePath: string }[]) {
  const result: Record<string, boolean> = {};
  let i = 0;
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (i < rows.length) {
        const v = rows[i++];
        result[v.id] = await fs.promises.access(v.filePath, fs.constants.R_OK).then(
          () => true,
          () => false
        );
      }
    })
  );
  return result;
}
export function workspaceHandlers() {
  handle('workspace:art', (_e, id: string, role: string) => localArt(id, role));
  handle('workspace:files', async () => {
    const result = await availability(await currentProfile());
    return Object.keys(result).filter((id) => !result[id]);
  });
  handle('workspace:documents', async (_e, id: string, name?: string) => {
    const v = await ownedVideo(id),
      names = await listDocuments(v.filePath);
    if (name !== undefined) {
      if (!names.includes(name) || name !== path.basename(name)) throw Error('Unknown document');
      const target = path.join(path.dirname(v.filePath), name);
      if ((await fs.promises.realpath(target)).toLowerCase() !== path.resolve(target).toLowerCase())
        throw Error('Linked document');
      const err = await shell.openPath(target);
      if (err) throw Error(err);
    }
    return names;
  });
  handle('workspace:time', async (_e, id: string, intervals: Interval[], seconds: number) => {
    const v = await ownedVideo(id);
    if (!Array.isArray(intervals) || !Number.isFinite(seconds) || seconds <= 0 || seconds > 60)
      return;
    const { file, data } = activity(v.profileId, id);
    data.ranges = combine([
      ...data.ranges,
      ...intervals.filter(([a, b]) => b - a <= seconds * 3 + 0.5),
    ]);
    const day = new Date().toLocaleDateString('sv-SE');
    data.days[day] = (data.days[day] || 0) + seconds;
    save(file, data);
  });
  handle('workspace:days', async () => {
    const pid = await currentProfile(),
      days: Record<string, number> = {};
    const videos = await prisma.video.findMany({ where: { profileId: pid }, select: { id: true } });
    for (const v of videos)
      for (const [date, time] of Object.entries(activity(pid, v.id).data.days))
        days[date] = (days[date] || 0) + time;
    return days;
  });
  handle('workspace:mark', async (_e, id: string, action: string) => {
    const v = await ownedVideo(id),
      profileId = v.profileId,
      { file, data } = activity(profileId, id);
    if (!['complete', 'incomplete', 'reset', 'auto'].includes(action))
      throw Error('Unknown action');
    data.manual = action === 'auto' || action === 'reset' ? undefined : action === 'complete';
    if (action === 'reset') data.ranges = [];
    save(file, data);
    const completed = completion(profileId, id, v.duration || 0, false);
    const fields = {
      completed,
      completedAt: completed ? new Date() : null,
      ...(action === 'reset' ? { lastPosition: 0, watchPercentage: 0 } : {}),
    };
    await prisma.watchHistory.upsert({
      where: { profileId_videoId: { profileId, videoId: id } },
      create: { profileId, videoId: id, duration: v.duration || 0, ...fields },
      update: fields,
    });
  });
}
