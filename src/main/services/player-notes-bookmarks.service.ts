import type { BookmarkRecord, NoteRecord, VideoSettingsRecord } from '../../shared/media-contracts';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';

export type { BookmarkRecord, NoteRecord, VideoSettingsRecord } from '../../shared/media-contracts';

class PlayerNotesBookmarksService {
  private dataDir: string;
  private bookmarksFile: string;
  private notesFile: string;
  private settingsFile: string;

  private bookmarks: BookmarkRecord[] = [];
  private notes: NoteRecord[] = [];
  private videoSettings: Map<string, VideoSettingsRecord> = new Map();

  constructor() {
    this.dataDir = path.join(app.getPath('userData'), 'player_data');
    this.bookmarksFile = path.join(this.dataDir, 'bookmarks.json');
    this.notesFile = path.join(this.dataDir, 'notes.json');
    this.settingsFile = path.join(this.dataDir, 'video_settings.json');
    this.initStorage();
  }

  private initStorage() {
    try {
      if (!fs.existsSync(this.dataDir)) {
        fs.mkdirSync(this.dataDir, { recursive: true });
      }

      if (fs.existsSync(this.bookmarksFile)) {
        this.bookmarks = JSON.parse(fs.readFileSync(this.bookmarksFile, 'utf-8'));
      }
      if (fs.existsSync(this.notesFile)) {
        this.notes = JSON.parse(fs.readFileSync(this.notesFile, 'utf-8'));
      }
      if (fs.existsSync(this.settingsFile)) {
        const rawMap = JSON.parse(fs.readFileSync(this.settingsFile, 'utf-8'));
        this.videoSettings = new Map(Object.entries(rawMap));
      }
    } catch (e) {
      console.error('[PLAYER_SERVICE] Error initializing player storage:', e);
    }
  }

  private saveBookmarks() {
    try {
      fs.writeFileSync(this.bookmarksFile, JSON.stringify(this.bookmarks, null, 2), 'utf-8');
    } catch (e) {
      console.error('[PLAYER_SERVICE] Error saving bookmarks:', e);
    }
  }

  private saveNotes() {
    try {
      fs.writeFileSync(this.notesFile, JSON.stringify(this.notes, null, 2), 'utf-8');
    } catch (e) {
      console.error('[PLAYER_SERVICE] Error saving notes:', e);
    }
  }

  private saveSettings() {
    try {
      const obj = Object.fromEntries(this.videoSettings);
      fs.writeFileSync(this.settingsFile, JSON.stringify(obj, null, 2), 'utf-8');
    } catch (e) {
      console.error('[PLAYER_SERVICE] Error saving video settings:', e);
    }
  }

  // --- BOOKMARKS API ---
  public getBookmarks(videoId?: string): BookmarkRecord[] {
    if (videoId) {
      return this.bookmarks.filter((b) => b.videoId === videoId);
    }
    return this.bookmarks;
  }

  public addBookmark(record: Omit<BookmarkRecord, 'id' | 'createdAt'>): BookmarkRecord {
    const newBookmark: BookmarkRecord = {
      ...record,
      id: `bm-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date().toISOString()
    };
    this.bookmarks.push(newBookmark);
    this.saveBookmarks();
    return newBookmark;
  }

  public editBookmark(id:string,title:string,description:string){
    const item=this.bookmarks.find(b=>b.id===id);
    if(!item)return false;
    Object.assign(item,{title,description});
    this.saveBookmarks();return true;
  }

  public deleteBookmark(id: string): boolean {
    const idx = this.bookmarks.findIndex((b) => b.id === id);
    if (idx !== -1) {
      this.bookmarks.splice(idx, 1);
      this.saveBookmarks();
      return true;
    }
    return false;
  }

  // --- NOTES API ---
  public getNotes(videoId?: string): NoteRecord[] {
    if (videoId) {
      return this.notes.filter((n) => n.videoId === videoId);
    }
    return this.notes;
  }

  public addNote(record: Omit<NoteRecord, 'id' | 'createdAt' | 'updatedAt'>): NoteRecord {
    const now = new Date().toISOString();
    const newNote: NoteRecord = {
      ...record,
      id: `note-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      createdAt: now,
      updatedAt: now
    };
    this.notes.push(newNote);
    this.saveNotes();
    return newNote;
  }

  public updateNote(id: string, updates: Partial<Omit<NoteRecord, 'id' | 'createdAt'>>): NoteRecord | null {
    const note = this.notes.find((n) => n.id === id);
    if (note) {
      Object.assign(note, updates, { updatedAt: new Date().toISOString() });
      this.saveNotes();
      return note;
    }
    return null;
  }

  public deleteNote(id: string): boolean {
    const idx = this.notes.findIndex((n) => n.id === id);
    if (idx !== -1) {
      this.notes.splice(idx, 1);
      this.saveNotes();
      return true;
    }
    return false;
  }

  // --- VIDEO SETTINGS API ---
  public getVideoSettings(videoId: string): VideoSettingsRecord | null {
    return this.videoSettings.get(videoId) || null;
  }

  public saveVideoSettings(videoId: string, settings: Partial<VideoSettingsRecord>): VideoSettingsRecord {
    const existing = this.videoSettings.get(videoId) || { videoId };
    const updated = { ...existing, ...settings };
    this.videoSettings.set(videoId, updated);
    this.saveSettings();
    return updated;
  }

  // --- SCREENSHOT STORAGE ---
  public saveScreenshot(videoId: string, dataUrl: string): string | null {
    try {
      if(!/^[\w-]+$/.test(videoId)||!dataUrl.startsWith('data:image/png;base64,')||dataUrl.length>32000000)return null;
      const screenshotsDir = path.join(this.dataDir, 'screenshots');
      if (!fs.existsSync(screenshotsDir)) {
        fs.mkdirSync(screenshotsDir, { recursive: true });
      }

      const base64Data = dataUrl.replace(/^data:image\/\w+;base64,/, '');
      const buffer = Buffer.from(base64Data, 'base64');
      const filename = `shot-${videoId}-${Date.now()}.png`;
      const filePath = path.join(screenshotsDir, filename);

      fs.writeFileSync(filePath, buffer,{flag:'wx'});
      return filePath;
    } catch (e) {
      console.error('[PLAYER_SERVICE] Error saving screenshot:', e);
      return null;
    }
  }
}

export const playerNotesBookmarksService = new PlayerNotesBookmarksService();
