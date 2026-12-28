import { Prisma, type PrismaClient, type Profile } from '@prisma/client';
import path from 'node:path';
import { orderLectures } from '../../shared/lecture-order';
import { VIDEO_EXTENSIONS } from '../../shared/services/mediaClassifier';

type Tx = Prisma.TransactionClient;
type Position = { videoId: string; order: number };
const prefix = (p: string) => (p.endsWith(path.sep) ? p : p + path.sep);
const under = (file: string, root: string) =>
  file.toLowerCase().startsWith(prefix(root).toLowerCase());

// Write only differences. Keep bind parameters below SQLite's conservative 999 limit.
async function saveSequence(tx: Tx, playlistId: string, current: Position[], ids: string[]) {
  const old = new Map(current.map((x) => [x.videoId, x.order]));
  const insert: Position[] = [],
    update: Position[] = [];
  ids.forEach((videoId, order) => {
    if (old.get(videoId) !== order) (old.has(videoId) ? update : insert).push({ videoId, order });
  });
  for (let i = 0; i < insert.length; i += 250)
    await tx.playlistVideo.createMany({
      data: insert.slice(i, i + 250).map((x) => ({ ...x, playlistId })),
    });
  for (let i = 0; i < update.length; i += 250) {
    const rows = update.slice(i, i + 250).map((x) => Prisma.sql`(${x.videoId},${x.order})`);
    await tx.$executeRaw(Prisma.sql`WITH changes(id,pos) AS (VALUES ${Prisma.join(rows)})
      UPDATE PlaylistVideo AS pv SET "order"=changes.pos FROM changes
      WHERE pv.playlistId=${playlistId} AND pv.videoId=changes.id`);
  }
  return insert.length + update.length;
}

export async function reorder(tx: Tx, playlistId: string, requested: Position[]) {
  const list = await tx.playlist.findUniqueOrThrow({
    where: { id: playlistId },
    include: {
      studySource: { include: { folder: true } },
      videos: { orderBy: { order: 'asc' } },
    },
  });
  const source = list.studySource;
  if (source && source.folder.profileId !== list.profileId) throw Error('Wrong playlist owner');
  const current = new Set(list.videos.map((v) => v.videoId));
  const incoming = new Set([...requested].sort((a, b) => a.order - b.order).map((v) => v.videoId));
  if (incoming.size !== requested.length || [...incoming].some((id) => !current.has(id)))
    throw Error('Playlist changed. Reload before reordering.');
  // A scan may have appended items since the user began dragging.
  const ids = [...incoming, ...[...current].filter((id) => !incoming.has(id))];
  await saveSequence(tx, playlistId, list.videos, ids);
  if (source) await tx.studySource.update({ where: { playlistId }, data: { manualOrder: true } });
}

export async function rememberChoice(
  tx: Tx,
  playlistId: string,
  videoId: string,
  excluded: boolean
) {
  const source = await tx.studySource.findUnique({
    where: { playlistId },
    include: { folder: true, playlist: true },
  });
  if (!source) return;
  const { folderId, folder, playlist } = source;
  if (!playlist || folder.profileId !== playlist.profileId) throw Error('Wrong playlist owner');
  await tx.video.findFirstOrThrow({
    where: { id: videoId, profileId: folder.profileId },
    select: { id: true },
  });
  await tx.studyOverride.upsert({
    where: { folderId_videoId: { folderId, videoId } },
    create: { folderId, videoId, excluded },
    update: { excluded },
  });
}

type Action = 'sync' | 'create' | 'enable' | 'disable' | 'reset';
export class StudyPlaylists {
  constructor(
    private db: PrismaClient,
    private isStudy: (p: Profile) => boolean
  ) {}

