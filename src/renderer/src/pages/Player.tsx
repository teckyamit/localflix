import { useAvailability } from '../hooks/useAvailability';
import { useEffect, useRef, useState, useMemo } from 'react';
import { 
  ArrowLeft, Play, Pause, RotateCcw, RotateCw, Volume2, 
  VolumeX, Maximize, FastForward, Languages, Square, Tv,
  Shuffle, Repeat, Camera, Minimize2, SkipBack, SkipForward,
  List, X, Check, Bookmark, FileText, Sliders, Sparkles, Clock,
  Plus, Trash2, Headphones, Pin
} from 'lucide-react';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useMediaStore } from '../stores/useMediaStore';
import { useProfileStore } from '../stores/useProfileStore';
import { parseFileName } from '../utils/mediaUtils';
import { formatDisplayTitle } from '../../../shared/displayTitle';
import { decidePlaybackPlan, type MediaStreamProbe } from '../../../shared/media-compatibility';
import {
  calculateResumePercentage,
  formatEpisodeDisplayTitle,
  formatQueueItemSubtitle,
  getNextPlayableItem,
  getPreviousPlayableItem,
  getRecommendationSectionTitle,
  getUpcomingEpisodes,
  getUpNextRecommendations,
  parseTVShowEpisode,
  resolveSeriesQueue,
  type TVShowEpisodeInfo,
} from '../utils/upNextResolver';
import { useLazyArtwork, type ArtPriority } from '../utils/artworkCache';
import type { MediaItem } from '../stores/useMediaStore';
import { studySessionEngine } from '../services/studySessionEngine';
import { getProfileConfig } from '../config/profileConfig';
import MediaArtwork from '../components/common/MediaArtwork';
import PlayerAudioView from '../components/player/PlayerAudioView';

function QueueRowArtwork({
  item,
  title,
  priority = 'high',
}: {
  item: MediaItem;
  title: string;
  priority?: ArtPriority;
}) {
  const { ref, state, handleError } = useLazyArtwork<HTMLDivElement>({
    profileId: item.profileId,
    id: item.id,
    filePath: item.filePath,
    role: 'episode',
    priority,
    rootMargin: '96px',
  });
  return (
    <div ref={ref} className="w-full h-full">
      <MediaArtwork
        src={state.src}
        title={title}
        fileName={item.fileName}
        mediaType={item.mediaType}
        type={item.type || item.mediaType}
        className="w-full h-full object-cover"
        aspectRatio="fill"
        compact
        showBadges={false}
        onImageError={handleError}
      />
    </div>
  );
}

interface AudioTrackInfo {
  id: string;
  label: string;
  language: string;
  codec?: string;
  audioIndex?: number;
  nativeSupported?: boolean;
  enabled: boolean;
}

let cachedHevcNative: boolean | null = null;
function detectRuntimeHevcSupport(): boolean {
  if (cachedHevcNative !== null) return cachedHevcNative;
  try {
    if (typeof document === 'undefined') return false;
    const probe = document.createElement('video');
    cachedHevcNative =
      probe.canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"') !== '' ||
      probe.canPlayType('video/mp4; codecs="hev1.1.6.L93.B0"') !== '';
    return cachedHevcNative;
  } catch {
    return false;
  }
}

declare const __REAL_LIBRARY_PREVIEW__: boolean;

