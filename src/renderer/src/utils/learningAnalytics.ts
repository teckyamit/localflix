import {storageKey} from '../utils/profileStorage';
import { MediaItem, Playlist } from '../stores/useMediaStore';
import { LearningPreferences } from '../stores/useLearningStore';
import {
  getTodayStudyActiveSeconds,
  getWeeklyStudyActiveSeconds,
  getWeeklyUniqueStudyDaysCount,
  getWeeklyCompletedLessonsCount,
  getMonthlyStudyActiveSeconds,
  getLifetimeStudyActiveSeconds,
  getAllStudySessions
} from './studySessionTracker';
import { learningAnalyticsService } from '../services/learningAnalyticsService';

export interface StreakInfo {
  currentStreak: number;
  bestStreak: number;
  lastStudyDate: string | null;
  studiedToday: boolean;
  activeDates: Set<string>;
}

export interface DailyGoalProgress {
  isConfigured: boolean;
  goalType: 'minutes' | 'lessons';
  target: number;
  current: number;
  formattedCurrent?: string;
  remaining: number;
  percent: number;
}

export interface WeeklySummary {
  studyDaysCount: number;
  totalHours: number;
  lessonsCompleted: number;
  targetDays: number;
}

export interface HeatmapDay {
  date: string; // YYYY-MM-DD
  minutes: number;
  lessons: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string; // emoji or icon key
  unlocked: boolean;
  progress: number; // 0 to 100
  unlockedAt?: string;
  category: 'lessons' | 'time' | 'streak' | 'playlists';
}

export interface LearningAnalyticsData {
  avgSessionMinutes: number;
  longestSessionMinutes: number;
  mostStudiedPlaylist: string | null;
  mostStudiedSubject: string | null;
  totalLearningTimeSeconds: number;
  totalLessonsCompleted: number;
}

// Helper to get local date string YYYY-MM-DD
export function getLocalDateString(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Gets all recorded daily active playback seconds from localStorage.
 * Format: { [dateStr: YYYY-MM-DD]: active_seconds }
 */
export function getDailyActiveSecondsMap(): Record<string, number> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(storageKey('localstudy_daily_active_seconds'));
    if (raw) return JSON.parse(raw);
  } catch {}
  return {};
}

/**
 * 1. TODAY'S Active Study Seconds & Minutes
 * Returns duration of active study sessions recorded strictly TODAY (local YYYY-MM-DD).
 */
export function getTodayStudySeconds(_mediaItems?: MediaItem[]): number {
  return getTodayStudyActiveSeconds();
}

export function getTodayStudyMinutes(_mediaItems?: MediaItem[]): number {
  const seconds = getTodayStudySeconds(_mediaItems);
  return Math.round(seconds / 60);
}

/**
 * Helper to format study duration as "Xm Ys" or "Xm" or "Xh Ym"
 */
