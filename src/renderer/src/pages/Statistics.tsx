import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  BarChart2, Clock, Film, Award, TrendingUp, Play, 
  HardDrive, Hash, Calendar, ArrowUpRight, Folder, Languages
} from 'lucide-react';
import { useMediaStore, MediaItem } from '../stores/useMediaStore';
import { useProfileStore } from '../stores/useProfileStore';
import { getProfileConfig } from '../config/profileConfig';
import { usePlayerStore } from '../stores/usePlayerStore';
import { getTagStyles } from './Tags';
import MediaArtwork from '../components/common/MediaArtwork';
import EmptyState from '../components/common/EmptyState';
import MetricCard from '../components/common/MetricCard';
import PageHeader from '../components/common/PageHeader';
import { parseFileName } from '../utils/mediaUtils';
import { learningAnalyticsService } from '../services/learningAnalyticsService';

type VideoTab = 'mostWatched' | 'largest' | 'newest' | 'oldest';

export default function Statistics() {
  const navigate = useNavigate();
  const activeProfile = useProfileStore((state) => state.activeProfile);
  const [configVersion, setConfigVersion] = useState(0);

  useEffect(() => {
    const handleConfigUpdate = () => setConfigVersion((v) => v + 1);
    window.addEventListener('profile-config-updated', handleConfigUpdate);
    return () => window.removeEventListener('profile-config-updated', handleConfigUpdate);
  }, []);

  const profileConfig = useMemo(() => {
    return getProfileConfig(activeProfile);
  }, [activeProfile, configVersion]);

  const { mediaItems, playlists, libraryFolders, fetchLibrary, fetchPlaylists } = useMediaStore();
  const playVideo = usePlayerStore((state) => state.playVideo);
  
  const [activeTab, setActiveTab] = useState<VideoTab>('mostWatched');
  const [dashboardAnalytics, setDashboardAnalytics] = useState<any>(null);

  useEffect(() => {
    if (window.api?.getLibraryAnalytics) {
      window.api.getLibraryAnalytics().then((res) => setDashboardAnalytics(res));
    }
  }, [mediaItems]);

  useEffect(() => {
    fetchLibrary();
    fetchPlaylists();
  }, [fetchLibrary, fetchPlaylists]);

  const [analyticsVersion, setAnalyticsVersion] = useState(0);
  useEffect(() => {
    return learningAnalyticsService.subscribe(() => {
      setAnalyticsVersion((v) => v + 1);
    });
  }, []);

  // Compute all metrics and chart structures
  const dashboardStats = useMemo(() => {
    // 1. Filter watched items
    const watchedItems = mediaItems.filter((item) => Boolean(item.watchHistory && item.watchHistory.lastPosition > 0));
    
    // 2. Storage used
    const totalBytes = mediaItems.reduce((acc, item) => acc + item.fileSize, 0);
    const storageGb = (totalBytes / (1024 * 1024 * 1024)).toFixed(1);

    // 3. Total seconds watched / active study hours
    const isStudy = profileConfig.branding.type === 'education' || Boolean(activeProfile?.name?.toLowerCase().includes('study'));
    const totalSeconds = watchedItems.reduce((acc, item) => {
      const position = item.watchHistory?.lastPosition || 0;
      return acc + position;
    }, 0);
    const hoursWatched = isStudy
      ? learningAnalyticsService.getLifetimeAnalytics().activeHours.toFixed(1)
      : (totalSeconds / 3600).toFixed(1);

    // 4. Completed Videos count
    const completedItems = watchedItems.filter((item) => {
      const pos = item.watchHistory?.lastPosition || 0;
      const dur = item.watchHistory?.duration || item.duration || 0;
      const pct = dur > 0 ? (pos / dur) * 100 : 0;
      const rem = dur > 0 ? (dur - pos) : 999999;
      return dur > 0 && (pct >= 95 || rem <= 60);
    });
    const completedCount = completedItems.length;

    // 5. Completion Rate
    const completionRate = watchedItems.length > 0 
      ? Math.round((completedCount / watchedItems.length) * 100) 
      : 0;

    // 6. Average Duration
    const avgDurationSeconds = mediaItems.length > 0
      ? mediaItems.reduce((acc, item) => acc + (item.duration || 0), 0) / mediaItems.length
      : 0;
    const averageDurationMins = Math.round(avgDurationSeconds / 60);

    // 7. Video Lists (Top 5 categories)
    const mostWatched = [...watchedItems]
      .sort((a, b) => {
        const posA = a.watchHistory?.lastPosition || 0;
        const durA = a.watchHistory?.duration || a.duration || 1;
        const posB = b.watchHistory?.lastPosition || 0;
        const durB = b.watchHistory?.duration || b.duration || 1;
        return (posB / durB) - (posA / durA);
      })
      .slice(0, 5);

    const largest = [...mediaItems]
      .sort((a, b) => b.fileSize - a.fileSize)
      .slice(0, 5);

    const newest = [...mediaItems]
      .sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return dateB - dateA;
      })
      .slice(0, 5);

    const oldest = [...mediaItems]
      .sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return dateA - dateB;
      })
      .slice(0, 5);

    // 8. Weekly Watch Time chart data (minutes watched grouped by day of week)
    const weeklyWatchMinutes = Array(7).fill(0); // Sun=0, Mon=1, etc.
    const weekdayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    
    watchedItems.forEach((item) => {
      const dateStr = item.watchHistory?.lastWatched || item.updatedAt || new Date().toISOString();
      const dayIdx = new Date(dateStr).getDay();
      const position = item.watchHistory?.lastPosition || 0;
      weeklyWatchMinutes[dayIdx] += position / 60;
    });

    const maxWeekly = Math.max(...weeklyWatchMinutes, 1);
    const weeklyChart = weekdayLabels.map((label, idx) => ({
      label,
      minutes: Math.round(weeklyWatchMinutes[idx]),
      percent: Math.min(100, Math.round((weeklyWatchMinutes[idx] / maxWeekly) * 100))
    }));

    // 9. Monthly Watch Time chart data (hours watched grouped by calendar month)
    const monthlyWatchHours = Array(12).fill(0);
    const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    
    watchedItems.forEach((item) => {
      const dateStr = item.watchHistory?.lastWatched || item.updatedAt || new Date().toISOString();
      const monthIdx = new Date(dateStr).getMonth();
      const position = item.watchHistory?.lastPosition || 0;
      monthlyWatchHours[monthIdx] += position / 3600;
    });

    const maxMonthly = Math.max(...monthlyWatchHours, 1);
    const monthlyChart = monthLabels.map((label, idx) => ({
      label,
      hours: parseFloat(monthlyWatchHours[idx].toFixed(1)),
      percent: Math.min(100, Math.round((monthlyWatchHours[idx] / maxMonthly) * 100))
    }));

    // 10. Top Genres
    const genreCounts: Record<string, number> = {};
    mediaItems.forEach((item) => {
      if (item.genre) {
        item.genre.split(',').forEach((g) => {
          const trimName = g.trim();
          if (trimName) genreCounts[trimName] = (genreCounts[trimName] || 0) + 1;
        });
      }
    });

    const maxGenreCount = Math.max(...Object.values(genreCounts), 1);
    const topGenres = Object.entries(genreCounts)
      .map(([name, count]) => ({
        name,
        count,
        percent: Math.min(100, Math.round((count / maxGenreCount) * 100))
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // 11. Top Playlists
    const sortedPlaylists = [...playlists]
      .map((p) => ({
        ...p,
        count: p.videos?.length || 0
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // 12. Resolution counts
    const resolutionCounts: Record<string, number> = {};
    mediaItems.forEach((item) => {
      const res = item.resolution || 'SD';
      resolutionCounts[res] = (resolutionCounts[res] || 0) + 1;
    });

    // 13. Language counts
    const languageCounts: Record<string, number> = {};
    mediaItems.forEach((item) => {
      const parsed = parseFileName(item.title || item.filePath);
      const lang = parsed.language || 'Unknown';
      languageCounts[lang] = (languageCounts[lang] || 0) + 1;
    });

    // 14. Category Breakdown counts
    const categoryCounts = {
      MOVIE: 0,
      TV_SHOW: 0,
      MUSIC_VIDEO: 0,
      MUSIC: 0,
      HOME_VIDEO: 0,
      OTHER_VIDEO: 0
    };
    mediaItems.forEach((item) => {
      const type = item.mediaType || 'MOVIE';
      if (type in categoryCounts) {
        categoryCounts[type as keyof typeof categoryCounts]++;
      } else {
        categoryCounts.MOVIE++;
      }
    });

    return {
      storageGb,
      hoursWatched,
      completedCount,
      completionRate,
      averageDurationMins,
      mostWatched,
      largest,
      newest,
      oldest,
      weeklyChart,
      monthlyChart,
      topGenres,
      sortedPlaylists,
      resolutionCounts,
      languageCounts,
      categoryCounts
    };
  }, [mediaItems, playlists, analyticsVersion]);

  const activeVideoList = useMemo(() => {
    switch (activeTab) {
      case 'mostWatched': return dashboardStats.mostWatched;
      case 'largest': return dashboardStats.largest;
      case 'newest': return dashboardStats.newest;
      case 'oldest': return dashboardStats.oldest;
      default: return [];
    }
  }, [activeTab, dashboardStats]);

  // File size format utility helper
  const formatSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = 1;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  return (
    <div className="flex-1 bg-app-bg overflow-y-auto h-full text-app-text p-8 select-none font-sans scrollbar-thin">
      
      {/* Header section */}
      <PageHeader
        title="Statistics Dashboard"
        subtitle="Unified library analysis, file storage summaries, genre densities, and watch time charts."
        icon={BarChart2}
      />

      {mediaItems.length === 0 ? (
        <div className="py-12">
          <EmptyState
            type="statistics"
            title="Statistics will appear after importing media."
            description="Scan local media folders to calculate video counts, total storage usage, genres breakdown, and watch analytics."
            actionText="Configure Folders"
            onAction={() => navigate('/library')}
          />
        </div>
      ) : (
        <div className="space-y-8">
          {/* Main Indicators Counters Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
            <MetricCard
              title={`Total ${profileConfig.labels.statsLessons}`}
              value={`${mediaItems.length} ${profileConfig.labels.itemUnit}`}
              icon={Film}
              variant="accent"
            />
            <MetricCard
              title="Storage Used"
              value={`${dashboardStats.storageGb} GB`}
              icon={HardDrive}
              variant="blue"
            />
            <MetricCard
              title={profileConfig.labels.watchTime}
              value={`${dashboardStats.hoursWatched}h`}
              icon={Clock}
              variant="amber"
            />
            <MetricCard
              title="Avg. Duration"
              value={`${dashboardStats.averageDurationMins} min`}
              icon={Hash}
              variant="purple"
            />
            <MetricCard
              title="Scanned Roots"
              value={`${libraryFolders.length} folders`}
              icon={Folder}
              variant="emerald"
            />
          </div>

          {/* System Storage & Health Analytics Bar */}
          {dashboardAnalytics && (
            <div className="bg-zinc-950 border border-white/10 p-5 rounded-3xl mb-8 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-6">
                <div>
                  <span className="text-zinc-400 block font-medium">Database Storage</span>
                  <span className="font-mono text-white font-bold text-sm">
                    {(dashboardAnalytics.databaseSizeBytes / (1024 * 1024)).toFixed(2)} MB
                  </span>
                </div>
                <div>
                  <span className="text-zinc-400 block font-medium">Thumbnail Cache</span>
                  <span className="font-mono text-white font-bold text-sm">
                    {(dashboardAnalytics.thumbnailCacheSizeBytes / (1024 * 1024)).toFixed(2)} MB
                  </span>
                </div>
                <div>
                  <span className="text-zinc-400 block font-medium">Library Health Score</span>
                  <span className="font-mono text-emerald-400 font-bold text-sm">
                    {dashboardAnalytics.healthScore}%
                  </span>
                </div>
              </div>
            </div>
          )}

      {/* Row 2: Weekly Watch Time Chart & Monthly Watch Time progress */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
        
        {/* Weekly Watch/Study Time Custom Flex Bar Chart */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 flex flex-col h-[320px]">
          <h3 className="text-base font-bold mb-6">{profileConfig.labels.weeklyWatchTime}</h3>
          
          <div className="flex-1 flex items-end justify-between gap-2 px-4 border-b border-zinc-800 pb-3">
            {dashboardStats.weeklyChart.map((bar) => (
              <div key={bar.label} className="flex-1 flex flex-col items-center gap-2 group cursor-pointer">
                {/* Popover tooltip */}
                <div className="absolute opacity-0 group-hover:opacity-100 bg-zinc-950 border border-zinc-800 text-[10px] text-white font-bold py-1 px-2 rounded-lg -translate-y-10 pointer-events-none transition-opacity">
                  {bar.minutes}m
                </div>
                {/* Visual bar container */}
                <div className="w-full bg-zinc-950/60 rounded-t-lg overflow-hidden h-32 flex items-end">
                  <div 
                    className="w-full bg-gradient-to-t from-red-700 to-red-500 rounded-t-lg transition-all duration-500" 
                    style={{ height: `${bar.percent}%` }}
                  />
                </div>
                <span className="text-[10px] font-bold text-zinc-500">{bar.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Monthly watch/study time list progress bars */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 flex flex-col h-[320px]">
          <h3 className="text-base font-bold mb-4">{profileConfig.labels.monthlyWatchTime}</h3>
          
          <div className="flex-1 overflow-y-auto space-y-3 pr-1.5 scrollbar-thin">
            {dashboardStats.monthlyChart.map((row) => (
              <div key={row.label} className="space-y-1.5 text-[11px] font-semibold text-zinc-400">
                <div className="flex justify-between items-center">
                  <span className="text-zinc-200">{row.label}</span>
                  <span>{row.hours} hours</span>
                </div>
                <div className="w-full bg-zinc-950 h-2 rounded-full overflow-hidden">
                  <div 
                    className="bg-red-600 h-full rounded-full" 
                    style={{ width: `${row.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Row 3: Tabbed video explorer list & top genres/playlists */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Tabbed Video Explorer */}
        <div className="lg:col-span-2 bg-zinc-900 border border-zinc-800 rounded-3xl p-6 flex flex-col h-[480px]">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
            <h3 className="text-base font-bold">Video Explorer</h3>
            
            {/* Tab navigation buttons */}
            <div className="flex bg-zinc-950 p-1 rounded-xl gap-1 text-[10px] font-bold">
              <button 
                onClick={() => setActiveTab('mostWatched')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${activeTab === 'mostWatched' ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'}`}
              >
                {profileConfig.branding.type === 'education' ? 'Most Studied' : 'Most Watched'}
              </button>
              <button 
                onClick={() => setActiveTab('largest')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${activeTab === 'largest' ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'}`}
              >
                Largest Files
              </button>
              <button 
                onClick={() => setActiveTab('newest')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${activeTab === 'newest' ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'}`}
              >
                Newest Additions
              </button>
              <button 
                onClick={() => setActiveTab('oldest')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${activeTab === 'oldest' ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'}`}
              >
                Oldest Catalog
              </button>
            </div>
          </div>

          {/* Tab content list render */}
          <div className="flex-1 overflow-y-auto space-y-3 pr-1.5 scrollbar-thin">
            {activeVideoList.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-zinc-600 text-center">
                <Film className="w-12 h-12 stroke-1 mb-3" />
                <p className="font-semibold text-xs">No records matching category</p>
              </div>
            ) : (
              activeVideoList.map((video) => {
                const current = video.watchHistory?.lastPosition || 0;
                const duration = video.duration || 1;
                const percent = Math.min(100, Math.round((current / duration) * 100));

                return (
                  <div 
                    key={video.id} 
                    onClick={() => playVideo(video as unknown as MediaItem)}
                    className="p-3 bg-zinc-950/60 border border-zinc-950 hover:border-zinc-800 rounded-2xl flex items-center justify-between gap-4 cursor-pointer group transition-all"
                  >
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-zinc-900 border border-zinc-800">
                        <MediaArtwork
                          src={video.posterPath || video.backdropPath}
                          title={video.title}
                          fileName={video.fileName}
                          aspectRatio="square"
                        />
                      </div>
                      <div className="overflow-hidden">
                        <span className="text-xs font-bold text-white group-hover:text-red-400 transition-colors truncate block">
                          {video.title || video.fileName}
                        </span>
                        <span className="text-[10px] text-zinc-500 font-semibold block truncate">
                          {video.resolution || 'HD'} • {Math.round((video.duration || 0) / 60)} mins
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0 text-right w-24">
                      {activeTab === 'mostWatched' ? (
                        <span className="text-xs font-black text-red-500">
                          {video.watchHistory?.playCount || 1} views
                        </span>
                      ) : activeTab === 'largest' ? (
                        <span className="text-xs font-black text-blue-400">
                          {formatSize(video.fileSize || 0)}
                        </span>
                      ) : (
                        <span className="text-xs font-black text-emerald-400">
                          {video.createdAt ? new Date(video.createdAt).toLocaleDateString() : 'Cataloged'}
                        </span>
                      )}

                      {percent > 0 ? (
                        <div className="w-full bg-zinc-850 h-1 rounded-full overflow-hidden">
                          <div className="bg-red-600 h-full rounded-full" style={{ width: `${percent}%` }} />
                        </div>
                      ) : (
                        <p className="text-[9px] text-zinc-600 truncate">{video.filePath}</p>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right column sidebar: genres & top playlists density */}
        <div className="space-y-8 flex flex-col justify-between h-[480px]">
          
          {/* Top Genres Density */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 flex-1 flex flex-col min-h-0">
            <h3 className="text-sm font-bold mb-4 flex items-center gap-1.5">
              <Award className="w-4 h-4 text-red-500" />
              {profileConfig.branding.type === 'education' ? 'Top Subjects Density' : 'Top Genres Density'}
            </h3>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1.5 scrollbar-thin">
              {dashboardStats.topGenres.length === 0 ? (
                <div className="text-zinc-600 text-center py-6 text-xs">No genre metadata tags cataloged.</div>
              ) : (
                dashboardStats.topGenres.map((genre) => {
                  const style = getTagStyles(genre.name);
                  return (
                    <div key={genre.name} className="space-y-1.5">
                      <div className="flex justify-between items-center text-[10px] font-bold">
                        <span className={`px-1.5 py-0.5 rounded border text-[9px] ${style.bg} ${style.border} ${style.text}`}>{genre.name}</span>
                        <span className="text-zinc-500">{genre.count} items</span>
                      </div>
                      <div className="w-full bg-zinc-950 h-1.5 rounded-full overflow-hidden">
                        <div className="bg-red-600 h-full rounded-full" style={{ width: `${genre.percent}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Top Playlists by Count */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 flex-1 flex flex-col min-h-0">
            <h3 className="text-sm font-bold mb-4 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-emerald-500" />
              {profileConfig.branding.type === 'education' ? 'Top Learning Paths' : 'Top Playlists'}
            </h3>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1.5 scrollbar-thin">
              {dashboardStats.sortedPlaylists.length === 0 ? (
                <div className="text-zinc-600 text-center py-6 text-xs">No playlists created.</div>
              ) : (
                dashboardStats.sortedPlaylists.map((playlist) => (
                  <div key={playlist.id} className="flex items-center justify-between bg-zinc-950/40 p-2.5 rounded-xl border border-zinc-950 hover:border-zinc-800 transition-colors">
                    <div className="truncate pr-4 flex flex-col">
                      <span className="text-xs font-bold truncate text-white">{playlist.name}</span>
                      <span className="text-[9px] text-zinc-550 font-semibold mt-0.5">{playlist.count} files linked</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-zinc-500 hover:text-white transition-colors cursor-pointer">
                      <ArrowUpRight className="w-4 h-4" />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

        </div>

      </div>

      {/* Row 4: Library Breakdown & Resolution Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mt-8">
        
        {/* Category Breakdown */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 flex flex-col h-[300px]">
          <h3 className="text-sm font-bold mb-4 flex items-center gap-1.5">
            <Film className="w-4 h-4 text-purple-500" />
            Library Format Breakdown
          </h3>
          <div className="flex-1 overflow-y-auto space-y-3.5 pr-1.5 scrollbar-thin">
            {Object.entries(dashboardStats.categoryCounts).map(([type, count]) => {
              if (count === 0) return null;
              const percent = Math.min(100, Math.round((count / mediaItems.length) * 100));
              const isEd = profileConfig.branding.type === 'education';
              const displayLabel = isEd
                ? (type === 'TV_SHOW' ? 'Course Series' : type === 'MUSIC_VIDEO' ? 'Audio Lessons' : type === 'MOVIE' ? 'Full Courses' : 'Supplemental Lessons')
                : (type === 'TV_SHOW' ? 'TV Shows' : type === 'MUSIC_VIDEO' ? 'Music Videos' : type === 'HOME_VIDEO' ? 'Home Videos' : type === 'OTHER_VIDEO' ? 'Other Videos' : type === 'MUSIC' ? 'Music Audio' : 'Movies');
              return (
                <div key={type} className="space-y-1">
                  <div className="flex justify-between items-center text-[10px] font-bold">
                    <span className="text-zinc-300 font-extrabold uppercase tracking-wide">{displayLabel}</span>
                    <span className="text-zinc-500">{count} items ({percent}%)</span>
                  </div>
                  <div className="w-full bg-zinc-950 h-2 rounded-full overflow-hidden">
                    <div className="bg-purple-600 h-full rounded-full" style={{ width: `${percent}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Resolution Distribution */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 flex flex-col h-[300px]">
          <h3 className="text-sm font-bold mb-4 flex items-center gap-1.5">
            <HardDrive className="w-4 h-4 text-blue-500" />
            Resolution Distribution
          </h3>
          <div className="flex-1 overflow-y-auto space-y-3.5 pr-1.5 scrollbar-thin">
            {Object.entries(dashboardStats.resolutionCounts).map(([res, count]) => {
              const percent = Math.min(100, Math.round((count / mediaItems.length) * 100));
              return (
                <div key={res} className="space-y-1">
                  <div className="flex justify-between items-center text-[10px] font-bold">
                    <span className="text-zinc-300 font-extrabold">{res}</span>
                    <span className="text-zinc-500">{count} file(s) ({percent}%)</span>
                  </div>
                  <div className="w-full bg-zinc-950 h-2 rounded-full overflow-hidden">
                    <div className="bg-blue-600 h-full rounded-full" style={{ width: `${percent}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Language Distribution */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 flex flex-col h-[300px]">
          <h3 className="text-sm font-bold mb-4 flex items-center gap-1.5">
            <Languages className="w-4 h-4 text-emerald-500" />
            {profileConfig.branding.type === 'education' ? 'Instruction Language' : 'Language Distribution'}
          </h3>
          <div className="flex-1 overflow-y-auto space-y-3.5 pr-1.5 scrollbar-thin">
            {Object.entries(dashboardStats.languageCounts).map(([lang, count]) => {
              const percent = Math.min(100, Math.round((count / mediaItems.length) * 100));
              return (
                <div key={lang} className="space-y-1">
                  <div className="flex justify-between items-center text-[10px] font-bold">
                    <span className="text-zinc-300 font-extrabold">{lang}</span>
                    <span className="text-zinc-500">{count} items ({percent}%)</span>
                  </div>
                  <div className="w-full bg-zinc-950 h-2 rounded-full overflow-hidden">
                    <div className="bg-emerald-600 h-full rounded-full" style={{ width: `${percent}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>

      </div>)}
    </div>
  );
}
