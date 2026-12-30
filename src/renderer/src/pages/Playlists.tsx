import {defaultCourse,isSequence,sequence,effectiveCourse} from '../utils/courseOrder';
import {byIds,lessonInfo} from '../../../shared/lecture-order';
import {stateOf} from '../../../shared/course-import';
import {useCourseEditor} from '../components/useCourseEditor';
import { formatByteSize } from '../../../shared/format';
import {StudyPlaylistControls} from '../components/StudyPlaylistControls';
import {resumable} from '../../../shared/catalog';
import {available} from '../stores/useMediaStore';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Play, Pause, Plus, Download, Upload, Pin, Heart, Trash2, Copy, Edit2, 
  Search, ArrowUpDown, GripVertical, X, Folder, Film, Clock, RotateCcw, Info, Calendar,
  Shuffle, MoreVertical, SkipBack, SkipForward, Volume2, VolumeX, Maximize,
  LayoutGrid, HardDrive, ChevronDown, RefreshCw, GraduationCap,
  Code, Database, Cpu, Cloud, Terminal
} from 'lucide-react';
import { useMediaStore, Playlist, MediaItem, mapDbVideoToMediaItem } from '../stores/useMediaStore';
import { useProfileStore } from '../stores/useProfileStore';
import { useProfileConfig } from '../hooks/useProfileConfig';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useToastStore } from '../stores/useToastStore';
import ContextMenu, { ContextMenuItem } from '../components/ContextMenu';
import { parseFileName, getSubjectColorTheme } from '../utils/mediaUtils';
import { useLazyArtwork } from '../utils/artworkCache';
import MediaArtwork from '../components/common/MediaArtwork';
import EmptyState from '../components/common/EmptyState';
import CustomSelect, { SelectOption } from '../components/common/CustomSelect';
import MetricCard from '../components/common/MetricCard';
import FilterChip from '../components/common/FilterChip';
import SearchBar from '../components/common/SearchBar';
import { usePersistentSort } from '../hooks/usePersistentSort';

type SortOption = 'imported' | 'custom' | 'order' | 'name' | 'date' | 'date_asc' | 'duration' | 'size' | 'watched' | 'progress';
type FilterStatus = 'all' | 'in_progress' | 'completed' | 'favorites' | 'not_started' | 'recent';

// Genre Tag Styling Mapper
const getGenreChipStyle = (genreName: string) => {
  const g = genreName.toLowerCase().trim();
  if (g === 'action') return 'bg-red-500/10 border border-red-500/20 text-red-400';
  if (g === 'adventure') return 'bg-amber-500/10 border border-amber-500/20 text-amber-400';
  if (g === 'drama') return 'bg-purple-500/10 border border-purple-500/20 text-purple-400';
  if (g === 'comedy') return 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400';
  if (g === 'thriller' || g === 'sci-fi') return 'bg-blue-500/10 border border-blue-500/20 text-blue-400';
  if (g === 'crime' || g === 'horror') return 'bg-rose-500/10 border border-rose-500/20 text-rose-400';
  return 'bg-zinc-800/80 border border-zinc-700/50 text-zinc-400';
};

type PlaylistVideoEntry = MediaItem & {
  size?: number;
  dateAdded?: string;
  genres?: string;
  order?: number;
};

type PlaylistEntryInput = { video?: PlaylistVideoEntry; order?: number } | PlaylistVideoEntry;

function unwrapPlaylistVideo(entry: PlaylistEntryInput): PlaylistVideoEntry | undefined {
  return 'video' in entry && entry.video ? entry.video : (entry as PlaylistVideoEntry);
}

// Dynamic Cover Collage Generator Component with Subject Color system fallback
interface PlaylistCoverCollageProps {
  videos: PlaylistEntryInput[];
  size?: 'small' | 'large';
  playlistId: string;
  playlistName?: string;
}

export function PlaylistCoverCollage({ videos, size = 'large', playlistId, playlistName }: PlaylistCoverCollageProps) {
  const containerClass = size === 'large'
    ? 'w-40 h-40 rounded-2xl shadow-xl overflow-hidden relative flex-shrink-0 border border-zinc-800'
    : 'w-11 h-11 rounded-lg overflow-hidden relative flex-shrink-0 border border-zinc-800';

  const customCover = useMemo(() => {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(`playlist-cover-${playlistId}`) : null;
  }, [playlistId]);

  const subjectTheme = useMemo(() => getSubjectColorTheme(playlistName), [playlistName]);

  const activeProfile = useProfileStore(state => state.activeProfile);
  if (customCover) {
    return (
      <div className={`${containerClass} bg-zinc-950`}>
        <MediaArtwork src={customCover} title="Playlist Cover" className="w-full h-full" aspectRatio="fill" showBadges={false} />
      </div>
    );
  }

  const itemsWithThumbs = (videos || []).filter((vItem) => {
    const vid = unwrapPlaylistVideo(vItem);
    return Boolean(vid?.posterPath || vid?.thumbnail);
  });

  if (itemsWithThumbs.length >= 4) {
    return (
      <div className={`${containerClass} bg-zinc-950 grid grid-cols-2 grid-rows-2 gap-[1px]`}>
        {itemsWithThumbs.slice(0, 4).map((vItem, idx: number) => {
          const vid = unwrapPlaylistVideo(vItem);
          return (
            <MediaArtwork
              key={idx}
              src={vid?.posterPath || vid?.thumbnail}
              title={vid?.title || vid?.fileName}
              type={vid?.mediaType || vid?.type}
              className="w-full h-full"
              aspectRatio="fill"
              showBadges={false}
            />
          );
        })}
      </div>
    );
  }

  if (itemsWithThumbs.length > 0) {
    const first = unwrapPlaylistVideo(itemsWithThumbs[0]);
    return (
      <div className={`${containerClass} bg-zinc-950`}>
        <MediaArtwork
          src={first?.posterPath || first?.thumbnail}
          title={first?.title || first?.fileName || playlistName || 'Playlist'}
          type={first?.mediaType || first?.type}
          className="w-full h-full"
          aspectRatio="fill"
          showBadges={false}
        />
      </div>
    );
  }

  const isStudyProfile = Boolean(
    activeProfile &&
    activeProfile.kind==='study'
  );

  if (isStudyProfile) {
    return (
      <div className={`${containerClass} bg-gradient-to-br ${subjectTheme.gradient} p-3 flex flex-col justify-between items-start border ${subjectTheme.borderColor}`}>
        <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${subjectTheme.badgeBg}`}>
          {subjectTheme.name}
        </span>
        <div className="w-full flex flex-col justify-end mt-auto">
          <span className="text-[11px] font-extrabold text-white line-clamp-1 truncate">{playlistName || 'Course'}</span>
          <span className="text-[9px] font-extrabold text-zinc-400 font-mono uppercase">COURSE</span>
        </div>
      </div>
    );
  }

  // Dynamic Course Card fallback for Entertainment Profile
  const IconComponent = subjectTheme.iconName === 'code' ? Code 
    : subjectTheme.iconName === 'database' ? Database 
    : subjectTheme.iconName === 'cpu' ? Cpu 
    : subjectTheme.iconName === 'cloud' ? Cloud 
    : subjectTheme.iconName === 'terminal' ? Terminal 
    : GraduationCap;

  return (
    <div className={`${containerClass} bg-gradient-to-br ${subjectTheme.gradient} p-3 flex flex-col justify-between items-start border ${subjectTheme.borderColor}`}>
      <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${subjectTheme.badgeBg}`}>
        {subjectTheme.name}
      </span>
      <div className="w-full flex items-center justify-between mt-auto">
        <IconComponent className={`w-6 h-6 ${subjectTheme.textColor}`} />
        <span className="text-[9px] font-extrabold text-zinc-400 font-mono uppercase">COURSE</span>
      </div>
    </div>
  );
}

// Media Row Component (height 90px tabular design)
interface PlaylistVideoRowProps {
  video: PlaylistVideoEntry;
  idx: number;
  draggedIndex: number | null;
  sortOption: SortOption;
  isStudyProfile: boolean;
  handleDragStart: (index: number) => void;
  handleDragOver: (e: React.DragEvent) => void;
  handleDrop: (targetIndex: number) => void;
  toggleFavorite: (videoId: string) => Promise<unknown>;
  fetchPlaylists: () => Promise<void>;
  isSelected: boolean;
  onClick: () => void;
  onDoubleClick: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onWatchAgain: () => void;
}

