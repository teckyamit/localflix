import React, { useMemo } from 'react';
import { 
  Play, Pause, SkipBack, SkipForward, Maximize2, X, Volume2, VolumeX, Music, Tv 
} from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { parseFileName, formatDuration } from '../../utils/mediaUtils';
import MediaArtwork from './MediaArtwork';

export const GlobalNowPlayingBar: React.FC = () => {
  const { 
    currentVideo, 
    isPlaying, 
    setIsPlaying, 
    currentTime, 
    duration, 
    playerMode, 
    setPlayerMode,
    playNext,
    playPrevious,
    volume,
    muted,
    setMuted,
    stopVideo
  } = usePlayerStore();

  const parsed = useMemo(() => {
    if (!currentVideo) return { title: '', artist: '' };
    return parseFileName(currentVideo.title || currentVideo.fileName);
  }, [currentVideo]);

  if (!currentVideo || playerMode === 'normal' || playerMode === 'hidden') return null;

  const title = parsed.title || currentVideo.title || currentVideo.fileName;
  const artist = (currentVideo as any).artist || (parsed as any).artist || currentVideo.album || 'LocalFlix Media Player';
  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  const handleRestorePlayer = () => {
    setPlayerMode('normal');
  };

  return (
    <div 
      onDoubleClick={handleRestorePlayer}
      className="fixed bottom-3 left-1/2 -translate-x-1/2 max-w-4xl w-[92%] bg-zinc-950/95 border border-white/20 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.85)] p-3 z-40 flex items-center justify-between gap-4 select-none backdrop-blur-xl animate-fade-in font-sans"
    >
      {/* Left Media Info (Click to Expand) */}
      <div 
        onClick={handleRestorePlayer}
        className="flex items-center gap-3.5 min-w-0 cursor-pointer group shrink-0 max-w-[280px] md:max-w-[340px]"
        title="Click to Restore Full Player"
      >
        <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 relative bg-zinc-900 border border-white/10 group-hover:scale-105 transition-transform shadow-md">
          <MediaArtwork
            src={currentVideo.posterPath || (currentVideo as any).thumbnail}
            title={title}
            type={currentVideo.type}
            className="w-full h-full object-cover"
            aspectRatio="fill"
            showBadges={false}
          />
        </div>

        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <h4 className="text-xs font-extrabold text-white truncate group-hover:text-emerald-400 transition-colors font-outfit">
              {title}
            </h4>
          </div>
          <p className="text-[10px] font-semibold text-zinc-400 truncate">
            {artist}
          </p>
        </div>
      </div>

      {/* Center Progress Bar & Timestamps */}
      <div className="flex-1 hidden sm:flex flex-col items-center gap-1.5 px-4 min-w-0">
        <div className="w-full flex items-center justify-between text-[10px] font-mono font-bold text-zinc-400">
          <span>{formatDuration(currentTime)}</span>
          <span className="text-zinc-500">{formatDuration(duration)}</span>
        </div>
        <div 
          onClick={handleRestorePlayer}
          className="w-full bg-zinc-900 h-1.5 rounded-full overflow-hidden border border-white/10 cursor-pointer group"
          title="Click to Restore Player"
        >
          <div 
            className="bg-emerald-500 h-full rounded-full transition-all duration-200 group-hover:bg-emerald-400"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Right Controls & Actions */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={() => playPrevious()}
          className="p-1.5 text-zinc-400 hover:text-white transition-colors"
          title="Previous Track"
        >
          <SkipBack className="w-4 h-4" />
        </button>

        <button
          onClick={() => setIsPlaying(!isPlaying)}
          className="p-2 bg-white text-black hover:bg-emerald-400 rounded-full transition-all hover:scale-105 active:scale-95 shadow-md"
          title={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? <Pause className="w-4 h-4 fill-black text-black" /> : <Play className="w-4 h-4 fill-black text-black ml-0.5" />}
        </button>

        <button
          onClick={() => playNext()}
          className="p-1.5 text-zinc-400 hover:text-white transition-colors"
          title="Next Track"
        >
          <SkipForward className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-white/10 mx-1" />

        <button
          onClick={() => setMuted(!muted)}
          className="p-1.5 text-zinc-400 hover:text-white transition-colors hidden md:block"
          title={muted ? 'Unmute' : 'Mute'}
        >
          {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          onClick={handleRestorePlayer}
          className="p-2 rounded-xl bg-emerald-600/30 border border-emerald-500/50 text-emerald-300 hover:bg-emerald-600/50 transition-all font-extrabold flex items-center gap-1 text-xs"
          title="Expand to Full Player"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span className="hidden md:inline font-outfit">Restore</span>
        </button>

        <button
          onClick={() => stopVideo()}
          className="p-1.5 text-zinc-400 hover:text-red-400 transition-colors"
          title="Stop Playback"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default GlobalNowPlayingBar;
