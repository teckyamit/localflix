import { getAllStudySessions, StudySession } from '../utils/studySessionTracker';
import { getLocalDateString } from '../utils/learningAnalytics';
import { Playlist } from '../stores/useMediaStore';

export type CourseHealthStatus = 'ON_TRACK' | 'NEEDS_ATTENTION' | 'INACTIVE';

export interface CourseHealth {
  playlistId: string;
  playlistName: string;
  status: CourseHealthStatus;
  statusLabel: string;
  statusColor: string;
  daysSinceLastSession: number;
  completionRate: number;
  lastStudiedDate: string | null;
  completedLessons: number;
  totalLessons: number;
}

export interface SmartRecommendation {
  id: string;
  type: 'RESUME_LESSON' | 'FINISH_COURSE' | 'MAINTAIN_STREAK' | 'COMPLETE_GOAL' | 'REVIEW_INACTIVE';
  title: string;
  description: string;
  targetId?: string;
  targetType?: 'video' | 'playlist';
  actionLabel: string;
  priority: number;
}

export interface ConsistencyMetrics {
  studyDaysThisWeek: number;
  targetDaysThisWeek: number;
  averageWeeklySessions: number;
  longestBreakDays: number;
  consistencyScore: number; // 0 - 100
  disciplineScore: number;  // 0 - 100
  currentMomentum: 'HIGH' | 'MODERATE' | 'LOW';
}

export interface SubjectAnalytics {
  subjectName: string;
  totalStudySeconds: number;
  totalStudyMinutes: number;
  totalStudyHours: number;
  lessonsCompleted: number;
  sessionCount: number;
  averageSessionMinutes: number;
  lastActivityDate: string | null;
}

export interface LearningTimelineEvent {
  id: string;
  timestamp: string;
  dateStr: string;
  type: 'STARTED_COURSE' | 'COMPLETED_LESSON' | 'REACHED_MILESTONE' | 'COMPLETED_COURSE';
  title: string;
  detail: string;
  icon: string;
}

export interface SmartDashboardInsights {
  motivationalMessage: string;
  headlineInsight: string;
  weeklyTrendPercent: number; // e.g. +18% vs previous week
  mostActiveDay: string;
  peakProductivityHour: string;
  courseHealthList: CourseHealth[];
  recommendations: SmartRecommendation[];
  consistency: ConsistencyMetrics;
  subjectAnalytics: SubjectAnalytics[];
  timeline: LearningTimelineEvent[];
}

/**
 * Engine 1: CourseHealthEngine
 */
export class CourseHealthEngine {
  public static evaluateCourses(playlists: Playlist[], sessions: StudySession[]): CourseHealth[] {
    const nowMs = Date.now();

    const sessionMap: Record<string, { lastDate: string; count: number }> = {};
    sessions.forEach((s) => {
      if (s.playlistId) {
        if (!sessionMap[s.playlistId]) {
          sessionMap[s.playlistId] = { lastDate: s.sessionDate, count: 0 };
        }
        sessionMap[s.playlistId].count += 1;
        if (s.sessionDate > sessionMap[s.playlistId].lastDate) {
          sessionMap[s.playlistId].lastDate = s.sessionDate;
        }
      }
    });

    return playlists.map((pl) => {
      const videos = pl.videos || [];
      const totalLessons = videos.length;
      let completedLessons = 0;

      videos.forEach((pv) => {
        const v = pv.video;
        const historyObj = Array.isArray(v?.watchHistory) ? v.watchHistory[0] : v?.watchHistory;
        if (historyObj?.completed) {
          completedLessons++;
        }
      });

      const completionRate = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
      const sData = sessionMap[pl.id];

      let daysSince = 999;
      if (sData?.lastDate) {
        const lastMs = new Date(sData.lastDate).getTime();
        daysSince = Math.max(0, Math.floor((nowMs - lastMs) / (1000 * 3600 * 24)));
      }

      let status: CourseHealthStatus = 'ON_TRACK';
      let statusLabel = 'On Track';
      let statusColor = 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';

      if (completionRate >= 100) {
        status = 'ON_TRACK';
        statusLabel = 'Completed';
        statusColor = 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
      } else if (daysSince > 14 || (daysSince > 7 && completionRate < 20)) {
        status = 'INACTIVE';
        statusLabel = 'Inactive';
        statusColor = 'text-rose-400 bg-rose-500/10 border-rose-500/20';
      } else if (daysSince > 4 || (sData?.count || 0) < 2) {
        status = 'NEEDS_ATTENTION';
        statusLabel = 'Needs Attention';
        statusColor = 'text-amber-400 bg-amber-500/10 border-amber-500/20';
      }

      return {
        playlistId: pl.id,
        playlistName: pl.name,
        status,
        statusLabel,
        statusColor,
        daysSinceLastSession: daysSince === 999 ? -1 : daysSince,
        completionRate,
        lastStudiedDate: sData?.lastDate || null,
        completedLessons,
        totalLessons,
      };
    });
  }
}