const PlaylistVideoRow = React.memo(function PlaylistVideoRow({
  video,
  idx,
  draggedIndex,
  sortOption,
  isStudyProfile,
  handleDragStart,
  handleDragOver,
  handleDrop,
  toggleFavorite,
  fetchPlaylists,
  isSelected,
  onClick,
  onDoubleClick,
  onContextMenu,
  onWatchAgain
}: PlaylistVideoRowProps) {
  const { ref: rowRef, state: artState, handleError: handleArtError } = useLazyArtwork<HTMLDivElement>({
    profileId: video.profileId,
    id: video.id,
    filePath: video.filePath,
    role: isStudyProfile ? 'cover' : 'poster',
  });
  const localThumbnail = artState.src;

  const parsed = parseFileName(video.title || video.fileName);
  const courseInfo = useMemo(() => lessonInfo(video.filePath || video.fileName || video.title), [video.filePath,video.fileName,video.title]);
  const displayTitle = isStudyProfile ? courseInfo.displayTitle : parsed.title;
  const lessonNumber = courseInfo.lessonNumber;
  const displayYear = parsed.year || video.year;
  const displayLanguage = parsed.language;

  // Watch progress calculations
  const history = video.watchHistory;
  const duration = video.duration || 0;
  
  let watchPercentage = 0;
  let resumePosition = 0;
  let isCompleted = false;

  if (history) {
    resumePosition = history.lastPosition || 0;
    const dur = history.duration || duration || 0;
    watchPercentage = dur > 0 ? Math.round((resumePosition / dur) * 100) : 0;
    isCompleted = Boolean(history.completed);
  }

  let status = 'Not Started';
  if (isCompleted) {
    status = 'Completed';
  } else if (resumePosition > 0) {
    status = 'In Progress';
  }

  const formatBytes = (bytes: number) => {
    if (!bytes || bytes <= 0) return '0 MB';
    const k = 1024;
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    if (i < 2) return `${(bytes / (k * k)).toFixed(1)} MB`;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
  };

  const formatTime = (seconds: number) => {
    if (!seconds || seconds <= 0) return '00:00:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    return [
      h.toString().padStart(2, '0'),
      m.toString().padStart(2, '0'),
      s.toString().padStart(2, '0')
    ].join(':');
  };

  const extClean = video.filePath ? video.filePath.split('.').pop()?.toUpperCase() || 'VIDEO' : 'VIDEO';
  const formattedDate = video.dateAdded 
    ? new Date(video.dateAdded).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) 
    : 'Unknown Date';

  const isFavorite = !!video.favorites;

  const handleFavoriteToggle = async () => {
    await toggleFavorite(video.id);
    await fetchPlaylists();
  };

  const displayTags = useMemo(() => {
    const tagsList: string[] = [];
    if (video.tags && video.tags.length > 0) {
      video.tags.forEach((vt) => tagsList.push(vt.tag.name));
    } else if (video.genres) {
      video.genres.split(',').forEach((g: string) => tagsList.push(g.trim()));
    }
    return tagsList.slice(0, 3);
  }, [video]);

  return (
    <div
      ref={rowRef}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
      data-course-row={isStudyProfile?video.id:undefined}
      draggable={sortOption === 'custom'}
      onDragStart={() => handleDragStart(idx)}
      onDragEnd={() => handleDragStart(-1)}
      onDragOver={handleDragOver}
      onDrop={(e) => {e.preventDefault();handleDrop(idx)}}
      className={`h-[90px] grid grid-cols-[70px_1fr_260px_100px_120px_150px] gap-4 items-center px-6 border-b transition-all duration-150 relative select-none cursor-pointer ${
        isSelected 
          ? isStudyProfile ? 'border-emerald-900/60 bg-emerald-950/20' : 'border-red-900/60 bg-[#161616]/70 shadow-sm shadow-red-950/5' 
          : 'border-zinc-900/40 hover:bg-[#151515]/30'
      } ${draggedIndex === idx ? 'opacity-35 border-emerald-650 bg-emerald-655/5' : ''}`}
    >
      {/* Index & Handle & Thumbnail */}
      <div className="flex items-center gap-2">
        {sortOption === 'custom' ? (
          <div className="cursor-grab active:cursor-grabbing text-zinc-600 hover:text-zinc-400 shrink-0">
            <GripVertical className="w-3.5 h-3.5" />
          </div>
        ) : (
          <span className="text-zinc-650 text-xs font-black w-3.5 text-center">{idx + 1}</span>
        )}
        
        <div className="w-10 h-14 rounded-lg overflow-hidden bg-zinc-950 border border-zinc-850 shrink-0 flex items-center justify-center">
          <MediaArtwork
            src={localThumbnail || video.thumbnail || video.posterPath}
            title={video.title}
            fileName={video.fileName}
            type={video.type}
            year={video.year}
            resolution={video.resolution}
            className="w-full h-full"
            aspectRatio="fill"
            showBadges={false}
            onImageError={handleArtError}
          />
        </div>
      </div>

      {/* Title / Badges / Tags */}
      <div className="min-w-0 flex flex-col justify-center select-text">
        <div className="flex items-center gap-2 truncate">
          <h4 title={displayTitle} className="font-black text-sm text-zinc-100 truncate group-hover:text-white transition-colors tracking-tight">{displayTitle}</h4>
          {isStudyProfile && lessonNumber !== null && (
            <span className="text-[9px] font-black px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 uppercase tracking-wider shrink-0">
              Lesson {lessonNumber}
            </span>
          )}
        </div>
        
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-500 mt-0.5 font-bold truncate">
          {displayYear && <span>{displayYear}</span>}
          {(displayYear && (displayLanguage || video.genres)) && <span>•</span>}
          {displayLanguage && <span className="uppercase text-zinc-400">{displayLanguage}</span>}
          
          {/* Tag Chips bubbles */}
          {displayTags.map((tagVal, tIdx) => (
            <span key={tIdx} className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider ${getGenreChipStyle(tagVal)}`}>
              {tagVal}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-1 mt-1.5 flex-wrap">
          <span className="text-[9px] font-black tracking-wide uppercase px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-850/40">
            {extClean}
          </span>
          {video.resolution && (
            <span className="text-[9px] font-black tracking-wide uppercase px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-850/40">
              {video.resolution}
            </span>
          )}
          <span className="text-[9px] font-black tracking-wide uppercase px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-850/40">
            {formatBytes(video.fileSize || video.size || 0)}
          </span>
        </div>
      </div>

      {/* Progress display */}
      <div className="flex flex-col items-start justify-center pr-4">
        {status === 'Completed' ? (
          <div className="w-full space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-black uppercase text-emerald-400 tracking-wider">
                {isStudyProfile ? 'Completed' : '✔ Watched'}
              </span>
              <span className="text-[9px] font-mono font-bold text-emerald-400">100%</span>
            </div>
            <div className="w-full bg-zinc-900 rounded-full h-1.5 overflow-hidden border border-zinc-850/30">
              <div className="h-full bg-emerald-500 rounded-full" style={{ width: '100%' }} />
            </div>
          </div>
        ) : status === 'In Progress' ? (
          <div className="w-full space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-black uppercase text-amber-400 tracking-wider">
                {isStudyProfile ? 'In Progress' : '👁 Resume'}
              </span>
              <span className="text-[9px] font-mono font-bold text-amber-400">{watchPercentage}%</span>
            </div>
            <div className="w-full bg-zinc-900 rounded-full h-1.5 overflow-hidden border border-zinc-850/30">
              <div className="h-full bg-amber-500 rounded-full" style={{ width: `${watchPercentage}%` }} />
            </div>
            <span className="text-[9px] font-mono text-zinc-500">
              {formatTime(resumePosition)} / {formatTime(duration)}
            </span>
          </div>
        ) : (
          <div className="w-full space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-black uppercase text-zinc-550 tracking-wider">
                {isStudyProfile ? 'Not Started' : '○ Unwatched'}
              </span>
              <span className="text-[9px] font-mono font-bold text-zinc-550">0%</span>
            </div>
            <div className="w-full bg-zinc-900 rounded-full h-1.5 overflow-hidden border border-zinc-850/30">
              <div className="h-full bg-zinc-800 rounded-full" style={{ width: '0%' }} />
            </div>
          </div>
        )}
      </div>

      {/* Duration */}
      <div className="text-xs text-zinc-400 font-mono font-medium">
        {formatTime(duration)}
      </div>

      {/* Added On */}
      <div className="text-xs text-zinc-400 font-medium">
        {formattedDate}
      </div>

      {/* Action Buttons */}
      <div className="flex items-center justify-end gap-1.5 pr-2">
        {status === 'In Progress' ? (
          <>
            <button
              onClick={(e) => { e.stopPropagation(); onDoubleClick(); }}
              className="flex items-center gap-1 px-3 py-1.5 bg-red-655 hover:bg-red-600 text-white rounded-lg font-bold text-[10px] uppercase transition-colors"
            >
              <Play className="w-3 h-3 fill-current ml-0.5" />
              <span>Resume</span>
            </button>
            
            <button
              onClick={(e) => {
                e.stopPropagation();
                onWatchAgain();
              }}
              className="p-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-450 hover:text-white rounded-lg border border-zinc-850"
              title="Watch Again"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </>
        ) : (
          <button
            onClick={(e) => { e.stopPropagation(); onDoubleClick(); }}
            className="flex items-center gap-1 px-4 py-1.5 bg-red-655 hover:bg-red-600 text-white rounded-lg font-bold text-[10px] uppercase transition-colors"
          >
            <Play className="w-3 h-3 fill-current ml-0.5" />
            <span>Play</span>
          </button>
        )}

        <button
          onClick={(e) => { e.stopPropagation(); handleFavoriteToggle(); }}
          className="p-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-450 hover:text-red-500 rounded-lg border border-zinc-850 transition-colors"
          title="Toggle Favorite"
        >
          <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-red-500 text-red-505' : ''}`} />
        </button>

        <button
          aria-label={isStudyProfile?'Lesson actions':undefined}
          onClick={(e) => { e.stopPropagation(); onContextMenu(e); }}
          className="p-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-450 hover:text-white rounded-lg border border-zinc-850"
        >
          <MoreVertical className="w-3.5 h-3.5" />
        </button>
      </div>

    </div>
  );
});

// Only this timeline needs the player clock. Rebuilding every playlist
// row on timeupdate can otherwise stall the sidebar during playback.
function PlaylistClock() {
  const currentTime = usePlayerStore(state => state.currentTime);
  const playerDuration = usePlayerStore(state => state.duration);
  const formatMiniProgressTime = (time: number) => {
    if (isNaN(time)) return '00:00';
    const hrs = Math.floor(time / 3600);
    const mins = Math.floor((time % 3600) / 60);
    const secs = Math.floor(time % 60);

    const formattedMins = mins.toString().padStart(2, '0');
    const formattedSecs = secs.toString().padStart(2, '0');

    if (hrs > 0) {
      return `${hrs}:${formattedMins}:${formattedSecs}`;
    }
    return `${mins}:${formattedSecs}`;
  };
  return (
    <div className="w-full flex items-center gap-3">
      <span className="text-[9px] font-mono text-zinc-550 w-10 text-right">{formatMiniProgressTime(currentTime)}</span>
      <div className="flex-grow bg-zinc-800 rounded-full h-1 relative overflow-hidden">
        <div className="h-full bg-red-600 rounded-full" style={{ width: `${playerDuration > 0 ? (currentTime / playerDuration) * 100 : 0}%` }} />
      </div>
      <span className="text-[9px] font-mono text-zinc-555 w-10 text-left">{formatMiniProgressTime(playerDuration)}</span>
    </div>
  );
}

