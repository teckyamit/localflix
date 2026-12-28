import {
  getAllStudySessions,
  getTodaySessions,
  getTodayStudyActiveSeconds,
  getWeeklyStudyActiveSeconds,
  getWeeklyUniqueStudyDaysCount,
  getWeeklyCompletedLessonsCount,
  getMonthlyStudyActiveSeconds,
  getLifetimeStudyActiveSeconds
} from '../utils/studySessionTracker';
import { getLocalDateString } from '../utils/learningAnalytics';
import { LearningPreferences } from '../stores/useLearningStore';
import { Playlist } from '../stores/useMediaStore';
import { analyticsEventBus } from './analyticsEventBus';
import { SmartIntelligenceEngine, SmartDashboardInsights, CourseHealth, SmartRecommendation, ConsistencyMetrics, SubjectAnalytics, LearningTimelineEvent } from './smartIntelligenceEngine';

export interface TodayAnalytics {
  dateStr: string;
  activeSeconds: number;
  activeMinutes: number;
  sessionsCount: number;
  completedLessonsCount: number;
}

export interface WeeklyAnalytics {
  activeSeconds: number;
  activeMinutes: number;
  activeHours: number;
  totalHours: number;
  studyDaysCount: number;
  completedLessonsCount: number;
  lessonsCompleted: number;
  targetDays: number;
}

export interface MonthlyAnalytics {
  activeSeconds: number;
  activeMinutes: number;
  activeHours: number;
  studyDaysCount: number;
  completedLessonsCount: number;
}

export interface LifetimeAnalytics {
  activeSeconds: number;
  activeMinutes: number;
  activeHours: number;
  totalSessionsCount: number;
  longestSessionMinutes: number;
  avgSessionMinutes: number;
  mostStudiedSubject: string | null;
  currentStreak: number;
  bestStreak: number;
  lastStudyDate: string | null;
  studiedToday: boolean;
  activeDates: Set<string>;
}

export interface HeatmapDay {
  date: string;
  minutes: number;
  lessons: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface AchievementItem {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlocked: boolean;
  progress: number;
  category: 'lessons' | 'time' | 'playlists' | 'streak';
}

export interface DashboardSummary {
  today: TodayAnalytics;
  weekly: WeeklyAnalytics;
  lifetime: LifetimeAnalytics;
  dailyGoal: {
    isConfigured: boolean;
    goalType: string;
    target: number;
    current: number;
    formattedCurrent: string;
    remaining: number;
    percent: number;
  };
  streak: {
    currentStreak: number;
    bestStreak: number;
    lastStudyDate: string | null;
    studiedToday: boolean;
    activeDates: Set<string>;
  };
}

export interface CourseInsight {
  playlistId: string;
  playlistName: string;
  totalLessons: number;
  completedLessons: number;
  completionRate: number;
  totalDurationSeconds: number;
  remainingDurationSeconds: number;
  totalActiveStudySeconds: number;
  lastStudiedDate: string | null;
}

class LearningAnalyticsService {
  private listeners: Set<() => void> = new Set();
  private cache: {
    timestamp: number;
    sessionsHash: string;
    today?: TodayAnalytics;
    weekly?: WeeklyAnalytics;
    monthly?: MonthlyAnalytics;
    lifetime?: LifetimeAnalytics;
    heatmap?: HeatmapDay[];
  } = { timestamp: 0, sessionsHash: '' };

  public subscribe(callback: () => void): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  public notifyListeners(): void {
    this.invalidateCache();
    analyticsEventBus.emit('CACHE_UPDATED', { timestamp: new Date().toISOString() });
    this.listeners.forEach((cb) => {
      try {
        cb();
      } catch (e) {
        console.error('Analytics listener error:', e);
      }
    });
  }

  public invalidateCache(): void {
    this.cache.timestamp = 0;
    this.cache.sessionsHash = '';
  }