export function formatStudyDurationText(totalSeconds: number): string {
  if (totalSeconds <= 0) return '0m';
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  if (mins === 0) {
    return `${secs}s`;
  }
  if (mins < 60) {
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

/**
 * 2. WEEKLY Active Study Minutes
 * Sums active study seconds recorded during current calendar week (Monday to today).
 */
export function getWeeklyStudyMinutes(_mediaItems?: MediaItem[]): number {
  const sec = getWeeklyStudyActiveSeconds();
  return Math.round(sec / 60);
}

/**
 * 3. WEEKLY Study Days
 * Returns count of unique study days recorded during current calendar week.
 */
export function getWeeklyStudyDays(_mediaItems?: MediaItem[]): number {
  return getWeeklyUniqueStudyDaysCount();
}

/**
 * 4. WEEKLY Completed Lessons
 * Returns count of lessons completed during current calendar week only.
 */
export function getWeeklyCompletedLessons(_mediaItems: MediaItem[]): number {
  return getWeeklyCompletedLessonsCount();
}

/**
 * 5. MONTHLY Study Minutes
 * Sums active study seconds recorded during current calendar month.
 */
export function getMonthlyStudyMinutes(_mediaItems?: MediaItem[]): number {
  const sec = getMonthlyStudyActiveSeconds();
  return Math.round(sec / 60);
}

/**
 * 6. LIFETIME Study Minutes
 * Returns total cumulative watch time recorded across all watch sessions.
 */
export function getLifetimeStudyMinutes(_mediaItems: MediaItem[]): number {
  const sec = getLifetimeStudyActiveSeconds();
  return Math.round(sec / 60);
}

/**
 * Record active playback seconds for today (call during active playback)
 */
export function recordActiveStudySeconds(seconds: number = 1): void {
  if (typeof localStorage === 'undefined' || seconds <= 0) return;
  const todayStr = getLocalDateString(new Date());
  try {
    const raw = localStorage.getItem(storageKey('localstudy_daily_active_seconds'));
    const obj = raw ? JSON.parse(raw) : {};
    obj[todayStr] = (obj[todayStr] || 0) + seconds;
    localStorage.setItem(storageKey('localstudy_daily_active_seconds'), JSON.stringify(obj));
  } catch (e) {
    console.error('Failed to record active study seconds:', e);
  }
}

/**
 * Calculates current streak, best streak, and last study date from watch history
 */
export function calculateStreak(mediaItems: MediaItem[]): StreakInfo {
  const activeDates = new Set<string>();
  let latestWatchedTime = 0;
  let latestWatchedDateStr: string | null = null;

  // Add recorded active study dates from localStorage
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(storageKey('localstudy_daily_active_seconds'));
      if (raw) {
        const obj = JSON.parse(raw);
        Object.entries(obj).forEach(([dateStr, secs]) => {
          if (typeof secs === 'number' && secs > 30) {
            activeDates.add(dateStr);
          }
        });
      }
    } catch {}
  }

  mediaItems.forEach((item) => {
    if (item.watchHistory && item.watchHistory.lastPosition > 5 && item.watchHistory.lastWatched) {
      const d = new Date(item.watchHistory.lastWatched);
      if (!isNaN(d.getTime())) {
        const dateStr = getLocalDateString(d);
        activeDates.add(dateStr);

        if (d.getTime() > latestWatchedTime) {
          latestWatchedTime = d.getTime();
          latestWatchedDateStr = dateStr;
        }
      }
    }
  });

  if (activeDates.size === 0) {
    return {
      currentStreak: 0,
      bestStreak: 0,
      lastStudyDate: null,
      studiedToday: false,
      activeDates,
    };
  }

  const todayStr = getLocalDateString(new Date());
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  const studiedToday = activeDates.has(todayStr);

  const sortedDates = Array.from(activeDates).sort();

  let currentStreak = 0;
  let checkDate = new Date();

  if (!studiedToday) {
    checkDate = yesterday;
  }

  while (true) {
    const dStr = getLocalDateString(checkDate);
    if (activeDates.has(dStr)) {
      currentStreak++;
      checkDate.setDate(checkDate.getDate() - 1);
    } else {
      break;
    }
  }

  let bestStreak = 0;
  let tempStreak = 0;
  let prevDate: Date | null = null;

  sortedDates.forEach((dateStr) => {
    const currentDate = new Date(dateStr);
    if (!prevDate) {
      tempStreak = 1;
    } else {
      const diffTime = currentDate.getTime() - prevDate.getTime();
      const diffDays = Math.round(diffTime / (1000 * 3600 * 24));
      if (diffDays === 1) {
        tempStreak++;
      } else if (diffDays > 1) {
        tempStreak = 1;
      }
    }
    if (tempStreak > bestStreak) {
      bestStreak = tempStreak;
    }
    prevDate = currentDate;
  });

  return {
    currentStreak,
    bestStreak: Math.max(bestStreak, currentStreak),
    lastStudyDate: latestWatchedDateStr,
    studiedToday,
    activeDates,
  };
}

/**
 * Calculates progress towards user's daily goal for today
 */