export default function Player() {
  const { 
    currentVideo, 
    isPlaying, 
    setIsPlaying, 
    stopVideo, 
    volume, 
    setVolume, 
    muted, 
    setMuted,
    playbackSpeed,
    setPlaybackSpeed,
    playNext,
    playPrevious,
    videoQueue,
    currentQueueIndex,
    contextSource,
    refreshPlaybackQueue,
    shuffle,
    setShuffle,
    repeat,
    setRepeat,
    autoPlayNext,
    playbackMode,
    playerMode,
    setPlayerMode,
    playVideo,
    // Phase 8 Extensions
    abLoop,
    setABPointA,
    setABPointB,
    clearABLoop,
    bookmarks,
    fetchPlayerBookmarks,
    addBookmark,
    deleteBookmark,
    notes,
    fetchPlayerNotes,
    addNote,
    deleteNote,
    videoFilters,
    setVideoFilters,
    focusMode,
    toggleFocusMode,
    cinemaMode,
    toggleCinemaMode,
    // Audio Mode & Mini Player PiP Extensions
    audioMode,
    toggleAudioMode,
    miniPlayerAlwaysOnTop,
    toggleMiniPlayerAlwaysOnTop,
    miniPlayerSize,
    setMiniPlayerSize
  } = usePlayerStore();

  // Floating Mini Player Drag states
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const playerPos = useRef({ x: 0, y: 0 });

  // Up Next & Autoplay overlay states
  const [showUpNextDrawer, setShowUpNextDrawer] = useState(false);
  const [autoPlayCountdown, setAutoPlayCountdown] = useState<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);

  // Audio Track & Codec Inspection states
  const [audioTracksList, setAudioTracksList] = useState<AudioTrackInfo[]>([]);
  const [selectedAudioTrackIndex, setSelectedAudioTrackIndex] = useState<number>(0);
  const [showAudioTrackMenu, setShowAudioTrackMenu] = useState<boolean>(false);
  const [unsupportedAudioCodecMessage, setUnsupportedAudioCodecMessage] = useState<string | null>(null);

  // On-demand FFmpeg compatibility playback fallback state
  const [compatState, setCompatState] = useState<{
    forId: string;
    active: boolean;
    mode: 'remux' | 'transcode' | null;
    offset: number;
    duration: number;
    audioIndex: number;
    audioTranscodeOnly: boolean;
    reason: string;
    error: string | null;
    loading: boolean;
    seeded: boolean;
    attemptedForceTranscode: boolean;
  }>({
    forId: '',
    active: false,
    mode: null,
    offset: 0,
    duration: 0,
    audioIndex: 0,
    audioTranscodeOnly: false,
    reason: '',
    error: null,
    loading: false,
    seeded: false,
    attemptedForceTranscode: false,
  });
  const compatStateRef = useRef(compatState);
  compatStateRef.current = compatState;
  const compatSeededForRef = useRef<string>('');
  const probedAudioForRef = useRef<string>('');
  const probedProbeRef = useRef<{ videoId: string; probe: MediaStreamProbe } | null>(null);
  const prefetchedNextForRef = useRef<string>('');
  const switchingTrackRef = useRef<boolean>(false);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (playerMode !== 'mini') return;
    if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('input')) {
      return;
    }
    setIsDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY };
    playerPos.current = { ...position };
  };

  useEffect(() => {
    const playing = Boolean(currentVideo && isPlaying);
    if (window.api?.notifyPlaybackState) {
      window.api.notifyPlaybackState(playing);
    }
  }, [currentVideo, isPlaying]);

  useEffect(() => {
    if (!isDragging) return;
    const handleMouseMove = (e: MouseEvent) => {
      const dx = e.clientX - dragStart.current.x;
      const dy = e.clientY - dragStart.current.y;
      setPosition({
        x: playerPos.current.x + dx,
        y: playerPos.current.y + dy
      });
    };
    const handleMouseUp = () => {
      setIsDragging(false);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showControls, setShowControls] = useState(true);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(false);
  const [hudOverlay, setHudOverlay] = useState<{ text: string; visible: boolean }>({ text: '', visible: false });
  const [progressLoadedForId, setProgressLoadedForId] = useState<string>('');
  const [metadataLoadedForId, setMetadataLoadedForId] = useState<string>('');

  // Phase 8 States
  const [activeDrawerTab, setActiveDrawerTab] = useState<'notes' | 'bookmarks' | 'queue' | 'filters' | 'pomodoro'>('notes');
  const [newNoteText, setNewNoteText] = useState('');
  const [newBookmarkTitle, setNewBookmarkTitle] = useState('');
  const [newBookmarkCategory, setNewBookmarkCategory] = useState<'Important' | 'Revision' | 'Interview' | 'Formula' | 'Assignment' | 'General'>('Important');
  const [pomodoroSecs, setPomodoroSecs] = useState(25 * 60);
  const [pomodoroRunning, setPomodoroRunning] = useState(false);

  // Refs for tracking playback position backfill and initial seek flag
  const savedProgressRef = useRef<number>(0);
  const isSeekingRef = useRef<boolean>(false);
  const currentLessonRef = useRef<HTMLDivElement | null>(null);

  const hudTimeoutRef = useRef<number | null>(null);
  const controlsTimeoutRef = useRef<number | null>(null);
  const lastSavedTimeRef = useRef<number>(0);
  const committedSeekRef = useRef<{ videoId: string; position: number; duration: number } | null>(null);
  const draggingSeekRef = useRef<boolean>(false);

  const currentId = currentVideo?.id;
  // An optimistic progress update changes the queue item. Never reapply the
  // initial seek when that happens, or when the measured duration is updated.
  const initializedFor = useRef<string | null>(null);
  const isProgressLoaded = Boolean(currentId && progressLoadedForId === currentId);
  const isMetadataLoaded = Boolean(currentId && metadataLoadedForId === currentId);
  // Generate stream URL dynamically using Express Range-Streaming server (or FFmpeg compat stream)
  const streamUrl = useMemo(() => {
    if (!currentVideo) return '';
    // Don't play or persist the first frames while the saved timestamp is pending.
    if (!isProgressLoaded) return '';
    if (currentVideo.streamUrl) return currentVideo.streamUrl;
    if (currentVideo.src) return currentVideo.src;
    if (compatState.forId !== currentVideo.id || compatState.loading || compatState.error) return '';
    if (compatState.active) {
      if (!compatState.seeded) return '';
      return window.api?.streamUrl(currentVideo.id, {
        compat: true,
        start: compatState.offset,
        forceTranscode: compatState.attemptedForceTranscode,
        audioIndex: compatState.audioIndex,
        allowHevc: detectRuntimeHevcSupport(),
      }) || '';
    }
    return window.api?.streamUrl(currentVideo.id) || '';
  }, [
    currentVideo,
    compatState.forId,
    compatState.loading,
    compatState.error,
    compatState.active,
    compatState.seeded,
    compatState.offset,
    compatState.audioIndex,
    compatState.attemptedForceTranscode,
    isProgressLoaded,
  ]);

  const activeProfile = useProfileStore((state) => state.activeProfile);
  const activeProfileId = activeProfile?.kind || 'entertainment';
  const {missing}=useAvailability();
  const profileConfig = useMemo(() => getProfileConfig(activeProfile), [activeProfile]);



  const allMedia = useMediaStore(state => state.mediaItems);
  const allMediaById = useMemo(() => {
    const map = new Map<string, MediaItem>();
    for (const m of allMedia) map.set(m.id, m);
    return map;
  }, [allMedia]);

  useEffect(() => {
    // Clear pending seek target whenever switching active video so it can never leak into incoming media
    committedSeekRef.current = null;
    draggingSeekRef.current = false;
  }, [currentId]);

  useEffect(() => {
    if (!currentVideo || allMedia.length === 0) return;
    refreshPlaybackQueue(missing ? allMedia.filter((v) => !missing.has(v.id)) : allMedia);
  }, [currentVideo, allMedia, missing, refreshPlaybackQueue]);

  const seriesMeta = useMemo(() => {
    if (!currentVideo || contextSource !== 'series') return null;
    const pool = missing ? allMedia.filter((v) => !missing.has(v.id)) : allMedia;
    return resolveSeriesQueue(currentVideo, pool.length > 0 ? pool : videoQueue);
  }, [currentVideo, contextSource, allMedia, missing, videoQueue]);

  const recommendations = useMemo(() => {
    if (!currentVideo || contextSource === 'series') return [];
    return getUpNextRecommendations(
      currentVideo,
      missing ? allMedia.filter((v) => !missing.has(v.id)) : allMedia,
      activeProfileId
    );
  }, [currentVideo, contextSource, activeProfileId, allMedia, missing]);

  const formatQueueTitle = (item: MediaItem, tvInfo?: TVShowEpisodeInfo | null) => {
    if (tvInfo) return formatEpisodeDisplayTitle(tvInfo);
    return formatDisplayTitle(item.title, {
      fileName: item.fileName,
      year: item.year,
      kind: activeProfileId === 'study' ? 'study' : 'entertainment',
    });
  };

  const cancelAutoPlayCountdown = () => {
    if (countdownIntervalRef.current) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setAutoPlayCountdown(null);
  };

  const startAutoPlayNextCountdown = () => {
    cancelAutoPlayCountdown();
    setAutoPlayCountdown(5);

    let remaining = 5;
    countdownIntervalRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining > 0) setAutoPlayCountdown(remaining);
      else {
        cancelAutoPlayCountdown();
        playNext();
      }
    }, 1000);
  };

  useEffect(() => () => {
    if (hudTimeoutRef.current !== null) window.clearTimeout(hudTimeoutRef.current);
    if (countdownIntervalRef.current !== null) window.clearInterval(countdownIntervalRef.current);
    void window.api?.stopCompatStream?.();
  }, []);

  // Show HUD Overlay for keyboard actions
  const triggerHUD = (text: string) => {
    setHudOverlay({ text, visible: true });
    if (hudTimeoutRef.current) window.clearTimeout(hudTimeoutRef.current);
    hudTimeoutRef.current = window.setTimeout(() => {
      setHudOverlay((prev: { text: string; visible: boolean }) => ({ ...prev, visible: false }));
    }, 800) as unknown as number;
  };

  // Fallback audio stream discovery (used only when FFprobe metadata is unavailable)
  const probeAudioTracks = () => {
    const video = videoRef.current;
    if (!video || !currentVideo) return;
    if (probedAudioForRef.current === currentVideo.id) return;

    const detectedTracks: AudioTrackInfo[] = [];
    const html5AudioTracks = (video as HTMLVideoElement & { audioTracks?: ArrayLike<AudioTrackInfo> }).audioTracks;

    if (html5AudioTracks && html5AudioTracks.length > 0) {
      for (let i = 0; i < html5AudioTracks.length; i++) {
        const t = html5AudioTracks[i];
        detectedTracks.push({
          id: t.id || `track_${i}`,
          label: t.label || `Audio Track ${i + 1}${t.language ? ` (${t.language})` : ''}`,
          language: t.language || 'und',
          audioIndex: i,
          nativeSupported: true,
          enabled: t.enabled,
        });
      }
    } else {
      detectedTracks.push({
        id: 'track_0',
        label: 'Default Audio Track (Auto)',
        language: 'Default',
        audioIndex: 0,
        nativeSupported: true,
        enabled: true,
      });
    }

    setAudioTracksList(detectedTracks);
  };

  const handleSelectAudioTrack = async (index: number) => {
    const video = videoRef.current;
    if (!video || !currentVideo) return;
    const targetTrack = audioTracksList[index];
    const targetAudioIndex = targetTrack?.audioIndex ?? index;
    const resumePos = Math.max(0, currentTime);
    const wasPlaying = isPlaying;

    setSelectedAudioTrackIndex(index);
    setShowAudioTrackMenu(false);

    const html5AudioTracks = (video as HTMLVideoElement & { audioTracks?: ArrayLike<AudioTrackInfo> }).audioTracks;
    if (html5AudioTracks && html5AudioTracks.length > 0 && !compatStateRef.current.active) {
      for (let i = 0; i < html5AudioTracks.length; i++) {
        html5AudioTracks[i].enabled = i === index;
      }
      triggerHUD(`Audio: ${targetTrack?.label || `Track ${index + 1}`}`);
      return;
    }

    if (!window.api?.probePlayback) {
      video.muted = usePlayerStore.getState().muted;
      video.volume = usePlayerStore.getState().volume;
      triggerHUD(`Audio Track ${index + 1} Selected`);
      return;
    }

    // Preserve active media position, play/pause, volume, mute, and speed across track switch
    savedProgressRef.current = resumePos;
    committedSeekRef.current = { videoId: currentVideo.id, position: resumePos, duration };
    switchingTrackRef.current = true;
    const allowHevc = detectRuntimeHevcSupport();

    try {
      const cachedProbe =
        probedProbeRef.current?.videoId === currentVideo.id ? probedProbeRef.current.probe : null;
      const plan = cachedProbe
        ? { ...cachedProbe, ...decidePlaybackPlan(cachedProbe, { audioIndex: targetAudioIndex, allowHevcNative: allowHevc }) }
        : await window.api.probePlayback(currentVideo.id, {
            audioIndex: targetAudioIndex,
            allowHevc,
          });
      if (!plan) {
        switchingTrackRef.current = false;
        setCompatState((prev) => ({
          ...prev,
          loading: false,
          error: 'Unable to prepare this audio track. Try another available track.',
        }));
        return;
      }

      if (plan.noAudio) {
        switchingTrackRef.current = false;
        setUnsupportedAudioCodecMessage('This video has no audio track.');
        return;
      }

      setUnsupportedAudioCodecMessage(null);
      setAudioTracksList((prev) =>
        prev.map((t, i) => ({ ...t, enabled: i === index }))
      );

      if (plan.mode === 'direct') {
        void window.api?.stopCompatStream?.();
        compatSeededForRef.current = '';
        setMetadataLoadedForId('');
        setProgressLoadedForId(currentVideo.id);
        setCompatState({
          forId: currentVideo.id,
          active: false,
          mode: null,
          offset: 0,
          duration: plan.duration || duration || currentVideo.duration || 0,
          audioIndex: targetAudioIndex,
          audioTranscodeOnly: false,
          reason: plan.reason,
          error: null,
          loading: false,
          seeded: false,
          attemptedForceTranscode: false,
        });
        setIsPlaying(wasPlaying);
      } else {
        compatSeededForRef.current = currentVideo.id;
        setCompatState({
          forId: currentVideo.id,
          active: true,
          mode: plan.mode,
          offset: resumePos,
          duration: plan.duration || duration || currentVideo.duration || 0,
          audioIndex: targetAudioIndex,
          audioTranscodeOnly: Boolean(plan.audioTranscodeOnly),
          reason: plan.reason,
          error: null,
          loading: false,
          seeded: true,
          attemptedForceTranscode: false,
        });
        setIsPlaying(wasPlaying);
      }
      triggerHUD(`Audio: ${targetTrack?.label || `Track ${index + 1}`}`);
    } catch {
      switchingTrackRef.current = false;
      setCompatState((prev) => ({
        ...prev,
        loading: false,
        error: 'Unable to prepare this audio track. Try another available track.',
      }));
    }
  };

  // Mouse activity listener to auto-hide player controls
  useEffect(() => {
    const handleMouseMove = () => {
      setShowControls(true);
      if (controlsTimeoutRef.current) {
        window.clearTimeout(controlsTimeoutRef.current);
      }
      controlsTimeoutRef.current = window.setTimeout(() => {
        if (!showSpeedMenu && !showUpNextDrawer && !showAudioTrackMenu && autoPlayCountdown === null) {
          setShowControls(false);
        }
      }, 3500) as unknown as number;
    };

    window.addEventListener('mousemove', handleMouseMove);
    handleMouseMove();

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      if (controlsTimeoutRef.current) window.clearTimeout(controlsTimeoutRef.current);
    };
  }, [showSpeedMenu, showUpNextDrawer, showAudioTrackMenu, autoPlayCountdown]);

  // Auto-scroll drawer to currently playing lesson
  useEffect(() => {
    if (showUpNextDrawer && currentLessonRef.current) {
      const timer = window.setTimeout(() => {
        currentLessonRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [showUpNextDrawer, currentQueueIndex]);

  const currentVideoRef = useRef(currentVideo);
  currentVideoRef.current = currentVideo;

  // Initialize playback position, volume, and rate from SQLite/preferences
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !currentId) {
      compatSeededForRef.current = '';
      probedAudioForRef.current = '';
      probedProbeRef.current = null;
      prefetchedNextForRef.current = '';
      setProgressLoadedForId('');
      setMetadataLoadedForId('');
      setCompatState((prev) =>
        prev.forId || prev.active
          ? {
              forId: '',
              active: false,
              mode: null,
              offset: 0,
              duration: 0,
              audioIndex: 0,
              audioTranscodeOnly: false,
              reason: '',
              error: null,
              loading: false,
              seeded: false,
              attemptedForceTranscode: false,
            }
          : prev
      );
      return;
    }
    const activeVideo = currentVideoRef.current;

    // Stop any previous compat FFmpeg child and run lightweight cached FFprobe check for audio & container compatibility
    let disposed = false;
    compatSeededForRef.current = '';
    probedAudioForRef.current = '';
    probedProbeRef.current = null;
    prefetchedNextForRef.current = '';
    switchingTrackRef.current = false;
    setUnsupportedAudioCodecMessage(null);
    void window.api?.stopCompatStream?.();

    const canProbe = Boolean(window.api?.probePlayback && !activeVideo?.streamUrl && !activeVideo?.src);
    setCurrentTime(0);
    setDuration(activeVideo?.duration && activeVideo.duration > 0 ? activeVideo.duration : 0);
    setCompatState({
      forId: currentId,
      active: false,
      mode: null,
      offset: 0,
      duration: 0,
      audioIndex: 0,
      audioTranscodeOnly: false,
      reason: '',
      error: null,
      loading: canProbe,
      seeded: false,
      attemptedForceTranscode: false,
    });
    if (canProbe && window.api?.probePlayback) {
      const allowHevc = detectRuntimeHevcSupport();
      void window.api.probePlayback(currentId, { allowHevc }).then((plan) => {
        if (disposed) return;
        if (!plan) {
          setCompatState((prev) => ({
            ...prev,
            forId: currentId,
            loading: false,
            error: 'Could not read this media file. It may be corrupted or inaccessible.',
          }));
          return;
        }
        probedProbeRef.current = {
          videoId: currentId,
          probe: {
            container: plan.container,
            videoCodec: plan.videoCodec,
            videoProfile: plan.videoProfile,
            videoPixFmt: plan.videoPixFmt,
            videoStartTime: plan.videoStartTime,
            audioCodec: plan.audioCodec,
            audioStreams: plan.audioStreams,
            duration: plan.duration,
            hasVideo: plan.hasVideo,
            hasAudio: plan.hasAudio,
          },
        };
        if (plan.audioStreams && plan.audioStreams.length > 0) {
          probedAudioForRef.current = currentId;
          const activeIdx = plan.selectedAudioIndex ?? 0;
          setAudioTracksList(
            plan.audioStreams.map((t) => ({
              id: `audio_${t.audioIndex}`,
              label: t.label,
              language: t.language,
              codec: t.codec,
              audioIndex: t.audioIndex,
              nativeSupported: t.nativeSupported,
              enabled: t.audioIndex === activeIdx,
            }))
          );
          const selPos = plan.audioStreams.findIndex((t) => t.audioIndex === activeIdx);
          setSelectedAudioTrackIndex(selPos >= 0 ? selPos : 0);
        } else if (plan.noAudio) {
          probedAudioForRef.current = currentId;
          setAudioTracksList([]);
          setUnsupportedAudioCodecMessage('This video has no audio track.');
        }

        if (plan.mode === 'remux' || plan.mode === 'transcode') {
          setCompatState({
            forId: currentId,
            active: true,
            mode: plan.mode,
            offset: 0,
            duration: plan.duration || currentVideoRef.current?.duration || 0,
            audioIndex: plan.selectedAudioIndex ?? 0,
            audioTranscodeOnly: Boolean(plan.audioTranscodeOnly),
            reason: plan.reason,
            error: null,
            loading: false,
            seeded: false,
            attemptedForceTranscode: false,
          });
        } else {
          setCompatState((prev) => ({
            ...prev,
            forId: currentId,
            loading: false,
            duration: plan.duration || prev.duration,
            audioIndex: plan.selectedAudioIndex ?? 0,
          }));
        }
      }).catch(() => {
        if (!disposed) {
          // Graceful fallback: attempt direct native playback if probe temporarily fails
          setCompatState((prev) => ({ ...prev, forId: currentId, loading: false }));
        }
      });
    }

    cancelAutoPlayCountdown();
    setSelectedAudioTrackIndex(0);
    setShowAudioTrackMenu(false);

    // Phase 8: Load bookmarks, notes & video settings
    void fetchPlayerBookmarks(currentId).catch(error => console.warn('Could not load bookmarks', error));
    void fetchPlayerNotes(currentId).catch(error => console.warn('Could not load notes', error));
    if (window.api?.getVideoSettings) {
      window.api.getVideoSettings(currentId).then((st) => {
        if (!disposed && st) {
          setVideoFilters(st);
          if (!useProfileStore.getState().activeProfile?.kind && st.playbackSpeed && videoRef.current) {
            setPlaybackSpeed(st.playbackSpeed);
            videoRef.current.playbackRate = st.playbackSpeed;
          }
        }
      }).catch(error=>console.warn("Video settings unavailable",error));
    }

    const { volume, muted, playbackSpeed } = usePlayerStore.getState();
    video.volume = volume;
    video.muted = muted;
    video.playbackRate = playbackSpeed;

    // Reset progress tracking variables
    lastSavedTimeRef.current = 0;
    initializedFor.current = null;
    savedProgressRef.current = 0;
    isSeekingRef.current = false;
    setProgressLoadedForId('');
    setMetadataLoadedForId('');

    // Retrieve lastPosition from SQLite
    if (window.api?.getProgress) {
      window.api.getProgress(currentId).then((savedProgress) => {
        if(disposed)return;
        if (savedProgress && !savedProgress.completed && typeof savedProgress.lastPosition === 'number' && savedProgress.lastPosition > 0) {
          savedProgressRef.current = savedProgress.lastPosition;
        }
        setProgressLoadedForId(currentId);
      }).catch((e) => {
        if(disposed)return;
        console.error('[PLAYBACK_INIT] Error fetching progress:', e);
        setProgressLoadedForId(currentId);
      });
    } else {
      setProgressLoadedForId(currentId);
    }
    return ()=>{disposed=true;};
  }, [currentId, playbackMode, fetchPlayerBookmarks, fetchPlayerNotes, setVideoFilters, setPlaybackSpeed]);

  // Picture-in-Picture event bindings to handle transitions seamlessly
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onEnterPiP = () => {
      triggerHUD('PiP Enabled');
    };

    const onLeavePiP = () => {
      triggerHUD('PiP Disabled');
      if (playerMode === 'hidden') {
        setPlayerMode('normal');
      }
    };

    video.addEventListener('enterpictureinpicture', onEnterPiP);
    video.addEventListener('leavepictureinpicture', onLeavePiP);

    return () => {
      video.removeEventListener('enterpictureinpicture', onEnterPiP);
      video.removeEventListener('leavepictureinpicture', onLeavePiP);
    };
  }, [currentId, playerMode, setPlayerMode]);

  // Explicit Volume, Mute, and Playback Speed sync with HTML5 video element (incl. compat stream reloads)
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = muted;
  }, [volume, muted, streamUrl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = playbackSpeed;
  }, [playbackSpeed, streamUrl]);

  // Pomodoro Study Timer Effect
  useEffect(() => {
    if (!pomodoroRunning) return;
    const timer = setInterval(() => {
      setPomodoroSecs((prev: number) => {
        if (prev <= 1) {
          setPomodoroRunning(false);
          triggerHUD('Pomodoro Study Session Complete!');
          return 25 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [pomodoroRunning]);
  useEffect(() => {
    if (!isPlaying || !currentVideo || playerMode === 'hidden') return;

    let lastObservedTime = -1;
    let freezeCount = 0;

    const watchdog = window.setInterval(() => {
      const video = videoRef.current;
      if (!video) return;

      if (!video.paused && video.readyState >= 2 && !video.ended) {
        // Read live profile state directly to prevent stale closure issues
        const liveProfile = useProfileStore.getState().activeProfile;
        const liveConfig = getProfileConfig(liveProfile);
        const liveIsStudy=liveConfig.branding.type==='education';

        if (liveIsStudy && currentVideo) {
          const isComp = Boolean(currentVideo.watchHistory?.completed);
          studySessionEngine.startOrResumeSession(currentVideo.id, currentVideo.title || currentVideo.fileName, undefined);
          studySessionEngine.tickActiveSecond(isComp);

        }

        if (Math.abs(video.currentTime - lastObservedTime) < 0.01) {
          freezeCount++;
          if (freezeCount >= 2) {
            console.warn('[WATCHDOG] Frame presentation stall detected. Kickstarting decoder...');
            video.play().catch(error => console.warn('Could not restart playback', error));
            freezeCount = 0;
          }
        } else {
          lastObservedTime = video.currentTime;
          freezeCount = 0;
        }
      }
    }, 1000);

    return () => window.clearInterval(watchdog);
  }, [isPlaying, currentVideo, playerMode]);

  // Session State Machine event synchronization
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handlePause = () => studySessionEngine.transitionTo('PAUSED');
    const handleSeeking = () => studySessionEngine.transitionTo('SEEKING');
    const handleSeeked = () => studySessionEngine.transitionTo('PLAYING');
    const handleEnded = () => studySessionEngine.transitionTo('ENDED');
    const handleWaiting = () => studySessionEngine.transitionTo('BUFFERING');

    video.addEventListener('pause', handlePause);
    video.addEventListener('seeking', handleSeeking);
    video.addEventListener('seeked', handleSeeked);
    video.addEventListener('ended', handleEnded);
    video.addEventListener('waiting', handleWaiting);

    return () => {
      video.removeEventListener('pause', handlePause);
      video.removeEventListener('seeking', handleSeeking);
      video.removeEventListener('seeked', handleSeeked);
      video.removeEventListener('ended', handleEnded);
      video.removeEventListener('waiting', handleWaiting);
    };
  }, [currentVideo?.id]);

  // The preview serves the original captions separately, including on remuxed
  // streams. Reattach on a compatibility seek because its time origin changes.
  useEffect(() => {
    if (typeof __REAL_LIBRARY_PREVIEW__ === 'undefined' || !__REAL_LIBRARY_PREVIEW__ ||
        !subtitlesEnabled || !streamUrl || !videoRef.current || !currentId) return;
    const direct = window.api?.streamUrl(currentId);
    if (!direct || streamUrl.split('?')[0] !== direct) return;
    const url = new URL(direct);
    url.pathname = url.pathname.replace('/stream/', '/subtitles/');
    const offset = new URL(streamUrl).searchParams.get('start');
    if (offset) url.searchParams.set('start', offset);
    const track = document.createElement('track');
    track.kind = 'subtitles';
    track.label = 'Original subtitles';
    track.default = true;
    // Use the same origin-checked request as the player probe. Chromium
    // can send a different Origin for a file:// document's track request.
    const video = videoRef.current;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    void fetch(url, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) return;
        const text = await response.blob();
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(text);
        track.src = objectUrl;
        video.appendChild(track);
        track.track.mode = 'showing';
      })
      .catch(() => { /* No readable text track or the source changed. */ });
    return () => {
      controller.abort();
      track.track.mode = 'disabled';
      track.remove();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [currentId, streamUrl, subtitlesEnabled]);

  // Play/Pause sync (skip while streamUrl is temporarily empty during probe/episode handoff)
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !streamUrl) return;

    if (isPlaying) {
      video.play().catch(() => {if(video.paused&&video===videoRef.current)setIsPlaying(false)});
    } else {
      video.pause();
    }
  }, [isPlaying, streamUrl, setIsPlaying]);

  // Lightweight next-episode metadata prefetch (warms FFprobe cache only — zero FFmpeg or media buffering)
  useEffect(() => {
    if (!currentId || !isPlaying || !window.api?.probePlayback) return;
    const nextItem = getNextPlayableItem(videoQueue, currentQueueIndex, repeat);
    if (!nextItem || nextItem.id === currentId || prefetchedNextForRef.current === nextItem.id) return;
    const timer = window.setTimeout(() => {
      if (prefetchedNextForRef.current === nextItem.id) return;
      prefetchedNextForRef.current = nextItem.id;
      void window.api
        ?.probePlayback?.(nextItem.id, { allowHevc: detectRuntimeHevcSupport() })
        .catch(() => {});
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [currentId, isPlaying, videoQueue, currentQueueIndex, repeat]);

  // Periodic watch progress synchronizer (runs every 3.5 seconds)
  useEffect(() => {
    if (!isPlaying || !videoRef.current || !currentId) return;

    const interval = window.setInterval(() => {
      if (compatStateRef.current.loading || compatStateRef.current.error || draggingSeekRef.current) return;
      if (!videoRef.current) return;
      const compat = compatStateRef.current;
      const cTime = compat.active ? compat.offset + videoRef.current.currentTime : videoRef.current.currentTime;
      const dur = compat.active && compat.duration > 0 ? compat.duration : videoRef.current.duration;
      if (dur > 0 && cTime > 0) {
        void usePlayerStore.getState().commitProgress(currentId, cTime, dur);
      }
    }, 3500);

    return () => window.clearInterval(interval);
  }, [isPlaying, currentId]);

  // Screenshot capture logic with Clipboard copy & Disk save
  const takeScreenshot = async () => {
    const video = videoRef.current;
    if (!video || !currentVideo) return;

    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 1920;
      canvas.height = video.videoHeight || 1080;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const url = canvas.toDataURL('image/png');

        // 1. Download local file
        const link = document.createElement('a');
        link.download = `screenshot_${parseFileName(currentVideo.title || currentVideo.fileName).title}_${Math.round(currentTime)}s.png`;
        link.href = url;
        link.click();

        // 2. Copy image to Clipboard if supported
        try {
          canvas.toBlob((blob) => {
            if (blob && navigator.clipboard && window.ClipboardItem) {
              void navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).catch(error=>console.warn('Clipboard unavailable',error));
            }
          });
        } catch {
          // ignore clipboard errors
        }

        // 3. Save via IPC
        if (window.api?.saveVideoScreenshot) {
          await window.api.saveVideoScreenshot({ videoId: currentVideo.id, dataUrl: url });
        }

        triggerHUD('Screenshot Captured & Saved');
      }
    } catch (err) {
      console.error('Screenshot capture failed:', err);
    }
  };

  const captureOutgoingSnapshot = () => {
    if (!currentVideo) return undefined;
    const committed =
      committedSeekRef.current?.videoId === currentVideo.id ? committedSeekRef.current : null;
    const compat = compatStateRef.current;
    const elTime = videoRef.current
      ? compat.active
        ? compat.offset + videoRef.current.currentTime
        : videoRef.current.currentTime
      : 0;
    const elDur = videoRef.current
      ? compat.active && compat.duration > 0
        ? compat.duration
        : videoRef.current.duration
      : 0;
    const dur =
      (Number.isFinite(elDur) && elDur > 0 ? elDur : 0) ||
      committed?.duration ||
      duration ||
      currentVideo.duration ||
      0;
    if (committed && (draggingSeekRef.current || videoRef.current?.seeking || !elTime)) {
      return {
        position: committed.position,
        duration: dur,
        allowZero: committed.position === 0,
      };
    }
    const pos = elTime > 0 ? elTime : currentTime;
    return { position: pos, duration: dur };
  };

  const handlePreviousVideo = () => {
    if (getPreviousPlayableItem(videoQueue, currentQueueIndex)) {
      const outgoing = captureOutgoingSnapshot();
      committedSeekRef.current = null;
      playPrevious(outgoing);
      triggerHUD('Previous Video');
    }
  };

  const handleNextVideo = () => {
    if (getNextPlayableItem(videoQueue, currentQueueIndex, repeat)) {
      const outgoing = captureOutgoingSnapshot();
      committedSeekRef.current = null;
      playNext(outgoing);
      triggerHUD('Next Video');
    }
  };

  // Keyboard Shortcuts handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!currentVideo) return;

      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      const isShift = e.shiftKey;

      if (e.ctrlKey && isShift && e.key.toLowerCase() === 'a') {
        toggleAudioMode();
        triggerHUD(audioMode ? 'Video Mode Enabled' : 'Audio Mode Enabled');
        e.preventDefault();
        return;
      }
      if (e.ctrlKey && isShift && e.key.toLowerCase() === 'm') {
        setPlayerMode(playerMode === 'mini' ? 'normal' : 'mini');
        triggerHUD(playerMode === 'mini' ? 'Full Player View' : 'Mini Player (PiP)');
        e.preventDefault();
        return;
      }

      if (playerMode === 'mini') return;

      switch (e.key.toLowerCase()) {
        case ' ':
          togglePlay();
          e.preventDefault();
          break;
        case 'arrowleft':
          if (isShift) {
            handlePreviousVideo();
          } else {
            handleSkip(-10);
          }
          e.preventDefault();
          break;
        case 'arrowright':
          if (isShift) {
            handleNextVideo();
          } else {
            handleSkip(10);
          }
          e.preventDefault();
          break;
        case 'arrowup':
          {
            const newVol = Math.min(volume + 0.1, 1);
            setVolume(newVol);
            setMuted(false);
            triggerHUD(`Volume ${Math.round(newVol * 100)}%`);
            e.preventDefault();
          }
          break;
        case 'arrowdown':
          {
            const newVol = Math.max(volume - 0.1, 0);
            setVolume(newVol);
            setMuted(newVol === 0);
            triggerHUD(`Volume ${Math.round(newVol * 100)}%`);
            e.preventDefault();
          }
          break;
        case 'm':
          setMuted(!muted);
          triggerHUD(muted ? 'Unmuted' : 'Muted');
          e.preventDefault();
          break;
        case 'f':
          toggleFullscreen();
          e.preventDefault();
          break;
        case 's':
          takeScreenshot();
          e.preventDefault();
          break;
        case '.':
          if (videoRef.current) {
            videoRef.current.pause();
            setIsPlaying(false);
            videoRef.current.currentTime += (1 / 24);
            triggerHUD('Frame Forward');
          }
          e.preventDefault();
          break;
        case ',':
          if (videoRef.current) {
            videoRef.current.pause();
            setIsPlaying(false);
            videoRef.current.currentTime -= (1 / 24);
            triggerHUD('Frame Backward');
          }
          e.preventDefault();
          break;
        case 'b':
          addBookmark({ title: `Bookmark at ${formatTime(currentTime)}` });
          triggerHUD('Bookmark Added');
          e.preventDefault();
          break;
        case 'n':
          toggleFocusMode(true);
          setActiveDrawerTab('notes');
          triggerHUD('Notes Drawer Opened');
          e.preventDefault();
          break;
        case 'p':
          togglePiP();
          e.preventDefault();
          break;
        case 'j':
          handleSkip(-10);
          e.preventDefault();
          break;
        case 'l':
          handleSkip(10);
          e.preventDefault();
          break;
        case 'k':
          togglePlay();
          e.preventDefault();
          break;
        case 'a':
          if (abLoop.pointA === null) {
            setABPointA();
            triggerHUD('A-B Loop: Point A Set');
          } else if (abLoop.pointB === null) {
            setABPointB();
            triggerHUD('A-B Loop: Active!');
          } else {
            clearABLoop();
            triggerHUD('A-B Loop Cleared');
          }
          e.preventDefault();
          break;
        case 'escape':
          handleClosePlayer();
          e.preventDefault();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  });

  const handleClosePlayer = async () => {
    cancelAutoPlayCountdown();
    if (currentVideo && !compatStateRef.current.loading && !compatStateRef.current.error) {
      const outgoing = captureOutgoingSnapshot();
      committedSeekRef.current = null;
      if (outgoing) {
        await usePlayerStore
          .getState()
          .commitProgress(currentVideo.id, outgoing.position, outgoing.duration, {
            allowZero: outgoing.allowZero,
            profileId: currentVideo.profileId,
          });
      }
    }
    compatSeededForRef.current = '';
    probedAudioForRef.current = '';
    probedProbeRef.current = null;
    prefetchedNextForRef.current = '';
    setProgressLoadedForId('');
    setMetadataLoadedForId('');
    setCompatState({
      forId: '',
      active: false,
      mode: null,
      offset: 0,
      duration: 0,
      audioIndex: 0,
      audioTranscodeOnly: false,
      reason: '',
      error: null,
      loading: false,
      seeded: false,
      attemptedForceTranscode: false,
    });
    void window.api?.stopCompatStream?.();
    stopVideo();
  };

  const persistCurrentProgress = async (curTime: number, dur: number, allowZero = false) => {
    if (compatStateRef.current.loading || compatStateRef.current.error) return;
    if (currentVideo) {
      await usePlayerStore
        .getState()
        .commitProgress(currentVideo.id, curTime, dur || duration || 0, {
          allowZero,
          profileId: currentVideo.profileId,
        });
    }
  };

  const seekTo = (targetSeconds: number, options: { commit?: boolean } = {}) => {
    const maxDur = compatStateRef.current.active && compatStateRef.current.duration > 0
      ? compatStateRef.current.duration
      : duration;
    const clamped = Math.max(0, maxDur > 0 ? Math.min(maxDur, targetSeconds) : targetSeconds);
    setCurrentTime(clamped);
    usePlayerStore.getState().setProgress(clamped, maxDur);
    if (currentVideo) {
      committedSeekRef.current = { videoId: currentVideo.id, position: clamped, duration: maxDur };
      lastSavedTimeRef.current = clamped;
    }
    if (compatStateRef.current.active) {
      // Avoid spawning intermediate FFmpeg processes during continuous slider dragging;
      // flushPendingSeekCommit commits the final target once on pointer/key release.
      if (options.commit !== false) {
        setCompatState((prev) => ({ ...prev, offset: clamped, error: null }));
        void persistCurrentProgress(clamped, maxDur, clamped === 0);
      }
      return;
    }
    if (videoRef.current) {
      const wasPlaying = isPlaying;
      videoRef.current.currentTime = clamped;
      if (options.commit !== false) {
        void persistCurrentProgress(clamped, maxDur, clamped === 0);
      }
      if (wasPlaying && videoRef.current.paused) {
        videoRef.current.play().catch(() => {});
      }
    }
  };

  const flushPendingSeekCommit = () => {
    draggingSeekRef.current = false;
    const pending = committedSeekRef.current;
    if (pending && currentVideo && pending.videoId === currentVideo.id) {
      if (compatStateRef.current.active) {
        setCompatState((prev) => ({ ...prev, offset: pending.position, error: null }));
      }
      void persistCurrentProgress(pending.position, pending.duration, pending.position === 0);
    }
  };

  const togglePlay = () => {
    cancelAutoPlayCountdown();
    const nextState = !isPlaying;
    if (videoRef.current) {
      if (!nextState) {
        // Pause synchronously before reading currentTime so the persisted timestamp matches the frozen frame
        videoRef.current.pause();
      }
      const compat = compatStateRef.current;
      const committed =
        committedSeekRef.current?.videoId === currentVideo?.id ? committedSeekRef.current : null;
      const elPos = compat.active ? compat.offset + videoRef.current.currentTime : videoRef.current.currentTime;
      const pos = committed && isSeekingRef.current ? committed.position : elPos;
      const dur = compat.active && compat.duration > 0 ? compat.duration : videoRef.current.duration;
      committedSeekRef.current = null;
      void persistCurrentProgress(pos, dur);
    }
    setIsPlaying(nextState);
    triggerHUD(nextState ? 'Play' : 'Pause');
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      const compat = compatStateRef.current;
      const nowTime = compat.active ? compat.offset + videoRef.current.currentTime : videoRef.current.currentTime;
      const effectiveDur = compat.active && compat.duration > 0 ? compat.duration : (videoRef.current.duration || 0);
      setCurrentTime(nowTime);
      usePlayerStore.getState().setProgress(nowTime, effectiveDur);

      // Phase 8: A-B Loop Auto-Rewind
      if (abLoop.active && abLoop.pointA !== null && abLoop.pointB !== null) {
        if (nowTime >= abLoop.pointB) {
          seekTo(abLoop.pointA);
          triggerHUD('A-B Loop Rewind');
        }
      }

      if (Math.abs(nowTime - lastSavedTimeRef.current) >= 10) {
        lastSavedTimeRef.current = nowTime;
        persistCurrentProgress(nowTime, effectiveDur);
      }
    }
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    // Restore active volume, mute, and playback speed immediately on every native or compat source reload
    const livePlayer = usePlayerStore.getState();
    video.volume = livePlayer.volume;
    video.muted = livePlayer.muted;
    video.playbackRate = livePlayer.playbackSpeed;

    const compat = compatStateRef.current;
    const effectiveDur = compat.active && compat.duration > 0 ? compat.duration : video.duration;
    if (Number.isFinite(effectiveDur) && effectiveDur > 0) {
      setDuration(effectiveDur);
      if (currentVideo && (!currentVideo.duration || currentVideo.duration <= 0)) {
        useMediaStore.getState().updateDuration(currentVideo.id, effectiveDur);
        const existingPos = currentVideo.watchHistory?.lastPosition || 0;
        if (existingPos > 0) {
          void usePlayerStore.getState().commitProgress(currentVideo.id, existingPos, effectiveDur);
        }
      }
    }
    switchingTrackRef.current = false;
    if (currentId) setMetadataLoadedForId(currentId);
    probeAudioTracks();
  };

  const handleCanPlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (isPlaying && video.paused) {
      video.play().catch((err: unknown) => console.warn('[PLAYBACK_LOG] Play error on canplay:', err));
    }
  };

  const handleVideoError = (e: React.SyntheticEvent<HTMLVideoElement, Event>) => {
    const video = e.currentTarget;
    if (compatStateRef.current.loading) return;
    if (streamUrl && video.getAttribute('src') && video.getAttribute('src') !== streamUrl) return;
    const err = video.error;
    console.error('[PLAYBACK_ERROR] Media Element Error:', {
      code: err?.code,
      message: err?.message,
      mediaId: currentVideo?.id,
      readyState: video.readyState,
      networkState: video.networkState
    });
    if (!currentVideo || !window.api?.probePlayback) return;
    const compat = compatStateRef.current;
    if (!compat.active) {
      const resumeAt = playbackMode === 'resume' && savedProgressRef.current > 0 ? savedProgressRef.current : 0;
      setCompatState((prev) => ({ ...prev, loading: true, error: null }));
      void window.api.probePlayback(currentVideo.id, {
        audioIndex: compat.audioIndex,
        allowHevc: detectRuntimeHevcSupport(),
      }).then((plan) => {
        if (plan && (plan.hasVideo || plan.hasAudio)) {
          setCompatState({
            forId: currentVideo.id,
            active: true,
            mode: plan.mode === 'direct' ? 'remux' : plan.mode,
            offset: resumeAt,
            duration: plan.duration || currentVideo.duration || 0,
            audioIndex: plan.selectedAudioIndex ?? compat.audioIndex,
            audioTranscodeOnly: Boolean(plan.audioTranscodeOnly),
            reason: plan.mode === 'direct' ? 'Fallback remux to fragmented MP4' : plan.reason,
            error: null,
            loading: false,
            seeded: true,
            attemptedForceTranscode: false,
          });
          triggerHUD('Preparing compatible audio…');
        } else {
          setCompatState((prev) => ({
            ...prev,
            loading: false,
            error: 'This media file cannot be decoded. It may be corrupted or in an unsupported format.',
          }));
        }
      }).catch(() => {
        setCompatState((prev) => ({
          ...prev,
          loading: false,
          error: 'Unable to prepare this audio track. Try another available track.',
        }));
      });
    } else if (!compat.attemptedForceTranscode) {
      setCompatState((prev) => ({
        ...prev,
        mode: 'transcode',
        reason: 'Transcoding video and audio for compatibility',
        attemptedForceTranscode: true,
        error: null,
      }));
    } else {
      setCompatState((prev) => ({
        ...prev,
        loading: false,
        error: prev.audioTranscodeOnly
          ? 'Unable to prepare this audio track. Try another available track.'
          : 'Compatibility playback failed. Verify the source file is readable and intact.',
      }));
    }
  };

  // Coordinated effect: performs seek only when DB progress and probe/metadata belong strictly to currentId
  useEffect(() => {
    if (!isProgressLoaded || !currentId) return;
    if (compatState.forId !== currentId || compatState.loading) return;

    if (compatState.active) {
      if (compatState.seeded) return;
      compatSeededForRef.current = currentId;
      const dur = compatState.duration || duration || currentVideo?.duration || 0;
      const savedPos = savedProgressRef.current;
      const ended = dur > 0 && savedPos >= dur;
      if (playbackMode === 'resume' && savedPos > 0 && !ended && !currentVideo?.watchHistory?.completed && compatState.offset === 0) {
        setCompatState((prev) => ({ ...prev, offset: savedPos, seeded: true }));
        setCurrentTime(savedPos);
      } else {
        setCompatState((prev) => ({ ...prev, seeded: true }));
      }
      return;
    }

    if (!isMetadataLoaded || initializedFor.current === currentId) return;
    const video = videoRef.current;
    if (!video) return;

    initializedFor.current = currentId;
    const dur = video.duration || duration;
    const savedPos = savedProgressRef.current;
    let targetTime = 0;

    const ended=dur>0 && savedPos>=dur;

    if (playbackMode === 'resume') {
      if (savedPos <= 0 || ended || currentVideo?.watchHistory?.completed) {
        targetTime = 0;
      } else {
        targetTime = savedPos;
      }
    } else {
      targetTime = 0;
    }

    if ((targetTime === 0 && playbackMode !== 'beginning') || video.currentTime === targetTime) {
      setIsPlaying(true);
    } else {
      isSeekingRef.current = true;
      video.currentTime = targetTime;
    }
  }, [isProgressLoaded, isMetadataLoaded, currentId, playbackMode, duration, setIsPlaying, currentVideo?.watchHistory?.completed, currentVideo?.duration, compatState.forId, compatState.loading, compatState.active, compatState.seeded, compatState.duration, compatState.offset]);

  const handleSeeked = () => {
    const video = videoRef.current;
    if (!video) return;

    const compat = compatStateRef.current;
    const settledPos = compat.active ? compat.offset + video.currentTime : video.currentTime;
    const effectiveDur = compat.active && compat.duration > 0 ? compat.duration : (video.duration || duration || 0);

    if (isSeekingRef.current) {
      isSeekingRef.current = false;
      setIsPlaying(true);
    } else if (!draggingSeekRef.current && currentVideo && effectiveDur > 0 && Number.isFinite(settledPos) && settledPos > 0) {
      committedSeekRef.current = { videoId: currentVideo.id, position: settledPos, duration: effectiveDur };
      lastSavedTimeRef.current = settledPos;
      void persistCurrentProgress(settledPos, effectiveDur, settledPos === 0);
    }

    if (isPlaying && video.paused) {
      video.play().catch((err: unknown) => {
        console.warn('[PLAYER] Auto play error after seek:', err);
      });
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    draggingSeekRef.current = true;
    seekTo(parseFloat(e.target.value), { commit: false });
  };

  const handleSkip = (seconds: number) => {
    seekTo(currentTime + seconds);
    triggerHUD(seconds > 0 ? `+${seconds}s` : `${seconds}s`);
  };

  const toggleFullscreen = () => {
    const playerEl = videoRef.current?.parentElement;
    if (!playerEl) return;

    if (!document.fullscreenElement) {
      playerEl.requestFullscreen().catch((err: unknown) => console.error(err));
      triggerHUD('Fullscreen On');
    } else {
      document.exitFullscreen();
      triggerHUD('Fullscreen Off');
    }
  };

  const togglePiP = async () => {
    if (!videoRef.current) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        triggerHUD('PiP Off');
      } else {
        await videoRef.current.requestPictureInPicture();
        triggerHUD('PiP On');
      }
    } catch (err) {
      console.error('Picture-in-picture failed:', err);
    }
  };

  const changeSpeed = (speed: number) => {
    setPlaybackSpeed(speed);
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
    triggerHUD(`Speed ${speed}x`);
    setShowSpeedMenu(false);
  };

  const formatTime = (secsInput: number) => {
    if (isNaN(secsInput) || secsInput < 0) return '00:00';
    const totalSecs = Math.floor(secsInput);
    const hrs = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;

    const formattedMins = mins.toString().padStart(2, '0');
    const formattedSecs = secs.toString().padStart(2, '0');

    if (hrs > 0) {
      return `${hrs}:${formattedMins}:${formattedSecs}`;
    }
    return `${mins}:${formattedSecs}`;
  };

  // Video completion callback
  const handleVideoEnded = async () => {
    setIsPlaying(false);
    if (videoRef.current && currentVideo && duration > 0) {
      committedSeekRef.current = null;
      await usePlayerStore
        .getState()
        .commitProgress(currentVideo.id, duration, duration, {
          profileId: currentVideo.profileId,
        });
    }
    
    if (repeat === 'one') {
      seekTo(0);
      setIsPlaying(true);
      triggerHUD('Replaying...');
    } else if (autoPlayNext && getNextPlayableItem(videoQueue, currentQueueIndex, repeat)) {
      startAutoPlayNextCountdown();
    } else if (getNextPlayableItem(videoQueue, currentQueueIndex, repeat)) {
      triggerHUD('Playback Finished');
    } else if (contextSource === 'series') {
      triggerHUD('No more episodes available');
    } else {
      handleClosePlayer();
    }
  };

  useEffect(()=>{
    if(!currentId||!autoPlayNext){
      if(countdownIntervalRef.current)window.clearInterval(countdownIntervalRef.current)
      countdownIntervalRef.current=null
      setAutoPlayCountdown(null)
    }
  },[currentId,autoPlayNext])
  if (playerMode === 'hidden' || !currentVideo) return null;

  const remainingTime = Math.max(0, duration - currentTime);
  const prevVideo = getPreviousPlayableItem(videoQueue, currentQueueIndex);
  const nextVideo = getNextPlayableItem(videoQueue, currentQueueIndex, repeat);
  const currentTvInfo =
    seriesMeta?.parsedById.get(currentVideo.id) ||
    parseTVShowEpisode(currentVideo.fileName, currentVideo.title, currentVideo);
  const nextTvInfo = nextVideo
    ? seriesMeta?.parsedById.get(nextVideo.id) ||
      parseTVShowEpisode(nextVideo.fileName, nextVideo.title, nextVideo)
    : null;

  return (
    <div
      data-tour="player-overlay" 
      className={
        playerMode === 'mini'
          ? `fixed bottom-6 right-6 ${
              miniPlayerSize === 'small'
                ? 'w-72 h-44'
                : miniPlayerSize === 'large'
                ? 'w-[480px] h-[270px]'
                : 'w-96 h-56'
            } bg-zinc-950/95 border border-white/20 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.9)] z-50 flex flex-col justify-between overflow-hidden select-none font-sans transition-all duration-300 backdrop-blur-xl ${
              miniPlayerAlwaysOnTop ? 'ring-2 ring-emerald-500/50' : ''
            }`
          : `fixed inset-0 bg-black z-50 flex flex-col justify-between overflow-hidden select-none font-sans animate-fade-in ${!showControls && cinemaMode ? 'cursor-none' : ''}`
      }
      style={playerMode === 'mini' ? { transform: `translate(${position.x}px, ${position.y}px)` } : undefined}
      onMouseDown={handleMouseDown}
      onDoubleClick={() => {
        if (playerMode === 'mini') {
          setPlayerMode('normal');
          triggerHUD('Full Player View');
        }
      }}
    >
      {/* Cinema Mode Radial Vignette Overlay */}
      {cinemaMode && !audioMode && (
        <div className="absolute inset-0 pointer-events-none z-1 bg-[radial-gradient(circle_at_center,_transparent_35%,_rgba(0,0,0,0.85)_100%)] transition-opacity duration-500" />
      )}
      
      {/* Play As Audio Mode Interface */}
      {audioMode && playerMode !== 'mini' && (
        <PlayerAudioView
          currentVideo={currentVideo}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          onTogglePlay={togglePlay}
          onSkip={handleSkip}
          onNext={handleNextVideo}
          onPrevious={handlePreviousVideo}
        />
      )}

      {/* HTML5 video viewport */}
      <video data-localflix-player
        data-compat-offset={compatState.active ? String(compatState.offset) : '0'}
        data-compat-duration={compatState.active && compatState.duration > 0 ? String(compatState.duration) : '0'}
        ref={videoRef}
        crossOrigin="anonymous"
        src={streamUrl || undefined}
        className={`absolute inset-0 w-full h-full object-contain ${audioMode && playerMode !== 'mini' ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
        style={{
          filter: `brightness(${videoFilters.brightness * (cinemaMode ? 0.98 : 1)}%) contrast(${videoFilters.contrast * (cinemaMode ? 1.06 : 1)}%) saturate(${videoFilters.saturation * (cinemaMode ? 1.08 : 1)}%)`
        }}
        onClick={togglePlay}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onCanPlay={handleCanPlay}
        onError={handleVideoError}
        onSeeked={handleSeeked}
        onEnded={handleVideoEnded}
        onStalled={() => {
          if (videoRef.current && isPlaying) {
            console.warn('[PLAYBACK_LOG] Stalled event fired. Executing auto recovery...');
            videoRef.current.play().catch(() => {});
          }
        }}
        onPlaying={() => {
          if (!isPlaying) setIsPlaying(true);
        }}
        preload="auto"
      />

      {playerMode === 'mini' ? (
        /* MINI PLAYER CONTROLS OVERLAY (PiP) */
        <div className="absolute inset-0 bg-black/75 opacity-0 hover:opacity-100 transition-opacity duration-200 flex flex-col justify-between p-3.5 z-10 pointer-events-auto backdrop-blur-md">
          {/* Top header: Profile metadata & action buttons */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-col min-w-0">
              <span className="text-[11px] font-extrabold truncate text-white drop-shadow-md">
                {parseFileName(currentVideo.title || currentVideo.fileName).title}
              </span>
              <span className="text-[9px] font-mono font-bold text-emerald-400 truncate">
                {profileConfig.branding.type === 'education'
                  ? `Lesson ${currentQueueIndex + 1} of ${videoQueue.length}`
                  : `${currentVideo.resolution || '1080p'} • ${currentVideo.codec ? currentVideo.codec.toUpperCase() : 'MP4'}`}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {/* Mini Player Size Toggle Button */}
              <button
                onClick={() => {
                  const nextSize = miniPlayerSize === 'small' ? 'medium' : miniPlayerSize === 'medium' ? 'large' : 'small';
                  setMiniPlayerSize(nextSize);
                  triggerHUD(`Mini Size: ${nextSize.toUpperCase()}`);
                }}
                className="p-1 rounded-lg text-zinc-400 hover:text-white transition-colors text-[9px] font-mono font-black bg-white/5 border border-white/10 px-1.5"
                title="Toggle Mini Player Size (Small / Medium / Large)"
              >
                {miniPlayerSize === 'small' ? 'S' : miniPlayerSize === 'large' ? 'L' : 'M'}
              </button>

              {/* Always On Top Toggle */}
              <button
                onClick={() => {
                  toggleMiniPlayerAlwaysOnTop();
                  triggerHUD(miniPlayerAlwaysOnTop ? 'Pin Off' : 'Pinned Always On Top');
                }}
                className={`p-1 rounded-lg transition-colors ${
                  miniPlayerAlwaysOnTop ? 'text-emerald-400 bg-emerald-500/20 border border-emerald-500/30' : 'text-zinc-400 hover:text-white'
                }`}
                title="Toggle Always On Top"
              >
                <Pin className="w-3.5 h-3.5" />
              </button>

              {/* Restore Full View */}
              <button 
                onClick={() => setPlayerMode('normal')} 
                className="p-1 text-zinc-300 hover:text-white transition-colors"
                title="Expand to Full View (Double Click)"
              >
                <Maximize className="w-3.5 h-3.5" />
              </button>

              {/* Close Player */}
              <button 
                onClick={handleClosePlayer} 
                className="p-1 text-zinc-300 hover:text-red-500 transition-colors"
                title="Close Player"
              >
                <Square className="w-3 h-3 fill-current" />
              </button>
            </div>
          </div>

          {/* Center Playback Controls */}
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={handlePreviousVideo}
              disabled={!prevVideo}
              className={`p-1.5 transition-colors ${!prevVideo ? 'text-zinc-600' : 'text-white hover:text-emerald-400'}`}
              title="Previous Video"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>

            <button 
              onClick={togglePlay} 
              className="bg-white text-black p-2.5 rounded-full hover:scale-105 active:scale-95 transition-transform shadow-lg"
            >
              {isPlaying ? <Pause className="w-4.5 h-4.5 fill-black text-black" /> : <Play className="w-4.5 h-4.5 fill-black text-black" />}
            </button>

            <button
              onClick={handleNextVideo}
              disabled={!nextVideo}
              className={`p-1.5 transition-colors ${!nextVideo ? 'text-zinc-600' : 'text-white hover:text-emerald-400'}`}
              title="Next Video"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
          </div>

          {/* Bottom Progress Bar */}
          <div className="w-full bg-zinc-800 h-1 rounded-full overflow-hidden">
            <div 
              className="bg-red-600 h-full transition-all duration-200" 
              style={{ width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%` }} 
            />
          </div>
        </div>
      ) : (
        /* NORMAL & FULLSCREEN PLAYER CONTROLS */
        <>
          {/* HUD Feedback Overlay Badge */}
          {hudOverlay.visible && (
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-black/75 backdrop-blur-md text-white px-6 py-3 rounded-2xl font-bold font-outfit text-sm border border-zinc-700/60 shadow-2xl z-40 pointer-events-none animate-fade-in">
              {hudOverlay.text}
            </div>
          )}

          {/* Compatibility Playback Error Overlay */}
          {compatState.error && (
            <div className="absolute inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-6">
              <div className="max-w-md w-full bg-zinc-950 border border-red-500/40 rounded-2xl p-6 space-y-4 text-center shadow-2xl">
                <h3 className="text-base font-extrabold text-white font-outfit">Playback Unavailable</h3>
                <p className="text-xs text-zinc-300 leading-relaxed">{compatState.error}</p>
                <div className="flex items-center justify-center gap-3">
                  <button
                    onClick={() => {
                      setCompatState((prev) => ({
                        ...prev,
                        active: true,
                        mode: 'transcode',
                        seeded: true,
                        attemptedForceTranscode: true,
                        error: null,
                      }));
                    }}
                    className="px-4 py-2 rounded-xl bg-accent hover:opacity-90 text-white text-xs font-bold"
                  >
                    Retry Compatibility Mode
                  </button>
                  <button
                    onClick={handleClosePlayer}
                    className="px-4 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-200 hover:text-white text-xs font-bold"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Unsupported Audio Codec Warning Banner Overlay */}
          {unsupportedAudioCodecMessage && (
            <div className="absolute top-20 left-1/2 -translate-x-1/2 bg-amber-955/90 border border-amber-500/40 text-amber-200 text-xs font-bold px-4 py-2 rounded-xl shadow-2xl z-40 flex items-center gap-3 backdrop-blur-md animate-fade-in max-w-lg select-none">
              <VolumeX className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="flex-1">{unsupportedAudioCodecMessage}</span>
              <button
                onClick={() => setUnsupportedAudioCodecMessage(null)}
                className="text-amber-400 hover:text-white text-[10px] font-black uppercase bg-amber-500/20 hover:bg-amber-500/40 px-2 py-1 rounded-md transition-colors"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Playing Next 5-second countdown overlay */}
          {autoPlayCountdown !== null && nextVideo && (
            <div className="absolute bottom-28 left-1/2 -translate-x-1/2 bg-zinc-950/95 border border-red-500/30 rounded-2xl p-4 shadow-2xl z-40 flex items-center gap-4 backdrop-blur-md animate-fade-in max-w-md w-full">
              <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 relative border border-zinc-800">
                <MediaArtwork
                  src={nextVideo.posterPath || nextVideo.thumbnail}
                  title={nextVideo.title}
                  type={nextVideo.type || nextVideo.mediaType}
                  className="w-full h-full"
                  aspectRatio="fill"
                  showBadges={false}
                />
              </div>
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-red-500 bg-red-600/10 px-2 py-0.5 rounded-md border border-red-500/20">
                    Playing Next
                  </span>
                  <span className="text-xs text-zinc-400 font-mono font-bold">
                    Starts in {autoPlayCountdown}s...
                  </span>
                </div>
                <h4 className="text-sm font-extrabold text-white truncate font-outfit">
                  {formatQueueTitle(nextVideo, nextTvInfo)}
                </h4>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => {
                    cancelAutoPlayCountdown();
                    playNext();
                  }}
                  className="bg-red-600 hover:bg-red-500 text-white font-bold text-xs px-3.5 py-2 rounded-xl transition-all shadow-lg flex items-center gap-1.5 active:scale-95"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>Play Now</span>
                </button>
                <button
                  onClick={cancelAutoPlayCountdown}
                  className="bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white p-2 rounded-xl border border-zinc-800 transition-all active:scale-95"
                  title="Cancel Autoplay"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Up Next / Course Navigation Drawer Panel */}
          {showUpNextDrawer && (() => {
            const isStudy = profileConfig.branding.type === 'education';
            const isSeriesQueue = !isStudy && contextSource === 'series';
            const isCourse = isStudy || (currentVideo.mediaType || currentVideo.type || '').toUpperCase() === 'COURSE' || videoQueue.length > 1;
            const isLastLesson = currentQueueIndex === videoQueue.length - 1;
            const upcomingItems = getUpcomingEpisodes(videoQueue, currentQueueIndex);

            const completedLessonsCount = videoQueue.filter(i=>i.watchHistory?.completed).length;
            const coursePct = videoQueue.length > 0 ? Math.round((completedLessonsCount / videoQueue.length) * 100) : 0;
            const courseName = currentVideo.folder || parseFileName(currentVideo.title || currentVideo.fileName).title;
            const currentSeasonNum = currentTvInfo?.season;
            const upcomingHeading = getRecommendationSectionTitle(
              currentVideo,
              activeProfileId,
              isLastLesson,
              currentSeasonNum
            );

            const renderQueueRow = (
              item: MediaItem,
              queueIdx: number,
              isCurrent: boolean,
              isNext: boolean
            ) => {
              const canonical = allMediaById.get(item.id) || item;
              const liveHistory = canonical.watchHistory ?? item.watchHistory;
              const tvEpisode =
                seriesMeta?.parsedById.get(item.id) ||
                (!isStudy ? parseTVShowEpisode(item.fileName, item.title, item) : null);
              // Single clean primary title (series name only for TV episodes so S01E01 is never repeated twice)
              const rowTitle = isSeriesQueue && tvEpisode ? tvEpisode.showName : formatQueueTitle(canonical, null);
              const mergedItem = canonical.duration && canonical.duration > 0 ? canonical : item;
              const subtitle = formatQueueItemSubtitle(mergedItem, isStudy, tvEpisode);

              const savedPos = isCurrent ? currentTime : liveHistory?.lastPosition || 0;
              const totalDur = (isCurrent ? duration : 0) || liveHistory?.duration || mergedItem.duration || 0;
              const progressPct = Math.round(calculateResumePercentage(savedPos, totalDur));
              const isCompleted = Boolean(liveHistory?.completed);
              const isStarted = !isCompleted && progressPct > 0;
              const isPrev = queueIdx === currentQueueIndex - 1;
              const isVisibleUpcoming = queueIdx > currentQueueIndex + 1 && queueIdx <= currentQueueIndex + 5;
              // Prioritize visible Up Next rows (current -> immediate next -> previous + top upcoming) ahead of off-screen library cards
              const artPriority: ArtPriority = isCurrent
                ? 'hero'
                : isNext
                ? 'next'
                : isPrev || isVisibleUpcoming
                ? 'prev'
                : 'high';

              return (
                <div
                  key={item.id + '_' + queueIdx}
                  ref={isCurrent ? currentLessonRef : null}
                  onClick={() => {
                    const outgoing = captureOutgoingSnapshot();
                    committedSeekRef.current = null;
                    if (outgoing && currentVideo && currentVideo.id !== item.id) {
                      void usePlayerStore
                        .getState()
                        .commitProgress(currentVideo.id, outgoing.position, outgoing.duration, {
                          allowZero: outgoing.allowZero,
                          profileId: currentVideo.profileId,
                        });
                    }
                    playVideo(canonical, videoQueue);
                  }}
                  className={`p-3 rounded-2xl border flex items-center gap-3.5 transition-all cursor-pointer ${
                    isCurrent
                      ? 'bg-[#06281e]/[0.92] border-emerald-500/60 text-white shadow-lg ring-1 ring-emerald-500/40'
                      : isCompleted
                      ? 'bg-[#18181b]/[0.82] border-white/10 text-zinc-300 hover:bg-[#222226]/[0.94]'
                      : isNext
                      ? 'bg-[#1f1f23]/[0.95] border-white/20 text-white hover:bg-[#27272c]'
                      : 'bg-[#18181b]/[0.90] border-white/10 text-zinc-200 hover:text-white hover:bg-[#222226]'
                  }`}
                >
                  <div className="w-[72px] h-12 rounded-xl overflow-hidden shrink-0 relative bg-zinc-950 border border-white/10 shadow-inner">
                    <QueueRowArtwork item={mergedItem} title={rowTitle} priority={artPriority} />
                    {isStarted && (
                      <div className="absolute bottom-0 left-0 right-0 h-1 bg-zinc-900">
                        <div className="bg-amber-400 h-full" style={{ width: `${progressPct}%` }} />
                      </div>
                    )}
                    {isCompleted && (
                      <div className="absolute inset-0 bg-black/50 flex items-center justify-center backdrop-blur-[1px]">
                        <Check className="w-5 h-5 text-emerald-400 font-black stroke-[3]" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {isCurrent && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 flex items-center gap-1.5 shadow-sm">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" /> PLAYING
                        </span>
                      )}
                      {isCompleted && !isCurrent && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1 shadow-sm">
                          <Check className="w-3 h-3 stroke-[3]" /> COMPLETED
                        </span>
                      )}
                      {isStarted && !isCurrent && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-500/25 text-amber-300 border border-amber-500/40 shadow-sm">
                          {progressPct}% IN PROGRESS
                        </span>
                      )}
                      {isNext && !isCompleted && !isCurrent && !isStarted && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-red-600/25 text-red-300 border border-red-500/40 shadow-sm">
                          ▲ UP NEXT
                        </span>
                      )}
                    </div>

                    <p className={`text-xs font-bold truncate ${isCurrent ? 'text-emerald-300 font-extrabold text-sm' : isCompleted ? 'text-zinc-400 line-through' : 'text-zinc-100'}`}>
                      {rowTitle}
                    </p>

                    <div className="flex items-center gap-1.5 text-[10px] text-zinc-300 font-semibold font-mono truncate">
                      <span className={tvEpisode ? 'text-blue-400 font-bold whitespace-nowrap' : 'truncate'}>
                        {subtitle}
                      </span>
                    </div>
                  </div>
                </div>
              );
            };

            return (
              <div className="absolute top-20 right-6 bottom-28 w-96 bg-[#09090b]/[0.96] border border-white/15 rounded-3xl shadow-[0_25px_60px_rgba(0,0,0,0.92)] z-30 flex flex-col backdrop-blur-2xl overflow-hidden animate-fade-in select-none">
                {/* Header */}
                <div className="p-5 border-b border-white/10 flex flex-col gap-2.5 bg-[#121215]/[0.96] backdrop-blur-md">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <List className="w-4 h-4 text-emerald-400" />
                      <span className="font-extrabold font-outfit text-base text-white tracking-wide">
                        {isStudy ? (isCourse ? 'Course Outline' : 'Educational Queue') : 'Up Next'}
                      </span>
                    </div>
                    <button
                      onClick={() => setShowUpNextDrawer(false)}
                      className="text-zinc-400 hover:text-white p-1.5 rounded-xl hover:bg-white/10 transition-colors"
                    >
                      <X className="w-4.5 h-4.5" />
                    </button>
                  </div>

                  {isCourse && isStudy && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-zinc-200 truncate max-w-[200px]">{courseName}</span>
                        <span className="text-emerald-400 font-mono text-[11px] bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-500/30 font-extrabold">
                          {coursePct}% Done
                        </span>
                      </div>
                      <div className="w-full bg-zinc-900/80 h-2 rounded-full overflow-hidden border border-white/10 p-0.5">
                        <div className="bg-emerald-500 h-full rounded-full transition-all duration-300 shadow-[0_0_10px_rgba(16,185,129,0.5)]" style={{ width: `${coursePct}%` }} />
                      </div>
                      <div className="flex justify-between text-[11px] text-zinc-400 font-semibold font-mono">
                        <span>Lesson {currentQueueIndex + 1} of {videoQueue.length}</span>
                        <span>{completedLessonsCount} Completed</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Queue Items */}
                <div className="flex-1 overflow-y-auto p-4 space-y-2.5 scrollbar-thin">
                  {isSeriesQueue ? (
                    <>
                      {prevVideo && (
                        <div className="space-y-2 pb-3 mb-2 border-b border-white/10">
                          <div className="px-1 text-[10px] font-black tracking-wider uppercase text-zinc-400">
                            Previous Episode
                          </div>
                          {renderQueueRow(prevVideo, currentQueueIndex - 1, false, false)}
                        </div>
                      )}

                      <div className="px-1 text-[10px] font-black tracking-wider uppercase text-zinc-400">
                        Currently Playing
                      </div>
                      {renderQueueRow(currentVideo, currentQueueIndex, true, false)}

                      <div className="pt-3 border-t border-zinc-800/80 space-y-2.5 mt-3">
                        <div className="px-1 text-[10px] font-black tracking-wider uppercase text-emerald-400 flex items-center gap-1">
                          <Sparkles className="w-3 h-3" />
                          <span>{upcomingHeading}</span>
                        </div>
                        {upcomingItems.length === 0 ? (
                          <div className="p-4 rounded-2xl border border-white/10 bg-zinc-900/40 text-center text-xs font-semibold text-zinc-400">
                            No more episodes available
                          </div>
                        ) : (
                          upcomingItems.map((item, offset) => {
                            const queueIdx = currentQueueIndex + 1 + offset;
                            const prevItem = videoQueue[queueIdx - 1];
                            const prevEp = prevItem ? seriesMeta?.parsedById.get(prevItem.id) : null;
                            const currEp = seriesMeta?.parsedById.get(item.id);
                            const seasonChanged = Boolean(prevEp && currEp && prevEp.season !== currEp.season);
                            const gap = seriesMeta?.gapsByItemId[item.id];

                            return (
                              <div key={item.id + '_' + queueIdx} className="space-y-2">
                                {seasonChanged && currEp && (
                                  <div className="px-2 pt-2 pb-1 text-[10px] font-black uppercase tracking-wider text-zinc-400 border-t border-white/10">
                                    Season {currEp.season}
                                  </div>
                                )}
                                {gap && gap.length > 0 && (
                                  <div className="px-2.5 py-1 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[10px] font-semibold text-amber-300">
                                    {gap.length === 1
                                      ? `Episode ${gap[0]} missing in library`
                                      : `Episodes ${gap[0]}–${gap[gap.length - 1]} missing in library`}
                                  </div>
                                )}
                                {renderQueueRow(item, queueIdx, false, offset === 0)}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </>
                  ) : (
                    videoQueue.map((item, idx) =>
                      renderQueueRow(item, idx, idx === currentQueueIndex, idx === currentQueueIndex + 1)
                    )
                  )}

                  {/* Recommendations: Non-TV media only when queue finishes or standalone video */}
                  {!isSeriesQueue && (isLastLesson || videoQueue.length <= 1) && recommendations.length > 0 && (
                    <div className="pt-4 border-t border-zinc-800/80 space-y-2 mt-4 animate-fade-in">
                      <div className="px-1 text-[10px] font-black tracking-wider uppercase text-emerald-400 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        <span>{upcomingHeading}</span>
                      </div>
                      {recommendations.map((rec) => {
                        const recTv = !isStudy ? parseTVShowEpisode(rec.fileName, rec.title, rec) : null;
                        const recTitle = formatQueueTitle(rec, recTv);
                        const recSubtitle = formatQueueItemSubtitle(rec, isStudy, recTv);
                        return (
                          <div
                            key={'rec_' + rec.id}
                            onClick={() => {
                              persistCurrentProgress(currentTime, duration);
                              playVideo(rec);
                            }}
                            className="p-2 rounded-xl border border-zinc-800/40 bg-zinc-950/60 hover:bg-zinc-900 text-zinc-400 hover:text-white flex items-center gap-3 transition-all cursor-pointer group"
                          >
                            <div className="w-12 h-9 rounded-lg overflow-hidden shrink-0 relative bg-zinc-900 border border-zinc-800">
                              <QueueRowArtwork item={rec} title={recTitle} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold text-zinc-200 group-hover:text-emerald-400 truncate">
                                {recTitle}
                              </p>
                              <div className="text-[10px] text-zinc-500 font-semibold truncate">
                                {recSubtitle}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* FOCUS MODE SIDEBAR DRAWER PANEL */}
          {focusMode && (
            <div className="absolute top-20 right-6 bottom-28 w-96 bg-zinc-950/95 border border-emerald-500/40 rounded-2xl shadow-2xl z-30 flex flex-col backdrop-blur-md overflow-hidden animate-fade-in select-none">
              {/* Drawer Tabs Header */}
              <div className="p-3 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/50">
                <div className="flex bg-zinc-950 p-1 rounded-xl border border-zinc-850 gap-1 text-[11px] font-bold">
                  <button
                    onClick={() => setActiveDrawerTab('notes')}
                    className={`px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors ${
                      activeDrawerTab === 'notes' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Notes</span>
                  </button>
                  <button
                    onClick={() => setActiveDrawerTab('bookmarks')}
                    className={`px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors ${
                      activeDrawerTab === 'bookmarks' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>Bookmarks</span>
                  </button>
                  <button
                    onClick={() => setActiveDrawerTab('pomodoro')}
                    className={`px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors ${
                      activeDrawerTab === 'pomodoro' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Timer</span>
                  </button>
                  <button
                    onClick={() => setActiveDrawerTab('filters')}
                    className={`px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors ${
                      activeDrawerTab === 'filters' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Filters</span>
                  </button>
                </div>
                <button onClick={() => toggleFocusMode(false)} className="text-zinc-400 hover:text-white p-1 rounded-lg">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Drawer Body Content */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-thin">
                {/* NOTES TAB */}
                {activeDrawerTab === 'notes' && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-zinc-300">
                        <span>New Timed Note at {formatTime(currentTime)}</span>
                        <button
                          onClick={() => {
                            if (newNoteText.trim()) {
                              addNote({ content: newNoteText });
                              setNewNoteText('');
                              triggerHUD('Note Saved');
                            }
                          }}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-extrabold rounded-lg flex items-center gap-1 transition-colors"
                        >
                          <Plus className="w-3 h-3" /> Save Note
                        </button>
                      </div>
                      <textarea
                        value={newNoteText}
                        onChange={(e) => setNewNoteText(e.target.value)}
                        placeholder="Write study note (markdown supported)..."
                        className="w-full h-24 bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500 resize-none font-sans"
                      />
                    </div>

                    <div className="space-y-2">
                      <h5 className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">Lesson Notes ({notes.length})</h5>
                      {notes.length === 0 ? (
                        <div className="text-center py-6 text-zinc-600 text-xs font-semibold">No study notes recorded yet. Press &apos;N&apos; while learning.</div>
                      ) : (
                        notes.map((n) => (
                          <div key={n.id} className="p-3 bg-zinc-900/60 border border-zinc-800 rounded-xl space-y-1.5 group">
                            <div className="flex items-center justify-between text-[10px] font-bold">
                              <button
                                onClick={() => {
                                  seekTo(n.timestamp);
                                }}
                                className="text-emerald-400 hover:underline font-mono bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20"
                              >
                                {formatTime(n.timestamp)}
                              </button>
                              <button onClick={() => deleteNote(n.id)} className="text-zinc-600 hover:text-red-400">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <p className="text-xs text-zinc-200 whitespace-pre-wrap font-sans leading-relaxed">{n.content}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* BOOKMARKS TAB */}
                {activeDrawerTab === 'bookmarks' && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-zinc-300">
                        <span>New Bookmark at {formatTime(currentTime)}</span>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newBookmarkTitle}
                          onChange={(e) => setNewBookmarkTitle(e.target.value)}
                          placeholder="Bookmark title..."
                          className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 font-semibold"
                        />
                        <select
                          value={newBookmarkCategory}
                          onChange={(e) => setNewBookmarkCategory(e.target.value as typeof newBookmarkCategory)}
                          className="bg-zinc-900 border border-zinc-800 text-xs text-zinc-300 rounded-xl px-2 focus:outline-none font-bold"
                        >
                          <option value="Important">Important</option>
                          <option value="Revision">Revision</option>
                          <option value="Interview">Interview</option>
                          <option value="Formula">Formula</option>
                          <option value="Assignment">Assignment</option>
                        </select>
                        <button
                          onClick={() => {
                            addBookmark({ title: newBookmarkTitle || `Bookmark ${formatTime(currentTime)}`, category: newBookmarkCategory });
                            setNewBookmarkTitle('');
                            triggerHUD('Bookmark Added');
                          }}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shrink-0"
                        >
                          Add
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h5 className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">Bookmarks ({bookmarks.length})</h5>
                      {bookmarks.length === 0 ? (
                        <div className="text-center py-6 text-zinc-600 text-xs font-semibold">No bookmarks created yet. Press &apos;B&apos; to mark moments.</div>
                      ) : (
                        bookmarks.map((bm) => (
                          <div key={bm.id} className="p-3 bg-zinc-900/60 border border-zinc-800 rounded-xl flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2 overflow-hidden">
                              <button
                                onClick={() => {
                                  seekTo(bm.timestamp);
                                }}
                                className="text-emerald-400 font-mono text-xs font-bold bg-emerald-500/10 px-2 py-1 rounded-lg border border-emerald-500/20 shrink-0 hover:underline"
                              >
                                {formatTime(bm.timestamp)}
                              </button>
                              <div className="truncate">
                                <p className="text-xs font-bold text-zinc-200 truncate">{bm.title}</p>
                                <span className="text-[9px] font-extrabold uppercase text-emerald-400 bg-emerald-500/10 px-1.5 py-0.2 rounded border border-emerald-500/20">
                                  {bm.category}
                                </span>
                              </div>
                            </div>
                            <button onClick={() => deleteBookmark(bm.id)} className="text-zinc-600 hover:text-red-400 shrink-0">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* POMODORO TIMER TAB */}
                {activeDrawerTab === 'pomodoro' && (
                  <div className="flex flex-col items-center py-6 space-y-6 text-center">
                    <div className="space-y-1">
                      <span className="text-xs font-bold text-zinc-400 uppercase tracking-widest">Pomodoro Focus Timer</span>
                      <div className="text-5xl font-black font-mono text-emerald-400 tracking-tight">
                        {Math.floor(pomodoroSecs / 60).toString().padStart(2, '0')}:{(pomodoroSecs % 60).toString().padStart(2, '0')}
                      </div>
                    </div>

                    <div className="flex gap-3">
                      <button
                        onClick={() => setPomodoroRunning(!pomodoroRunning)}
                        className={`px-6 py-2.5 rounded-xl text-xs font-extrabold transition-all ${
                          pomodoroRunning ? 'bg-amber-600 hover:bg-amber-500 text-white' : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        }`}
                      >
                        {pomodoroRunning ? 'Pause Session' : 'Start 25m Focus Session'}
                      </button>
                      <button
                        onClick={() => {
                          setPomodoroRunning(false);
                          setPomodoroSecs(25 * 60);
                        }}
                        className="px-4 py-2.5 bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white rounded-xl text-xs font-bold"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                )}

                {/* VIDEO FILTERS TAB */}
                {activeDrawerTab === 'filters' && (
                  <div className="space-y-4 text-xs font-bold text-zinc-300">
                    <div className="space-y-1.5">
                      <div className="flex justify-between">
                        <span>Brightness ({videoFilters.brightness}%)</span>
                        <button onClick={() => setVideoFilters({ brightness: 100 })} className="text-[10px] text-zinc-500 hover:text-white">Reset</button>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={150}
                        value={videoFilters.brightness}
                        onChange={(e) => setVideoFilters({ brightness: parseInt(e.target.value) })}
                        className="w-full accent-emerald-500 bg-zinc-900 h-1.5 rounded-lg"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between">
                        <span>Contrast ({videoFilters.contrast}%)</span>
                        <button onClick={() => setVideoFilters({ contrast: 100 })} className="text-[10px] text-zinc-500 hover:text-white">Reset</button>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={150}
                        value={videoFilters.contrast}
                        onChange={(e) => setVideoFilters({ contrast: parseInt(e.target.value) })}
                        className="w-full accent-emerald-500 bg-zinc-900 h-1.5 rounded-lg"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between">
                        <span>Saturation ({videoFilters.saturation}%)</span>
                        <button onClick={() => setVideoFilters({ saturation: 100 })} className="text-[10px] text-zinc-500 hover:text-white">Reset</button>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={200}
                        value={videoFilters.saturation}
                        onChange={(e) => setVideoFilters({ saturation: parseInt(e.target.value) })}
                        className="w-full accent-emerald-500 bg-zinc-900 h-1.5 rounded-lg"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Top Header Overlay Bar */}
          <div 
            className={`absolute top-0 left-0 right-0 h-24 bg-gradient-to-b from-black/90 via-black/50 to-transparent backdrop-blur-xl border-b border-white/10 px-8 py-6 flex items-center justify-between transition-all duration-300 z-20 ${
              showControls ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4 pointer-events-none'
            }`}
          >
            <button
              onClick={handleClosePlayer}
              className="flex items-center gap-3 text-white/80 hover:text-white transition-colors group"
            >
              <ArrowLeft className="w-6 h-6 group-hover:-translate-x-1 transition-transform" />
              <div className="flex flex-col items-start text-left">
                <span className="font-extrabold font-outfit text-lg text-white drop-shadow-md">
                  {formatQueueTitle(currentVideo, currentTvInfo)}
                </span>
                {nextVideo && (
                  <span className="text-[11px] text-zinc-300 font-semibold uppercase tracking-wider font-mono">
                    {profileConfig.branding.type === 'education' ? 'Next Lesson:' : 'Up next:'}{' '}
                    {formatQueueTitle(nextVideo, nextTvInfo)}
                  </span>
                )}
              </div>
            </button>

            <div className="flex items-center gap-3">
              {/* Play as Audio Toggle Button */}
              <button
                onClick={() => {
                  toggleAudioMode();
                  triggerHUD(audioMode ? 'Video Mode Enabled' : 'Audio Mode Enabled');
                }}
                className={`px-3.5 py-2 rounded-xl border transition-all flex items-center gap-2 shadow-lg backdrop-blur-md ${
                  audioMode
                    ? 'bg-purple-600/30 border-purple-500/60 text-purple-300 ring-1 ring-purple-500/40 shadow-[0_0_20px_rgba(168,85,247,0.35)] font-extrabold'
                    : 'bg-zinc-900/70 border-white/15 text-zinc-300 hover:text-white hover:bg-zinc-800/80 hover:border-white/25'
                }`}
                title="Play as Audio Mode (Ctrl + Shift + A)"
              >
                <Headphones className="w-4 h-4 text-purple-400" />
                <span className="text-xs font-bold font-outfit">Audio Mode</span>
              </button>

              {/* Mini Player Button */}
              <button 
                onClick={() => setPlayerMode('mini')} 
                className="p-2.5 rounded-xl bg-zinc-900/70 hover:bg-zinc-800/90 text-zinc-300 hover:text-white transition-all border border-white/15 shadow-md backdrop-blur-md"
                title="Minimize to Mini Player (Ctrl + Shift + M)"
              >
                <Minimize2 className="w-4 h-4" />
              </button>

              {/* Cinema Mode Button (Entertainment Profile Exclusive) */}
              {profileConfig.branding.type !== 'education' && (
                <button
                  onClick={() => toggleCinemaMode()}
                  className={`px-3.5 py-2 rounded-xl border transition-all flex items-center gap-2 shadow-lg backdrop-blur-md ${
                    cinemaMode
                      ? 'bg-amber-600/30 border-amber-500/60 text-amber-300 ring-1 ring-amber-500/40 shadow-[0_0_20px_rgba(245,158,11,0.35)] font-extrabold'
                      : 'bg-zinc-900/70 border-white/15 text-zinc-300 hover:text-white hover:bg-zinc-800/80 hover:border-white/25'
                  }`}
                  title="Toggle Cinema Theatre Mode"
                >
                  <Tv className="w-4 h-4 text-amber-400" />
                  <span className="text-xs font-bold font-outfit">Cinema Mode</span>
                </button>
              )}

              {/* Study Focus Mode Button (Study Profile Exclusive) */}
              {profileConfig.branding.type === 'education' && (
                <button
                  onClick={() => toggleFocusMode()}
                  className={`px-3.5 py-2 rounded-xl border transition-all flex items-center gap-2 shadow-lg backdrop-blur-md ${
                    focusMode
                      ? 'bg-emerald-600/30 border-emerald-500/60 text-emerald-300 ring-1 ring-emerald-500/40 shadow-[0_0_20px_rgba(16,185,129,0.35)] font-extrabold'
                      : 'bg-zinc-900/70 border-white/15 text-zinc-300 hover:text-white hover:bg-zinc-800/80 hover:border-white/25'
                  }`}
                  title="Toggle Study Focus Mode (Notes, Bookmarks, Pomodoro)"
                >
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  <span className="text-xs font-bold font-outfit">Focus Mode</span>
                </button>
              )}

              {/* Up Next / Course Navigation Button */}
              <button
                onClick={() => setShowUpNextDrawer(!showUpNextDrawer)}
                className={`px-3.5 py-2 rounded-xl border transition-all flex items-center gap-2 shadow-lg backdrop-blur-md ${
                  showUpNextDrawer
                    ? 'bg-red-600/30 border-red-500/60 text-red-300 ring-1 ring-red-500/40 shadow-[0_0_20px_rgba(239,68,68,0.35)] font-extrabold'
                    : 'bg-zinc-900/70 border-white/15 text-zinc-300 hover:text-white hover:bg-zinc-800/80 hover:border-white/25'
                }`}
                title={profileConfig.branding.type === 'education' ? 'Course Outline & Lessons' : 'Up Next Queue'}
              >
                <List className="w-4 h-4 text-red-400" />
                <span className="text-xs font-bold font-outfit">
                  {profileConfig.branding.type === 'education' ? 'Course Outline' : 'Up Next'}
                </span>
              </button>

              {/* Audio Tracks Dropdown Button */}
              <div className="relative">
                <button 
                  onClick={() => setShowAudioTrackMenu(!showAudioTrackMenu)} 
                  className={`px-3.5 py-2 rounded-xl border transition-all flex items-center gap-2 shadow-lg backdrop-blur-md ${
                    showAudioTrackMenu || audioTracksList.length > 1
                      ? 'bg-blue-600/30 border-blue-500/60 text-blue-300 ring-1 ring-blue-500/40 font-extrabold' 
                      : 'bg-zinc-900/70 border-white/15 text-zinc-300 hover:text-white hover:bg-zinc-800/80'
                  }`}
                  title="Select Audio Track"
                >
                  <Volume2 className="w-4 h-4 text-blue-400" />
                  <span className="text-xs font-bold font-outfit">Audio</span>
                  {audioTracksList.length > 1 && (
                    <span className="text-[10px] font-black bg-blue-500/30 text-blue-200 px-1.5 py-0.5 rounded-full border border-blue-500/40">
                      {audioTracksList.length}
                    </span>
                  )}
                </button>

                {showAudioTrackMenu && (
                  <div className="absolute top-12 right-0 w-64 bg-zinc-950/95 border border-white/15 rounded-2xl shadow-2xl py-2 z-30 text-xs font-semibold select-none backdrop-blur-2xl">
                    <div className="px-3.5 py-1.5 text-[10px] font-extrabold text-zinc-400 uppercase tracking-wider border-b border-white/10 mb-1 font-mono">
                      Audio Tracks ({audioTracksList.length})
                    </div>
                    {audioTracksList.map((t: AudioTrackInfo, idx: number) => (
                      <button
                        key={t.id + '_' + idx}
                        onClick={() => handleSelectAudioTrack(idx)}
                        className={`w-full px-3.5 py-2.5 text-left hover:bg-blue-600/20 hover:text-white transition-colors flex items-center justify-between ${
                          selectedAudioTrackIndex === idx ? 'text-blue-400 font-extrabold bg-blue-600/15' : 'text-zinc-300'
                        }`}
                      >
                        <span className="truncate">{t.label}</span>
                        {selectedAudioTrackIndex === idx && <Check className="w-4 h-4 text-blue-400 shrink-0" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Subtitles Toggle Button */}
              <button 
                onClick={() => {
                  setSubtitlesEnabled(!subtitlesEnabled);
                  triggerHUD(subtitlesEnabled ? 'Captions Off' : 'Captions On');
                }} 
                className={`px-3.5 py-2 rounded-xl border transition-all flex items-center gap-2 shadow-lg backdrop-blur-md ${
                  subtitlesEnabled 
                    ? 'bg-purple-600/30 border-purple-500/60 text-purple-300 ring-1 ring-purple-500/40 font-extrabold' 
                    : 'bg-zinc-900/70 border-white/15 text-zinc-300 hover:text-white hover:bg-zinc-800/80'
                }`}
                title="Toggle Subtitles"
              >
                <Languages className="w-4 h-4 text-purple-400" />
                <span className="text-xs font-bold font-outfit">Subtitles</span>
              </button>
              
              {/* Codec Badge */}
              <div className="bg-zinc-900/80 border border-white/15 px-4 py-2 rounded-full text-xs font-mono font-extrabold text-zinc-200 shadow-inner backdrop-blur-md tracking-wider flex items-center gap-2">
                <span>{currentVideo.codec ? currentVideo.codec.toUpperCase() : 'MP4'} • {currentVideo.resolution || '1080p'}</span>
                {compatState.loading && compatState.active && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-500/40">
                    Preparing compatible audio…
                  </span>
                )}
                {!compatState.loading && compatState.active && compatState.mode && (
                  <span
                    className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 uppercase"
                    title={compatState.reason}
                  >
                    Compat · {compatState.audioTranscodeOnly ? 'audio' : compatState.mode}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Controls Overlay Bar */}
          <div 
            className={`absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent backdrop-blur-xl border-t border-white/10 px-8 py-6 flex flex-col gap-4 transition-all duration-300 z-20 ${
              showControls ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'
            }`}
          >
            {/* Progress Slider and Timing details with Timeline Markers */}
            <div className="flex items-center gap-4">
              <span className="text-xs font-mono text-zinc-300 w-12 text-right">{formatTime(currentTime)}</span>
              
              <div className="relative flex-1 flex items-center">
                {/* Timeline Markers Overlay */}
                {duration > 0 && bookmarks.map((bm) => (
                  <div
                    key={'marker_bm_' + bm.id}
                    style={{ left: `${Math.min(100, Math.max(0, (bm.timestamp / duration) * 100))}%` }}
                    className="absolute w-2 h-2 rounded-full bg-emerald-400 border border-black z-20 pointer-events-none -translate-x-1/2"
                    title={`Bookmark: ${bm.title}`}
                  />
                ))}
                {duration > 0 && notes.map((nt) => (
                  <div
                    key={'marker_nt_' + nt.id}
                    style={{ left: `${Math.min(100, Math.max(0, (nt.timestamp / duration) * 100))}%` }}
                    className="absolute w-1.5 h-3 bg-amber-400 border border-black z-20 pointer-events-none -translate-x-1/2 rounded-xs"
                    title={`Note at ${formatTime(nt.timestamp)}`}
                  />
                ))}
                {duration > 0 && abLoop.pointA !== null && (
                  <div
                    style={{ left: `${Math.min(100, Math.max(0, (abLoop.pointA / duration) * 100))}%` }}
                    className="absolute w-2 h-4 bg-blue-500 z-20 pointer-events-none -translate-x-1/2 rounded-xs text-[8px] font-bold text-white flex items-center justify-center"
                  >
                    A
                  </div>
                )}
                {duration > 0 && abLoop.pointB !== null && (
                  <div
                    style={{ left: `${Math.min(100, Math.max(0, (abLoop.pointB / duration) * 100))}%` }}
                    className="absolute w-2 h-4 bg-purple-500 z-20 pointer-events-none -translate-x-1/2 rounded-xs text-[8px] font-bold text-white flex items-center justify-center"
                  >
                    B
                  </div>
                )}

                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  value={currentTime}
                  onChange={handleSeek}
                  onMouseUp={flushPendingSeekCommit}
                  onTouchEnd={flushPendingSeekCommit}
                  onPointerUp={flushPendingSeekCommit}
                  onKeyUp={flushPendingSeekCommit}
                  className="w-full accent-red-600 bg-zinc-800 h-1.5 rounded-lg cursor-pointer hover:h-2 transition-all relative z-10"
                />
              </div>

              <span className="text-xs font-mono text-zinc-400 w-16 text-left">
                -{formatTime(remainingTime)}
              </span>
            </div>

            {/* Buttons Row */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4 sm:gap-6">
                
                {/* Stop Video button */}
                <button 
                  onClick={handleClosePlayer} 
                  className="text-zinc-400 hover:text-white transition-colors"
                  title="Stop playback"
                >
                  <Square className="w-5 h-5 fill-current" />
                </button>

                {/* Previous Video (SkipBack) */}
                <button
                  onClick={handlePreviousVideo}
                  disabled={!prevVideo}
                  className={`transition-colors ${!prevVideo ? 'text-zinc-700 cursor-not-allowed' : 'text-zinc-300 hover:text-white active:scale-90'}`}
                  title="Previous Video (Shift + ←)"
                >
                  <SkipBack className="w-5 h-5 fill-current" />
                </button>

                {/* Skip back 10s */}
                <button onClick={() => handleSkip(-10)} className="text-zinc-300 hover:text-white transition-colors" title="Rewind 10s">
                  <RotateCcw className="w-5 h-5" />
                </button>

                {/* Play / Pause Toggle */}
                <button onClick={togglePlay} className="bg-white hover:bg-zinc-200 text-black p-3 rounded-full transition-transform transform active:scale-95">
                  {isPlaying ? <Pause className="w-5 h-5 fill-black text-black" /> : <Play className="w-5 h-5 fill-black text-black" />}
                </button>

                {/* Skip forward 10s */}
                <button onClick={() => handleSkip(10)} className="text-zinc-300 hover:text-white transition-colors" title="Forward 10s">
                  <RotateCw className="w-5 h-5" />
                </button>

                {/* Next Video (SkipForward) */}
                <button
                  onClick={handleNextVideo}
                  disabled={!nextVideo}
                  className={`transition-colors ${!nextVideo ? 'text-zinc-700 cursor-not-allowed' : 'text-zinc-300 hover:text-white active:scale-90'}`}
                  title="Next Video (Shift + →)"
                >
                  <SkipForward className="w-5 h-5 fill-current" />
                </button>

                {/* Volume controls with slider */}
                <div className="flex items-center gap-2 group/volume bg-zinc-900/40 border border-zinc-800/20 px-3 py-1.5 rounded-xl">
                  <button onClick={() => setMuted(!muted)} className="text-zinc-300 hover:text-white transition-colors">
                    {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.1}
                    value={muted ? 0 : volume}
                    onChange={(e) => {
                      const newVol = parseFloat(e.target.value);
                      setVolume(newVol);
                      setMuted(newVol === 0);
                      if (videoRef.current) {
                        videoRef.current.volume = newVol;
                        videoRef.current.muted = newVol === 0;
                      }
                    }}
                    className="w-0 group-hover/volume:w-20 transition-all duration-350 accent-red-600 h-1 bg-zinc-800 rounded-lg cursor-pointer opacity-0 group-hover/volume:opacity-100"
                  />
                </div>

              </div>

              <div className="flex items-center gap-6 text-zinc-300 relative">
                
                {/* Shuffle button */}
                <button
                  onClick={() => {
                    setShuffle(!shuffle);
                    triggerHUD(shuffle ? 'Shuffle Off' : 'Shuffle On');
                  }}
                  className={`hover:text-white transition-colors ${shuffle ? 'text-red-500 hover:text-red-400' : 'text-zinc-400'}`}
                  title="Shuffle queue"
                >
                  <Shuffle className="w-4.5 h-4.5" />
                </button>

                {/* Repeat button */}
                <button
                  onClick={() => {
                    const nextRepeat = repeat === 'none' ? 'all' : repeat === 'all' ? 'one' : 'none';
                    setRepeat(nextRepeat);
                    triggerHUD(`Repeat: ${nextRepeat}`);
                  }}
                  className={`hover:text-white transition-colors relative ${repeat !== 'none' ? 'text-red-500 hover:text-red-400' : 'text-zinc-400'}`}
                  title="Repeat queue"
                >
                  <Repeat className="w-4.5 h-4.5" />
                  {repeat === 'one' && (
                    <span className="absolute -top-1.5 -right-1 bg-red-600 text-white text-[8px] font-bold px-1 rounded-full leading-tight select-none scale-75">
                      1
                    </span>
                  )}
                </button>

                {/* A-B Loop Button */}
                <button
                  onClick={() => {
                    if (abLoop.pointA === null) {
                      setABPointA();
                      triggerHUD('A-B Loop: Point A Set');
                    } else if (abLoop.pointB === null) {
                      setABPointB();
                      triggerHUD('A-B Loop: Active!');
                    } else {
                      clearABLoop();
                      triggerHUD('A-B Loop Cleared');
                    }
                  }}
                  className={`hover:text-white transition-colors text-[10px] font-extrabold px-2 py-1 rounded-lg border ${
                    abLoop.active
                      ? 'bg-purple-600 border-purple-500 text-white shadow-lg animate-pulse'
                      : abLoop.pointA !== null
                      ? 'bg-blue-600/30 border-blue-500 text-blue-300'
                      : 'bg-zinc-900/60 border-zinc-800 text-zinc-400'
                  }`}
                  title="A-B Loop (Click 1: Set A, Click 2: Set B, Click 3: Clear)"
                >
                  {abLoop.active ? 'A-B ACTIVE' : abLoop.pointA !== null ? 'A SET' : 'A-B LOOP'}
                </button>

                {/* Speed Selector */}
                <div className="relative">
                  <button 
                    onClick={() => setShowSpeedMenu(!showSpeedMenu)} 
                    className="hover:text-white flex items-center gap-1.5 text-xs font-extrabold bg-zinc-900/60 border border-zinc-800 px-3 py-1.5 rounded-xl transition-colors"
                    title="Playback speed"
                  >
                    <FastForward className="w-4 h-4" />
                    <span>{playbackSpeed}x</span>
                  </button>

                  {showSpeedMenu && (
                    <div className="absolute bottom-10 right-0 w-24 bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl py-1 z-20 text-xs font-semibold">
                      {[0.5, 0.75, 1.0, 1.25, 1.5, 2.0].map((speed) => (
                        <button
                          key={speed}
                          onClick={() => changeSpeed(speed)}
                          className={`w-full px-3 py-2 text-left hover:bg-red-600 hover:text-white transition-colors ${
                            playbackSpeed === speed ? 'text-red-500 font-bold' : ''
                          }`}
                        >
                          {speed === 1.0 ? 'Normal' : `${speed}x`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Screenshot button */}
                <button onClick={takeScreenshot} className="hover:text-white transition-colors" title="Capture Screenshot (S)">
                  <Camera className="w-5 h-5" />
                </button>

                {/* Picture-In-Picture button */}
                <button onClick={togglePiP} className="hover:text-white transition-colors" title="Picture in Picture">
                  <Tv className="w-5 h-5" />
                </button>

                {/* Fullscreen toggle button */}
                <button onClick={toggleFullscreen} className="hover:text-white transition-colors" title="Fullscreen">
                  <Maximize className="w-5 h-5" />
                </button>

              </div>
            </div>

          </div>
        </>
      )}
    </div>
  );
}