  // One transaction per source. SQLite serializes writers. No disk scan or media probe here.
  async apply(profileId: string, folderId: string, action: Action = 'sync', expected?: string) {
    const profile = await this.db.profile.findUniqueOrThrow({ where: { id: profileId } });
    if (!this.isStudy(profile)) throw Error('Study profile required');
    return this.db.$transaction(async (tx) => {
      const folder = await tx.folder.findFirstOrThrow({
        where: { id: folderId, profileId },
        include: { studySource: { include: { playlist: true, overrides: true } } },
      });
      const source = folder.studySource;
      if (expected && source?.playlistId !== expected) throw Error('Source playlist changed');
      if (action !== 'sync' && action !== 'create' && !expected)
        throw Error('Select a linked playlist');
      if (source?.playlist && source.playlist.profileId !== profileId)
        throw Error('Wrong playlist owner');
      let playlistId = source?.playlistId;
      let created = false;
      if (!playlistId) {
        // Legacy folders lack a row. Deletion leaves a non-pending tombstone.
        if (!source?.pending && action !== 'create') return false;
        const base = path.basename(folder.path) || folder.name;
        const names = new Set(
          (await tx.playlist.findMany({ where: { profileId }, select: { name: true } })).map((x) =>
            x.name.toLowerCase()
          )
        );
        let name = base;
        for (let n = 2; names.has(name.toLowerCase()); n++) name = base + ' (' + n + ')';
        playlistId = (await tx.playlist.create({ data: { name, profileId } })).id;
        const data = { playlistId, pending: false, autoSync: true, manualOrder: false };
        await tx.studySource.upsert({
          where: { folderId },
          create: { folderId, ...data },
          update: data,
        });
        created = true;
      } else if (action === 'create') return false;
      if (action === 'disable' || action === 'enable' || action === 'reset') {
        await tx.studySource.update({
          where: { folderId },
          data: action === 'reset' ? { manualOrder: false } : { autoSync: action === 'enable' },
        });
        if (action === 'disable') return true;
      }
      if (!created && action === 'sync' && !source?.autoSync) return false;
      const current = await tx.playlistVideo.findMany({
        where: { playlistId },
        orderBy: { order: 'asc' },
        select: {
          videoId: true,
          order: true,
          video: { select: { id: true, filePath: true, profileId: true } },
        },
      });
      if (current.some((row) => row.video.profileId !== profileId))
        throw Error('Wrong lecture owner');
      const known = new Set(current.map((v) => v.videoId));
      const overrides = new Map(source?.overrides.map((o) => [o.videoId, o.excluded]));
      const root = prefix(folder.path);
      // Use the indexed path prefix as well as the owning profile. Nested registered
      // targets can share one video record, whose folderId can only point to one root.
      const candidates =
        action === 'reset'
          ? []
          : await tx.video.findMany({
              where: { profileId, filePath: { startsWith: root } },
              select: { id: true, filePath: true },
            });
      const added = candidates.filter(
        (v) =>
          !known.has(v.id) &&
          !overrides.get(v.id) &&
          under(v.filePath, folder.path) &&
          VIDEO_EXTENSIONS.has(path.extname(v.filePath).toLowerCase())
      );
      const existing = current.map((x) => x.video);
      const manual = source?.manualOrder && !created && action !== 'reset';
      const ordered = manual
        ? [...existing, ...orderLectures(added)]
        : orderLectures([...existing, ...added]);
      const changes = await saveSequence(
        tx,
        playlistId,
        current,
        ordered.map((v) => v.id)
      );
      return created || changes > 0 || action !== 'sync';
    });
  }

  async reconcile(profileId?: string, scanPath?: string) {
    const sources = await this.db.studySource.findMany({
      where: {
        folder: { profileId },
        OR: [{ pending: true }, { autoSync: true, playlistId: { not: null } }],
      },
      select: { folder: true },
    });
    let changed = false;
    for (const { folder } of sources) {
      if (
        scanPath &&
        !under(prefix(scanPath), folder.path) &&
        !under(prefix(folder.path), scanPath)
      )
        continue;
      try {
        if (await this.apply(folder.profileId, folder.id)) changed = true;
      } catch (error) {
        console.warn('Study playlist sync deferred until the next scan', error);
      }
    }
    return changed;
  }
}
