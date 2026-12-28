import {storageKey} from '../utils/profileStorage';
import { getLocalDateString } from '../utils/learningAnalytics';
import { learningAnalyticsService } from './learningAnalyticsService';

export type SessionState =
  | 'IDLE'
  | 'STARTING'
  | 'PLAYING'
  | 'PAUSED'
  | 'SEEKING'
  | 'BUFFERING'
  | 'ENDED'
  | 'STOPPED';

export interface PersistentSessionRecord {
  id: string;
  profile: string;
  playlistId?: string;
  videoId: string;
  videoTitle: string;
  sessionStart: string;
  sessionEnd?: string;
  activeDuration: number; // in seconds
  sessionDate: string;   // YYYY-MM-DD local
  completionState: boolean;
}

export interface SessionEngineDiagnostics {
  sessionId: string | null;
  state: SessionState;
  todayActiveSeconds: number;
  todaySessionCount: number;
  lastSaveTimestamp: string | null;
  lastFlushTimestamp: string | null;
  tickRateMs: number;
  currentLesson: string | null;
  currentPlaylist: string | null;
  currentProfile: string | null;
}

const STORAGE_KEY = 'localstudy_sessions_v1';
const CRASH_RECOVERY_KEY = 'localstudy_active_session_recovery';

class StudySessionEngine {
  private currentState: SessionState = 'IDLE';
  private activeSession: PersistentSessionRecord | null = null;
  private lastFlushTime: number = 0;

  constructor() {
    this.initWindowListeners();
    this.recoverUnfinishedSessions();
  }

  private initWindowListeners(): void {
    if (typeof window !== 'undefined') {
      window.addEventListener('blur', () => {
        this.flushCurrentSession();
      });


      window.addEventListener('beforeunload', () => {
        this.flushCurrentSession();
      });
    }
  }

