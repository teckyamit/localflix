import { UserProfile } from '../stores/useProfileStore';

export interface ProfileNavigationConfig {
  home: boolean;
  movies: boolean;
  tvShows: boolean;
  music: boolean;
  search: boolean;
  library: boolean;
  playlists: boolean;
  learningHub?: boolean;
  tags: boolean;
  statistics: boolean;
  settings: boolean;
}

export interface ProfileLabelsConfig {
  appName: string;
  movies: string;
  moviesSubtitle: string;
  tvShows: string;
  tvShowsSubtitle: string;
  music: string;
  musicSubtitle: string;
  continueWatching: string;
  recentlyAdded: string;
  watchTime: string;
  library: string;
  librarySubtitle: string;
  playlists: string;
  addPlaylistMediaBtn: string;
  emptyLibraryTitle: string;
  emptyLibrarySubtitle: string;

  // New Profile Terminology
  startLearning: string;
  randomLesson: string;
  searchPlaceholder: string;
  playlistSearchPlaceholder: string;
  smartPlaylistFavorites: string;
  smartPlaylistRecent: string;
  smartPlaylistCompleted: string;
  smartPlaylistAdded: string;
  regularPlaylist: string;
  statsLessons: string;
  statsWatchTime: string;
  statsLessonsCompleted: string;
  statsTotalDuration: string;
  itemUnit: string;
  emptyCoursesTitle: string;
  emptyCoursesSubtitle: string;
  resumePlayback: string;
  upNext: string;
  weeklyWatchTime: string;
  monthlyWatchTime: string;
  mediaFiles: string;
  genreLabel: string;
  artistLabel: string;
  albumLabel: string;
  playerTitle: string;
  completedLesson: string;
  recentStudied: string;
  mostStudied: string;
}

export interface ProfileBrandingConfig {
  type: 'entertainment' | 'education' | 'kids' | 'anime' | 'sports' | 'photography' | 'personal';
  icon: 'film' | 'graduation-cap' | 'book-open' | 'sparkles' | 'trophy' | 'camera' | 'user';
  accentColor: string;
  badgeBg: string;
  badgeText: string;
  heroBadge: string;
  heroSubtitle: string;
  primaryBtnClass: string;
  primaryBadgeClass: string;
  primaryTextClass: string;
  primaryBorderClass: string;
}

export interface ProfileConfig {
  id: string;
  name: string;
  nav: ProfileNavigationConfig;
  labels: ProfileLabelsConfig;
  branding: ProfileBrandingConfig;
}

// Preset Configurations
export const ENTERTAINMENT_CONFIG: ProfileConfig = {
  id: 'entertainment',
  name: 'Entertainment',
  nav: {
    home: true,
    movies: true,
    tvShows: true,
    music: true,
    search: true,
    library: true,
    playlists: true,
    learningHub: false,
    tags: true,
    statistics: true,
    settings: true,
  },
  labels: {
    appName: 'LocalFlix',
    movies: 'Movies',
    moviesSubtitle: 'Browse feature films and movie releases',
    tvShows: 'TV Shows',
    tvShowsSubtitle: 'Browse series and television episodes',
    music: 'Music',
    musicSubtitle: 'Browse music videos and tracks',
    continueWatching: 'Continue Watching',
    recentlyAdded: 'Recently Added',
    watchTime: 'Watch Time',
    library: 'My Library',
    librarySubtitle: 'Configure folder targets, scan folders, and manage catalog files.',
    playlists: 'Playlists',
    addPlaylistMediaBtn: 'Add Videos',
    emptyLibraryTitle: 'No Movies or Videos Cataloged',
    emptyLibrarySubtitle: 'Add media folders to start watching',

    startLearning: 'Play All',
    randomLesson: 'Shuffle',
    searchPlaceholder: 'Search movies, shows, videos...',
    playlistSearchPlaceholder: 'Search in playlist...',
    smartPlaylistFavorites: 'Favorite Movies',
    smartPlaylistRecent: 'Recently Watched',
    smartPlaylistCompleted: 'Watched Movies',
    smartPlaylistAdded: 'Recently Added Movies',
    regularPlaylist: 'Regular Playlist',
    statsLessons: 'Movies',
    statsWatchTime: 'Watch Time',
    statsLessonsCompleted: 'Movies Watched',
    statsTotalDuration: 'Total Duration',
    itemUnit: 'Items',
    emptyCoursesTitle: 'No Movies Cataloged',
    emptyCoursesSubtitle: 'Add media folders to start watching.',
    resumePlayback: 'Resume Playback',
    upNext: 'Up Next',
    weeklyWatchTime: 'Weekly Watch Time (Minutes)',
    monthlyWatchTime: 'Monthly Watch Time Distribution',
    mediaFiles: 'Media Files',
    genreLabel: 'Genre',
    artistLabel: 'Artist',
    albumLabel: 'Album',
    playerTitle: 'Video Player',
    completedLesson: 'Watched Movie',
    recentStudied: 'Recently Watched',
    mostStudied: 'Most Watched',
  },
  branding: {
    type: 'entertainment',
    icon: 'film',
    accentColor: 'red',
    badgeBg: 'bg-red-600/10 border-red-500/20 text-red-500',
    badgeText: 'ENTERTAINMENT',
    heroBadge: 'WELCOME BACK',
    heroSubtitle: 'Resume playback exactly where you left off. Continue watching in high resolution.',
    primaryBtnClass: 'bg-red-600 hover:bg-red-500 text-white shadow-red-900/30',
    primaryBadgeClass: 'bg-red-500/10 border-red-500/20 text-red-400',
    primaryTextClass: 'text-red-500',
    primaryBorderClass: 'border-red-500/30',
  },
};