  public getTodayAnalytics(): TodayAnalytics {
    const todaySessions = getTodaySessions();
    const activeSeconds = getTodayStudyActiveSeconds();
    const completedLessonsCount = todaySessions.filter((s) => s.completionState).length;

    return {
      dateStr: getLocalDateString(new Date()),
      activeSeconds,
      activeMinutes: Math.round(activeSeconds / 60),
      sessionsCount: todaySessions.length,
      completedLessonsCount,
    };
  }

  public getWeeklyAnalytics(prefs?: LearningPreferences): WeeklyAnalytics {
    const activeSeconds = getWeeklyStudyActiveSeconds();
    const activeMinutes = Math.round(activeSeconds / 60);
    const studyDaysCount = getWeeklyUniqueStudyDaysCount();
    const completedLessonsCount = getWeeklyCompletedLessonsCount();
    const activeHours = Number((activeMinutes / 60).toFixed(1));

    const targetDays = prefs?.studyDays === 'daily' ? 7 : prefs?.studyDays === 'weekdays' ? 5 : (prefs?.customDays?.length || 5);

    return {
      activeSeconds,
      activeMinutes,
      activeHours,
      totalHours: activeHours,
      studyDaysCount,
      completedLessonsCount,
      lessonsCompleted: completedLessonsCount,
      targetDays,
    };
  }

  public getMonthlyAnalytics(): MonthlyAnalytics {
    const activeSeconds = getMonthlyStudyActiveSeconds();
    const activeMinutes = Math.round(activeSeconds / 60);

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const sessions = getAllStudySessions().filter((s) => new Date(s.sessionStart).getTime() >= startOfMonth);

    const daysSet = new Set<string>();
    let completedCount = 0;
    sessions.forEach((s) => {
      if (s.activeDuration >= 10) daysSet.add(s.sessionDate);
      if (s.completionState) completedCount++;
    });

    return {
      activeSeconds,
      activeMinutes,
      activeHours: Number((activeMinutes / 60).toFixed(1)),
      studyDaysCount: daysSet.size,
      completedLessonsCount: completedCount,
    };
  }

  public getLifetimeAnalytics(): LifetimeAnalytics {
    const sessions = getAllStudySessions();
    const activeSeconds = getLifetimeStudyActiveSeconds();
    const activeMinutes = Math.round(activeSeconds / 60);

    let longestSessionSecs = 0;
    const subjectTimeMap: Record<string, number> = {};
    const activeDates = new Set<string>();
    let latestStudyDate: string | null = null;

    sessions.forEach((s) => {
      if (s.activeDuration > longestSessionSecs) {
        longestSessionSecs = s.activeDuration;
      }
      if (s.activeDuration >= 10) {
        activeDates.add(s.sessionDate);
        latestStudyDate = s.sessionDate;
      }
      const subj = s.videoTitle || 'General Study';
      subjectTimeMap[subj] = (subjectTimeMap[subj] || 0) + s.activeDuration;
    });

    const avgSessionMinutes = sessions.length > 0 ? Math.round(activeSeconds / sessions.length / 60) : 0;
    const longestSessionMinutes = Math.round(longestSessionSecs / 60);

    let mostStudiedSubject: string | null = null;
    let maxSubjTime = 0;
    Object.entries(subjectTimeMap).forEach(([subj, time]) => {
      if (time > maxSubjTime) {
        maxSubjTime = time;
        mostStudiedSubject = subj;
      }
    });

    // Calculate Streak from StudySessions
    const todayStr = getLocalDateString(new Date());
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const studiedToday = activeDates.has(todayStr);

    let currentStreak = 0;
    let checkDate = studiedToday ? new Date() : yesterday;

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
    Array.from(activeDates).sort().forEach((dStr) => {
      const cur = new Date(dStr);
      if (!prevDate) {
        tempStreak = 1;
      } else {
        const diff = Math.round((cur.getTime() - prevDate.getTime()) / (1000 * 3600 * 24));
        if (diff === 1) tempStreak++;
        else if (diff > 1) tempStreak = 1;
      }
      if (tempStreak > bestStreak) bestStreak = tempStreak;
      prevDate = cur;
    });

    return {
      activeSeconds,
      activeMinutes,
      activeHours: Number((activeMinutes / 60).toFixed(1)),
      totalSessionsCount: sessions.length,
      longestSessionMinutes,
      avgSessionMinutes,
      mostStudiedSubject,
      currentStreak,
      bestStreak: Math.max(bestStreak, currentStreak),
      lastStudyDate: latestStudyDate,
      studiedToday,
      activeDates,
    };
  }

