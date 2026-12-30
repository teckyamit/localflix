import { Prisma, type PrismaClient, type Profile } from '@prisma/client';
import path from 'node:path';
import {
  revision,
  smartItems,
  stateOf,
  validateSource,
  type SequenceRequest,
} from '../../shared/course-import';
import { snapshot } from '../../shared/course-report';
import { matchCourse, validEntry } from '../../shared/course-match';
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

  async sequence(profileId: string, input: SequenceRequest) {
    if (!input || typeof input.playlistId !== 'string' || typeof input.expected !== 'string')
      throw Error('Invalid sequence');
    const playlistId = input.playlistId;
    return this.db.$transaction(async (tx) => {
      const row = await tx.playlist.findFirstOrThrow({
        where: { id: playlistId, profileId },
        include: {
          profile: true,
          studySource: true,
          videos: {
            orderBy: [{ order: 'asc' }, { videoId: 'asc' }],
            select: {
              videoId: true,
              order: true,
              video: { select: { id: true, filePath: true, profileId: true } },
            },
          },
        },
      });
      if (!this.isStudy(row.profile) || row.videos.some((v) => v.video.profileId !== profileId))
        throw Error('Study playlist required');
      const smart = !row.studySource && row.description?.startsWith('[Smart:');
      let members = row.videos.map((v) => v.videoId);
      if (smart) {
        const videos = await tx.video.findMany({
          where: { profileId, ignoredDuplicate: false },
          select: {
            id: true,
            createdAt: true,
            favorites: { where: { profileId } },
            watchHistory: { where: { profileId } },
          },
        });
        members = smartItems(
          row.description!,
          videos.map((v) => ({
            id: v.id,
            createdAt: v.createdAt,
            favorite: !!v.favorites.length,
            position: v.watchHistory[0]?.lastPosition ?? 0,
            watched: v.watchHistory[0]?.lastWatched,
            completed: !!v.watchHistory[0]?.completed,
          }))
        )
          .map((v) => v.id)
          .sort();
      }
      if (input.expected !== revision(row.courseState, members))
        throw Error('Course changed. Reopen and try again.');
      const state = stateOf(row.courseState),
        allowed = new Set(members);
      switch (input.action) {
        case 'custom': {
          const ids = input.ids;
          if (
            !Array.isArray(ids) ||
            ids.length !== members.length ||
            new Set(ids).size !== ids.length ||
            ids.some((id) => !allowed.has(id))
          )
            throw Error('Invalid sequence');
          if (smart) state.custom = ids;
          else {
            await saveSequence(tx, playlistId, row.videos, ids);
            if (row.studySource)
              await tx.studySource.update({ where: { playlistId }, data: { manualOrder: true } });
          }
          break;
        }
        case 'calculate':
          // Only linked courses with no saved edits use the membership column for automatic order.
          if (row.studySource && !row.studySource.manualOrder)
            await saveSequence(
              tx,
              playlistId,
              row.videos,
              orderLectures(row.videos.map((v) => v.video)).map((v) => v.id)
            );
          return row.courseState;
        case 'source':
          {
            const next = validateSource(input.source!, allowed);
            let position = -1;
            for (const e of next.entries) {
              if (
                next.fileOrder
                  ? !!e.position
                  : !/^\d+$/.test(e.position) ||
                    !Number.isSafeInteger(+e.position) ||
                    +e.position <= position
              )
                throw Error('Check missing, repeated or invalid positions.');
              position = +e.position;
              if (e.local && !validEntry(e)) throw Error('Unavailable source entry.');
            }
            const media = await tx.video.findMany({
              where: { profileId, id: { in: members } },
              select: { id: true, title: true, filePath: true, duration: true },
            });
            if (media.length !== members.length) throw Error('Course membership changed.');
            // Replay automatic decisions on current members. Leave explicitly unassigned rows
            // out of contention and reserve all manual choices before comparing.
            const verified = matchCourse(
              {
                ...next,
                entries: next.entries.map((e) =>
                  e.manual ? e : { ...e, local: undefined, hold: !e.local }
                ),
              },
              media
            );
            next.entries.forEach((e, i) => {
              if (
                (e.local && verified[i].local !== e.local) ||
                (!e.contradiction && verified[i].contradiction)
              )
                throw Error('Automatic match changed. Review the course again.');
            });
            if (state.source) state.previous = { source: state.source, report: state.report };
            if (input.comparison) {
              state.report = snapshot(row.name, media, next, input.comparison);
            } else if (state.source) {
              // Manual corrections and sync change associations only. The source remains immutable.
              const original = state.source;
              if (
                next.name !== original.name ||
                next.entries.length !== original.entries.length ||
                next.entries.some((e, i) => {
                  const old = original.entries[i];
                  return (
                    e.position !== old.position ||
                    e.title !== old.title ||
                    e.youtube !== old.youtube ||
                    e.duration !== old.duration
                  );
                })
              )
                throw Error('Replace the sequence to change its source metadata.');
            }
            state.source = next;
          }
          break;
        case 'restore': {
          if (!state.previous?.source) throw Error('No previous imported order.');
          if (state.previous.source.entries.some((e) => e.local && !allowed.has(e.local)))
            throw Error('Course membership changed. Review the previous assignments first.');
          state.source = state.previous.source;
          state.report = state.previous.report;
          delete state.previous;
          break;
        }
        case 'remove':
          delete state.previous;
          delete state.source;
          delete state.report;
          break;
        default:
          throw Error('Invalid sequence action');
      }
      state.revision = (state.revision ?? 0) + 1;
      const courseState = JSON.stringify(state);
      await tx.playlist.update({ where: { id: playlistId }, data: { courseState } });
      return courseState;
    });
  }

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
      if (added.length && source?.playlist?.courseState) {
        const state = stateOf(source.playlist.courseState);
        if (state.source) {
          const items = await tx.video.findMany({
            where: { profileId, playlists: { some: { playlistId } } },
            select: { id: true, filePath: true, title: true, duration: true },
          });
          const matched = matchCourse(state.source, items);
          state.source = validateSource(
            { ...state.source, entries: matched },
            new Set(items.map((v) => v.id))
          );
          await tx.playlist.update({
            where: { id: playlistId },
            data: { courseState: JSON.stringify(state) },
          });
        }
      }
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