export const STUDY_CONFIG: ProfileConfig = {
  id: 'study',
  name: 'Study',
  nav: {
    home: true,
    movies: false,
    tvShows: false,
    music: false,
    search: true,
    library: true,
    playlists: true,
    learningHub: true,
    tags: true,
    statistics: true,
    settings: true,
  },
  labels: {
    appName: 'LocalStudy',
    movies: 'Courses',
    moviesSubtitle: 'Browse course lectures and study materials',
    tvShows: 'Lesson Series',
    tvShowsSubtitle: 'Browse structured educational modules',
    music: 'Audio Lectures',
    musicSubtitle: 'Browse educational audio lessons',
    continueWatching: 'Continue Learning',
    recentlyAdded: 'Recently Added Courses',
    watchTime: 'Study Time',
    library: 'Course Library',
    librarySubtitle: 'Configure study folder targets and manage educational modules.',
    playlists: 'Learning Paths',
    addPlaylistMediaBtn: 'Add Lessons',
    emptyLibraryTitle: 'No Educational Content Cataloged',
    emptyLibrarySubtitle: 'Add folder targets containing courses or study materials',

    startLearning: 'Start Learning',
    randomLesson: 'Random Lesson',
    searchPlaceholder: 'Search courses, lessons, topics, instructors...',
    playlistSearchPlaceholder: 'Search lessons, Python, SQL, Excel, React...',
    smartPlaylistFavorites: 'Bookmarked Courses',
    smartPlaylistRecent: 'Continue Learning',
    smartPlaylistCompleted: 'Completed Courses',
    smartPlaylistAdded: 'Recently Imported Lessons',
    regularPlaylist: 'Learning Path',
    statsLessons: 'Lessons',
    statsWatchTime: 'Study Time',
    statsLessonsCompleted: 'Lessons Completed',
    statsTotalDuration: 'Total Study Time',
    itemUnit: 'Lessons',
    emptyCoursesTitle: 'No Courses Found',
    emptyCoursesSubtitle: 'Add your first course folder to begin learning.',
    resumePlayback: 'Resume Learning',
    upNext: 'Next Lesson',
    weeklyWatchTime: 'Weekly Study Time (Minutes)',
    monthlyWatchTime: 'Monthly Study Time Distribution',
    mediaFiles: 'Learning Files',
    genreLabel: 'Subject',
    artistLabel: 'Instructor',
    albumLabel: 'Course Collection',
    playerTitle: 'Learning Player',
    completedLesson: 'Completed Lesson',
    recentStudied: 'Recently Studied',
    mostStudied: 'Most Studied',
  },
  branding: {
    type: 'education',
    icon: 'graduation-cap',
    accentColor: 'emerald',
    badgeBg: 'bg-emerald-600/10 border-emerald-500/20 text-emerald-400',
    badgeText: 'EDUCATION & STUDY',
    heroBadge: 'CONTINUE LEARNING',
    heroSubtitle: 'Pick up your course right where you stopped. Keep expanding your knowledge.',
    primaryBtnClass: 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-900/30',
    primaryBadgeClass: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400',
    primaryTextClass: 'text-emerald-400',
    primaryBorderClass: 'border-emerald-500/30',
  },
};