export function calculateDailyGoalProgress(
  mediaItems: MediaItem[],
  prefs: LearningPreferences
): DailyGoalProgress {
  if (!prefs.dailyGoalValue || prefs.dailyGoalValue <= 0) {
    return {
      isConfigured: false,
      goalType: prefs.dailyGoalType,
      target: 0,
      current: 0,
      formattedCurrent: '0m',
      remaining: 0,
      percent: 0,
    };
  }

  const target = prefs.dailyGoalValue;
  let current = 0;
  let formattedCurrent = '0m';

  if (prefs.dailyGoalType === 'minutes') {
    const todaySecs = getTodayStudySeconds(mediaItems);
    current = Math.round(todaySecs / 60);
    formattedCurrent = formatStudyDurationText(todaySecs);
  } else {
    // Count lessons completed today
    const todayStr = getLocalDateString(new Date());
    mediaItems.forEach((item) => {
      if (item.watchHistory && item.watchHistory.lastWatched) {
        const d = new Date(item.watchHistory.lastWatched);
        if (getLocalDateString(d) === todayStr && item.watchHistory.completed) {
          current++;
        }
      }
    });
    formattedCurrent = `${current}`;
  }

  const remaining = Math.max(0, target - current);
  const percent = Math.min(100, Math.round((current / target) * 100));

  return {
    isConfigured: true,
    goalType: prefs.dailyGoalType,
    target,
    current,
    formattedCurrent,
    remaining,
    percent,
  };
}

/**
 * Calculates weekly goal summary
 */
export function calculateWeeklySummary(
  mediaItems: MediaItem[],
  prefs: LearningPreferences
): WeeklySummary {
  const weeklyMins = getWeeklyStudyMinutes(mediaItems);
  const studyDaysCount = getWeeklyStudyDays(mediaItems);
  const lessonsCompleted = getWeeklyCompletedLessons(mediaItems);

  const targetDays = prefs.studyDays === 'daily' ? 7 : prefs.studyDays === 'weekdays' ? 5 : (prefs.customDays?.length || 5);

  return {
    studyDaysCount,
    totalHours: Number((weeklyMins / 60).toFixed(1)),
    lessonsCompleted,
    targetDays,
  };
}

/**
 * Generates GitHub style contribution heatmap data
 */
export function generateContributionHeatmap(_mediaItems: MediaItem[]): HeatmapDay[] {
  const sessions = getAllStudySessions();
  const dailyMap: Record<string, { seconds: number; lessons: number }> = {};

  sessions.forEach((s) => {
    if (!dailyMap[s.sessionDate]) {
      dailyMap[s.sessionDate] = { seconds: 0, lessons: 0 };
    }
    dailyMap[s.sessionDate].seconds += s.activeDuration || 0;
    if (s.completionState) {
      dailyMap[s.sessionDate].lessons += 1;
    }
  });

  const heatmap: HeatmapDay[] = [];
  const today = new Date();
  const daysToRender = 180; // Past 6 months

  for (let i = daysToRender - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dateStr = getLocalDateString(d);

    const entry = dailyMap[dateStr] || { seconds: 0, lessons: 0 };
    const minutesOnDate = Math.round(entry.seconds / 60);
    const lessonsOnDate = entry.lessons;

    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (minutesOnDate > 0 || lessonsOnDate > 0) {
      if (minutesOnDate >= 90) level = 4;
      else if (minutesOnDate >= 60) level = 3;
      else if (minutesOnDate >= 30) level = 2;
      else level = 1;
    }

    heatmap.push({
      date: dateStr,
      minutes: minutesOnDate,
      lessons: lessonsOnDate,
      level,
    });
  }

  return heatmap;
}

/**
 * Calculates unlock status for achievements based on real activity via learningAnalyticsService
 */
export function calculateAchievements(
  _mediaItems: MediaItem[],
  playlists: Playlist[]
): Achievement[] {
  return learningAnalyticsService.getAchievements(playlists) as Achievement[];
}

/**
 * Calculates general learning analytics via learningAnalyticsService
 */
export function calculateLearningAnalytics(
  _mediaItems: MediaItem[],
  playlists: Playlist[]
): LearningAnalyticsData {
  const lifetime = learningAnalyticsService.getLifetimeAnalytics();
  const today = learningAnalyticsService.getTodayAnalytics();

  let topPlaylist: string | null = null;
  let maxPlVideos = 0;
  playlists.forEach((pl) => {
    if (pl.videos && pl.videos.length > maxPlVideos) {
      maxPlVideos = pl.videos.length;
      topPlaylist = pl.name;
    }
  });

  return {
    avgSessionMinutes: lifetime.avgSessionMinutes,
    longestSessionMinutes: lifetime.longestSessionMinutes,
    mostStudiedPlaylist: topPlaylist,
    mostStudiedSubject: lifetime.mostStudiedSubject,
    totalLearningTimeSeconds: lifetime.activeSeconds,
    totalLessonsCompleted: today.completedLessonsCount,
  };
}