  public getHeatmap(): HeatmapDay[] {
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
    const daysToRender = 180;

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

  public getAchievements(playlists: Playlist[]): AchievementItem[] {
    const lifetime = this.getLifetimeAnalytics();
    const sessions = getAllStudySessions();
    const completedLessonsCount = sessions.filter((s) => s.completionState).length;
    const totalWatchHours = lifetime.activeHours;

    const completedPlaylistsCount = playlists.filter((pl) => {
      if (!pl.videos || pl.videos.length === 0) return false;
      return pl.videos.every((pv) => {
        const v = pv.video;
        const historyObj = Array.isArray(v?.watchHistory) ? v.watchHistory[0] : v?.watchHistory;
        return historyObj?.completed === true;
      });
    }).length;

    return [
      {
        id: 'first_lesson',
        title: 'First Step',
        description: 'Complete your first lesson.',
        icon: '🚀',
        unlocked: completedLessonsCount >= 1,
        progress: Math.min(100, (completedLessonsCount / 1) * 100),
        category: 'lessons',
      },
      {
        id: '10_lessons',
        title: 'Dedicated Learner',
        description: 'Complete 10 lessons in LocalStudy.',
        icon: '📚',
        unlocked: completedLessonsCount >= 10,
        progress: Math.min(100, Math.round((completedLessonsCount / 10) * 100)),
        category: 'lessons',
      },
      {
        id: '100_lessons',
        title: 'Scholar',
        description: 'Complete 100 lessons across all courses.',
        icon: '🎓',
        unlocked: completedLessonsCount >= 100,
        progress: Math.min(100, Math.round((completedLessonsCount / 100) * 100)),
        category: 'lessons',
      },
      {
        id: '10_hours',
        title: 'Focus Pioneer',
        description: 'Accumulate 10 hours of active learning time.',
        icon: '⏱️',
        unlocked: totalWatchHours >= 10,
        progress: Math.min(100, Math.round((totalWatchHours / 10) * 100)),
        category: 'time',
      },
      {
        id: '100_hours',
        title: 'Mastery Candidate',
        description: 'Accumulate 100 hours of active learning time.',
        icon: '⏳',
        unlocked: totalWatchHours >= 100,
        progress: Math.min(100, Math.round((totalWatchHours / 100) * 100)),
        category: 'time',
      },
      {
        id: 'first_playlist',
        title: 'Course Graduate',
        description: 'Fully complete all lessons in a playlist.',
        icon: '🏆',
        unlocked: completedPlaylistsCount >= 1,
        progress: Math.min(100, completedPlaylistsCount >= 1 ? 100 : 0),
        category: 'playlists',
      },
      {
        id: '7_day_streak',
        title: 'Consistent Learner',
        description: 'Achieve a 7-day study streak.',
        icon: '🔥',
        unlocked: lifetime.bestStreak >= 7,
        progress: Math.min(100, Math.round((lifetime.bestStreak / 7) * 100)),
        category: 'streak',
      },
      {
        id: '30_day_streak',
        title: 'Unstoppable Mind',
        description: 'Achieve a 30-day study streak.',
        icon: '⚡',
        unlocked: lifetime.bestStreak >= 30,
        progress: Math.min(100, Math.round((lifetime.bestStreak / 30) * 100)),
        category: 'streak',
      },
    ];
  }

  public getDashboardSummary(prefs: LearningPreferences): DashboardSummary {
    const today = this.getTodayAnalytics();
    const weekly = this.getWeeklyAnalytics(prefs);
    const lifetime = this.getLifetimeAnalytics();

    const targetMinutes = prefs.dailyGoalValue || 30;

    let current = 0;
    if (prefs.dailyGoalType === 'lessons') {
      current = today.completedLessonsCount;
    } else {
      current = today.activeMinutes;
    }

    const remaining = Math.max(0, targetMinutes - current);
    const percent = Math.min(100, Math.round((current / targetMinutes) * 100));

    return {
      today,
      weekly,
      lifetime,
      dailyGoal: {
        isConfigured: true,
        goalType: prefs.dailyGoalType,
        target: targetMinutes,
        current,
        formattedCurrent: `${current}m`,
        remaining,
        percent,
      },
      streak: {
        currentStreak: lifetime.currentStreak,
        bestStreak: lifetime.bestStreak,
        lastStudyDate: lifetime.lastStudyDate,
        studiedToday: lifetime.studiedToday,
        activeDates: lifetime.activeDates,
      },
    };
  }

  public getCourseInsights(playlists: Playlist[]): CourseInsight[] {
    const sessions = getAllStudySessions();
    const sessionMapByPlaylist: Record<string, { seconds: number; lastDate: string | null }> = {};

    sessions.forEach((s) => {
      if (s.playlistId) {
        if (!sessionMapByPlaylist[s.playlistId]) {
          sessionMapByPlaylist[s.playlistId] = { seconds: 0, lastDate: null };
        }
        sessionMapByPlaylist[s.playlistId].seconds += s.activeDuration || 0;
        sessionMapByPlaylist[s.playlistId].lastDate = s.sessionDate;
      }
    });

    return playlists.map((pl) => {
      const videos = pl.videos || [];
      const totalLessons = videos.length;
      let completedLessons = 0;
      let totalDurationSeconds = 0;
      let remainingDurationSeconds = 0;

      videos.forEach((pv) => {
        const v = pv.video;
        const historyObj = Array.isArray(v?.watchHistory) ? v.watchHistory[0] : v?.watchHistory;
        const dur = v?.duration || historyObj?.duration || 0;
        const pos = historyObj?.lastPosition || 0;

        totalDurationSeconds += dur;

        if (historyObj?.completed) {
          completedLessons++;
        } else {
          remainingDurationSeconds += Math.max(0, dur - pos);
        }
      });

      const completionRate = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
      const sessionData = sessionMapByPlaylist[pl.id] || { seconds: 0, lastDate: null };

      return {
        playlistId: pl.id,
        playlistName: pl.name,
        totalLessons,
        completedLessons,
        completionRate,
        totalDurationSeconds,
        remainingDurationSeconds,
        totalActiveStudySeconds: sessionData.seconds,
        lastStudiedDate: sessionData.lastDate,
      };
    });
  }

  // Unified Public Facade API
  public getDashboard(prefs: LearningPreferences): DashboardSummary {
    return this.getDashboardSummary(prefs);
  }

  public getHomeSummary(prefs: LearningPreferences): DashboardSummary {
    return this.getDashboardSummary(prefs);
  }

  public getLearningHub(prefs: LearningPreferences, playlists: Playlist[]) {
    return {
      summary: this.getDashboardSummary(prefs),
      heatmap: this.getHeatmap(),
      achievements: this.getAchievements(playlists),
      courseInsights: this.getCourseInsights(playlists),
    };
  }

  public getStatistics() {
    return {
      today: this.getTodayAnalytics(),
      weekly: this.getWeeklyAnalytics(),
      monthly: this.getMonthlyAnalytics(),
      lifetime: this.getLifetimeAnalytics(),
      heatmap: this.getHeatmap(),
    };
  }

  public getPlaylistInsights(playlistId: string, playlists: Playlist[]): CourseInsight | null {
    const all = this.getCourseInsights(playlists);
    return all.find((c) => c.playlistId === playlistId) || null;
  }

  public getCourseInsightsByVideo(videoId: string, playlists: Playlist[]): CourseInsight | null {
    const all = this.getCourseInsights(playlists);
    return all.find((c) => {
      const pl = playlists.find((p) => p.id === c.playlistId);
      return pl?.videos?.some((pv) => pv.video?.id === videoId);
    }) || null;
  }

  // Future Modules Expansion API
  public getPlannerSummary() {
    const today = this.getTodayAnalytics();
    const weekly = this.getWeeklyAnalytics();
    return {
      suggestedDailyMinutes: 30,
      todayCompletedMinutes: today.activeMinutes,
      weeklyCompletedMinutes: weekly.activeMinutes,
    };
  }

  public getPomodoroSummary() {
    const today = this.getTodayAnalytics();
    return {
      completedPomodoros: Math.floor(today.activeMinutes / 25),
      activeStudySecondsToday: today.activeSeconds,
    };
  }

  public getXpAndMilestones() {
    const lifetime = this.getLifetimeAnalytics();
    const xp = lifetime.activeMinutes * 10;
    const level = Math.floor(xp / 1000) + 1;
    return {
      totalXp: xp,
      level,
      xpToNextLevel: 1000 - (xp % 1000),
    };
  }

  public getAnalyticsInspectorState() {
    const today = this.getTodayAnalytics();
    const weekly = this.getWeeklyAnalytics();
    const monthly = this.getMonthlyAnalytics();
    const lifetime = this.getLifetimeAnalytics();

    return {
      lastRefresh: new Date(this.cache.timestamp).toISOString(),
      cacheValid: Date.now() - this.cache.timestamp < 3000,
      subscriberCount: this.listeners.size + analyticsEventBus.getSubscriberCount(),
      sessionCount: lifetime.totalSessionsCount,
      todayMinutes: today.activeMinutes,
      weeklyMinutes: weekly.activeMinutes,
      monthlyMinutes: monthly.activeMinutes,
      lifetimeMinutes: lifetime.activeMinutes,
      currentStreak: lifetime.currentStreak,
      sourceVersion: 'v1_event_bus',
      recentEvents: analyticsEventBus.getEventHistory(),
    };
  }

  // Phase 6: Smart Intelligence API Methods
  public getSmartDashboardInsights(playlists: Playlist[], prefs: LearningPreferences): SmartDashboardInsights {
    const today = this.getTodayAnalytics();
    const lifetime = this.getLifetimeAnalytics();
    const targetGoal = prefs.dailyGoalValue || 30;

    return SmartIntelligenceEngine.getDashboardInsights(
      playlists,
      today.activeMinutes,
      targetGoal,
      lifetime.currentStreak
    );
  }

  public getCourseHealthList(playlists: Playlist[]): CourseHealth[] {
    return SmartIntelligenceEngine.getDashboardInsights(playlists, 0, 30, 0).courseHealthList;
  }

  public getSmartRecommendations(playlists: Playlist[], prefs: LearningPreferences): SmartRecommendation[] {
    const insights = this.getSmartDashboardInsights(playlists, prefs);
    return insights.recommendations;
  }

  public getConsistencyMetrics(): ConsistencyMetrics {
    return SmartIntelligenceEngine.getDashboardInsights([], 0, 30, 0).consistency;
  }

  public getSubjectAnalytics(): SubjectAnalytics[] {
    return SmartIntelligenceEngine.getDashboardInsights([], 0, 30, 0).subjectAnalytics;
  }

  public getLearningTimeline(): LearningTimelineEvent[] {
    return SmartIntelligenceEngine.getDashboardInsights([], 0, 30, 0).timeline;
  }
}

export const learningAnalyticsService = new LearningAnalyticsService();