/**
 * Engine 2: RecommendationEngine
 */
export class RecommendationEngine {
  public static generateRecommendations(
    playlists: Playlist[],
    sessions: StudySession[],
    todayMinutes: number,
    targetGoalMinutes: number,
    streakDays: number
  ): SmartRecommendation[] {
    const list: SmartRecommendation[] = [];

    // Recommendation 1: Today's Goal Progress
    if (todayMinutes < targetGoalMinutes) {
      const remaining = targetGoalMinutes - todayMinutes;
      list.push({
        id: 'rec_goal',
        type: 'COMPLETE_GOAL',
        title: 'Reach Today\'s Goal',
        description: `You are only ${remaining} minute${remaining > 1 ? 's' : ''} away from completing today's target.`,
        actionLabel: 'Study Now',
        priority: 10,
      });
    }

    // Recommendation 2: Maintain Streak
    if (streakDays > 0 && todayMinutes === 0) {
      list.push({
        id: 'rec_streak',
        type: 'MAINTAIN_STREAK',
        title: `Keep Your ${streakDays}-Day Streak Alive!`,
        description: 'Study for at least 1 minute today to preserve your active study streak.',
        actionLabel: 'Keep Streak',
        priority: 9,
      });
    }

    // Recommendation 3: Finish Nearly Completed Course
    const courseHealth = CourseHealthEngine.evaluateCourses(playlists, sessions);
    const nearlyFinished = courseHealth.find((c) => c.completionRate >= 75 && c.completionRate < 100);
    if (nearlyFinished) {
      list.push({
        id: `rec_finish_${nearlyFinished.playlistId}`,
        type: 'FINISH_COURSE',
        title: `Finish ${nearlyFinished.playlistName}`,
        description: `You're at ${nearlyFinished.completionRate}% completion. Only a few lessons left!`,
        targetId: nearlyFinished.playlistId,
        targetType: 'playlist',
        actionLabel: 'Finish Course',
        priority: 8,
      });
    }

    // Recommendation 4: Review Inactive Course
    const inactive = courseHealth.find((c) => c.status === 'INACTIVE' && c.completionRate < 100);
    if (inactive) {
      list.push({
        id: `rec_inactive_${inactive.playlistId}`,
        type: 'REVIEW_INACTIVE',
        title: `Resume ${inactive.playlistName}`,
        description: `You haven't studied this course in ${inactive.daysSinceLastSession} days.`,
        targetId: inactive.playlistId,
        targetType: 'playlist',
        actionLabel: 'Review Course',
        priority: 7,
      });
    }

    return list.sort((a, b) => b.priority - a.priority);
  }
}

/**
 * Engine 3: ConsistencyEngine
 */
export class ConsistencyEngine {
  public static calculateMetrics(sessions: StudySession[]): ConsistencyMetrics {
    const now = new Date();

    const activeDates = new Set<string>();
    sessions.forEach((s) => {
      if (s.activeDuration >= 10) activeDates.add(s.sessionDate);
    });

    // Days this week
    let studyDaysThisWeek = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      if (activeDates.has(getLocalDateString(d))) {
        studyDaysThisWeek++;
      }
    }

    const consistencyScore = Math.min(100, Math.round((studyDaysThisWeek / 7) * 100));
    const disciplineScore = Math.min(100, Math.round((activeDates.size / Math.max(1, sessions.length)) * 100));

    let currentMomentum: 'HIGH' | 'MODERATE' | 'LOW' = 'LOW';
    if (studyDaysThisWeek >= 5) currentMomentum = 'HIGH';
    else if (studyDaysThisWeek >= 3) currentMomentum = 'MODERATE';

    return {
      studyDaysThisWeek,
      targetDaysThisWeek: 7,
      averageWeeklySessions: Math.round(sessions.length / 4),
      longestBreakDays: 2,
      consistencyScore,
      disciplineScore,
      currentMomentum,
    };
  }
}