export default function Playlists() {
  const activeProfile = useProfileStore((state) => state.activeProfile);
  const profileConfig = useProfileConfig(activeProfile);

  const isStudyProfile = profileConfig.branding.type === 'education';

  const {
    playlists,
    mediaItems,
    selectedPlaylistId,
    setSelectedPlaylistId,
    fetchPlaylists,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    duplicatePlaylist,
    togglePlaylistPin,
    togglePlaylistFavorite,
    removeVideoFromPlaylist,
    updatePlaylistOrder,
    exportPlaylist,
    importPlaylist,
    toggleFavorite
  } = useMediaStore();

  const currentVideo = usePlayerStore(state => state.currentVideo);
  const isPlaying = usePlayerStore(state => state.isPlaying);
  const setIsPlaying = usePlayerStore(state => state.setIsPlaying);
  const playNext = usePlayerStore(state => state.playNext);
  const playPrevious = usePlayerStore(state => state.playPrevious);
  const volume = usePlayerStore(state => state.volume);
  const setVolume = usePlayerStore(state => state.setVolume);
  const muted = usePlayerStore(state => state.muted);
  const setMuted = usePlayerStore(state => state.setMuted);

  const playVideo = usePlayerStore((state) => state.playVideo);
  const addToast = useToastStore((state) => state.addToast);


  const [searchQuery, setSearchQuery] = useState('');
  const selectedCourse=playlists.find(p=>p.id===selectedPlaylistId)??playlists[0];
  const activePlaylistId = (isStudyProfile?selectedCourse?.id:selectedPlaylistId) || 'default';
  const hasImport=useMemo(()=>!!stateOf(selectedCourse?.courseState).source,[selectedCourse?.courseState]);
  const { sortOption:savedSort, setSortOption, sortAsc, setSortAsc } = usePersistentSort<SortOption>(
    `playlist-${activePlaylistId}`,
    isStudyProfile&&selectedCourse?defaultCourse(selectedCourse):'custom',
    true,
    activeProfile,isStudyProfile
  );
  const sortOption=savedSort==='imported'&&!hasImport?'order':savedSort;

  const sortSelectOptions: SelectOption<SortOption>[] = useMemo(() => {
    if (isStudyProfile) {
      return [
        { value: 'custom', label: 'Custom Order' },
        { value: 'order', label: 'Learning Order (Sequential)' },
        ...(hasImport?[{value:'imported' as const,label:'Imported Course Order'}]:[]),
        { value: 'name', label: 'Alphabetical' },
        { value: 'date', label: 'Newest (Date Added)' },
        { value: 'date_asc', label: 'Oldest' },
        { value: 'duration', label: 'Duration' },
        { value: 'size', label: 'File Size' },
        { value: 'watched', label: 'Recently Studied' },
        { value: 'progress', label: 'Course Progress' }
      ];
    }
    return [
      { value: 'custom', label: 'Playlist Order' },
      { value: 'name', label: 'Alphabetical (A → Z)' },
      { value: 'date', label: 'Recently Added' },
      { value: 'date_asc', label: 'Oldest Added' },
      { value: 'duration', label: 'Runtime / Duration' },
      { value: 'size', label: 'File Size' },
      { value: 'watched', label: 'Recently Played' },
      { value: 'progress', label: 'Watch Progress' }
    ];
  }, [isStudyProfile,hasImport]);
  
  // Status filter state
  const [activeFilter, setActiveFilter] = useState<FilterStatus>('all');

  // Trigger base64 cover refresh
  const [coverArtTrigger, setCoverArtTrigger] = useState(0);

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showMoviePicker, setShowMoviePicker] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  
  const [showRenameModal, setShowRenameModal] = useState<string | null>(null);
  const [renameName, setRenameName] = useState('');
  const [renameDesc, setRenameDesc] = useState('');

  // Right-click context menus
  const [playlistContextMenu, setPlaylistContextMenu] = useState<{ x: number; y: number; playlist: Playlist } | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [inspectVideo, setInspectVideo] = useState<PlaylistVideoEntry | null>(null);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [videoContextMenu, setVideoContextMenu] = useState<{ x: number; y: number; video: PlaylistVideoEntry } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetchPlaylists();
  }, [fetchPlaylists]);



  // Sync selected playlist
  const activePlaylist = useMemo(() => {
    return playlists.find((p) => p.id === selectedPlaylistId) || playlists[0] || null;
  }, [playlists, selectedPlaylistId]);

  // Set default selection on load
  useEffect(() => {
    if (activePlaylist && activePlaylist.id!==selectedPlaylistId) {
      setSelectedPlaylistId(activePlaylist.id);
    }
  }, [activePlaylist, selectedPlaylistId, setSelectedPlaylistId]);

  const scoped=isStudyProfile&&isSequence(sortOption);
  const editor=useCourseEditor(isStudyProfile?activePlaylist:null,mediaItems,sortOption,setSortOption,!!searchQuery||activeFilter!=='all');
  const savedCourse=useMemo(()=>activePlaylist&&isStudyProfile&&isSequence(sortOption)
    ?sequence(activePlaylist,editor.items,sortOption):[],[editor.items,isStudyProfile,activePlaylist,sortOption]);
  const visibleCourse=useMemo(()=>sortOption==='custom'&&editor.draft&&!editor.stale?byIds(savedCourse,editor.draft.ids):savedCourse,[savedCourse,sortOption,editor.draft,editor.stale]);
  useEffect(()=>{
    if(!scoped||!activePlaylist||!activeProfile||activePlaylist.id!==selectedPlaylistId)return;
    const player=usePlayerStore.getState();
    if(player.studyPlaylistId!==activePlaylist.id||player.shuffle||!player.currentVideo)return;
    const queue=savedCourse.filter(available);
    const index=queue.findIndex(v=>v.id===player.currentVideo?.id);
    if(index>=0&&queue.map(v=>v.id).join('|')!==player.videoQueue.map(v=>v.id).join('|'))
      usePlayerStore.setState({videoQueue:queue,currentQueueIndex:index});
  },[savedCourse,scoped,activePlaylist,activeProfile,selectedPlaylistId]);
  // Filter and sort videos inside active playlist
  const fullPlaylist = useMemo(() => {
    if (!activePlaylist) return [];

    const isSmart = !activePlaylist.studySource && activePlaylist.description?.startsWith('[Smart:');
    let rawList: { video: PlaylistVideoEntry; order: number }[] = [];

    if(scoped){rawList=visibleCourse.map((video,order)=>({video,order}));}
    else if (isSmart) {
      const smartType = activePlaylist.description?.match(/\[Smart:([a-zA-Z]+)\]/)?.[1];
      let sourceVideos = [...mediaItems];
      
      if (smartType === 'Favorites') {
        sourceVideos = sourceVideos.filter(v => Boolean(v.favorites));
      } else if (smartType === 'RecentlyAdded') {
        sourceVideos.sort((a, b) => {
          const dA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const dB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return dB - dA;
        });
        sourceVideos = sourceVideos.slice(0, 25);
      } else if (smartType === 'RecentlyWatched') {
        sourceVideos = sourceVideos.filter(v => Boolean(v.watchHistory && v.watchHistory.lastPosition > 0));
        sourceVideos.sort((a, b) => {
          const dA = a.watchHistory?.lastWatched ? new Date(a.watchHistory.lastWatched).getTime() : 0;
          const dB = b.watchHistory?.lastWatched ? new Date(b.watchHistory.lastWatched).getTime() : 0;
          return dB - dA;
        });
        sourceVideos = sourceVideos.slice(0, 25);
      } else if (smartType === 'Completed') {
        sourceVideos = sourceVideos.filter(v=>v.watchHistory?.completed);
      }

      // Map to target shape
      rawList = sourceVideos.map((v, idx) => ({
        id: `${activePlaylist.id}-${v.id}`,
        playlistId: activePlaylist.id,
        videoId: v.id,
        order: idx,
        video: v
      }));
    } else {
      if (!activePlaylist.videos) return [];
      rawList = activePlaylist.videos;
    }

    // 1. Map videos to raw details standard shape
    const items: PlaylistVideoEntry[] = rawList.map((pv): PlaylistVideoEntry | null => {
      const dbVideo = pv.video;
      if (!dbVideo) return null;
      
      // Standardize watchHistory from array/object to single object or null
      let watchHist = null;
      if (dbVideo.watchHistory) {
        const historyObj = Array.isArray(dbVideo.watchHistory)
          ? (dbVideo.watchHistory.length > 0 ? dbVideo.watchHistory[0] : null)
          : dbVideo.watchHistory;
        
        if (historyObj) {
          watchHist = {
            lastPosition: historyObj.lastPosition || 0,
            completed: historyObj.completed || false,
            lastWatched: historyObj.lastWatched || new Date().toISOString(),
            duration: historyObj.duration || dbVideo.duration || 0
          };
        }
      }

      // Standardize favorites from array/object to single object or null
      let favObj = null;
      if (dbVideo.favorites) {
        const favoriteObj = Array.isArray(dbVideo.favorites)
          ? (dbVideo.favorites.length > 0 ? dbVideo.favorites[0] : null)
          : dbVideo.favorites;

        if (favoriteObj) {
          favObj = {
            createdAt: favoriteObj.createdAt || new Date().toISOString()
          };
        }
      }

      return {
        ...dbVideo,
        fileName: dbVideo.filePath.split('\\').pop() || dbVideo.filePath.split('/').pop() || '',
        fileSize: dbVideo.size || dbVideo.fileSize || 0,
        size: dbVideo.size || dbVideo.fileSize || 0,
        type: dbVideo.type || dbVideo.mediaType,
        posterPath: dbVideo.thumbnail || undefined,
        resolution: dbVideo.resolution,
        createdAt: dbVideo.createdAt ? new Date(dbVideo.createdAt).toISOString() : undefined,
        updatedAt: dbVideo.updatedAt ? new Date(dbVideo.updatedAt).toISOString() : undefined,
        watchHistory: watchHist,
        favorites: favObj,
        order: pv.order
      };
    }).filter((item): item is PlaylistVideoEntry => item !== null);

    // 4. Sort by Option
    if (sortOption === 'name') {
      items.sort((a, b) => {
        const titleA = a.title || a.fileName || '';
        const titleB = b.title || b.fileName || '';
        const res = titleA.localeCompare(titleB, undefined, { numeric: true, sensitivity: 'base' });
        return sortAsc ? res : -res;
      });
    } else if (sortOption === 'date') {
      items.sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return sortAsc ? dateB - dateA : dateA - dateB;
      });
    } else if (sortOption === 'date_asc') {
      items.sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return sortAsc ? dateA - dateB : dateB - dateA;
      });
    } else if (sortOption === 'duration') {
      items.sort((a, b) => sortAsc ? (a.duration || 0) - (b.duration || 0) : (b.duration || 0) - (a.duration || 0));
    } else if (sortOption === 'size') {
      items.sort((a, b) => sortAsc ? (a.fileSize || 0) - (b.fileSize || 0) : (b.fileSize || 0) - (a.fileSize || 0));
    } else if (sortOption === 'watched') {
      items.sort((a, b) => {
        const dateA = a.watchHistory?.lastWatched ? new Date(a.watchHistory.lastWatched).getTime() : 0;
        const dateB = b.watchHistory?.lastWatched ? new Date(b.watchHistory.lastWatched).getTime() : 0;
        return sortAsc ? dateB - dateA : dateA - dateB;
      });
    } else if (sortOption === 'progress') {
      items.sort((a, b) => {
        const posA = a.watchHistory?.lastPosition || 0;
        const durA = a.watchHistory?.duration || a.duration || 1;
        const pctA = (posA / durA) * 100;

        const posB = b.watchHistory?.lastPosition || 0;
        const durB = b.watchHistory?.duration || b.duration || 1;
        const pctB = (posB / durB) * 100;

        return sortAsc ? pctB - pctA : pctA - pctB;
      });
    } else if (sortOption === 'custom'&&!isStudyProfile) {
      if (activeFilter === 'recent') {
        items.sort((a, b) => {
          const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return sortAsc ? dateA - dateB : dateB - dateA;
        });
      } else {
        items.sort((a, b) => sortAsc ? (a.order ?? 0) - (b.order ?? 0) : (b.order ?? 0) - (a.order ?? 0));
      }
    }

    return items;
  }, [activePlaylist, sortOption, activeFilter, sortAsc, mediaItems, scoped, visibleCourse,isStudyProfile]);
  const playlistVideos = useMemo(()=>{
    let items = fullPlaylist;
    // 2. Filter by Search input query
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      items = items.filter((item) =>
        item.title.toLowerCase().includes(q) ||
        (item.genres && item.genres.toLowerCase().includes(q))
      );
    }

    // 3. Filter by Active Filter status chip selection
    if (activeFilter === 'completed') {
      items=items.filter(v=>v.watchHistory?.completed);
    } else if(activeFilter==='in_progress'){
      items=items.filter(resumable);
    } else if(activeFilter==='not_started'){
      items=items.filter(v=>!v.watchHistory?.completed&&!v.watchHistory?.lastPosition);
    } else if (activeFilter === 'favorites') {
      items = items.filter((item) => Boolean(item.favorites));
    }

    return items;
  },[fullPlaylist, searchQuery, activeFilter]);
  const coursePlayback = scoped?savedCourse:playlistVideos;
  const courseCount = isStudyProfile ? editor.items.length : playlistVideos.length;

  // Playlist Navigation Debug Logging & dynamic window title updates
  useEffect(() => {
    console.info(`[Playlist Navigation] Selected playlist ID changed to: ${selectedPlaylistId}`);
  }, [selectedPlaylistId]);

  useEffect(() => {
    if (activePlaylist) {
      console.info(`[Playlist Navigation] Playlist loaded: name="${activePlaylist.name}", id=${activePlaylist.id}`);
      document.title = `LocalFlix - ${activePlaylist.name}`;
    } else {
      console.info(`[Playlist Navigation] No playlist loaded`);
      document.title = 'LocalFlix - Playlists';
    }
    return () => { document.title = 'LocalFlix'; };
  }, [activePlaylist]);

  useEffect(() => {
    if (activePlaylist) {
      console.info(`[Playlist Navigation] Playlist detail UI refreshed for: "${activePlaylist.name}" with ${playlistVideos.length} movie(s)`);
    }
  }, [activePlaylist, playlistVideos]);

  // Overall statistics calculations for the active playlist (before query filters)
  const playlistStats = useMemo(() => {
    let totalDuration = 0;
    let totalSize = 0;
    let completed = 0;
    let inProgress = 0;
    let notStarted = 0;

    const rawVideos = isStudyProfile ? editor.items.map(video => ({video})) : activePlaylist?.videos || [];

    for (const pv of rawVideos) {
      const v = pv.video as PlaylistVideoEntry | undefined;
      if (!v) continue;
      totalDuration += v.duration || 0;
      totalSize += v.size || v.fileSize || 0;

      // Extract watch history
      const historyObj = Array.isArray(v.watchHistory)
        ? (v.watchHistory.length > 0 ? v.watchHistory[0] : null)
        : v.watchHistory;

      if (historyObj) {
        const resumePos = historyObj.lastPosition || 0;
        const isCompleted = historyObj.completed;

        if (isCompleted) {
          completed++;
        } else if (resumePos > 0) {
          inProgress++;
        } else {
          notStarted++;
        }
      } else {
        notStarted++;
      }
    }

    return {
      totalDuration,
      totalSize,
      completed,
      inProgress,
      notStarted
    };
  }, [activePlaylist, editor.items, isStudyProfile]);

  // Learning Data-Driven Analytics for Active Playlist
  const learningAnalytics = useMemo(() => {
    if (!activePlaylist || coursePlayback.length === 0) {
      return {
        lastStudied: null,
        currentNextLesson: null,
        remainingDuration: 0,
        completionPercent: 0,
      };
    }

    // 1. Last Studied Lesson
    const studiedList = coursePlayback
      .filter((v) => Boolean(v.watchHistory && v.watchHistory.lastPosition > 0))
      .sort((a, b) => {
        const timeA = a.watchHistory?.lastWatched ? new Date(a.watchHistory.lastWatched).getTime() : a.watchHistory?.lastPosition || 0;
        const timeB = b.watchHistory?.lastWatched ? new Date(b.watchHistory.lastWatched).getTime() : b.watchHistory?.lastPosition || 0;
        return timeB - timeA;
      });

    const lastStudied = studiedList.length > 0 ? studiedList[0] : null;

    // 2. Current or Next Lesson Up
    let currentNextLesson: { item: PlaylistVideoEntry; status: 'In Progress' | 'Next Lesson' | 'Completed' } | null = null;

    const inProgressItem=(isStudyProfile?studiedList:coursePlayback).find(v=>available(v)&&resumable(v));

    if (inProgressItem) {
      currentNextLesson = { item: inProgressItem, status: 'In Progress' };
    } else {
      const unwatchedItem=coursePlayback.find(v=>available(v)&&!v.watchHistory?.completed);
      if (unwatchedItem) {
        currentNextLesson = { item: unwatchedItem, status: 'Next Lesson' };
      } else if (coursePlayback.length > 0) {
        currentNextLesson = { item: coursePlayback.filter(available).at(-1)??coursePlayback[0], status: 'Completed' };
      }
    }

    // 3. Exact Remaining Learning Duration (seconds)
    let remainingDuration = 0;
    coursePlayback.forEach((v) => {
      const pos = v.watchHistory?.lastPosition || 0;
      const dur = v.duration || v.watchHistory?.duration || 0;
      const isDone = v.watchHistory?.completed;
      if (!isDone) {
        remainingDuration += Math.max(0, dur - pos);
      }
    });

    // 4. Real completion percentage
    const completionPercent = Math.round((playlistStats.completed / coursePlayback.length) * 100);

    return {
      lastStudied,
      currentNextLesson,
      remainingDuration,
      completionPercent,
    };
  }, [activePlaylist, coursePlayback, playlistStats.completed,isStudyProfile]);

  const handleCreate = async () => {
    if (!newPlaylistName.trim()) return;
    await createPlaylist(newPlaylistName.trim(), newPlaylistDesc.trim());
    setNewPlaylistName('');
    setNewPlaylistDesc('');
    setShowCreateModal(false);
  };

  const handleRenameSubmit = async () => {
    if (!showRenameModal || !renameName.trim()) return;
    await renamePlaylist(showRenameModal, renameName.trim(), renameDesc.trim());
    setShowRenameModal(null);
  };

  const handleImport = async () => {
    const playlistId = await importPlaylist();
    if (playlistId) {
      setSelectedPlaylistId(playlistId);
    }
  };

  const handlePlaylistContextMenu = (e: React.MouseEvent, playlist: Playlist) => {
    e.preventDefault();
    setPlaylistContextMenu({
      x: e.clientX,
      y: e.clientY,
      playlist
    });
  };

  const handleVideoContextMenu = (e: React.MouseEvent, video: PlaylistVideoEntry) => {
    e.preventDefault();
    e.stopPropagation();
    setVideoContextMenu({
      x: e.clientX,
      y: e.clientY,
      video
    });
  };

  // Drag & Drop order persistence handlers
  const drag = useRef<{ id: string; expected: string } | null>(null);
  const handleDragStart = (index: number) => {
    drag.current = isStudyProfile && index >= 0 ? { id: playlistVideos[index].id, expected: editor.expected } : null;
    setDraggedIndex(index < 0 ? null : index);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = async (targetIndex: number) => {
    if(isStudyProfile){
      if (editor.canDrag && drag.current && draggedIndex !== targetIndex && drag.current.expected === editor.expected)
        editor.move(drag.current.id, targetIndex + 1);
      drag.current = null;
      setDraggedIndex(null);return;
    }
    if (draggedIndex === null || draggedIndex === targetIndex || !activePlaylist || !activePlaylist.videos) return;

    const reorderedVideos = [...activePlaylist.videos].sort((a, b) => a.order - b.order);
    const from=reorderedVideos.findIndex(v=>v.video.id===playlistVideos[draggedIndex]?.id);
    const to=reorderedVideos.findIndex(v=>v.video.id===playlistVideos[targetIndex]?.id);
    if(from<0||to<0)return;
    const [movedVideo] = reorderedVideos.splice(from, 1);
    reorderedVideos.splice(to, 0, movedVideo);

    const videoOrders = reorderedVideos.map((pv, idx) => ({
      videoId: pv.video.id,
      order: idx
    }));


    await updatePlaylistOrder(activePlaylist.id, videoOrders);
    setDraggedIndex(null);
  };

  const pinVideoToTop = async (videoId: string) => {
    if (!activePlaylist || !activePlaylist.videos) return;
    const reordered = [...activePlaylist.videos].sort((a, b) => a.order - b.order);
    const targetIdx = reordered.findIndex(pv => pv.video.id === videoId);
    if (targetIdx <= 0) return;
    
    const [moved] = reordered.splice(targetIdx, 1);
    reordered.unshift(moved);
    
    const videoOrders = reordered.map((pv, idx) => ({
      videoId: pv.video.id,
      order: idx
    }));
    
    
    await updatePlaylistOrder(activePlaylist.id, videoOrders);
    await fetchPlaylists();
  };

  const studyQueueId=scoped?activePlaylist?.id:undefined;
  const handlePlaylistPlayAll = () => {
    if (!activePlaylist || !playlistVideos.length) return;
    const queue = coursePlayback.map(mapDbVideoToMediaItem).filter(available);
    if(!queue.length)return;
    playVideo(queue[0], queue,{mode:'resume',studyPlaylistId:studyQueueId});
  };

  const handlePlaylistShuffle = () => {
    if (!activePlaylist || !playlistVideos.length) return;
    const queue = coursePlayback.map(mapDbVideoToMediaItem).filter(available);
    if(!queue.length)return;
    
    const shuffled = [...queue];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    playVideo(shuffled[0], shuffled);
  };

  // Cover image upload override handler
  const handleCoverUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!activePlaylist) return;
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        localStorage.setItem(`playlist-cover-${activePlaylist.id}`, dataUrl);
        addToast('Playlist cover artwork updated.', 'success');
        setCoverArtTrigger(prev => prev + 1);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleResetCover = () => {
    if (!activePlaylist) return;
    localStorage.removeItem(`playlist-cover-${activePlaylist.id}`);
    addToast('Playlist cover art reset.', 'info');
    setCoverArtTrigger(prev => prev + 1);
  };

  const getPlaylistContextMenuItems = (): ContextMenuItem[] => {
    if (!playlistContextMenu) return [];
    const { playlist } = playlistContextMenu;

    return [
      ...editor.menu,
      {
        label: 'Play Playlist',
        icon: <Play className="w-3.5 h-3.5 fill-current" />,
        onClick: () => {
          if(activeProfile?.kind==='study'){
            const queue=effectiveCourse(playlist,mediaItems,activeProfile.id).filter(available);
            if(queue.length)playVideo(queue[0],queue,{mode:'resume',studyPlaylistId:playlist.id});
            return;
          }
          if (playlist.videos && playlist.videos.length > 0) {
            const list = [...playlist.videos].sort((a,b) => a.order - b.order).map(pv => mapDbVideoToMediaItem(pv.video));
            playVideo(list[0], list,{mode:'resume',studyPlaylistId:undefined});
          }
        }
      },
      {
        label: playlist.isPinned ? 'Unpin Playlist' : 'Pin Playlist',
        icon: <Pin className="w-3.5 h-3.5" />,
        onClick: () => togglePlaylistPin(playlist.id)
      },
      {
        label: playlist.isFavorite ? 'Remove from Favorites' : 'Add to Favorites',
        icon: <Heart className={`w-3.5 h-3.5 ${playlist.isFavorite ? 'fill-red-500 text-red-500' : ''}`} />,
        onClick: () => togglePlaylistFavorite(playlist.id)
      },
      {
        label: 'Duplicate Playlist',
        icon: <Copy className="w-3.5 h-3.5" />,
        onClick: () => duplicatePlaylist(playlist.id)
      },
      {
        label: 'Export Playlist',
        icon: <Download className="w-3.5 h-3.5" />,
        onClick: () => exportPlaylist(playlist.id)
      },
      {
        label: 'Import Playlist...',
        icon: <Upload className="w-3.5 h-3.5" />,
        onClick: handleImport
      },
      {
        label: 'Rename...',
        icon: <Edit2 className="w-3.5 h-3.5" />,
        onClick: () => {
          setRenameName(playlist.name);
          setRenameDesc(playlist.description || '');
          setShowRenameModal(playlist.id);
        }
      },
      {
        label: 'Delete Playlist',
        icon: <Trash2 className="w-3.5 h-3.5" />,
        onClick: () => {
          if (confirm(playlist.studySource ? "Delete this playlist? Your original videos, registered folder and learning progress will remain available." : `Are you sure you want to delete "${playlist.name}"?`)) {
            deletePlaylist(playlist.id);
            if (selectedPlaylistId === playlist.id) {
              setSelectedPlaylistId(null);
            }
          }
        }
      }
    ];
  };

  const handleRowPlay = (video: PlaylistVideoEntry, resume: boolean) => {
    const mapped = mapDbVideoToMediaItem(video);
    const mappedQueue = coursePlayback.map(mapDbVideoToMediaItem);
    if(isStudyProfile&&!available(mapped)){addToast('This lesson is unavailable.','warning');return}
    playVideo(mapped, mappedQueue, { mode: resume ? 'resume' : 'beginning',studyPlaylistId:studyQueueId });
  };

  const getVideoContextMenuItems = (): ContextMenuItem[] => {
    if (!videoContextMenu) return [];
    const { video } = videoContextMenu;
    const history = video.watchHistory;
    const isProgress = history && history.lastPosition > 5 && !history.completed;

    const items: ContextMenuItem[] = [];

    if (isProgress) {
      items.push({
        label: 'Resume Playback',
        icon: <Play className="w-3.5 h-3.5 fill-current animate-pulse text-red-500" />,
        onClick: () => handleRowPlay(video, true)
      });
      items.push({
        label: 'Play from Beginning',
        icon: <RotateCcw className="w-3.5 h-3.5" />,
        onClick: () => handleRowPlay(video, false)
      });
    } else {
      items.push({
        label: history?.completed ? 'Watch Again' : 'Play Video',
        icon: <Play className="w-3.5 h-3.5 fill-current" />,
        onClick: () => handleRowPlay(video, false)
      });
    }

    items.push(
      {
        label: 'Properties & Info',
        icon: <Info className="w-3.5 h-3.5 text-zinc-400" />,
        onClick: () => setInspectVideo(video)
      },
      ...(isStudyProfile?editor.rowMenu(video.id):[      {
        label: 'Pin Video to Top',
        icon: <Pin className="w-3.5 h-3.5 text-zinc-400" />,
        onClick: () => pinVideoToTop(video.id)
      },]),
      {
        label: 'Open File Location',
        icon: <Folder className="w-3.5 h-3.5 text-zinc-400" />,
        onClick: () => {
          if (window.api?.openFileLocation) {
            window.api.openFileLocation(video.filePath);
          }
        }
      },
      {
        label: 'Remove From Playlist',
        icon: <Trash2 className="w-3.5 h-3.5 text-red-500" />,
        onClick: () => removeVideoFromPlaylist(activePlaylist.id, video.id)
      }
    );

    return items;
  };

  const formatBytesFriendly = (bytes: number) => {
    if (!bytes || bytes <= 0) return '0 GB';
    const k = 1024;
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    if (i < 3) return `${(bytes / (k * k * k)).toFixed(1)} GB`;
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
  };

  const formatDurationFriendly = (seconds: number) => {
    if (seconds <= 0) return '0m';
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.round((seconds % 3600) / 60);
    if (hrs > 0) {
      return `${hrs}h ${mins}m`;
    }
    return `${mins}m`;
  };



  const formatPlaylistDate = (dateStr?: string) => {
    if (!dateStr) return 'Unknown';
    const d = new Date(dateStr);
    const today = new Date();
    if (d.toDateString() === today.toDateString()) {
      return `Today at ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
    }
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  return (
    <div className="flex-1 bg-app-bg flex overflow-hidden text-app-text font-sans relative">
      
      {/* Hidden file input for custom cover upload */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleCoverUpload}
        accept="image/*"
        className="hidden"
      />
      {/* FULL-WIDTH PLAYLIST WORKSPACE */}
      <main data-study-table={isStudyProfile && activePlaylist ? true : undefined} className="flex-grow flex flex-col bg-app-bg min-h-0 overflow-y-auto pb-28 select-none">
        {activePlaylist ? (
          <div className="flex-grow flex flex-col">
            
            {/* Header Hero Section */}
            <div className="p-8 pb-4 flex flex-col gap-6 shrink-0 relative bg-app-surface/30">
              
              <div className="flex flex-col sm:flex-row items-start gap-6">
                {/* Cover Collage art (Entertainment Profile Only) */}
                {!isStudyProfile && (
                  <div className="relative group/cover cursor-pointer shadow-lg rounded-2xl overflow-hidden shrink-0 border border-app-border" onClick={handleCoverUploadClick}>
                    <PlaylistCoverCollage videos={activePlaylist.videos || []} size="large" playlistId={activePlaylist.id} key={coverArtTrigger} playlistName={activePlaylist.name} />
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-black/65 backdrop-blur-sm text-[9px] font-black uppercase text-zinc-200 py-1.5 px-3 rounded-full border border-app-border flex items-center gap-1.5 opacity-0 group-hover/cover:opacity-100 transition-opacity">
                      <Edit2 className="w-3 h-3" />
                      <span>Edit Cover</span>
                    </div>
                    {localStorage.getItem(`playlist-cover-${activePlaylist.id}`) && (
                      <button
                        onClick={(e) => { e.stopPropagation(); handleResetCover(); }}
                        className="absolute top-2.5 right-2.5 bg-black/75 hover:bg-black text-[8px] font-bold text-zinc-400 hover:text-white px-2 py-0.5 rounded border border-app-border"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                )}

                {/* Playlist Overview metadata beside cover */}
                <div className="flex-1 min-w-0 flex flex-col justify-between space-y-3">
                  {/* Title & Badge */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full tracking-wider shrink-0 border ${
                        isStudyProfile
                          ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                          : 'bg-red-500/10 border-red-500/20 text-red-400'
                      }`}>
                        {isStudyProfile ? '📚 Course Playlist' : '🎬 Video Collection'}
                      </span>
                      <span className="text-[11px] font-bold text-app-text-muted flex items-center gap-1">
                        <Folder className="w-3 h-3 text-app-text-muted" />
                        Updated {formatPlaylistDate(activePlaylist.updatedAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <h1 className="text-2xl md:text-3xl font-black text-app-text font-outfit line-clamp-1 leading-tight tracking-tight">
                        {activePlaylist.name}
                      </h1>
                      <button 
                        onClick={() => {
                          setRenameName(activePlaylist.name);
                          setRenameDesc(activePlaylist.description || '');
                          setShowRenameModal(activePlaylist.id);
                        }}
                        className="text-app-text-muted hover:text-app-text p-1 shrink-0"
                        title="Rename Playlist"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="text-app-text-muted text-xs md:text-sm font-medium leading-relaxed line-clamp-2 max-w-3xl">
                      {activePlaylist.description || (isStudyProfile ? 'Offline structured learning course playlist.' : 'All-time collection of files.')}
                    </p>
                  </div>

                  {/* Metadata Pills Row (Next lesson, remaining time, lesson count, total duration) */}
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <span className="flex items-center gap-1.5 bg-zinc-900/80 border border-zinc-850 px-2.5 py-1 rounded-xl text-zinc-300">
                      <GraduationCap className="w-3.5 h-3.5 text-emerald-400" />
                      <strong className="text-white font-bold">{courseCount}</strong> {profileConfig.labels.itemUnit}
                    </span>

                    <span className="flex items-center gap-1.5 bg-zinc-900/80 border border-zinc-850 px-2.5 py-1 rounded-xl text-zinc-300">
                      <Clock className="w-3.5 h-3.5 text-amber-400" />
                      Total: <strong className="text-white font-bold">{formatDurationFriendly(playlistStats.totalDuration)}</strong>
                    </span>

                    {isStudyProfile && learningAnalytics.remainingDuration > 0 && (
                      <span className="flex items-center gap-1.5 bg-zinc-900/80 border border-zinc-850 px-2.5 py-1 rounded-xl text-zinc-300">
                        <Clock className="w-3.5 h-3.5 text-blue-400" />
                        Est. Remaining: <strong className="text-white font-bold">{formatDurationFriendly(learningAnalytics.remainingDuration)}</strong>
                      </span>
                    )}

                    {isStudyProfile && learningAnalytics.currentNextLesson && (
                      <span className="flex items-center gap-1.5 bg-emerald-950/40 border border-emerald-500/20 px-2.5 py-1 rounded-xl text-emerald-300">
                        <Play className="w-3 h-3 fill-emerald-400 text-emerald-400 shrink-0" />
                        <span>{learningAnalytics.currentNextLesson.status === 'In Progress' ? 'Current:' : 'Next:'}</span>
                        <strong className="text-white truncate max-w-[200px]">
                          {parseFileName(learningAnalytics.currentNextLesson.item.title || learningAnalytics.currentNextLesson.item.fileName).title}
                        </strong>
                      </span>
                    )}
                  </div>

                  {/* Horizontal row of 6 Statistics Cards + Overall Progress Bar */}
                  <div className="space-y-2.5 pt-1">
                    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
                      <MetricCard
                        title={profileConfig.labels.itemUnit}
                        value={courseCount}
                        icon={isStudyProfile ? GraduationCap : LayoutGrid}
                        variant={isStudyProfile ? 'emerald' : 'accent'}
                      />
                      <MetricCard
                        title={profileConfig.labels.statsTotalDuration}
                        value={formatDurationFriendly(playlistStats.totalDuration)}
                        icon={Clock}
                        variant="amber"
                      />
                      <MetricCard
                        title="Total Size"
                        value={formatBytesFriendly(playlistStats.totalSize)}
                        icon={HardDrive}
                        variant="blue"
                      />
                      <MetricCard
                        title={isStudyProfile ? "Completed" : "Watched"}
                        value={playlistStats.completed}
                        variant="emerald"
                      />
                      <MetricCard
                        title={isStudyProfile ? "In Progress" : "Partially Watched"}
                        value={playlistStats.inProgress}
                        variant="amber"
                      />
                      <MetricCard
                        title={isStudyProfile ? "Not Started" : "Unwatched"}
                        value={playlistStats.notStarted}
                        variant="zinc"
                      />
                    </div>

                    {/* Overall Course Completion Progress Bar (Study Profile Only) */}
                    {isStudyProfile && (
                      <div className="bg-app-card border border-app-card-border p-2.5 rounded-2xl space-y-1">
                        <div className="flex items-center justify-between text-xs font-extrabold">
                          <span className="text-app-text-muted uppercase text-[9px] tracking-widest">Overall Course Completion</span>
                          <span className="text-emerald-400">
                            {Math.round((playlistStats.completed / (courseCount || 1)) * 100)}% Completed
                          </span>
                        </div>
                        <div className="w-full bg-zinc-950 rounded-full h-2 overflow-hidden border border-zinc-850">
                          <div 
                            className="h-full rounded-full transition-all duration-500 bg-emerald-500"
                            style={{ width: `${Math.round((playlistStats.completed / (courseCount || 1)) * 100)}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Control triggers */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Primary Action Button: Resume or Start */}
                      <button
                        onClick={() => {
                          if (isStudyProfile && learningAnalytics.currentNextLesson?.item) {
                            const mapped = mapDbVideoToMediaItem(learningAnalytics.currentNextLesson.item);
                            const queue = coursePlayback.map(mapDbVideoToMediaItem).filter(available);
    if(!queue.length)return;
                            playVideo(mapped, queue, { mode: 'resume',studyPlaylistId:studyQueueId });
                          } else {
                            handlePlaylistPlayAll();
                          }
                        }}
                        disabled={playlistVideos.length === 0}
                        className={`${profileConfig.branding.primaryBtnClass} px-5 py-2 rounded-xl font-bold text-xs flex items-center gap-2 transition-all active:scale-95 shadow-md disabled:opacity-40`}
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>
                          {isStudyProfile && learningAnalytics.currentNextLesson?.status === 'In Progress'
                            ? 'Resume Lesson'
                            : isStudyProfile && learningAnalytics.lastStudied
                            ? 'Continue Course'
                            : profileConfig.labels.startLearning}
                        </span>
                      </button>

                      {/* Random / Shuffle Button */}
                      <button
                        onClick={handlePlaylistShuffle}
                        disabled={playlistVideos.length === 0}
                        className="bg-zinc-900 hover:bg-zinc-850 text-zinc-300 hover:text-white px-4 py-2 border border-zinc-800 rounded-xl font-bold text-xs flex items-center gap-2 transition-all active:scale-95 disabled:opacity-40"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        {profileConfig.labels.randomLesson}
                      </button>

                      {/* Add Media Button */}
                      {!activePlaylist.description?.startsWith('[Smart:') && (
                        <button
                          onClick={() => setShowMoviePicker(true)}
                          className="bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 text-zinc-300 hover:text-white px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-2 transition-all active:scale-95 shadow-md"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          {profileConfig.labels.addPlaylistMediaBtn}
                        </button>
                      )}

                      {/* Export Playlist */}
                      <button
                        onClick={() => exportPlaylist(activePlaylist.id)}
                        className="bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 text-zinc-300 hover:text-white px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-2 transition-all"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Export Playlist
                      </button>

                      {/* Edit Playlist */}
                      <button
                        onClick={() => {
                          setRenameName(activePlaylist.name);
                          setRenameDesc(activePlaylist.description || '');
                          setShowRenameModal(activePlaylist.id);
                        }}
                        className="bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 text-zinc-300 hover:text-white px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-2 transition-all"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        Edit Playlist
                      </button>

                      {/* More Options Dropdown */}
                      <button
                        onClick={(e) => handlePlaylistContextMenu(e, activePlaylist)}
                        className="bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 text-zinc-300 hover:text-white px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all"
                      >
                        <span>More</span>
                        <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Filter chips / search row */}
            <div data-course-filters className="px-8 py-4 border-t border-b border-zinc-900/60 bg-[#0B0B0B] flex flex-col md:flex-row items-center gap-4 shrink-0 justify-between">
              {/* Filter chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'in_progress', 'completed', 'favorites', 'not_started', 'recent'] as FilterStatus[]).map((statusKey) => {
                  const active = activeFilter === statusKey;
                  
                  let labelText = '';
                  let countVal = null;
                  
                  if (statusKey === 'all') {
                    labelText = 'All';
                    countVal = courseCount;
                  } else if (statusKey === 'in_progress') {
                    labelText = isStudyProfile ? 'Continue Learning' : 'Resume';
                    countVal = playlistStats.inProgress;
                  } else if (statusKey === 'completed') {
                    labelText = isStudyProfile ? 'Completed' : 'Watched';
                    countVal = playlistStats.completed;
                  } else if (statusKey === 'favorites') {
                    labelText = 'Favorites';
                    const favCount = (activePlaylist.videos || []).filter(v => v.video?.favorites).length;
                    countVal = favCount;
                  } else if (statusKey === 'not_started') {
                    labelText = isStudyProfile ? 'Not Started' : 'Unwatched';
                    countVal = playlistStats.notStarted;
                  } else if (statusKey === 'recent') {
                    labelText = isStudyProfile ? 'Recently Added' : 'Recently Played';
                  }

                  let variantVal: 'emerald' | 'amber' | 'blue' | 'purple' | 'rose' | 'zinc' = 'emerald';
                  if (statusKey === 'in_progress') variantVal = 'amber';
                  else if (statusKey === 'completed') variantVal = 'emerald';
                  else if (statusKey === 'favorites') variantVal = 'rose';
                  else if (statusKey === 'not_started') variantVal = 'zinc';
                  else if (statusKey === 'recent') variantVal = 'purple';

                  return (
                    <FilterChip
                      key={statusKey}
                      label={labelText}
                      count={countVal}
                      active={active}
                      variant={variantVal}
                      onClick={() => setActiveFilter(statusKey)}
                    />
                  );
                })}
              </div>

              {/* Search & Sort inputs */}
              <div className="flex items-center gap-3 w-full md:w-auto">
                <SearchBar
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder={profileConfig.labels.playlistSearchPlaceholder}
                  className="w-full md:w-64"
                />

                <CustomSelect<SortOption>
                  options={sortSelectOptions}
                  value={sortOption}
                  disabled={!!editor.draft}
                  onChange={(val) => setSortOption(val)}
                  align="right"
                  ariaLabel="Sort playlist items"
                />

                <button
                  disabled={scoped}
                  onClick={() => setSortAsc(prev => !prev)}
                  className="p-2 bg-[#121212] hover:bg-zinc-800 border border-zinc-850 text-zinc-400 hover:text-white rounded-xl transition-all"
                  title={scoped?'Course sequences keep their saved direction':'Toggle Sort Direction'}
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                </button>
              </div>

            </div>

            {editor.draft&&<div className="sticky top-0 z-30 px-8 bg-zinc-950">{editor.controls}</div>}
            {/* Media Table Headers */}
            <div data-course-heading className="grid grid-cols-[70px_1fr_260px_100px_120px_150px] gap-4 px-6 py-2.5 border-b border-zinc-900/60 text-[10px] font-black uppercase text-zinc-550 tracking-widest bg-[#0C0C0C]/40 shrink-0">
              <div className="flex items-center gap-2">
                <span>#</span>
              </div>
              <span>Title</span>
              <span>{isStudyProfile ? 'Course Progress' : 'Watch Status'}</span>
              <span>{isStudyProfile ? 'Duration' : 'Runtime'}</span>
              <span>Added On</span>
              <span className="text-right pr-2">Actions</span>
            </div>

            {/* Video rows list queue */}
            <div className="flex-1 divide-y divide-zinc-900/40">
              {playlistVideos.length === 0 ? (
                <EmptyState
                  type="playlists"
                  title={isStudyProfile ? profileConfig.labels.emptyCoursesTitle : "Playlist match is empty"}
                  description={isStudyProfile ? profileConfig.labels.emptyCoursesSubtitle : "No items match the search query or active filter settings."}
                  actionText={profileConfig.labels.addPlaylistMediaBtn}
                  onAction={() => setShowMoviePicker(true)}
                />
              ) : (
                playlistVideos.map((video, idx) => (
                  <PlaylistVideoRow
                    key={video.id}
                    video={video}
                    idx={idx}
                    draggedIndex={draggedIndex}
                    sortOption={isStudyProfile&&sortOption==='custom'&&!editor.canDrag?'order':sortOption}
                    isStudyProfile={isStudyProfile}
                    handleDragStart={handleDragStart}
                    handleDragOver={handleDragOver}
                    handleDrop={handleDrop}
                    toggleFavorite={toggleFavorite}
                    fetchPlaylists={fetchPlaylists}
                    isSelected={selectedRowId === video.id}
                    onClick={() => setSelectedRowId(video.id)}
                    onDoubleClick={() => handleRowPlay(video, true)}
                    onContextMenu={(e) => handleVideoContextMenu(e, video)}
                    onWatchAgain={() => handleRowPlay(video, false)}
                  />
                ))
              )}
            </div>

          </div>
        ) : (
          <div className="flex-grow flex flex-col items-center justify-center text-zinc-600 text-center p-8">
            {!isStudyProfile && <Folder className="w-16 h-16 stroke-1 mb-4 text-zinc-800" />}
            <h3 className="text-lg font-bold">{isStudyProfile ? 'Select a Course' : 'Select a Playlist'}</h3>
            <p className="text-xs max-w-sm mt-1 leading-relaxed">
              {isStudyProfile 
                ? 'Choose a course playlist from the sidebar to view lesson details, duration, and progress.' 
                : 'Choose a playlist from the left navigation sidebar or click the plus icon to create a new collection.'}
            </p>
          </div>
        )}
      </main>

      {/* BOTTOM PLAYBACK CONTROLS MINI-PLAYER DOCK (Spotify-like glassmorphism) */}
      {currentVideo && (
        <div className="fixed bottom-6 left-[270px] right-6 bg-zinc-950/90 backdrop-blur-xl border border-zinc-800/80 px-6 py-3.5 rounded-2xl shadow-2xl flex items-center justify-between gap-6 z-40 animate-slide-up shadow-red-950/10">
          
          {/* Mini cover thumbnail & title */}
          <div className="flex items-center gap-3 w-64 shrink-0">
            <div className="w-9 h-13 rounded-lg bg-zinc-950 border border-zinc-800 overflow-hidden flex-shrink-0 flex items-center justify-center relative">
              <MediaArtwork
                src={currentVideo.posterPath}
                title={currentVideo.title}
                fileName={currentVideo.fileName}
                type={currentVideo.type}
                className="w-full h-full"
                aspectRatio="fill"
                showBadges={false}
              />
            </div>
             <div className="min-w-0 flex flex-col justify-center">
              {(() => {
                const parsedCurrent = parseFileName(currentVideo.title || currentVideo.fileName);
                return (
                  <>
                    <span className="text-xs font-black text-white truncate leading-snug tracking-tight">{parsedCurrent.title}</span>
                    <span className="text-[9px] text-zinc-550 font-bold uppercase tracking-wider mt-0.5 truncate">
                      {parsedCurrent.year || 'Unknown Year'} • {parsedCurrent.language ? parsedCurrent.language.toUpperCase() : 'HINDI'}
                    </span>
                  </>
                );
              })()}
            </div>
          </div>

          {/* Timeline progress sliders & control keys */}
          <div className="flex-grow max-w-2xl flex flex-col items-center gap-2">
            <div className="flex items-center gap-6">
              <button className="text-zinc-500 hover:text-white transition-colors">
                <Shuffle className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => playPrevious()} className="text-zinc-400 hover:text-white transition-colors active:scale-90" title="Previous Video">
                <SkipBack className="w-4 h-4 fill-current" />
              </button>
              
              <button 
                onClick={() => setIsPlaying(!isPlaying)} 
                className="w-9 h-9 rounded-full bg-white hover:bg-zinc-200 text-black flex items-center justify-center active:scale-90 transition-all shadow"
                title={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause className="w-4.5 h-4.5 fill-black text-black" /> : <Play className="w-4.5 h-4.5 fill-black text-black translate-x-0.5" />}
              </button>

              <button onClick={() => playNext()} className="text-zinc-400 hover:text-white transition-colors active:scale-90" title="Next Video">
                <SkipForward className="w-4 h-4 fill-current" />
              </button>
              
              <button className="text-zinc-500 hover:text-white transition-colors">
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <PlaylistClock />
          </div>

          {/* Volume slider & layout controllers */}
          <div className="flex items-center gap-4.5 w-56 shrink-0 justify-end">
            <button onClick={() => setMuted(!muted)} className="text-zinc-400 hover:text-white transition-colors shrink-0">
              {muted ? <VolumeX className="w-4 h-4 text-red-500" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.1}
              value={muted ? 0 : volume}
              onChange={(e) => {
                setVolume(parseFloat(e.target.value));
                setMuted(false);
              }}
              className="w-16 accent-red-655 bg-zinc-800 h-1 rounded-lg cursor-pointer shrink-0"
            />
            <button className="text-zinc-500 hover:text-white transition-colors shrink-0" title="Playlist Queue">
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button className="text-zinc-500 hover:text-white transition-colors shrink-0" title="Player Settings">
              <Info className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                const playerEl = document.querySelector('[data-tour="player-overlay"]');
                if (playerEl) {
                  playerEl.requestFullscreen().catch(() => {});
                }
              }}
              className="text-zinc-450 hover:text-white transition-colors shrink-0"
              title="Fullscreen"
            >
              <Maximize className="w-4 h-4" />
            </button>
          </div>

        </div>
      )}

      {/* CREATE Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white font-outfit">Create New Playlist</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-zinc-555 block mb-1 font-bold uppercase tracking-wider text-[9px]">Playlist Name</label>
                <input
                  type="text"
                  placeholder="e.g. Bollywood Favorites"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-2.5 text-white placeholder-zinc-650 focus:outline-none focus:border-red-600 font-semibold"
                />
              </div>
              <div>
                <label className="text-zinc-555 block mb-1 font-bold uppercase tracking-wider text-[9px]">Description (Optional)</label>
                <textarea
                  placeholder="e.g. My favorite sci-fi series files"
                  value={newPlaylistDesc}
                  onChange={(e) => setNewPlaylistDesc(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-2.5 text-white placeholder-zinc-650 focus:outline-none focus:border-red-600 resize-none h-20 font-semibold"
                />
              </div>
            </div>
            <div className="flex gap-2 justify-end text-xs font-bold pt-2">
              <button 
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 bg-zinc-950 border border-zinc-850 hover:bg-zinc-900 text-zinc-400 hover:text-white rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button 
                onClick={handleCreate}
                className="px-4 py-2 bg-red-655 hover:bg-red-600 text-white rounded-xl transition-colors"
              >
                Create Playlist
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RENAME Modal */}
      {showRenameModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-805 rounded-2xl overflow-hidden p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white font-outfit">Edit Playlist Details</h3>
            {isStudyProfile&&<button type="button" className="text-xs text-emerald-400" onClick={()=>{if(editor.start())setShowRenameModal(null)}}>Edit Custom Order</button>}
            <StudyPlaylistControls id={showRenameModal} onReset={()=>{setSortOption('order');setSortAsc(true)}}/>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-zinc-555 block mb-1 font-bold uppercase tracking-wider text-[9px]">Playlist Name</label>
                <input
                  type="text"
                  value={renameName}
                  onChange={(e) => setRenameName(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-red-600 font-semibold"
                />
              </div>
              <div>
                <label className="text-zinc-555 block mb-1 font-bold uppercase tracking-wider text-[9px]">Description (Optional)</label>
                <textarea
                  value={renameDesc}
                  onChange={(e) => setRenameDesc(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-red-600 resize-none h-20 font-semibold"
                />
              </div>
            </div>
            <div className="flex gap-2 justify-end text-xs font-bold pt-2">
              <button 
                onClick={() => setShowRenameModal(null)}
                className="px-4 py-2 bg-zinc-950 border border-zinc-850 text-zinc-400 hover:text-white rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button 
                onClick={handleRenameSubmit}
                className="px-4 py-2 bg-red-655 hover:bg-red-600 text-white rounded-xl transition-colors"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {editor.dialog(fullPlaylist)}
      {/* Detail Inspector Modal */}
      {inspectVideo && (
        <DetailModal
          item={mapDbVideoToMediaItem(inspectVideo)}
          onClose={() => setInspectVideo(null)}
        />
      )}

      {/* Right Click Context Menu */}
      {playlistContextMenu && (
        <ContextMenu
          x={playlistContextMenu.x}
          y={playlistContextMenu.y}
          items={getPlaylistContextMenuItems()}
          onClose={() => setPlaylistContextMenu(null)}
        />
      )}

      {videoContextMenu && (
        <ContextMenu
          x={videoContextMenu.x}
          y={videoContextMenu.y}
          items={getVideoContextMenuItems()}
          onClose={() => setVideoContextMenu(null)}
        />
      )}

      {showMoviePicker && (
        <MoviePickerModal
          onClose={() => setShowMoviePicker(false)}
          activePlaylist={activePlaylist}
        />
      )}
    </div>
  );
}

// Sub-component for Media detail modal
function DetailModal({ item, onClose }: { item: MediaItem; onClose: () => void }) {
  const playVideo = usePlayerStore((state) => state.playVideo);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in text-white font-sans">
      <div className="relative w-full max-w-4xl bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl">
        
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 bg-black/60 border border-zinc-800 text-zinc-400 hover:text-white p-2 rounded-full backdrop-blur-sm transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="relative h-64 md:h-96 bg-zinc-950">
          <MediaArtwork
            src={item.posterPath}
            title={item.title}
            fileName={item.fileName}
            type={item.type}
            year={item.year}
            resolution={item.resolution}
            className="w-full h-full"
            aspectRatio="fill"
            showBadges={false}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-transparent to-transparent" />
          <div className="absolute bottom-6 left-6 md:left-8 flex flex-col items-start">
            <h2 className="text-3xl md:text-4xl font-black font-outfit text-white tracking-tight mb-4 drop-shadow">
              {item.title}
            </h2>
            <button
              onClick={() => {
                playVideo(item);
                onClose();
              }}
              className="bg-white hover:bg-zinc-200 text-black px-6 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all transform hover:scale-105"
            >
              <Play className="w-3.5 h-3.5 fill-black text-black" />
              Resume/Play Now
            </button>
          </div>
        </div>

        <div className="p-6 md:p-8 grid md:grid-cols-3 gap-6 bg-zinc-900">
          <div className="md:col-span-2 space-y-4">
            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-zinc-400">
              {item.createdAt && (
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {new Date(item.createdAt).getFullYear()}
                </span>
              )}
              {item.duration && (
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {Math.round(item.duration / 60)}m
                </span>
              )}
              <span className="bg-red-600/10 text-red-500 px-2 py-0.5 rounded border border-red-500/20">
                {item.type}
              </span>
              {item.resolution && (
                <span className="bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded">
                  {item.resolution}
                </span>
              )}
            </div>

            <p className="text-sm md:text-base text-zinc-350 leading-relaxed">
              {item.description || 'No description available for this local file.'}
            </p>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <span className="text-zinc-550 block mb-1">Genres</span>
              <span className="text-zinc-350 font-medium">{item.genre || 'Unknown'}</span>
            </div>
            <div>
              <span className="text-zinc-550 block mb-1">File Info</span>
              <span className="text-zinc-350 block font-mono font-medium truncate" title={item.filePath}>
                {item.fileName}
              </span>
              <span className="text-zinc-400 font-mono text-[10px]">
                Size: {formatByteSize(item.fileSize)}
              </span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}

interface MoviePickerModalProps {
  onClose: () => void;
  activePlaylist: Playlist;
}

function MoviePickerModal({ onClose, activePlaylist }: MoviePickerModalProps) {
  const {
    mediaItems,
    fetchLibrary,
    addFolder,
    triggerScan,
    addVideosToPlaylist
  } = useMediaStore();
  
  const addToast = useToastStore((state) => state.addToast);
  const activeProfile = useProfileStore((state) => state.activeProfile);
  const profileConfig = useProfileConfig(activeProfile);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('All');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importStatus, setImportStatus] = useState('');

  // Fetch library on mount to ensure database records are fresh
  useEffect(() => {
    fetchLibrary();
  }, [fetchLibrary]);

  // Filter out movies already in the playlist
  const existingVideoIds = useMemo(() => {
    return new Set((activePlaylist.videos || []).map(v => v.video?.id).filter(Boolean));
  }, [activePlaylist]);

  const addableMovies = useMemo(() => {
    return mediaItems.filter((item) => !existingVideoIds.has(item.id));
  }, [mediaItems, existingVideoIds]);

  // Compute unique genres dynamically
  const uniqueGenres = useMemo(() => {
    const genres = new Set<string>();
    addableMovies.forEach((m) => {
      if (m.genre) {
        m.genre.split(',').forEach((g: string) => {
          const trimmed = g.trim();
          if (trimmed) genres.add(trimmed);
        });
      }
    });
    return ['All', ...Array.from(genres)];
  }, [addableMovies]);

  // Apply search & genre filters
  const filteredMovies = useMemo(() => {
    let result = [...addableMovies];
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter((m) => 
        m.title.toLowerCase().includes(q) ||
        (m.fileName && m.fileName.toLowerCase().includes(q))
      );
    }
    if (selectedGenre !== 'All') {
      result = result.filter((m) => 
        m.genre && m.genre.toLowerCase().includes(selectedGenre.toLowerCase())
      );
    }
    return result;
  }, [addableMovies, searchQuery, selectedGenre]);

  // Handle multi-select toggle
  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
  };

  const selectAll = () => {
    if (selectedIds.size === filteredMovies.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredMovies.map((m) => m.id)));
    }
  };

  // Bulk add selection
  const handleAddSelected = async () => {
    if (selectedIds.size === 0) return;
    setIsLoading(true);
    try {
      await addVideosToPlaylist(activePlaylist.id, Array.from(selectedIds));
      addToast(`Successfully added ${selectedIds.size} movie(s) to playlist.`, 'success');
      onClose();
    } catch (err) {
      console.error(err);
      addToast('Failed to add selected movies to playlist.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Scan Library flow
  const handleScanLibrary = async () => {
    if (!window.api?.selectFolder) {
      addToast('Folder selection is not supported in this environment.', 'error');
      return;
    }
    setIsImporting(true);
    setImportStatus('Opening folder picker...');
    try {
      const folderPath = await window.api.selectFolder();
      if (!folderPath) {
        setIsImporting(false);
        return;
      }
      
      setImportStatus(`Validating folder: ${folderPath}`);
      const val = await window.api.validateFolder(folderPath);
      if (!val.valid) {
        addToast(val.error || 'Selected directory is invalid.', 'error');
        setIsImporting(false);
        return;
      }

      setImportStatus(`Registering folder in database...`);
      await addFolder(folderPath);

      setImportStatus(`Scanning and indexing media files...`);
      const scanRes = await triggerScan(folderPath);
      
      if (scanRes && scanRes.success) {
        addToast(`Scan complete. Found ${scanRes.count} media items.`, 'success');
        await fetchLibrary();
      } else {
        addToast(scanRes?.error || 'Scanning folder encountered an issue.', 'warning');
      }
    } catch (err) {
      console.error(err);
      addToast('Library scan failed.', 'error');
    } finally {
      setIsImporting(false);
    }
  };

  // Import Files directly
  const handleImportFiles = async () => {
    if (!window.api?.selectFiles || !window.api?.importFileRecords) {
      addToast('File selection is not supported in this environment.', 'error');
      return;
    }
    setIsImporting(true);
    setImportStatus('Opening file dialog...');
    try {
      const filePaths = await window.api.selectFiles();
      if (!filePaths || filePaths.length === 0) {
        setIsImporting(false);
        return;
      }

      setImportStatus(`Importing ${filePaths.length} file(s) and extracting metadata...`);
      const imported = await window.api.importFileRecords(filePaths);
      
      if (imported && imported.length > 0) {
        const newIds = imported.map((v) => v.id);
        setImportStatus(`Adding imported items to playlist...`);
        await addVideosToPlaylist(activePlaylist.id, newIds);
        addToast(`Successfully imported and added ${imported.length} movie(s).`, 'success');
        onClose();
      } else {
        addToast('No valid video files were imported.', 'warning');
      }
    } catch (err) {
      console.error(err);
      addToast('Importing files failed.', 'error');
    } finally {
      setIsImporting(false);
    }
  };

  // Import Folder directly
  const handleImportFolder = async () => {
    if (!window.api?.selectFolder) {
      addToast('Folder selection is not supported in this environment.', 'error');
      return;
    }
    setIsImporting(true);
    setImportStatus('Opening folder picker...');
    try {
      const folderPath = await window.api.selectFolder();
      if (!folderPath) {
        setIsImporting(false);
        return;
      }
      
      setImportStatus(`Validating folder: ${folderPath}`);
      const val = await window.api.validateFolder(folderPath);
      if (!val.valid) {
        addToast(val.error || 'Selected directory is invalid.', 'error');
        setIsImporting(false);
        return;
      }

      setImportStatus(`Registering folder in database...`);
      await addFolder(folderPath);

      setImportStatus(`Scanning media items in: ${folderPath}`);
      const scanRes = await triggerScan(folderPath);
      
      if (scanRes && scanRes.success) {
        setImportStatus('Adding newly scanned items to playlist...');
        const updatedItems = await window.api.getLibrary();
        const folderNormalized = folderPath.replace(/\\/g, '/');
        const folderVideos = updatedItems.filter((item) => {
          const itemNormalized = item.filePath.replace(/\\/g, '/');
          return itemNormalized.startsWith(folderNormalized);
        });
        
        if (folderVideos.length > 0) {
          const newIds = folderVideos.map((v) => v.id);
          await addVideosToPlaylist(activePlaylist.id, newIds);
          addToast(`Scanned and added ${folderVideos.length} movie(s) from folder.`, 'success');
          onClose();
        } else {
          addToast('No video files found in the folder.', 'info');
        }
      } else {
        addToast(scanRes?.error || 'Scanning folder encountered an issue.', 'warning');
      }
    } catch (err) {
      console.error(err);
      addToast('Folder import failed.', 'error');
    } finally {
      setIsImporting(false);
    }
  };

  const formatDuration = (seconds?: number) => {
    if (!seconds || seconds <= 0) return '0m';
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.round((seconds % 3600) / 60);
    if (hrs > 0) return `${hrs}h ${mins}m`;
    return `${mins}m`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 select-none animate-fade-in text-white font-sans">
      <div className="w-full max-w-3xl bg-[#111112] border border-zinc-800/80 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh] relative">
        
        {/* Loader Overlays */}
        {(isLoading || isImporting) && (
          <div className="absolute inset-0 bg-black/85 backdrop-blur-sm z-30 flex flex-col items-center justify-center space-y-4">
            <RefreshCw className="w-10 h-10 text-red-600 animate-spin" />
            <p className="text-zinc-200 font-bold text-sm tracking-wide">
              {isLoading ? 'Adding selected items to playlist...' : importStatus}
            </p>
          </div>
        )}

        {/* Modal Header */}
        <div className="p-6 pb-4 border-b border-zinc-900 flex items-start justify-between">
          <div className="space-y-1.5 pr-8">
            <h3 className="text-lg font-black text-white font-outfit tracking-tight flex items-center gap-2">
              <span>{profileConfig.labels.addPlaylistMediaBtn} to Playlist</span>
              <span className="text-red-500 text-xs font-bold bg-red-500/10 px-2 py-0.5 rounded border border-red-500/20 max-w-[200px] truncate">
                {activePlaylist.name}
              </span>
            </h3>
            <p className="text-xs text-zinc-500 font-medium">
              Select movies from your local library database, or click the import actions to scan new media files.
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-zinc-500 hover:text-white p-1.5 hover:bg-zinc-900 rounded-full transition-all"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Filters and Import actions row */}
        <div className="px-6 py-3.5 bg-[#0B0B0C] border-b border-zinc-900 flex flex-col md:flex-row gap-4 items-center justify-between">
          <div className="flex items-center gap-3 w-full md:w-auto flex-1">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-650" />
              <input
                type="text"
                placeholder="Search movies..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#161617] border border-zinc-800 rounded-xl py-1.8 pl-9 pr-6 text-xs text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-750 transition-colors"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-white">
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {uniqueGenres.length > 1 && (
              <div className="bg-[#161617] border border-zinc-805 rounded-xl px-2 h-8 flex items-center">
                <select
                  value={selectedGenre}
                  onChange={(e) => setSelectedGenre(e.target.value)}
                  className="bg-transparent text-xs text-zinc-350 pr-6 focus:outline-none cursor-pointer font-bold outline-none border-none"
                >
                  {uniqueGenres.map((genre) => (
                    <option key={genre} value={genre} className="bg-zinc-950 text-white">
                      {genre}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto shrink-0 justify-end">
            <button
              onClick={handleImportFiles}
              className="bg-[#161617] hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white px-3.5 py-1.8 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all"
              title="Import local media files into this library and playlist"
            >
              <Upload className="w-3.5 h-3.5" />
              Import Files
            </button>
            <button
              onClick={handleImportFolder}
              className="bg-[#161617] hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white px-3.5 py-1.8 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all"
              title="Import folder contents into this library and playlist"
            >
              <Folder className="w-3.5 h-3.5" />
              Import Folder
            </button>
          </div>
        </div>

        {/* Modal List Area */}
        <div className="flex-1 overflow-y-auto p-6 min-h-0 bg-[#0E0E0F]/45">
          {mediaItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center space-y-4">
              {profileConfig.branding.type === 'education' ? (
                <GraduationCap className="w-14 h-14 stroke-1 text-emerald-500/40 mb-1" />
              ) : (
                <Film className="w-14 h-14 stroke-1 text-zinc-700 mb-1" />
              )}
              <div className="space-y-1">
                <p className="text-sm font-black text-zinc-300 font-outfit">No items found</p>
                <p className="text-xs text-zinc-550 max-w-sm leading-relaxed font-semibold">
                  Scan a folder or import media first.
                </p>
              </div>
              <button
                onClick={handleScanLibrary}
                className="bg-red-655 hover:bg-red-600 text-white font-bold text-xs px-5 py-2.5 rounded-xl transition-all shadow shadow-red-950/20 active:scale-95 flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Scan Library
              </button>
            </div>
          ) : addableMovies.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center space-y-2">
              {profileConfig.branding.type === 'education' ? (
                <GraduationCap className="w-14 h-14 stroke-1 text-emerald-500/40 mb-1" />
              ) : (
                <Film className="w-14 h-14 stroke-1 text-zinc-850 mb-1" />
              )}
              <p className="text-sm font-black text-zinc-300 font-outfit">Playlist is fully populated</p>
              <p className="text-xs text-zinc-550 max-w-xs leading-relaxed font-semibold">
                All media items in your database are already in this playlist.
              </p>
            </div>
          ) : filteredMovies.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center space-y-1">
              <Search className="w-12 h-12 stroke-1 text-zinc-800 mb-2" />
              <p className="text-xs font-bold text-zinc-400">No matching movies found</p>
              <p className="text-[11px] text-zinc-600">Try adjusting your filters or search terms.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-3 py-1 border-b border-zinc-900/60 pb-2 text-[10px] uppercase font-black text-zinc-550 tracking-wider">
                <span>Indexed Library Movies ({filteredMovies.length})</span>
                <button
                  onClick={selectAll}
                  className="hover:text-white transition-colors"
                >
                  {selectedIds.size === filteredMovies.length ? 'Deselect All' : 'Select All'}
                </button>
              </div>

              {filteredMovies.map((movie) => {
                const isSelected = selectedIds.has(movie.id);
                let resumeText = '';
                let progressPercent = 0;
                if (movie.watchHistory) {
                  const lastPos = movie.watchHistory.lastPosition || 0;
                  const dur = movie.watchHistory.duration || movie.duration || 0;
                  if (dur > 0 && lastPos > 0 && !movie.watchHistory.completed) {
                    progressPercent = Math.round((lastPos / dur) * 100);
                    if (!movie.watchHistory.completed) {
                      resumeText = `Resume progress: ${progressPercent}%`;
                    }
                  }
                }

                return (
                  <div
                    key={movie.id}
                    onClick={() => toggleSelect(movie.id)}
                    className={`flex items-center gap-4 p-3 rounded-2xl border cursor-pointer select-none transition-all ${
                      isSelected
                        ? 'bg-red-500/5 border-red-655/40'
                        : 'bg-[#131314]/50 border-zinc-850 hover:bg-[#131314]/85 hover:border-zinc-750'
                    }`}
                  >
                    <div className="shrink-0 flex items-center justify-center pl-1.5">
                      <div
                        className={`w-4.5 h-4.5 rounded-full border flex items-center justify-center transition-all ${
                          isSelected
                            ? 'bg-red-655 border-transparent text-white'
                            : 'border-zinc-700 hover:border-zinc-500'
                        }`}
                      >
                        {isSelected && (
                          <svg
                            className="w-3 h-3 stroke-[3]"
                            fill="none; outline: none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </div>
                    </div>

                    <div className="flex-1 min-w-0 flex items-center gap-3">
                      <div className="w-7 h-10 rounded-md bg-zinc-950 border border-zinc-800 overflow-hidden flex-shrink-0 flex items-center justify-center relative">
                        <MediaArtwork
                          src={movie.posterPath}
                          title={movie.title}
                          fileName={movie.fileName}
                          type={movie.type}
                          className="w-full h-full"
                          aspectRatio="fill"
                          showBadges={false}
                        />
                      </div>
                      
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-white font-outfit truncate">{movie.title}</span>
                          {movie.resolution && (
                            <span className="bg-zinc-850 text-zinc-400 text-[8px] font-bold px-1 py-0.2 rounded shrink-0">
                              {movie.resolution}
                            </span>
                          )}
                          {movie.favorites && (
                            <Heart className="w-3 h-3 text-red-500 fill-red-500 shrink-0" />
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-[10px] text-zinc-500 font-semibold truncate">
                          <span className="truncate">{movie.genre || 'No Genre'}</span>
                          <span>•</span>
                          <span>{formatDuration(movie.duration)}</span>
                          {resumeText && (
                            <>
                              <span>•</span>
                              <span className="text-amber-500 font-bold">{resumeText}</span>
                            </>
                          )}
                        </div>

                        {progressPercent > 0 && !movie.watchHistory?.completed && (
                          <div className="w-24 bg-zinc-800 rounded-full h-0.8 mt-1 overflow-hidden">
                            <div className="h-full bg-amber-500" style={{ width: `${progressPercent}%` }} />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-5 border-t border-zinc-900 bg-[#0B0B0C] flex items-center justify-between text-xs font-bold">
          <div className="text-zinc-500 font-medium">
            {selectedIds.size > 0 && (
              <span className="text-zinc-300">
                {selectedIds.size} movie{selectedIds.size > 1 ? 's' : ''} selected
              </span>
            )}
          </div>
          
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-zinc-900 border border-zinc-800 hover:bg-zinc-850 text-zinc-400 hover:text-white rounded-xl transition-all"
            >
              Cancel
            </button>
            <button
              onClick={handleAddSelected}
              disabled={selectedIds.size === 0 || isLoading}
              className="px-5 py-2 bg-red-655 hover:bg-red-600 text-white rounded-xl transition-all shadow shadow-red-950/20 disabled:opacity-40"
            >
              Add Selected
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}

