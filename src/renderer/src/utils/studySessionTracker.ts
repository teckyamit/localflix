import {storageKey} from '../utils/profileStorage';
import { getLocalDateString } from './learningAnalytics';

export interface StudySession {
  id: string;
  profile: string; // 'study'
  playlistId?: string;
  videoId: string;
  videoTitle: string;
  sessionStart: string; // ISO timestamp
  sessionEnd?: string;   // ISO timestamp
  activeDuration: number; // in seconds
  sessionDate: string;   // YYYY-MM-DD local date
  completionState: boolean;
}

const STORAGE_KEY = 'localstudy_sessions_v1';

function loadSessionsFromStorage(): StudySession[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(storageKey(STORAGE_KEY));
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.error('Failed to load study sessions:', e);
  }
  return [];
}

function saveSessionsToStorage(sessions: StudySession[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(storageKey(STORAGE_KEY), JSON.stringify(sessions));
  } catch (e) {
    console.error('Failed to save study sessions:', e);
  }
}

/**
 * Record or tick active playback duration for the current study session.
 * Flushes to localStorage immediately on every tick.
 */
export function recordActiveStudyTick(
  videoId: string,
  videoTitle: string,
  playlistId?: string,
  isCompleted: boolean = false
): void {
  if (typeof localStorage === 'undefined' || !videoId) return;

  const now = new Date();
  const todayStr = getLocalDateString(now);
  const sessions = loadSessionsFromStorage();

  // Find existing session for today with this videoId, or create one
  let session = sessions.find(
    (s) => s.videoId === videoId && s.sessionDate === todayStr && s.profile === 'study'
  );

  if (!session) {
    session = {
      id: `session_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      profile: 'study',
      playlistId,
      videoId,
      videoTitle,
      sessionStart: now.toISOString(),
      sessionEnd: now.toISOString(),
      activeDuration: 1,
      sessionDate: todayStr,
      completionState: isCompleted,
    };
    sessions.push(session);
  } else {
    session.activeDuration += 1;
    session.sessionEnd = now.toISOString();
    if (isCompleted) {
      session.completionState = true;
    }
  }

  // Also sync legacy daily map for backward compatibility
  try {
    const rawMap = localStorage.getItem(storageKey('localstudy_daily_active_seconds'));
    const map = rawMap ? JSON.parse(rawMap) : {};
    map[todayStr] = (map[todayStr] || 0) + 1;
    localStorage.setItem(storageKey('localstudy_daily_active_seconds'), JSON.stringify(map));
  } catch {}

  saveSessionsToStorage(sessions);

  // Notify analytics listeners of session updates
  void import('../services/learningAnalyticsService')
    .then(({learningAnalyticsService})=>learningAnalyticsService.notifyListeners())
    .catch(error=>console.warn('Analytics refresh failed',error));
}

/**
 * Returns all recorded study sessions.
 */
export function getAllStudySessions(): StudySession[] {
  return loadSessionsFromStorage().filter((s) => s.profile === 'study');
}

/**
 * Returns active study sessions recorded strictly TODAY (local YYYY-MM-DD).
 */
export function getTodaySessions(): StudySession[] {
  const todayStr = getLocalDateString(new Date());
  return getAllStudySessions().filter((s) => s.sessionDate === todayStr);
}

/**
 * Returns total active study duration in seconds recorded TODAY.
 */
export function getTodayStudyActiveSeconds(): number {
  const todaySessions = getTodaySessions();
  return todaySessions.reduce((acc, s) => acc + (s.activeDuration || 0), 0);
}

/**
 * Helper to get Monday 00:00 local time of current week.
 */
function getStartOfWeek(d: Date): Date {
  const date = new Date(d);
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(date.setDate(diff));
  monday.setHours(0, 0, 0, 0);
  return monday;
}

/**
 * Returns active study sessions recorded during current calendar week (Monday to today).
 */
export function getWeeklySessions(): StudySession[] {
  const monday = getStartOfWeek(new Date());
  const mondayTime = monday.getTime();
  return getAllStudySessions().filter((s) => {
    const d = new Date(s.sessionStart);
    return d.getTime() >= mondayTime;
  });
}

/**
 * Returns total active study duration in seconds recorded during current calendar week.
 */
export function getWeeklyStudyActiveSeconds(): number {
  return getWeeklySessions().reduce((acc, s) => acc + (s.activeDuration || 0), 0);
}

/**
 * Returns count of unique study days in current calendar week.
 */
export function getWeeklyUniqueStudyDaysCount(): number {
  const weekly = getWeeklySessions();
  const daysSet = new Set<string>();
  weekly.forEach((s) => {
    if (s.activeDuration >= 10) {
      daysSet.add(s.sessionDate);
    }
  });
  return daysSet.size;
}

/**
 * Returns count of completed lessons in current calendar week.
 */
export function getWeeklyCompletedLessonsCount(): number {
  const weekly = getWeeklySessions();
  return weekly.filter((s) => s.completionState).length;
}

/**
 * Returns total active study duration in seconds recorded during current calendar month.
 */
export function getMonthlyStudyActiveSeconds(): number {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return getAllStudySessions()
    .filter((s) => new Date(s.sessionStart).getTime() >= startOfMonth)
    .reduce((acc, s) => acc + (s.activeDuration || 0), 0);
}

/**
 * Returns total cumulative lifetime active study seconds recorded across all sessions.
 */
export function getLifetimeStudyActiveSeconds(): number {
  return getAllStudySessions().reduce((acc, s) => acc + (s.activeDuration || 0), 0);
}
