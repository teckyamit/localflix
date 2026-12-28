export interface BookmarkRecord {
  profileId?:string;
  courseId?:string;
  id: string;
  videoId: string;
  timestamp: number; // in seconds
  title: string;
  description?: string;
  color?: string;
  category: 'Important' | 'Revision' | 'Interview' | 'Formula' | 'Assignment' | 'General';
  screenshotPath?: string;
  createdAt: string;
}

export interface NoteRecord {
  profileId?:string;
  courseId?:string;
  id: string;
  videoId: string;
  courseTitle?: string;
  lessonTitle?: string;
  timestamp: number; // in seconds
  content: string; // Markdown / Plain text
  tags: string[];
  isPinned?: boolean;
  isFavorite?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VideoSettingsRecord {
  videoId: string;
  playbackSpeed?: number;
  brightness?: number; // 50 to 150 (default 100)
  contrast?: number;   // 50 to 150 (default 100)
  saturation?: number; // 0 to 200 (default 100)
  gamma?: number;      // 50 to 150 (default 100)
  hue?: number;        // -180 to 180 (default 0)
}

export interface RemovalProgressPayload {
  folderId: string;
  folderPath: string;
  stage:
    | 'IDLE'
    | 'PROMPT_ACTIVE_SCAN'
    | 'ACQUIRING_LOCK'
    | 'STOPPING_WORKERS'
    | 'DRAINING_QUEUES'
    | 'DELETING_DATABASE_RECORDS'
    | 'DELETING_THUMBNAILS'
    | 'REFRESHING_LIBRARY'
    | 'COMPLETED'
    | 'FAILED';
  stepMessage: string;
  progressPercent: number;
  error?: string;
}

export interface LessonItem {
  id: string;
  title: string;
  filePath: string;
  duration: number;
  lessonIndex: number;
  moduleName?: string;
  completed: boolean;
  lastPosition: number;
  watchPercentage: number;
}

export interface CourseSummary {
  id: string;
  courseTitle: string;
  folderPath: string;
  totalLessons: number;
  totalDurationSecs: number;
  completedLessonsCount: number;
  completionPercentage: number;
  remainingTimeSecs: number;
  currentLesson?: LessonItem;
  nextLesson?: LessonItem;
  previousLesson?: LessonItem;
  lessons: LessonItem[];
}

export interface SearchHistoryItem {
  id: string;
  query: string;
  timestamp: string;
  isPinned: boolean;
  isFavorite: boolean;
  useCount: number;
  lastUsed: string;
}

export interface SearchAnalyticsData {
  totalSearches: number;
  averageLatencyMs: number;
  mostSearchedTerms: { term: string; count: number }[];
  failedSearches: { term: string; timestamp: string }[];
  popularFilters: { filter: string; count: number }[];
  popularTags: { tag: string; count: number }[];
  mostOpenedResults: { id: string; title: string; count: number }[];
  indexBuildTimeMs: number;
  lastIndexUpdate: string;
}

export type PipelineState =
  | 'IDLE'
  | 'QUEUED'
  | 'PREPARING'
  | 'DISCOVERING'
  | 'SCANNING'
  | 'EXTRACTING_METADATA'
  | 'GENERATING_THUMBNAILS'
  | 'UPDATING_DATABASE'
  | 'SYNCING_PLAYLIST'
  | 'FINALIZING'
  | 'WATCHING_FOLDER'
  | 'COMPLETED'
  | 'PAUSED'
  | 'CANCELLED'
  | 'FAILED'
  | 'RETRYING';

export interface WorkerPoolStatus {
  metadataActive: number;
  metadataMax: number;
  thumbnailActive: number;
  thumbnailMax: number;
}

export interface StallInfo {
  filePath: string;
  elapsedMs: number;
  isStalled30s: boolean;
  isExceeded2m: boolean;
}

export interface ScanFinalSummary {
  totalVideosIndexed: number;
  totalSizeBytes: number;
  totalDurationMs: number;
  completedAt: number;
}


export type PipelineUIState = PipelineState;
export interface ScanIdentity {
  sessionId?: string;
  folderId?: string;
  profileId?: string;
  sequence?: number;
}
export interface DetailedScanProgress extends ScanIdentity {
  stage?: PipelineState;
  waitingForPlayback?: boolean;
  thumbnailsQueued?: number;
  thumbnailsFailed?: number;
  thumbnailsSkipped?: number;
  cacheHits?: number;
  committed?: boolean;
  totalBytes?: number;
  discoveryComplete?: boolean;
  status?: PipelineState;
  current: number;
  total: number;
  file?: string;
  foldersScanned?: number;
  videosFound?: number;
  metadataProcessed?: number;
  thumbnailsGenerated?: number;
  dbWritesCount?: number;
  startTime?: number;
  elapsedMs?: number;
  estimatedRemainingMs?: number;
  itemsPerMinute?: number;
  workerStatus?: WorkerPoolStatus;
  stallInfo?: StallInfo | null;
  failedCount?: number;
  error?: string;
  finalSummary?: ScanFinalSummary | null;
  isPerformanceMode?: boolean;
  eventLoopLagMs?: number;
}

export type NewBookmark = Omit<BookmarkRecord,'id'|'createdAt'>;
export type NewNote = Omit<NoteRecord,'id'|'updatedAt'|'createdAt'>;
export type NoteUpdate = Partial<Omit<NoteRecord,'id'|'createdAt'>>;
export type VideoSettingsUpdate = { videoId:string; settings:Partial<VideoSettingsRecord> };