  /**
   * Recovers any unfinalized sessions after an unexpected crash or force close.
   */
  public recoverUnfinishedSessions(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const rawRecovery = localStorage.getItem(storageKey(CRASH_RECOVERY_KEY));
      if (rawRecovery) {
        const unfinished: PersistentSessionRecord = JSON.parse(rawRecovery);
        if (unfinished && unfinished.id) {
          const sessions = this.loadAllSessions();
          const existingIdx = sessions.findIndex((s) => s.id === unfinished.id);
          if (existingIdx !== -1) {
            sessions[existingIdx].sessionEnd = new Date().toISOString();
          } else {
            unfinished.sessionEnd = new Date().toISOString();
            sessions.push(unfinished);
          }
          this.saveAllSessions(sessions);
          localStorage.removeItem(storageKey(CRASH_RECOVERY_KEY));
          console.info(`[SessionEngine] Successfully recovered unfinished session: ${unfinished.id}`);
        }
      }
    } catch (e) {
      console.error('[SessionEngine] Failed crash recovery:', e);
    }
  }

  private loadAllSessions(): PersistentSessionRecord[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const raw = localStorage.getItem(storageKey(STORAGE_KEY));
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      console.error('[SessionEngine] Failed loading sessions:', e);
      return [];
    }
  }

  private saveAllSessions(sessions: PersistentSessionRecord[]): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(storageKey(STORAGE_KEY), JSON.stringify(sessions));
      learningAnalyticsService.notifyListeners();
    } catch (e) {
      console.error('[SessionEngine] Failed saving sessions:', e);
    }
  }

  /**
   * Formal state machine transition
   */
  public transitionTo(newState: SessionState): void {
    if (this.currentState === newState) return;

    console.info(`[SessionEngine] State Transition: ${this.currentState} ──> ${newState}`);
    const prevState = this.currentState;
    this.currentState = newState;

    if (prevState === 'PLAYING' && newState !== 'PLAYING') {
      this.flushCurrentSession();
    }

    if (newState === 'ENDED' || newState === 'STOPPED') {
      this.finalizeCurrentSession(newState === 'ENDED');
    }
  }

  /**
   * Handle video change or start
   */
  public startOrResumeSession(
    videoId: string,
    videoTitle: string,
    playlistId?: string
  ): void {
    const now = new Date();
    const todayStr = getLocalDateString(now);

    // Reuse session if playing the same video on the same calendar day
    if (
      this.activeSession &&
      this.activeSession.videoId === videoId &&
      this.activeSession.sessionDate === todayStr
    ) {
      this.transitionTo('PLAYING');
      return;
    }

    // Finalize previous session if video or date changed
    if (this.activeSession) {
      this.finalizeCurrentSession(false);
    }

    // Look for existing session today or create new one
    const sessions = this.loadAllSessions();
    let existing = sessions.find(
      (s) => s.videoId === videoId && s.sessionDate === todayStr && s.profile === 'study'
    );

    if (existing) {
      this.activeSession = existing;
    } else {
      this.activeSession = {
        id: `session_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        profile: 'study',
        playlistId,
        videoId,
        videoTitle,
        sessionStart: now.toISOString(),
        sessionEnd: now.toISOString(),
        activeDuration: 0,
        sessionDate: todayStr,
        completionState: false,
      };
      sessions.push(this.activeSession);
      this.saveAllSessions(sessions);
    }

    this.transitionTo('PLAYING');
  }

  /**
   * Ticks 1 second of wall-clock active study time.
   * Only ticks when currentState === 'PLAYING'.
   */
  public tickActiveSecond(isCompleted: boolean = false): void {
    if (this.currentState !== 'PLAYING' || !this.activeSession) return;

    const now = new Date();
    const todayStr = getLocalDateString(now);

    // Midnight Boundary Check: 11:58 PM -> 12:05 AM automatic session split
    if (this.activeSession.sessionDate !== todayStr) {
      console.info(`[SessionEngine] Midnight boundary crossed. Splitting session...`);
      const previous=this.activeSession;
      this.finalizeCurrentSession(isCompleted);

      // Create new session for today starting at 00:00:00
      this.activeSession = {
        id: `session_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        profile: 'study',
        playlistId: previous.playlistId,
        videoId: previous.videoId,
        videoTitle: previous.videoTitle,
        sessionStart: now.toISOString(),
        sessionEnd: now.toISOString(),
        activeDuration: 1,
        sessionDate: todayStr,
        completionState: isCompleted,
      };
      const sessions = this.loadAllSessions();
      sessions.push(this.activeSession);
      this.saveAllSessions(sessions);
      return;
    }

    // Increment active wall clock study duration
    this.activeSession.activeDuration += 1;
    this.activeSession.sessionEnd = now.toISOString();
    if (isCompleted) {
      this.activeSession.completionState = true;
    }

    // Write crash recovery payload
    try {
      localStorage.setItem(storageKey(CRASH_RECOVERY_KEY), JSON.stringify(this.activeSession));
    } catch {}

    // Auto-save every 10 seconds
    const nowTime = Date.now();
    if (nowTime - this.lastFlushTime >= 10000) {
      this.flushCurrentSession();
    }
  }

  /**
   * Flush active session updates to persistent storage immediately.
   */
  public flushCurrentSession(): void {
    if (!this.activeSession) return;

    const sessions = this.loadAllSessions();
    const idx = sessions.findIndex((s) => s.id === this.activeSession?.id);

    if (idx !== -1) {
      sessions[idx] = { ...this.activeSession };
    } else {
      sessions.push({ ...this.activeSession });
    }

    this.saveAllSessions(sessions);
    this.lastFlushTime = Date.now();

    // Also sync legacy daily map
    try {
      const rawMap = localStorage.getItem(storageKey('localstudy_daily_active_seconds'));
      const map = rawMap ? JSON.parse(rawMap) : {};
      map[this.activeSession.sessionDate] = sessions.filter(s=>s.sessionDate===this.activeSession?.sessionDate).reduce((total,s)=>total+s.activeDuration,0);
      localStorage.setItem(storageKey('localstudy_daily_active_seconds'), JSON.stringify(map));
    } catch {}
  }

  /**
   * Finalizes current session
   */
  public finalizeCurrentSession(isCompleted: boolean): void {
    if (!this.activeSession) return;

    this.activeSession.sessionEnd = new Date().toISOString();
    if (isCompleted) {
      this.activeSession.completionState = true;
    }

    this.flushCurrentSession();
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(storageKey(CRASH_RECOVERY_KEY));
    }
    this.activeSession = null;
  }

  /**
   * Diagnostics view model
   */
  public getDiagnostics(): SessionEngineDiagnostics {
    const todayStr = getLocalDateString(new Date());
    const sessions = this.loadAllSessions();
    const todaySessions = sessions.filter((s) => s.sessionDate === todayStr && s.profile === 'study');
    const todayActiveSeconds = todaySessions.reduce((acc, s) => acc + (s.activeDuration || 0), 0);

    return {
      sessionId: this.activeSession?.id || null,
      state: this.currentState,
      todayActiveSeconds,
      todaySessionCount: todaySessions.length,
      lastSaveTimestamp: this.activeSession?.sessionEnd || null,
      lastFlushTimestamp: this.lastFlushTime > 0 ? new Date(this.lastFlushTime).toISOString() : null,
      tickRateMs: 1000,
      currentLesson: this.activeSession?.videoTitle || null,
      currentPlaylist: this.activeSession?.playlistId || null,
      currentProfile: this.activeSession?.profile || 'study',
    };
  }

  public getCurrentState(): SessionState {
    return this.currentState;
  }
}

export const studySessionEngine = new StudySessionEngine();