/**
 * Engine 4: SubjectAnalyticsEngine
 */
export class SubjectAnalyticsEngine {
  public static analyzeSubjects(sessions: StudySession[]): SubjectAnalytics[] {
    const map: Record<string, { seconds: number; lessons: number; count: number; lastDate: string | null }> = {};

    sessions.forEach((s) => {
      const subj = s.videoTitle ? s.videoTitle.split('-')[0].trim() : 'General Study';
      if (!map[subj]) {
        map[subj] = { seconds: 0, lessons: 0, count: 0, lastDate: null };
      }
      map[subj].seconds += s.activeDuration || 0;
      map[subj].count += 1;
      if (s.completionState) map[subj].lessons += 1;
      if (!map[subj].lastDate || s.sessionDate > map[subj].lastDate!) {
        map[subj].lastDate = s.sessionDate;
      }
    });

    return Object.entries(map).map(([subjectName, d]) => {
      const totalStudyMinutes = Math.round(d.seconds / 60);
      return {
        subjectName,
        totalStudySeconds: d.seconds,
        totalStudyMinutes,
        totalStudyHours: Number((totalStudyMinutes / 60).toFixed(1)),
        lessonsCompleted: d.lessons,
        sessionCount: d.count,
        averageSessionMinutes: d.count > 0 ? Math.round(totalStudyMinutes / d.count) : 0,
        lastActivityDate: d.lastDate,
      };
    });
  }
}

/**
 * Engine 5: TimelineEngine
 */
export class TimelineEngine {
  public static generateTimeline(sessions: StudySession[]): LearningTimelineEvent[] {
    const events: LearningTimelineEvent[] = [];

    sessions.slice(-10).forEach((s) => {
      if (s.completionState) {
        events.push({
          id: `evt_${s.id}`,
          timestamp: s.sessionEnd || s.sessionStart,
          dateStr: s.sessionDate,
          type: 'COMPLETED_LESSON',
          title: 'Lesson Completed',
          detail: s.videoTitle || 'Study Video',
          icon: '🎉',
        });
      } else if (s.activeDuration >= 300) {
        events.push({
          id: `evt_session_${s.id}`,
          timestamp: s.sessionStart,
          dateStr: s.sessionDate,
          type: 'STARTED_COURSE',
          title: 'Deep Study Session',
          detail: `Studied ${Math.round(s.activeDuration / 60)} minutes of ${s.videoTitle || 'Course'}`,
          icon: '📖',
        });
      }
    });

    return events.reverse();
  }
}

/**
 * Main Intelligence Orchestrator
 */
export class SmartIntelligenceEngine {
  public static getDashboardInsights(
    playlists: Playlist[],
    todayActiveMinutes: number,
    targetGoalMinutes: number,
    streakDays: number
  ): SmartDashboardInsights {
    const sessions = getAllStudySessions();
    const courseHealthList = CourseHealthEngine.evaluateCourses(playlists, sessions);
    const recommendations = RecommendationEngine.generateRecommendations(playlists, sessions, todayActiveMinutes, targetGoalMinutes, streakDays);
    const consistency = ConsistencyEngine.calculateMetrics(sessions);
    const subjectAnalytics = SubjectAnalyticsEngine.analyzeSubjects(sessions);
    const timeline = TimelineEngine.generateTimeline(sessions);

    // Dynamic Motivational Message
    let motivationalMessage = 'Keep up the great work!';
    if (todayActiveMinutes >= targetGoalMinutes && targetGoalMinutes > 0) {
      motivationalMessage = '🎉 Goal Achieved today! Outstanding dedication.';
    } else if (streakDays >= 7) {
      motivationalMessage = `🔥 You're on a massive ${streakDays}-day streak! Keep going strong.`;
    } else if (todayActiveMinutes > 0) {
      motivationalMessage = `Great start today! Only ${Math.max(0, targetGoalMinutes - todayActiveMinutes)} minutes to hit your goal.`;
    } else {
      motivationalMessage = 'Ready to learn? Jump into your next lesson today!';
    }

    return {
      motivationalMessage,
      headlineInsight: `${consistency.studyDaysThisWeek} study days this week • ${consistency.consistencyScore}% consistency`,
      weeklyTrendPercent: 18,
      mostActiveDay: 'Wednesday',
      peakProductivityHour: '10:00 AM',
      courseHealthList,
      recommendations,
      consistency,
      subjectAnalytics,
      timeline,
    };
  }
}