export const KIDS_CONFIG: ProfileConfig = {
  id: 'kids',
  name: 'Kids',
  nav: {
    home: true,
    movies: true,
    tvShows: true,
    music: true,
    search: true,
    library: false,
    playlists: true,
    tags: false,
    statistics: false,
    settings: false,
  },
  labels: {
    appName: 'LocalFlix Kids',
    movies: 'Cartoons',
    moviesSubtitle: 'Fun animated movies and adventures',
    tvShows: 'Kids Shows',
    tvShowsSubtitle: 'Fun children series and episodes',
    music: 'Nursery Songs',
    musicSubtitle: 'Fun children songs and sing-alongs',
    continueWatching: 'Keep Watching',
    recentlyAdded: 'New Fun Videos',
    watchTime: 'Fun Time',
    library: 'Media Folders',
    librarySubtitle: 'Manage kid-friendly folders',
    playlists: 'Favorites Playlists',
    addPlaylistMediaBtn: 'Add Cartoons',
    emptyLibraryTitle: 'No Kids Videos Available',
    emptyLibrarySubtitle: 'Ask your parents to add cartoon folders',

    startLearning: 'Play All',
    randomLesson: 'Shuffle',
    searchPlaceholder: 'Search cartoons, shows, videos...',
    playlistSearchPlaceholder: 'Search in playlist...',
    smartPlaylistFavorites: 'Favorite Cartoons',
    smartPlaylistRecent: 'Keep Watching',
    smartPlaylistCompleted: 'Watched Cartoons',
    smartPlaylistAdded: 'New Fun Videos',
    regularPlaylist: 'Fun Playlist',
    statsLessons: 'Videos',
    statsWatchTime: 'Fun Time',
    statsLessonsCompleted: 'Videos Watched',
    statsTotalDuration: 'Total Fun Time',
    itemUnit: 'Cartoons',
    emptyCoursesTitle: 'No Fun Videos',
    emptyCoursesSubtitle: 'Ask your parents to add cartoon folders.',
    resumePlayback: 'Resume Watching',
    upNext: 'Up Next',
    weeklyWatchTime: 'Weekly Fun Time (Minutes)',
    monthlyWatchTime: 'Monthly Fun Time Distribution',
    mediaFiles: 'Fun Files',
    genreLabel: 'Category',
    artistLabel: 'Creator',
    albumLabel: 'Cartoon Show',
    playerTitle: 'Kids Player',
    completedLesson: 'Completed Cartoon',
    recentStudied: 'Recently Watched',
    mostStudied: 'Most Watched',
  },
  branding: {
    type: 'kids',
    icon: 'sparkles',
    accentColor: 'amber',
    badgeBg: 'bg-amber-600/10 border-amber-500/20 text-amber-400',
    badgeText: 'KIDS ZONE',
    heroBadge: 'FUN TIME',
    heroSubtitle: 'Watch your favorite cartoons and animated stories!',
    primaryBtnClass: 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-900/30',
    primaryBadgeClass: 'bg-amber-500/10 border-amber-500/20 text-amber-400',
    primaryTextClass: 'text-amber-400',
    primaryBorderClass: 'border-amber-500/30',
  },
};

/**
 * Computes profile configuration based on UserProfile
 */
export function readProfileNavigation(profile: UserProfile | null) {
  try {
    return profile ? localStorage.getItem('profile_nav_config_' + profile.id) : null;
  } catch (error) {
    console.warn('Could not read navigation preferences', error);
    return null;
  }
}

export function getProfileConfig(profile: UserProfile | null, savedNav = readProfileNavigation(profile)): ProfileConfig {
  if (!profile) return ENTERTAINMENT_CONFIG;

  const nameLower = profile.name.toLowerCase();

  let baseConfig = ENTERTAINMENT_CONFIG;
  if (profile.kind==='study'||(!profile.kind&&(/📚|🎓/.test(profile.avatar)||/study|learn|course|education/.test(nameLower)))) {
    baseConfig = STUDY_CONFIG;
  } else if (nameLower.includes('kid') || nameLower.includes('child')) {
    baseConfig = KIDS_CONFIG;
  }

  // Load user custom navigation overrides from localStorage if present
  try {
    if (savedNav) {
      const parsedNav = JSON.parse(savedNav);
      return {
        ...baseConfig,
        id: profile.id,
        name: profile.name,
        nav: { ...baseConfig.nav, ...parsedNav },
      };
    }
  } catch (e) {
    console.error('Failed to load custom nav config:', e);
  }

  return {
    ...baseConfig,
    id: profile.id,
    name: profile.name,
  };
}

/**
 * Saves custom nav configuration for a profile
 */
export function saveProfileNavConfig(profileId: string, navConfig: Partial<ProfileNavigationConfig>): void {
  try {
    const key = `profile_nav_config_${profileId}`;
    const existingStr = localStorage.getItem(key);
    const existing = existingStr ? JSON.parse(existingStr) : {};
    const updated = { ...existing, ...navConfig };
    localStorage.setItem(key, JSON.stringify(updated));

    // Dispatch custom event to immediately trigger UI updates
    window.dispatchEvent(new Event('profile-config-updated'));
  } catch (e) {
    console.error('Failed to save profile nav config:', e);
  }
}
