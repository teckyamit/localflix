import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import path from 'node:path';
import os from 'node:os';
import { mkdtempSync, readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { initializeStorage } from '../src/main/storage';
import {revision,stateOf,sourceFrom,autoFields,parseTable} from '../src/shared/course-import';
import {matchCourse} from '../src/shared/course-match';
import {byIds,orderLectures } from '../src/shared/lecture-order';
import { StudyPlaylists } from '../src/main/services/study-playlists';
import { PlaylistRepository } from '../src/main/repositories/playlist.repository';
import { FolderRepository } from '../src/main/repositories/folder.repository';

let db: PrismaClient;
vi.mock('../src/main/db', () => ({
  get prisma() {
    return db;
  },
}));
const playlists = new PlaylistRepository(),
  folders = new FolderRepository();
const root = path.join(os.tmpdir(), 'Synthetic', 'DBMS');
const filename = (i: string) => path.join(root, 'Lecture ' + i + '.mp4');
const positions = (ids: string[]) => ids.map((videoId, order) => ({ videoId, order }));
const lesson = (id: string, folderId: string, filePath = filename(id), profileId = 's') =>
  db.video.create({ data: { id, folderId, profileId, filePath } });
const readList = async (id: string) => (await playlists.getById(id))!;
const sequence = async (id: string) => (await readList(id)).videos.map((x) => x.videoId);
const setup = () => new StudyPlaylists(db, (p) => p.name === 'Study');
let sync: StudyPlaylists;
async function course(items = ['10', '2', '1']) {
  const f = await folders.create({ name: 'DBMS', path: root, profileId: 's' }, true);
  for (const id of items) await lesson(id, f.id);
  await sync.apply('s', f.id);
  const p = (await playlists.getAll('s'))[0];
  return { f, id: p.id };
}
async function restart() {
  await db.$disconnect();
  await db.$connect();
  sync = setup();
  await sync.reconcile();
}
describe('Study synchronization on isolated SQLite', () => {
  beforeEach(async () => {
    const file = path.join(mkdtempSync(path.join(os.tmpdir(), 'LF-study-')), 'temp.db');
    initializeStorage(file, 'prisma/runtime.sql');
    db = new PrismaClient({ datasourceUrl: 'file:' + file });
    await db.profile.createMany({
      data: [
        { id: 's', name: 'Study' },
        { id: 'e', name: 'Entertainment' },
      ],
    });
    sync = setup();
  });
  afterEach(async () => db.$disconnect());
  const expected=async(id:string)=>revision((await readList(id)).courseState,await sequence(id));
  it('keeps imported gaps, custom order and recalculated lessons independent over sync and restart',async()=>{
    const {f,id}=await course();
    const table=parseTable('source.csv','position,title\n1,Lecture 10\n2,Lecture 4.2\n3,Lecture 1\n4,Lecture 2');
    const source=sourceFrom(table,autoFields(table.headers));
    source.entries=matchCourse(source,(await readList(id)).videos.map(v=>v.video));
    await sync.sequence('s',{playlistId:id,action:'source',expected:await expected(id),source});
    const stale=await expected(id);
    await sync.sequence('s',{playlistId:id,action:'custom',expected:stale,ids:['2','10','1']});
    await expect(sync.sequence('s',{playlistId:id,action:'custom',expected:stale,ids:['1','2','10']})).rejects.toThrow();
    const before=await expected(id);
    await lesson('4.2',f.id);
    await sync.reconcile();
    await expect(sync.sequence('s',{playlistId:id,action:'custom',expected:before,ids:['10','2','1']})).rejects.toThrow();
    await restart();
    await sync.sequence('s',{playlistId:id,action:'calculate',expected:await expected(id)});
    const list=await readList(id),videos=list.videos.map(v=>v.video);
    expect(videos.map(v=>v.id)).toEqual(['2','10','1','4.2']);
    expect(orderLectures(videos).map(v=>v.id)).toEqual(['1','2','4.2','10']);
    const ids=stateOf(list.courseState).source!.entries.map(r=>r.local!);
    expect(ids).toEqual(['10','4.2','1','2']);
    expect(byIds(videos,ids).length).toBe(4);
    await sync.sequence('s',{playlistId:id,action:'remove',expected:await expected(id)});
    expect(stateOf((await readList(id)).courseState).source).toBeUndefined();
    expect(await sequence(id)).toEqual(['2','10','1','4.2']);
  });
  it('persists a report atomically and preserves history on a rejected update',async()=>{
    const {id}=await course();
    const table=parseTable('course.csv','position,title\n1,Lecture 10\n2,Lecture 4.2\n3,Lecture 1');
    const source=sourceFrom(table,autoFields(table.headers));
    source.entries=matchCourse(source,(await readList(id)).videos.map(v=>v.video));
    const before=await sequence(id), initial=await expected(id);
    const args={playlistId:id,action:'source' as const,expected:initial,source,comparison:{format:'CSV' as const,before,unavailable:[]}};
    await expect(sync.sequence('s',{...args,comparison:{...args.comparison,before:before.slice(1)}})).rejects.toThrow();
    expect(await expected(id)).toBe(initial);
    await sync.sequence('s',args);
    const stored=await expected(id);
    expect(await sequence(id)).toEqual(before);
    const report=stateOf((await readList(id)).courseState).report;
    expect(report?.offline.map(v=>v.id)).toEqual(before);
    expect(report?.links.map(v=>v.local)).toEqual(['10',undefined,'1']);
    await expect(sync.sequence('s',args)).rejects.toThrow();
    const invalid=structuredClone(source);
    invalid.entries[0].title='Different course';
    await expect(sync.sequence('s',{...args,comparison:undefined,expected:stored,source:invalid})).rejects.toThrow();
    await restart();
    expect(await expected(id)).toEqual(stored);
    await sync.sequence('s',{...args,comparison:undefined,expected:stored,source:{...source,entries:source.entries.map((v,i)=>i? v:{...v,local:undefined,skip:true})}});
    expect(stateOf((await readList(id)).courseState).report).toEqual(report);
    await sync.sequence('s',{playlistId:id,action:'remove',expected:await expected(id)});
    expect(stateOf((await readList(id)).courseState).report).toBeUndefined();
  });
  it('rejects wrong profiles and duplicate assignments atomically',async()=>{
    const {id}=await course();
    const request={playlistId:id,action:'custom' as const,expected:await expected(id),ids:['1','1','2']};
    await expect(sync.sequence('s',request)).rejects.toThrow();
    await expect(sync.sequence('e',request)).rejects.toThrow();
    expect(await expected(id)).toBe(request.expected);
  });
  it('repairs, revalidates and restores a course after restart without changing membership',async()=>{
    const {id,f}=await course(), ids=await sequence(id);
    const t=parseTable('x.json','[{"position":"2","title":"Lecture 1"},{"position":0,"title":"Lecture 10"},{"position":7,"title":"Later"}]');
    const source=sourceFrom(t,autoFields(t.headers));
    source.entries=matchCourse(source,(await readList(id)).videos.map(v=>v.video));
    const save=async()=>sync.sequence('s',{playlistId:id,expected:await expected(id),action:'source',source});
    const initial=await expected(id);
    source.entries[0].local='2';
    await expect(save()).rejects.toThrow(/changed/);
    source.entries[0].local='10';
    source.entries[1].position='0';
    await expect(save()).rejects.toThrow(/positions/);
    source.entries[1].position='2';
    expect(await expected(id)).toBe(initial);
    await save();
    const old=stateOf((await readList(id)).courseState).source;
    Object.assign(source.entries[2],{local:'2',manual:true,approved:true});
    await save();
    const stored=await expected(id);
    await db.$executeRawUnsafe("CREATE TRIGGER block_save BEFORE UPDATE ON Playlist BEGIN SELECT RAISE(ABORT,'test'); END");
    await expect(save()).rejects.toThrow();
    expect(await expected(id)).toBe(stored);
    await db.$executeRawUnsafe('DROP TRIGGER block_save');
    await db.video.update({where:{id:'2'},data:{title:'Changed name',filePath:filename('renamed'),thumbnail:'cached.png',duration:91}});
    await sync.apply('s',f.id);
    await restart();
    const current=stateOf((await readList(id)).courseState);
    expect(current.source?.entries[2]).toMatchObject({local:'2',manual:true,approved:true});
    expect(current.previous?.source).toEqual(old);
    await sync.sequence('s',{playlistId:id,expected:await expected(id),action:'restore'});
    const restored=stateOf((await readList(id)).courseState);
    expect(restored.source).toEqual(old);
    expect(restored.previous).toBeUndefined();
    expect((await sequence(id)).sort()).toEqual(ids.sort());
  });
  it('measures local sequence work and batch saves',async()=>{
    for(const n of [10,77,100,500,1000]){
      const p=await db.playlist.create({data:{profileId:'s',name:'Benchmark '+n}});
      const data=Array.from({length:n},(_,i)=>({id:n+'-'+i,title:'Lecture '+(i+1),profileId:'s',filePath:path.join(root,String(n),'Lecture '+(i+1)+'.mp4')}));
      await db.video.createMany({data});
      await db.playlistVideo.createMany({data:data.map((v,order)=>({playlistId:p.id,videoId:v.id,order}))});
      const ids=data.map(v=>v.id),csv='title\n'+data.map(v=>v.title).join('\n');
      const mem=process.memoryUsage().heapUsed,t=performance.now();
      const result=orderLectures(data.slice().reverse());
      const a=performance.now(),table=parseTable('test.csv',csv),source=sourceFrom(table,autoFields(table.headers));
      const b=performance.now(),matches=matchCourse(source,data),c=performance.now();
      await sync.sequence('s',{playlistId:p.id,expected:revision(null,ids),action:'custom',ids:ids.slice().reverse()});
      const d=performance.now();
      console.info('COURSE_BENCH',n,...[a-t,b-a,c-b,d-c,(process.memoryUsage().heapUsed-mem)/1048576].map(x=>x.toFixed(2)));
      expect(matches.filter(v=>v.local)).toHaveLength(n);
      expect(result.map(v=>v.id)).toEqual(ids);
      expect(await sequence(p.id)).toEqual(ids.reverse());
    }
  },30000);
  it('batches registration, simultaneous scans and explicit retries without duplicates', async () => {
    const { f, id } = await course();
    await Promise.all([sync.apply('s', f.id, 'create'), sync.reconcile(), sync.reconcile()]);
    expect((await playlists.getAll('s')).map((p) => p.name)).toEqual(['DBMS']);
    expect(await sequence(id)).toEqual(['1', '2', '10']);
    expect(await sync.reconcile()).toBe(false);
  });
  it('handles empty and unsupported targets, late discovery and independent identical Unicode names', async () => {
    for (const drive of ['A', 'B']) {
      const name = 'पाठ C++ 3';
      const f = await folders.create(
        { name, path: path.join(root, drive, name), profileId: 's' },
        true
      );
      await lesson(drive, f.id, path.join(f.path, 'ignored.pdf'));
    }
    await restart();
    const lists = await playlists.getAll('s');
    expect(lists.map((p) => p.name).sort()).toEqual(['पाठ C++ 3', 'पाठ C++ 3 (2)']);
    expect(lists.every((p) => p.videos.length === 0)).toBe(true);
    const f = (await folders.getAll('s'))[0];
    await lesson('new', f.id, path.join(f.path, 'new.webm'));
    await sync.reconcile('s', f.path);
    expect(await db.playlistVideo.count()).toBe(1);
  });
  it('rejects nonexistent, foreign and Entertainment targets', async () => {
    const f = await folders.create({ name: 'TV', profileId: 'e', path: root });
    for (const [owner, id] of [
      ['s', 'missing'],
      ['s', f.id],
      ['e', f.id],
    ])
      await expect(sync.apply(owner, id, 'create')).rejects.toThrow();
    expect(await db.playlist.count()).toBe(0);
  });
  it('shares a single video across explicitly registered nested targets only', async () => {
    const { f, id } = await course([]);
    const unit = path.join(root, 'Unit 2');
    await lesson('1', f.id, path.join(unit, 'L01.mp4'));
    await lesson('2', f.id, path.join(root, 'Unit 1', 'L10.mp4'));
    await sync.reconcile();
    expect(await sequence(id)).toEqual(['2', '1']);
    expect(await db.playlist.count()).toBe(1);
    await folders.create({ profileId: 's', name: 'Unit 2', path: unit }, true);
    await sync.reconcile('s', root);
    expect(await db.video.count()).toBe(2);
    expect(await db.playlistVideo.count()).toBe(3);
  });
  it('retains manual additions, exclusions and custom order across disable, discovery, reset and restart', async () => {
    const { f, id } = await course();
    const other = await folders.create({ profileId: 's', name: 'Extra', path: root + ' 2' });
    await lesson('x', other.id, path.join(other.path, 'other.mp4'));
    await playlists.addVideo(id, 'x');
    await playlists.removeVideo(id, '1');
    await playlists.updateVideosOrder(id, positions(['10', 'x', '2']));
    await sync.apply('s', f.id, 'disable', id);
    await lesson('4', f.id);
    await lesson('3', f.id);
    await restart();
    expect(await sequence(id)).toEqual(['10', 'x', '2']);
    await sync.apply('s', f.id, 'enable', id);
    expect(await sequence(id)).toEqual(['10', 'x', '2', '3', '4']);
    await sync.apply('s', f.id, 'reset', id);
    expect(await sequence(id)).toEqual(['2', '3', '4', '10', 'x']);
    await playlists.addVideo(id, '1');
    await restart();
    expect(await sequence(id)).toEqual(['1', '2', '3', '4', '10', 'x']);
  });
  it('keeps removed lessons in the library, history and unrelated playlists', async () => {
    const { id } = await course();
    const manual = await playlists.create('s', 'Manual');
    await playlists.addVideo(manual.id, '1');
    await db.watchHistory.create({ data: { profileId: 's', videoId: '1', lastPosition: 60 } });
    await playlists.removeVideo(id, '1');
    await restart();
    expect(await sequence(id)).toEqual(['2', '10']);
    expect(await sequence(manual.id)).toEqual(['1']);
    expect(await db.video.count()).toBe(3);
    expect((await db.watchHistory.findFirst())?.lastPosition).toBe(60);
  });
  it('survives deletion during scan, suppresses late completion and recreates only on demand', async () => {
    const { f, id } = await course();
    await db.watchHistory.create({ data: { profileId: 's', videoId: '1', lastPosition: 60 } });
    await Promise.all([sync.reconcile(), playlists.delete(id)]);
    await lesson('3', f.id);
    await sync.reconcile();
    await restart();
    expect(await db.playlist.count()).toBe(0);
    expect(await db.video.count()).toBe(4);
    expect(await db.folder.count()).toBe(1);
    expect(await db.watchHistory.count()).toBe(1);
    await Promise.all([sync.apply('s', f.id, 'create'), sync.apply('s', f.id, 'create')]);
    expect(await db.playlist.count()).toBe(1);
    expect(await db.playlistVideo.count()).toBe(4);
    await expect(sync.apply('s', f.id, 'disable', id)).rejects.toThrow();
  });
  it('preserves user metadata and a stable renamed file identity', async () => {
    const { id } = await course();
    await playlists.update(id, 'My DBMS', 'Exam notes', 'art.png');
    await db.video.update({ where: { id: '10' }, data: { filePath: filename('0') } });
    await restart();
    expect(await readList(id)).toMatchObject({
      name: 'My DBMS',
      description: 'Exam notes',
      coverImage: 'art.png',
    });
    expect(await sequence(id)).toEqual(['10', '1', '2']);
  });
  it('retains independent legacy playlists without guessing links by name', async () => {
    for (const name of ['DBMS', 'Python Playlist', 'Data analyst']) {
      const f = await folders.create({ profileId: 's', name, path: path.join(root, name) });
      const p = await playlists.create('s', name);
      await lesson(name, f.id, path.join(f.path, 'A.mp4'));
      await playlists.addVideo(p.id, name);
    }
    const f = await folders.create({
      profileId: 's',
      name: 'Digital Electronics',
      path: path.join(root, 'Digital Electronics'),
    });
    const before = await playlists.getAll('s');
    await restart();
    await sync.reconcile();
    expect(await playlists.getAll('s')).toEqual(before);
    await sync.apply('s', f.id, 'create');
    expect(await db.studySource.count()).toBe(1);
  });
  it('keeps synchronized additions during a stale reorder and does not resurrect stale removals', async () => {
    const { f, id } = await course();
    await lesson('3', f.id);
    await sync.reconcile();
    await playlists.updateVideosOrder(id, positions(['10', '2', '1']));
    expect(await sequence(id)).toEqual(['10', '2', '1', '3']);
    await playlists.removeVideo(id, '2');
    await expect(playlists.updateVideosOrder(id, positions(['1', '2']))).rejects.toThrow();
    expect(await sequence(id)).toEqual(['10', '1', '3']);
  });
  it('keeps a custom playlist and unrelated entries after source registration removal', async () => {
    const { f, id } = await course();
    const other = await folders.create({ profileId: 's', name: 'a', path: root + 'x' });
    await lesson('other', other.id, path.join(other.path, 'test.mp4'));
    await playlists.addVideo(id, 'other');
    await folders.delete(f.id);
    await restart();
    expect(await sequence(id)).toEqual(['other']);
    expect((await readList(id)).studySource).toBeNull();
  });
  it('does not request network access or media probing in the synchronizer', () => {
    expect(readFileSync('src/main/services/study-playlists.ts', 'utf8')).not.toMatch(
      /fetch\(|https?:|ffprobe|ffmpeg|child_process|chokidar/i
    );
  });
});
describe('lecture hierarchy and deterministic natural order', () => {
  it.each([
    ['Lecture 2', 'Lecture 10'],
    ['Chapter 1.2', 'Chapter 1.10'],
    ['L02', 'L10'],
    ['Unit 1/Lecture 11', 'Unit 2/Lecture 1'],
    ['Day 02', 'Day 10'],
    ['Module 1 - Theory', 'Module 2 - Intro'],
    ['Lec [02]', 'Lec (11)'],
    ['Class_2', 'Class-10'],
    ['01 Intro', '02 Topic'],
    ['पाठ २', 'पाठ १०'],
    ['1080p_x265_Lecture 2', '720p_H264_Lecture 10'],
    ['Lecture 1 Python 3', 'Lecture 2 IPv4'],
    ['802.11 Lecture 1', '8086 Lecture 2'],
    ['2026 - Lecture 2', '2019 - Lecture 10'],
    ['Unit 1 Lecture 10', 'Unit 2 Lecture 1'],
    ['C++', 'Python 3'],
    ['IPv4', 'IPv6'],
  ])('places %s before %s', (a, b) => {
    const rows = [b, a].map((id) => ({ id, filePath: id + '.mp4' }));
    expect(orderLectures(rows).map((v) => v.id)).toEqual([a, b]);
    expect(orderLectures(rows.reverse()).map((v) => v.id)).toEqual([a, b]);
  });
});
