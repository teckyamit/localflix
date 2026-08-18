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
import { parseFileName, formatDuration } from '../utils/mediaUtils';
import { parseTVShowEpisode, getUpNextRecommendations, getRecommendationSectionTitle } from '../utils/upNextResolver';
import { recordActiveStudySeconds } from '../utils/learningAnalytics';
import { recordActiveStudyTick } from '../utils/studySessionTracker';
import { studySessionEngine } from '../services/studySessionEngine';
import { getProfileConfig } from '../config/profileConfig';
import MediaArtwork from '../components/common/MediaArtwork';
import PlayerAudioView from '../components/player/PlayerAudioView';

interface AudioTrackInfo {
  id: string;
  label: string;
  language: string;
  codec?: string;
  enabled: boolean;
}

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
  const [isProgressLoaded, setIsProgressLoaded] = useState(false);
  const [isMetadataLoaded, setIsMetadataLoaded] = useState(false);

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

  // Generate stream URL dynamically using Express Range-Streaming server
  const streamUrl = useMemo(() => {
    if (!currentVideo) return '';
    if ((currentVideo as any).streamUrl) return (currentVideo as any).streamUrl;
    if ((currentVideo as any).src) return (currentVideo as any).src;

    if (window.api) {
      if (currentVideo.filePath) {
        return `http://localhost:4000/api/stream?path=${encodeURIComponent(currentVideo.filePath)}`;
      }
      if (currentVideo.id) {
        return `http://localhost:4000/api/stream/${encodeURIComponent(currentVideo.id)}`;
      }
    }

    return 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';
  }, [currentVideo?.id, currentVideo?.filePath]);

  // STEP 8: Monitor GPU frame painter via requestVideoFrameCallback
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !isPlaying) return;

    let callbackId: number;
    const frameCallback = (_now: DOMHighResTimeStamp, metadata: any) => {
      console.log('[FRAME_PAINTER] Renderer Video Frame Painted:', {
        presentationTime: metadata.presentationTime,
        expectedDisplayTime: metadata.expectedDisplayTime,
        width: metadata.width || video.videoWidth,
        height: metadata.height || video.videoHeight,
        presentedFrames: metadata.presentedFrames
      });
      if ('requestVideoFrameCallback' in video) {
        callbackId = (video as any).requestVideoFrameCallback(frameCallback);
      }
    };

    if ('requestVideoFrameCallback' in video) {
      callbackId = (video as any).requestVideoFrameCallback(frameCallback);
    }

    return () => {
      if ('cancelVideoFrameCallback' in video && callbackId) {
        (video as any).cancelVideoFrameCallback(callbackId);
      }
    };
  }, [isPlaying, currentVideo?.id]);

  // STEP 7: Audit DOM Node Geometry & Computed Styles
  useEffect(() => {
    const video = videoRef.current;
    if (!video || playerMode === 'hidden') return;

    const rect = video.getBoundingClientRect();
    const style = window.getComputedStyle(video);

    console.log('[DOM_GEOMETRY_AUDIT]', {
      width: rect.width,
      height: rect.height,
      top: rect.top,
      left: rect.left,
      display: style.display,
      visibility: style.visibility,
      opacity: style.opacity,
      zIndex: style.zIndex,
      videoWidth: video.videoWidth,
      videoHeight: video.videoHeight,
      readyState: video.readyState,
      networkState: video.networkState,
      currentSrc: video.currentSrc
    });
  }, [playerMode, audioMode, cinemaMode, currentVideo?.id]);

  const activeProfile = useProfileStore((state) => state.activeProfile);
  const activeProfileId = activeProfile?.id || 'entertainment';
  const profileConfig = useMemo(() => getProfileConfig(activeProfile), [activeProfile]);



  const recommendations = useMemo(() => {
    if (!currentVideo) return [];
    const allMedia = useMediaStore.getState().mediaItems;
    return getUpNextRecommendations(currentVideo, allMedia, activeProfileId);
  }, [currentVideo?.id, activeProfileId]);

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

    countdownIntervalRef.current = window.setInterval(() => {
      setAutoPlayCountdown((prev: number | null) => {
        if (prev === null || prev <= 1) {
          cancelAutoPlayCountdown();
          playNext();
          return null;
        }
        return prev - 1;
      });
    }, 1000) as unknown as number;
  };

  // Show HUD Overlay for keyboard actions
  const triggerHUD = (text: string) => {
    setHudOverlay({ text, visible: true });
    if (hudTimeoutRef.current) window.clearTimeout(hudTimeoutRef.current);
    hudTimeoutRef.current = window.setTimeout(() => {
      setHudOverlay((prev: { text: string; visible: boolean }) => ({ ...prev, visible: false }));
    }, 800) as unknown as number;
  };

  // Audio stream probing & codec diagnostics logger
  const probeAudioTracks = () => {
    const video = videoRef.current;
    if (!video || !currentVideo) return;

    const detectedTracks: AudioTrackInfo[] = [];
    const html5AudioTracks = (video as any).audioTracks;

    if (html5AudioTracks && html5AudioTracks.length > 0) {
      for (let i = 0; i < html5AudioTracks.length; i++) {
        const t = html5AudioTracks[i];
        detectedTracks.push({
          id: t.id || `track_${i}`,
          label: t.label || `Audio Track ${i + 1} (${t.language || 'Default'})`,
          language: t.language || 'en',
          enabled: t.enabled
        });
      }
    } else {
      detectedTracks.push({
        id: 'track_0',
        label: 'Default Audio Track (Auto)',
        language: 'Default',
        enabled: true
      });
    }

    setAudioTracksList(detectedTracks);

    // Codec Warning Check: Check for surround formats like AC3, DTS, TrueHD, EAC3
    const fileNameUpper = (currentVideo.fileName || currentVideo.title || '').toUpperCase();
    const codecUpper = (currentVideo.codec || '').toUpperCase();
    
    const isSurroundAudio = 
      fileNameUpper.includes('AC3') || fileNameUpper.includes('AC-3') ||
      fileNameUpper.includes('DTS') || fileNameUpper.includes('TRUEHD') ||
      fileNameUpper.includes('EAC3') || fileNameUpper.includes('DDP5') ||
      fileNameUpper.includes('DD5.1') || codecUpper.includes('DTS') || codecUpper.includes('AC3');

    let unsupportedCodecName = '';
    if (fileNameUpper.includes('DTS')) unsupportedCodecName = 'DTS';
    else if (fileNameUpper.includes('TRUEHD')) unsupportedCodecName = 'Dolby TrueHD';
    else if (fileNameUpper.includes('AC3') || fileNameUpper.includes('AC-3')) unsupportedCodecName = 'AC3 / Dolby Digital';
    else if (fileNameUpper.includes('EAC3') || fileNameUpper.includes('DDP5')) unsupportedCodecName = 'E-AC3 / Dolby Digital+';

    if (isSurroundAudio && unsupportedCodecName) {
      setUnsupportedAudioCodecMessage(`Audio format (${unsupportedCodecName}) may require system hardware decoder passthrough.`);
    } else {
      setUnsupportedAudioCodecMessage(null);
    }

    // Diagnostic Console Logger
    console.group('[LOCALFLIX AUDIO DIAGNOSTICS]');
    console.log('Media Item ID:', currentVideo.id);
    console.log('File Name:', currentVideo.fileName);
    console.log('Container Type:', currentVideo.fileName.split('.').pop()?.toUpperCase());
    console.log('Video Codec:', currentVideo.codec || 'H.264 / MP4');
    console.log('Detected Audio Tracks:', detectedTracks.length);
    console.log('Selected Audio Track:', detectedTracks[0]?.label || 'Default');
    console.log('Surround Check:', isSurroundAudio ? `WARNING: ${unsupportedCodecName}` : 'STABLE (AAC/MP3/Opus)');
    console.groupEnd();
  };

  const handleSelectAudioTrack = (index: number) => {
    const video = videoRef.current;
    if (!video) return;

    setSelectedAudioTrackIndex(index);
    setShowAudioTrackMenu(false);

    const html5AudioTracks = (video as any).audioTracks;
    if (html5AudioTracks && html5AudioTracks.length > 0) {
      for (let i = 0; i < html5AudioTracks.length; i++) {
        html5AudioTracks[i].enabled = (i === index);
      }
      triggerHUD(`Audio Track ${index + 1} Selected`);
    } else {
      video.muted = false;
      video.volume = volume;
      triggerHUD(`Audio Track Refreshed`);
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
      setTimeout(() => {
        currentLessonRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    }
  }, [showUpNextDrawer, currentQueueIndex]);

  // Initialize playback position, volume, and rate from SQLite/preferences
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !currentVideo) return;

    console.log('[PLAYBACK_INIT] Starting Media Session:', {
      id: currentVideo.id,
      title: currentVideo.title || currentVideo.fileName,
      filePath: currentVideo.filePath,
      streamUrl,
      storeIsPlaying: isPlaying
    });

    cancelAutoPlayCountdown();
    setSelectedAudioTrackIndex(0);
    setShowAudioTrackMenu(false);

    // Phase 8: Load bookmarks, notes & video settings
    fetchPlayerBookmarks(currentVideo.id);
    fetchPlayerNotes(currentVideo.id);
    if (window.api?.getVideoSettings) {
      window.api.getVideoSettings(currentVideo.id).then((st: any) => {
        if (st) {
          setVideoFilters(st);
          if (st.playbackSpeed && videoRef.current) {
            setPlaybackSpeed(st.playbackSpeed);
            videoRef.current.playbackRate = st.playbackSpeed;
          }
        }
      });
    }

    video.volume = volume;
    video.muted = muted;
    video.playbackRate = playbackSpeed;

    // Reset progress tracking variables
    savedProgressRef.current = 0;
    isSeekingRef.current = false;
    setIsProgressLoaded(false);
    setIsMetadataLoaded(false);

    // Retrieve lastPosition from SQLite
    if (window.api?.getProgress) {
      window.api.getProgress(currentVideo.id).then((savedProgress) => {
        if (savedProgress && typeof savedProgress.lastPosition === 'number' && savedProgress.lastPosition > 0) {
          savedProgressRef.current = savedProgress.lastPosition;
        }
        setIsProgressLoaded(true);
      }).catch((e) => {
        console.error('[PLAYBACK_INIT] Error fetching progress:', e);
        setIsProgressLoaded(true);
      });
    } else {
      setIsProgressLoaded(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentVideo?.id, playbackMode]);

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
  }, [currentVideo?.id, playerMode]);

  // Explicit Volume and Mute sync with HTML5 video element
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = muted;
  }, [volume, muted]);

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
        const liveIsStudy = Boolean(
          liveProfile &&
          (liveConfig.branding.type === 'education' ||
           liveProfile.name?.toLowerCase().includes('study') ||
           liveProfile.id === 'study')
        );

        if (liveIsStudy && currentVideo) {
          recordActiveStudySeconds(1);
          const isComp = Boolean(currentVideo.watchHistory?.completed) || (video.duration > 0 && video.currentTime / video.duration >= 0.9);
          studySessionEngine.startOrResumeSession(currentVideo.id, currentVideo.title || currentVideo.fileName, undefined);
          studySessionEngine.tickActiveSecond(isComp);
          recordActiveStudyTick(currentVideo.id, currentVideo.title || currentVideo.fileName, undefined, isComp);
        }

        if (Math.abs(video.currentTime - lastObservedTime) < 0.01) {
          freezeCount++;
          if (freezeCount >= 2) {
            console.warn('[WATCHDOG] Frame presentation stall detected. Kickstarting decoder...');
            video.play().catch(() => {});
            freezeCount = 0;
          }
        } else {
          lastObservedTime = video.currentTime;
          freezeCount = 0;
        }
      }
    }, 1000);

    return () => window.clearInterval(watchdog);
  }, [isPlaying, currentVideo?.id, playerMode]);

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

  // Play/Pause sync
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (isPlaying) {
      video.play().catch(() => setIsPlaying(false));
    } else {
      video.pause();
    }
  }, [isPlaying, setIsPlaying]);

  // Periodic watch progress synchronizer (runs every 3.5 seconds)
  useEffect(() => {
    if (!isPlaying || !videoRef.current || !currentVideo) return;

    const interval = window.setInterval(async () => {
      if (videoRef.current && window.api?.saveProgress) {
        const cTime = videoRef.current.currentTime;
        const dur = videoRef.current.duration;
        if (dur > 0) {
          await window.api.saveProgress(currentVideo.id, Math.round(cTime), Math.round(dur));
        }
      }
    }, 3500);

    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, currentVideo?.id]);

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
            if (blob && navigator.clipboard && (window as any).ClipboardItem) {
              navigator.clipboard.write([new (window as any).ClipboardItem({ 'image/png': blob })]);
            }
          });
        } catch (e) {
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

  const handlePreviousVideo = () => {
    if (currentQueueIndex > 0) {
      persistCurrentProgress(currentTime, duration);
      playPrevious();
      triggerHUD('Previous Video');
    }
  };

  const handleNextVideo = () => {
    if (currentQueueIndex < videoQueue.length - 1 || repeat === 'all') {
      persistCurrentProgress(currentTime, duration);
      playNext();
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, volume, muted, currentVideo, playerMode, currentQueueIndex, videoQueue.length, repeat]);

  const handleClosePlayer = async () => {
    cancelAutoPlayCountdown();
    if (videoRef.current && currentVideo && window.api?.saveProgress) {
      await window.api.saveProgress(
        currentVideo.id,
        Math.round(videoRef.current.currentTime),
        Math.round(videoRef.current.duration || duration || 0)
      );
    }
    useMediaStore.getState().fetchLibrary();
    stopVideo();
  };

  const persistCurrentProgress = async (curTime: number, dur: number) => {
    if (currentVideo && window.api?.saveProgress) {
      await window.api.saveProgress(currentVideo.id, Math.round(curTime), Math.round(dur || duration || 0));
      useMediaStore.getState().fetchLibrary();
    }
  };

  const togglePlay = () => {
    cancelAutoPlayCountdown();
    const nextState = !isPlaying;
    setIsPlaying(nextState);
    triggerHUD(nextState ? 'Play' : 'Pause');
    if (videoRef.current) {
      persistCurrentProgress(videoRef.current.currentTime, videoRef.current.duration);
    }
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      const nowTime = videoRef.current.currentTime;
      setCurrentTime(nowTime);

      // Phase 8: A-B Loop Auto-Rewind
      if (abLoop.active && abLoop.pointA !== null && abLoop.pointB !== null) {
        if (nowTime >= abLoop.pointB) {
          videoRef.current.currentTime = abLoop.pointA;
          triggerHUD('A-B Loop Rewind');
        }
      }

      if (Math.abs(nowTime - lastSavedTimeRef.current) >= 10) {
        lastSavedTimeRef.current = nowTime;
        persistCurrentProgress(nowTime, videoRef.current.duration);
      }
    }
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    console.log('[PLAYBACK_LOG] Metadata Loaded:', {
      duration: video.duration,
      videoWidth: video.videoWidth,
      videoHeight: video.videoHeight,
      readyState: video.readyState,
      networkState: video.networkState,
      currentTime: video.currentTime
    });
    setDuration(video.duration);
    setIsMetadataLoaded(true);
    probeAudioTracks();
  };

  const handleCanPlay = () => {
    const video = videoRef.current;
    if (!video) return;
    console.log('[PLAYBACK_LOG] CanPlay Event Fired:', {
      readyState: video.readyState,
      networkState: video.networkState,
      currentTime: video.currentTime,
      storeIsPlaying: isPlaying
    });
    if (isPlaying && video.paused) {
      video.play().catch((err: any) => console.warn('[PLAYBACK_LOG] Play error on canplay:', err));
    }
  };

  const handleVideoError = (e: React.SyntheticEvent<HTMLVideoElement, Event>) => {
    const video = e.currentTarget;
    const err = video.error;
    console.error('[PLAYBACK_ERROR] Media Element Error:', {
      code: err?.code,
      message: err?.message,
      src: video.currentSrc || video.src || streamUrl,
      currentVideoPath: currentVideo?.filePath,
      readyState: video.readyState,
      networkState: video.networkState
    });
  };

  // Coordinated effect: performs seek only when both db progress and video metadata are fully loaded
  useEffect(() => {
    if (!isProgressLoaded || !isMetadataLoaded) return;

    const video = videoRef.current;
    if (!video || !currentVideo) return;

    const dur = video.duration || duration;
    const savedPos = savedProgressRef.current;
    let targetTime = 0;

    const completionThreshold = dur > 0 ? dur * 0.95 : 0;

    if (playbackMode === 'resume') {
      if (savedPos <= 0 || (completionThreshold > 0 && savedPos >= completionThreshold)) {
        targetTime = 0;
      } else {
        targetTime = savedPos;
      }
    } else {
      targetTime = 0;
    }

    if (video.currentTime === targetTime) {
      setIsPlaying(true);
    } else {
      isSeekingRef.current = true;
      video.currentTime = targetTime;
    }
  }, [isProgressLoaded, isMetadataLoaded, currentVideo?.id, playbackMode]);

  const handleSeeked = () => {
    const video = videoRef.current;
    if (!video) return;

    if (isSeekingRef.current) {
      isSeekingRef.current = false;
      setIsPlaying(true);
    }

    if (isPlaying && video.paused) {
      video.play().catch((err: any) => {
        console.warn('[PLAYER] Auto play error after seek:', err);
      });
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setCurrentTime(val);
    if (videoRef.current) {
      const wasPlaying = isPlaying;
      videoRef.current.currentTime = val;
      if (wasPlaying && videoRef.current.paused) {
        videoRef.current.play().catch(() => {});
      }
    }
  };

  const handleSkip = (seconds: number) => {
    if (videoRef.current) {
      const nextTime = Math.min(Math.max(0, videoRef.current.currentTime + seconds), duration);
      videoRef.current.currentTime = nextTime;
      setCurrentTime(nextTime);
      triggerHUD(seconds > 0 ? `+${seconds}s` : `${seconds}s`);
    }
  };

  const toggleFullscreen = () => {
    const playerEl = videoRef.current?.parentElement;
    if (!playerEl) return;

    if (!document.fullscreenElement) {
      playerEl.requestFullscreen().catch((err: any) => console.error(err));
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
    if (videoRef.current && window.api?.saveProgress && currentVideo) {
      await window.api.saveProgress(currentVideo.id, Math.round(duration), Math.round(duration));
      useMediaStore.getState().fetchLibrary();
    }
    
    if (repeat === 'one') {
      if (videoRef.current) {
        videoRef.current.currentTime = 0;
        setCurrentTime(0);
        setIsPlaying(true);
        triggerHUD('Replaying...');
      }
    } else if (autoPlayNext && (currentQueueIndex < videoQueue.length - 1 || repeat === 'all')) {
      startAutoPlayNextCountdown();
    } else if (currentQueueIndex < videoQueue.length - 1 || repeat === 'all') {
      triggerHUD('Playback Finished');
    } else {
      handleClosePlayer();
    }
  };

  if (playerMode === 'hidden' || !currentVideo) return null;

  const remainingTime = Math.max(0, duration - currentTime);
  const nextVideo = currentQueueIndex < videoQueue.length - 1 ? videoQueue[currentQueueIndex + 1] : repeat === 'all' && videoQueue.length > 0 ? videoQueue[0] : null;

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
      <video
        ref={videoRef}
        src={streamUrl}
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
        onWaiting={() => console.log('[PLAYBACK_LOG] Video buffering range...')}
        onStalled={() => {
          if (videoRef.current && isPlaying) {
            console.warn('[PLAYBACK_LOG] Stalled event fired. Executing auto recovery...');
            videoRef.current.play().catch(() => {});
          }
        }}
        onPlaying={() => {
          console.log('[PLAYBACK_LOG] Playing confirmed');
          if (!isPlaying) setIsPlaying(true);
        }}
        onPause={() => {
          console.log('[PLAYBACK_LOG] Pause confirmed');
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
              disabled={currentQueueIndex <= 0}
              className={`p-1.5 transition-colors ${currentQueueIndex <= 0 ? 'text-zinc-600' : 'text-white hover:text-emerald-400'}`}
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
              disabled={currentQueueIndex >= videoQueue.length - 1 && repeat !== 'all'}
              className={`p-1.5 transition-colors ${currentQueueIndex >= videoQueue.length - 1 && repeat !== 'all' ? 'text-zinc-600' : 'text-white hover:text-emerald-400'}`}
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
                  src={nextVideo.posterPath || (nextVideo as any).thumbnail}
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
                  {parseFileName(nextVideo.title || nextVideo.fileName).title}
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
            const isCourse = isStudy || (currentVideo.mediaType || currentVideo.type || '').toUpperCase() === 'COURSE' || videoQueue.length > 1;
            const isLastLesson = currentQueueIndex === videoQueue.length - 1;

            const completedLessonsCount = videoQueue.filter((i) => {
              const dur = i.watchHistory?.duration || i.duration || 0;
              const pos = i.watchHistory?.lastPosition || 0;
              return i.watchHistory?.completed || (dur > 0 && pos / dur >= 0.9);
            }).length;
            const coursePct = videoQueue.length > 0 ? Math.round((completedLessonsCount / videoQueue.length) * 100) : 0;
            const courseName = currentVideo.folder || parseFileName(currentVideo.title || currentVideo.fileName).title;

            return (
              <div className="absolute top-20 right-6 bottom-28 w-96 bg-zinc-950/90 border border-white/15 rounded-3xl shadow-[0_25px_60px_rgba(0,0,0,0.9)] z-30 flex flex-col backdrop-blur-2xl overflow-hidden animate-fade-in select-none">
                {/* Header */}
                <div className="p-5 border-b border-white/10 flex flex-col gap-2.5 bg-zinc-900/40 backdrop-blur-md">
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
                  {videoQueue.map((item, idx) => {
                    const isCurrent = idx === currentQueueIndex;
                    const isNext = idx === currentQueueIndex + 1;
                    const parsed = parseFileName(item.title || item.fileName);
                    const tvEpisode = parseTVShowEpisode(item.fileName, item.title, item);

                    const savedPos = item.watchHistory?.lastPosition || 0;
                    const totalDur = item.watchHistory?.duration || item.duration || 0;
                    const progressPct = totalDur > 0 ? Math.min(100, Math.round((savedPos / totalDur) * 100)) : 0;
                    const isCompleted = Boolean(item.watchHistory?.completed) || (totalDur > 0 && savedPos / totalDur >= 0.9);
                    const isStarted = !isCompleted && progressPct > 0;

                    return (
                      <div
                        key={item.id + '_' + idx}
                        ref={isCurrent ? currentLessonRef : null}
                        onClick={() => {
                          persistCurrentProgress(currentTime, duration);
                          playVideo(item, videoQueue);
                        }}
                        className={`p-3 rounded-2xl border flex items-center gap-3.5 transition-all cursor-pointer ${
                          isCurrent
                            ? 'bg-emerald-600/20 border-emerald-500/60 text-white shadow-lg ring-1 ring-emerald-500/40 backdrop-blur-md'
                            : isCompleted
                            ? 'bg-zinc-900/30 border-white/5 text-zinc-400 hover:bg-zinc-900/60'
                            : isNext
                            ? 'bg-zinc-900/80 border-white/15 text-white hover:bg-zinc-800/90'
                            : 'bg-zinc-900/40 border-white/10 text-zinc-300 hover:text-white hover:bg-zinc-850'
                        }`}
                      >
                        <div className="w-18 h-12 rounded-xl overflow-hidden shrink-0 relative bg-zinc-950 border border-white/10 shadow-inner">
                          <MediaArtwork
                            src={item.posterPath || (item as any).thumbnail}
                            title={parsed.title}
                            type={item.type || item.mediaType}
                            className="w-full h-full object-cover"
                            aspectRatio="fill"
                            showBadges={false}
                          />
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
                            {parsed.title}
                          </p>

                          <div className="flex items-center gap-1.5 text-[10px] text-zinc-400 font-semibold font-mono truncate">
                            {tvEpisode && (
                              <span className="text-blue-400 font-bold bg-blue-500/15 px-1.5 py-0.5 rounded border border-blue-500/30">
                                S{tvEpisode.season.toString().padStart(2, '0')} E{tvEpisode.episode.toString().padStart(2, '0')}
                              </span>
                            )}
                            {item.duration ? <span>{formatDuration(item.duration)}</span> : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Recommendations: Render ONLY when course is completed or standalone video */}
                  {(isLastLesson || videoQueue.length <= 1) && recommendations.length > 0 && (
                    <div className="pt-4 border-t border-zinc-800/80 space-y-2 mt-4 animate-fade-in">
                      <div className="px-1 text-[10px] font-black tracking-wider uppercase text-emerald-400 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        <span>{getRecommendationSectionTitle(currentVideo, activeProfileId, isLastLesson)}</span>
                      </div>
                      {recommendations.map((rec: any) => {
                        const parsed = parseFileName(rec.title || rec.fileName);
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
                              <MediaArtwork
                                src={rec.posterPath || (rec as any).thumbnail}
                                title={parsed.title}
                                type={rec.type || rec.mediaType}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                aspectRatio="fill"
                                showBadges={false}
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold text-zinc-200 group-hover:text-emerald-400 truncate">
                                {parsed.title}
                              </p>
                              <div className="text-[10px] text-zinc-500 font-semibold truncate">
                                {rec.duration ? formatDuration(rec.duration) : 'Course Video'}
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
                        <div className="text-center py-6 text-zinc-600 text-xs font-semibold">No study notes recorded yet. Press 'N' while learning.</div>
                      ) : (
                        notes.map((n) => (
                          <div key={n.id} className="p-3 bg-zinc-900/60 border border-zinc-800 rounded-xl space-y-1.5 group">
                            <div className="flex items-center justify-between text-[10px] font-bold">
                              <button
                                onClick={() => {
                                  if (videoRef.current) videoRef.current.currentTime = n.timestamp;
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
                          onChange={(e: any) => setNewBookmarkCategory(e.target.value)}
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
                        <div className="text-center py-6 text-zinc-600 text-xs font-semibold">No bookmarks created yet. Press 'B' to mark moments.</div>
                      ) : (
                        bookmarks.map((bm) => (
                          <div key={bm.id} className="p-3 bg-zinc-900/60 border border-zinc-800 rounded-xl flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2 overflow-hidden">
                              <button
                                onClick={() => {
                                  if (videoRef.current) videoRef.current.currentTime = bm.timestamp;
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
                <span className="font-extrabold font-outfit text-lg text-white drop-shadow-md">{parseFileName(currentVideo.title || currentVideo.fileName).title}</span>
                {nextVideo && (
                  <span className="text-[11px] text-zinc-300 font-semibold uppercase tracking-wider font-mono">
                    {profileConfig.branding.type === 'education' ? 'Next Lesson:' : 'Up next:'} {parseFileName(nextVideo.title || nextVideo.fileName).title}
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
              <div className="bg-zinc-900/80 border border-white/15 px-4 py-2 rounded-full text-xs font-mono font-extrabold text-zinc-200 shadow-inner backdrop-blur-md tracking-wider">
                {currentVideo.codec ? currentVideo.codec.toUpperCase() : 'MP4'} • {currentVideo.resolution || '1080p'}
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
                  onClick={stopVideo} 
                  className="text-zinc-400 hover:text-white transition-colors"
                  title="Stop playback"
                >
                  <Square className="w-5 h-5 fill-current" />
                </button>

                {/* Previous Video (SkipBack) */}
                <button
                  onClick={handlePreviousVideo}
                  disabled={currentQueueIndex <= 0}
                  className={`transition-colors ${currentQueueIndex <= 0 ? 'text-zinc-700 cursor-not-allowed' : 'text-zinc-300 hover:text-white active:scale-90'}`}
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
                  disabled={currentQueueIndex >= videoQueue.length - 1 && repeat !== 'all'}
                  className={`transition-colors ${currentQueueIndex >= videoQueue.length - 1 && repeat !== 'all' ? 'text-zinc-700 cursor-not-allowed' : 'text-zinc-300 hover:text-white active:scale-90'}`}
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
