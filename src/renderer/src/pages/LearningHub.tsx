import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  GraduationCap, Flame, Target, Calendar, TrendingUp, Clock, Play, 
  Settings, Check, X, ShieldAlert, BookOpen, FolderOpen, Plus, ChevronRight, CheckCircle2
} from 'lucide-react';
import { useMediaStore, mapDbVideoToMediaItem } from '../stores/useMediaStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useLearningStore, DailyGoalType, StudyDaysOption } from '../stores/useLearningStore';
import { learningAnalyticsService } from '../services/learningAnalyticsService';
import PageHeader from '../components/common/PageHeader';
import MetricCard from '../components/common/MetricCard';
import Button from '../components/common/Button';
import MediaArtwork from '../components/common/MediaArtwork';
import { parseFileName } from '../utils/mediaUtils';

export default function LearningHub() {
  const navigate = useNavigate();
  const { mediaItems, playlists, setSelectedMediaItem } = useMediaStore();
  const playVideo = usePlayerStore((state) => state.playVideo);

  // Learning preferences store
  const prefs = useLearningStore();
  const { 
    dailyGoalType, dailyGoalValue, studyDays, 
    enableNotifications, updatePreferences 
  } = prefs;

  // Preferences Modal state
  const [showPrefModal, setShowPrefModal] = useState(false);
  const [tempGoalType, setTempGoalType] = useState<DailyGoalType>(dailyGoalType);
  const [tempGoalVal, setTempGoalVal] = useState<number>(dailyGoalValue);
  const [tempStudyDays, setTempStudyDays] = useState<StudyDaysOption>(studyDays);
  const [tempNotifications, setTempNotifications] = useState<boolean>(enableNotifications);

  // Heatmap hover tooltip state
  const [hoveredDay, setHoveredDay] = useState<{ date: string; minutes: number; lessons: number } | null>(null);

  // Reactive Event-Bus subscription for instant updates without polling
  const [analyticsVersion, setAnalyticsVersion] = useState(0);
  const [courses, setCourses] = useState<any[]>([]);

  useEffect(() => {
    if (window.api?.getCourses) {
      window.api.getCourses().then((c) => setCourses(c || []));
    }
  }, [mediaItems]);

  useEffect(() => {
    return learningAnalyticsService.subscribe(() => {
      setAnalyticsVersion((v) => v + 1);
    });
  }, []);

  // Centralized Analytics Engine
  const summary = useMemo(() => learningAnalyticsService.getDashboardSummary(prefs), [prefs, analyticsVersion]);
  const streakInfo = summary.streak;
  const goalProgress = summary.dailyGoal;
  const weeklySummary = summary.weekly;
  const heatmapData = useMemo(() => learningAnalyticsService.getHeatmap(), [analyticsVersion]);
  const achievements = useMemo(() => learningAnalyticsService.getAchievements(playlists), [playlists, analyticsVersion]);
  const analyticsData = useMemo(() => learningAnalyticsService.getLifetimeAnalytics(), [analyticsVersion]);

  // Recently resumed course videos
  const continueLearningItems = useMemo(() => {
    return mediaItems
      .filter((item) => {
        const history = item.watchHistory;
        if (!history) return false;
        const pos = history.lastPosition || 0;
        const dur = history.duration || item.duration || 0;
        const pct = dur > 0 ? (pos / dur) * 100 : 0;
        const rem = dur > 0 ? dur - pos : 999999;
        const completed = history.completed || (dur > 0 && (pct >= 95 || rem <= 60));
        return pos > 5 && !completed;
      })
      .sort((a, b) => {
        const timeA = a.watchHistory?.lastWatched ? new Date(a.watchHistory.lastWatched).getTime() : 0;
        const timeB = b.watchHistory?.lastWatched ? new Date(b.watchHistory.lastWatched).getTime() : 0;
        return timeB - timeA;
      });
  }, [mediaItems]);

  const handleSavePreferences = () => {
    updatePreferences({
      dailyGoalType: tempGoalType,
      dailyGoalValue: tempGoalVal,
      studyDays: tempStudyDays,
      enableNotifications: tempNotifications,
    });
    setShowPrefModal(false);
  };

  const formatDurationFriendly = (seconds: number) => {
    if (!seconds || seconds <= 0) return '0m';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  };

  // Past 7 Days Active Mini-Calendar calculation
  const past7Days = useMemo(() => {
    const list: { dayName: string; dateStr: string; active: boolean }[] = [];
    const today = new Date();
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      list.push({
        dayName: dayNames[d.getDay()],
        dateStr,
        active: streakInfo.activeDates.has(dateStr),
      });
    }
    return list;
  }, [streakInfo.activeDates]);

  return (
    <div className="flex-1 bg-app-bg overflow-y-auto h-full text-app-text font-sans p-6 md:p-8 select-none space-y-8">
      {/* Page Header */}
      <PageHeader
        title="Learning Hub"
        subtitle="Track your personal learning progress, daily goals, streak consistency, and course analytics."
        actions={
          <Button
            variant="secondary"
            icon={Settings}
            onClick={() => {
              setTempGoalType(dailyGoalType);
              setTempGoalVal(dailyGoalValue);
              setTempStudyDays(studyDays);
              setTempNotifications(enableNotifications);
              setShowPrefModal(true);
            }}
          >
            Configure Goal
          </Button>
        }
      />

      {/* Main Grid: Today's Goal & Streak Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Section 1: Today's Goal Widget */}
        <div className="bg-app-card border border-app-card-border rounded-3xl p-6 space-y-5 shadow-xl relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-2xl border border-emerald-500/20">
                <Target className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-white font-outfit">Today's Goal</h3>
                <p className="text-xs text-app-text-muted">
                  {goalProgress.isConfigured 
                    ? `Daily Target: ${goalProgress.target} ${goalProgress.goalType}`
                    : 'No daily goal configured'}
                </p>
              </div>
            </div>
            {goalProgress.isConfigured && (
              <span className="text-xs font-black px-3 py-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full">
                {goalProgress.percent}% Done
              </span>
            )}
          </div>

          {goalProgress.isConfigured ? (
            <div className="space-y-4 pt-2">
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-3xl font-black text-white font-outfit">
                    {goalProgress.goalType === 'minutes' ? goalProgress.formattedCurrent : goalProgress.current}
                  </span>
                  <span className="text-sm font-bold text-app-text-muted ml-1.5">
                    / {goalProgress.target} {goalProgress.goalType}
                  </span>
                </div>
                <span className="text-xs font-semibold text-zinc-400">
                  {goalProgress.current === 0
                    ? "You haven't studied today."
                    : goalProgress.remaining > 0 
                    ? `${goalProgress.remaining} ${goalProgress.goalType} remaining`
                    : '🎉 Goal Achieved!'}
                </span>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-zinc-950 rounded-full h-3.5 overflow-hidden border border-zinc-850 p-0.5">
                <div
                  className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 rounded-full transition-all duration-700 shadow-md"
                  style={{ width: `${goalProgress.percent}%` }}
                />
              </div>

              {goalProgress.current === 0 && (
                <div className="pt-2">
                  <Button
                    variant="primary"
                    size="sm"
                    icon={Play}
                    onClick={() => {
                      if (continueLearningItems.length > 0) {
                        const mapped = mapDbVideoToMediaItem(continueLearningItems[0]);
                        playVideo(mapped, continueLearningItems.map(mapDbVideoToMediaItem), { mode: 'resume' });
                      } else if (mediaItems.length > 0) {
                        playVideo(mediaItems[0]);
                      } else {
                        navigate('/library');
                      }
                    }}
                  >
                    Start Learning
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-6 text-center space-y-3 bg-zinc-950/40 rounded-2xl border border-dashed border-app-border p-4">
              <ShieldAlert className="w-8 h-8 text-zinc-500" />
              <div>
                <p className="text-xs font-bold text-white">No daily goal configured</p>
                <p className="text-[11px] text-zinc-400 max-w-xs mt-0.5">Set a daily study target in minutes or lessons to track your target progress.</p>
              </div>
              <Button
                variant="primary"
                size="sm"
                icon={Settings}
                onClick={() => setShowPrefModal(true)}
              >
                Configure Goal
              </Button>
            </div>
          )}
        </div>

        {/* Section 2: Current Streak Widget */}
        <div className="bg-app-card border border-app-card-border rounded-3xl p-6 space-y-5 shadow-xl relative overflow-hidden">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-amber-500/10 text-amber-400 rounded-2xl border border-amber-500/20">
                <Flame className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-white font-outfit">Current Streak</h3>
                <p className="text-xs text-app-text-muted">
                  {streakInfo.currentStreak > 0
                    ? `Best Streak: ${streakInfo.bestStreak} Days`
                    : 'Study today to start a new streak'}
                </p>
              </div>
            </div>
            {streakInfo.studiedToday && (
              <span className="text-xs font-black px-3 py-1 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-full flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Studied Today
              </span>
            )}
          </div>

          {streakInfo.currentStreak > 0 ? (
            <div className="space-y-4 pt-2">
              <div className="flex items-baseline justify-between">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-black text-white font-outfit">
                    🔥 {streakInfo.currentStreak}
                  </span>
                  <span className="text-sm font-bold text-app-text-muted">
                    {streakInfo.currentStreak === 1 ? 'Day' : 'Days Active'}
                  </span>
                </div>
                <span className="text-xs font-semibold text-zinc-400">
                  Best: <strong className="text-white">{streakInfo.bestStreak} Days</strong>
                </span>
              </div>

              {/* Past 7 Days Activity Mini Grid */}
              <div className="grid grid-cols-7 gap-2 pt-1">
                {past7Days.map((d, i) => (
                  <div key={i} className="flex flex-col items-center gap-1.5">
                    <span className="text-[10px] font-bold text-zinc-500">{d.dayName}</span>
                    <div
                      className={`w-full aspect-square rounded-xl flex items-center justify-center border transition-all ${
                        d.active
                          ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400 font-bold'
                          : 'bg-zinc-950 border-zinc-850 text-zinc-600'
                      }`}
                      title={d.active ? `Studied on ${d.dateStr}` : `No study on ${d.dateStr}`}
                    >
                      {d.active ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : '•'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-6 text-center space-y-3 bg-zinc-950/40 rounded-2xl border border-dashed border-app-border p-4">
              <Flame className="w-8 h-8 text-zinc-500" />
              <div>
                <p className="text-xs font-bold text-white">No learning streak yet</p>
                <p className="text-[11px] text-zinc-400 max-w-xs mt-0.5">Resume any course lesson today to ignite your first learning streak.</p>
              </div>
              <Button
                variant="primary"
                size="sm"
                icon={Play}
                onClick={() => {
                  if (continueLearningItems.length > 0) {
                    playVideo(continueLearningItems[0]);
                  } else if (mediaItems.length > 0) {
                    playVideo(mediaItems[0]);
                  } else {
                    navigate('/library');
                  }
                }}
              >
                Start Learning
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Section 3: Weekly Goal Summary Row */}
      <div className="space-y-4">
        <h4 className="text-xs font-extrabold text-app-text-muted uppercase tracking-widest">
          Weekly Learning Summary
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <MetricCard
            title="Weekly Study Days"
            value={`${weeklySummary.studyDaysCount} / ${weeklySummary.targetDays} Days`}
            subtext="Days with completed study sessions"
            icon={Calendar}
            variant="emerald"
          />
          <MetricCard
            title="Weekly Study Time"
            value={`${weeklySummary.totalHours} Hours`}
            subtext="Total duration logged this week"
            icon={Clock}
            variant="amber"
          />
          <MetricCard
            title="Weekly Lessons"
            value={`${weeklySummary.lessonsCompleted} Completed`}
            subtext="Finished course lessons"
            icon={GraduationCap}
            variant="blue"
          />
        </div>
      </div>

      {/* Section 4: Monthly Contribution Heatmap */}
      <div className="bg-app-card border border-app-card-border rounded-3xl p-6 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-black text-white font-outfit">Learning Activity Heatmap</h3>
            <p className="text-xs text-app-text-muted">GitHub-style activity matrix showing study minutes logged over time.</p>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-bold text-zinc-400">
            <span>Less</span>
            <span className="w-3 h-3 rounded bg-zinc-900 border border-zinc-800" />
            <span className="w-3 h-3 rounded bg-emerald-950 border border-emerald-800" />
            <span className="w-3 h-3 rounded bg-emerald-800 border border-emerald-600" />
            <span className="w-3 h-3 rounded bg-emerald-600 border border-emerald-400" />
            <span className="w-3 h-3 rounded bg-emerald-400 border border-emerald-300" />
            <span>More</span>
          </div>
        </div>

        {/* Matrix Grid Container */}
        <div className="overflow-x-auto custom-scrollbar pb-2">
          <div className="inline-grid grid-rows-7 grid-flow-col gap-1.5 min-w-[700px]">
            {heatmapData.map((day, idx) => {
              const bgClass =
                day.level === 4
                  ? 'bg-emerald-400 border-emerald-300'
                  : day.level === 3
                  ? 'bg-emerald-600 border-emerald-500'
                  : day.level === 2
                  ? 'bg-emerald-800 border-emerald-700'
                  : day.level === 1
                  ? 'bg-emerald-950 border-emerald-850'
                  : 'bg-zinc-950 border-zinc-850';

              return (
                <div
                  key={idx}
                  onMouseEnter={() => setHoveredDay(day)}
                  onMouseLeave={() => setHoveredDay(null)}
                  className={`w-3.5 h-3.5 rounded-sm border ${bgClass} transition-transform hover:scale-125 hover:z-20 cursor-pointer`}
                />
              );
            })}
          </div>
        </div>

        {/* Hover Tooltip display */}
        <div className="h-6 flex items-center">
          {hoveredDay ? (
            <p className="text-xs font-semibold text-emerald-400">
              📅 <span className="font-extrabold text-white">{hoveredDay.date}</span>: {hoveredDay.minutes} minutes studied ({hoveredDay.lessons} lessons)
            </p>
          ) : (
            <p className="text-xs font-semibold text-zinc-500">Hover over any tile to view study metrics for that date.</p>
          )}
        </div>
      </div>

      {/* Section 5: Achievements Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-black text-white font-outfit">Learning Achievements</h3>
            <p className="text-xs text-app-text-muted">Badges earned automatically based on your real study milestones.</p>
          </div>
          <span className="text-xs font-bold px-3 py-1 bg-app-surface border border-app-border rounded-full text-zinc-300">
            {achievements.filter((a) => a.unlocked).length} / {achievements.length} Unlocked
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {achievements.map((ach) => (
            <div
              key={ach.id}
              className={`p-4 rounded-2xl border transition-all space-y-3 relative overflow-hidden ${
                ach.unlocked
                  ? 'bg-emerald-950/20 border-emerald-500/30 text-white shadow-lg'
                  : 'bg-app-card/60 border-app-card-border text-zinc-500 opacity-70'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-2xl">{ach.icon}</span>
                <span
                  className={`text-[9px] font-extrabold px-2 py-0.5 rounded-md uppercase tracking-wider ${
                    ach.unlocked
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : 'bg-zinc-900 text-zinc-500 border border-zinc-800'
                  }`}
                >
                  {ach.unlocked ? 'Unlocked' : 'Locked'}
                </span>
              </div>

              <div>
                <h4 className="text-xs font-extrabold text-white">{ach.title}</h4>
                <p className="text-[11px] text-app-text-muted mt-0.5 leading-snug">{ach.description}</p>
              </div>

              {/* Achievement Progress Bar */}
              <div className="space-y-1 pt-1">
                <div className="w-full bg-zinc-950 rounded-full h-1.5 overflow-hidden border border-zinc-850">
                  <div
                    className={`h-full rounded-full ${ach.unlocked ? 'bg-emerald-500' : 'bg-zinc-700'}`}
                    style={{ width: `${ach.progress}%` }}
                  />
                </div>
                <p className="text-[9px] font-bold text-right text-zinc-400">{ach.progress}%</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Section 6: Learning Analytics */}
      <div className="space-y-4">
        <h3 className="text-base font-black text-white font-outfit">Course Analytics & Metrics</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <MetricCard
            title="Average Session Duration"
            value={`${analyticsData.avgSessionMinutes} Minutes`}
            subtext="Mean active watch duration per lesson"
            icon={Clock}
            variant="emerald"
          />
          <MetricCard
            title="Longest Session"
            value={`${analyticsData.longestSessionMinutes} Minutes`}
            subtext="Single longest study session"
            icon={TrendingUp}
            variant="amber"
          />
          <MetricCard
            title="Most Studied Subject"
            value={analyticsData.mostStudiedSubject || 'General Study'}
            subtext="Highest watch time category"
            icon={BookOpen}
            variant="purple"
          />
        </div>
      </div>

      {/* Smart Detected Educational Courses Section */}
      {courses.length > 0 && (
        <div className="space-y-4 mb-8">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-black font-outfit text-white flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-emerald-400" />
              Educational Courses ({courses.length})
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses.slice(0, 6).map((c: any) => (
              <div key={c.id} className="bg-zinc-950 border border-white/10 p-4 rounded-2xl space-y-3 hover:border-emerald-500/30 transition-all">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                    {c.completionPercentage}% Complete
                  </span>
                  <span className="text-[10px] font-mono text-zinc-400">{c.totalLessons} Lessons</span>
                </div>
                <h3 className="text-sm font-bold text-white truncate" title={c.courseTitle}>{c.courseTitle}</h3>
                <div className="w-full bg-zinc-900 rounded-full h-1.5 overflow-hidden">
                  <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${c.completionPercentage}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Section 7: Continue Learning Shelf */}
      <div className="space-y-4 pt-2 pb-8">
        <div className="flex items-center justify-between border-b border-app-border pb-3">
          <h3 className="text-lg font-black text-white font-outfit flex items-center gap-2">
            <Play className="w-4 h-4 fill-emerald-400 text-emerald-400" /> Continue Learning Shelf
          </h3>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/library')}
          >
            Manage Courses <ChevronRight className="w-4 h-4" />
          </Button>
        </div>

        {continueLearningItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center bg-app-card border border-dashed border-app-border rounded-3xl space-y-3 p-6">
            <GraduationCap className="w-12 h-12 text-zinc-500 animate-pulse stroke-1" />
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-white">Welcome to Learning Hub</h4>
              <p className="text-xs text-app-text-muted max-w-sm">
                Start your first lesson to begin tracking your learning progress, daily goals, and streaks.
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <Button
                variant="primary"
                icon={FolderOpen}
                onClick={() => navigate('/library')}
              >
                Open Library
              </Button>
              <Button
                variant="secondary"
                icon={Plus}
                onClick={() => navigate('/playlists')}
              >
                Import Courses
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {continueLearningItems.slice(0, 4).map((item) => {
              const parsed = parseFileName(item.title || item.fileName);
              const savedPos = item.watchHistory?.lastPosition || 0;
              const totalDur = item.watchHistory?.duration || item.duration || 0;
              const progressPct = totalDur > 0 ? Math.min(100, Math.round((savedPos / totalDur) * 100)) : 0;

              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedMediaItem(item)}
                  className="bg-app-card border border-app-card-border rounded-2xl overflow-hidden hover:border-emerald-500/40 transition-all duration-300 group cursor-pointer flex flex-col justify-between shadow-lg"
                >
                  <div className="relative aspect-video w-full bg-app-surface border-b border-app-border overflow-hidden">
                    <MediaArtwork
                      src={item.posterPath}
                      title={item.title}
                      fileName={item.fileName}
                      mediaType={item.mediaType}
                      type={item.type}
                      className="w-full h-full"
                      aspectRatio="fill"
                      showBadges={false}
                    />

                    {/* Hover Overlay */}
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-[1px] opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          playVideo(item, continueLearningItems, { mode: 'resume' });
                        }}
                        className="p-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-full transition-transform active:scale-90 font-bold shadow-xl"
                        title="Resume Lesson"
                      >
                        <Play className="w-4 h-4 fill-white ml-0.5" />
                      </button>
                    </div>

                    {/* Progress Bar */}
                    <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-zinc-950">
                      <div className="h-full bg-emerald-500" style={{ width: `${progressPct}%` }} />
                    </div>
                  </div>

                  <div className="p-4 space-y-2">
                    <h4 className="text-xs font-black text-white truncate" title={parsed.title}>
                      {parsed.title}
                    </h4>
                    <div className="flex items-center justify-between text-[10px] text-zinc-400 font-semibold">
                      <span>Resumed at {formatDurationFriendly(savedPos)}</span>
                      <span className="text-emerald-400 font-extrabold">{progressPct}%</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Preferences & Goal Configuration Modal */}
      {showPrefModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-app-surface border border-app-border rounded-3xl p-6 w-full max-w-md space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-app-border pb-4">
              <div className="flex items-center gap-2.5">
                <Settings className="w-5 h-5 text-emerald-400" />
                <h3 className="text-base font-black text-white font-outfit">Learning Goal Preferences</h3>
              </div>
              <button
                onClick={() => setShowPrefModal(false)}
                className="text-zinc-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Goal Type */}
              <div className="space-y-2">
                <label className="font-extrabold text-zinc-300 block">Daily Goal Type</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTempGoalType('minutes')}
                    className={`py-2 px-3 rounded-xl border font-extrabold text-xs transition-all ${
                      tempGoalType === 'minutes'
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                        : 'bg-app-card border-app-card-border text-zinc-400 hover:text-white'
                    }`}
                  >
                    ⏱️ Minutes Studied
                  </button>
                  <button
                    type="button"
                    onClick={() => setTempGoalType('lessons')}
                    className={`py-2 px-3 rounded-xl border font-extrabold text-xs transition-all ${
                      tempGoalType === 'lessons'
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                        : 'bg-app-card border-app-card-border text-zinc-400 hover:text-white'
                    }`}
                  >
                    🎓 Lessons Completed
                  </button>
                </div>
              </div>

              {/* Goal Target Value */}
              <div className="space-y-2">
                <label className="font-extrabold text-zinc-300 block">
                  Target {tempGoalType === 'minutes' ? 'Minutes per Day' : 'Lessons per Day'}
                </label>
                <input
                  type="number"
                  min="1"
                  max="600"
                  value={tempGoalVal}
                  onChange={(e) => setTempGoalVal(Number(e.target.value))}
                  className="w-full bg-app-card border border-app-card-border rounded-xl px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Study Days */}
              <div className="space-y-2">
                <label className="font-extrabold text-zinc-300 block">Target Study Days</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['daily', 'weekdays', 'custom'] as StudyDaysOption[]).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setTempStudyDays(option)}
                      className={`py-2 px-2 rounded-xl border font-extrabold text-[11px] capitalize transition-all ${
                        tempStudyDays === option
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                          : 'bg-app-card border-app-card-border text-zinc-400 hover:text-white'
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              {/* Notifications Toggle */}
              <div className="flex items-center justify-between pt-2 border-t border-app-border">
                <span className="font-extrabold text-zinc-300">Enable Daily Reminders</span>
                <input
                  type="checkbox"
                  checked={tempNotifications}
                  onChange={(e) => setTempNotifications(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 cursor-pointer"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-app-border">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowPrefModal(false)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={Check}
                onClick={handleSavePreferences}
              >
                Save Preferences
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
