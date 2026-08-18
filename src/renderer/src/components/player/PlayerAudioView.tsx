import React, { useEffect, useRef, useState, useMemo } from 'react';
import { 
  Disc, Tv, Activity, Waves, CircleDot, Sun, Check
} from 'lucide-react';
import { MediaItem } from '../../stores/useMediaStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { parseFileName } from '../../utils/mediaUtils';
import MediaArtwork from '../common/MediaArtwork';

interface PlayerAudioViewProps {
  currentVideo: MediaItem;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  onTogglePlay: () => void;
  onSkip: (seconds: number) => void;
  onNext: () => void;
  onPrevious: () => void;
}

export const PlayerAudioView: React.FC<PlayerAudioViewProps> = ({
  currentVideo,
  isPlaying
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { 
    visualizerType, 
    setVisualizerType, 
    toggleAudioMode
  } = usePlayerStore();

  const [showVisualizerMenu, setShowVisualizerMenu] = useState(false);

  const parsed = useMemo(() => parseFileName(currentVideo.title || currentVideo.fileName), [currentVideo]);
  const title = parsed.title;
  const artist = (currentVideo as any).artist || (parsed as any).artist || 'LocalFlix Audio Stream';
  const album = (currentVideo as any).album || (parsed as any).album || 'Offline Library';
  const codec = (currentVideo.codec || 'AAC/MP3').toUpperCase();
  const sampleRate = (currentVideo as any).sampleRate || '48.0 kHz';
  const bitrate = (currentVideo as any).bitrate || '320 kbps';

  // Canvas Procedural Audio Visualizer Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || visualizerType === 'none' || visualizerType === 'static') return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let phase = 0;

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const width = canvas.width;
      const height = canvas.height;

      if (isPlaying) phase += 0.05;

      if (visualizerType === 'spectrum') {
        const bars = 32;
        const barWidth = (width / bars) - 4;
        for (let i = 0; i < bars; i++) {
          const baseHeight = isPlaying ? Math.sin(phase + i * 0.3) * 0.4 + 0.5 : 0.1;
          const barHeight = baseHeight * (height * 0.6);
          const x = i * (barWidth + 4) + 2;
          const y = height - barHeight;

          const gradient = ctx.createLinearGradient(0, height, 0, 0);
          gradient.addColorStop(0, '#ef4444');
          gradient.addColorStop(0.5, '#f59e0b');
          gradient.addColorStop(1, '#10b981');

          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.roundRect(x, y, barWidth, barHeight, [4, 4, 0, 0]);
          ctx.fill();
        }
      } else if (visualizerType === 'wave') {
        ctx.beginPath();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#10b981';
        ctx.shadowBlur = 12;
        ctx.shadowColor = 'rgba(16, 185, 129, 0.6)';

        const points = 100;
        for (let i = 0; i <= points; i++) {
          const x = (i / points) * width;
          const amplitude = isPlaying ? 35 : 5;
          const y = (height / 2) + Math.sin((i * 0.1) + phase) * amplitude * Math.cos((i * 0.05) - phase);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
      } else if (visualizerType === 'pulse') {
        const centerX = width / 2;
        const centerY = height / 2;
        const radius = Math.min(centerX, centerY) * 0.5;

        const pulseAmount = isPlaying ? Math.sin(phase * 2) * 15 : 0;
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius + pulseAmount, 0, Math.PI * 2);
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#3b82f6';
        ctx.shadowBlur = 25;
        ctx.shadowColor = 'rgba(59, 130, 246, 0.8)';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(centerX, centerY, radius * 0.7 - pulseAmount * 0.5, 0, Math.PI * 2);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#ec4899';
        ctx.stroke();
        ctx.shadowBlur = 0;
      } else if (visualizerType === 'glow') {
        const centerX = width / 2;
        const centerY = height / 2;
        const auraRadius = Math.min(width, height) * 0.4 + (isPlaying ? Math.sin(phase) * 20 : 0);

        const gradient = ctx.createRadialGradient(centerX, centerY, 10, centerX, centerY, auraRadius);
        gradient.addColorStop(0, 'rgba(239, 68, 68, 0.4)');
        gradient.addColorStop(0.5, 'rgba(168, 85, 247, 0.25)');
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(centerX, centerY, auraRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [visualizerType, isPlaying]);

  return (
    <div className="absolute inset-0 bg-gradient-to-b from-zinc-950 via-black to-zinc-950 flex flex-col items-center justify-center p-8 overflow-hidden select-none font-sans z-5">
      {/* Dynamic Background Blur Aura */}
      <div className="absolute inset-0 pointer-events-none opacity-30 blur-3xl">
        <MediaArtwork
          src={currentVideo.posterPath || (currentVideo as any).thumbnail}
          title={title}
          type={currentVideo.type}
          className="w-full h-full object-cover scale-150"
          aspectRatio="fill"
          showBadges={false}
        />
      </div>

      {/* Top Visualizer Mode Switcher */}
      <div className="absolute top-6 right-8 z-20 flex items-center gap-3">
        <div className="relative">
          <button
            onClick={() => setShowVisualizerMenu(!showVisualizerMenu)}
            className="px-3.5 py-2 rounded-xl bg-zinc-900/80 border border-white/15 text-zinc-200 hover:text-white flex items-center gap-2 shadow-lg backdrop-blur-md transition-all"
            title="Choose Audio Visualizer Effect"
          >
            <Activity className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-bold font-outfit uppercase tracking-wider">
              Visualizer: {visualizerType}
            </span>
          </button>

          {showVisualizerMenu && (
            <div className="absolute top-12 right-0 w-56 bg-zinc-950/95 border border-white/15 rounded-2xl shadow-2xl py-2 z-30 text-xs font-semibold backdrop-blur-2xl">
              <div className="px-3.5 py-1.5 text-[10px] font-extrabold text-zinc-400 uppercase tracking-wider border-b border-white/10 font-mono mb-1">
                Visualizer Preset
              </div>
              {[
                { id: 'spectrum', label: 'Spectrum Bars', icon: Activity },
                { id: 'wave', label: 'Minimal Wave', icon: Waves },
                { id: 'pulse', label: 'Circular Pulse', icon: CircleDot },
                { id: 'glow', label: 'Ambient Glow', icon: Sun },
                { id: 'static', label: 'Static Artwork', icon: Disc },
                { id: 'none', label: 'No Animation', icon: Disc }
              ].map((opt) => {
                const IconComponent = opt.icon;
                const isSel = visualizerType === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => {
                      setVisualizerType(opt.id as any);
                      setShowVisualizerMenu(false);
                    }}
                    className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between hover:bg-emerald-600/20 hover:text-white transition-colors ${
                      isSel ? 'text-emerald-400 font-extrabold bg-emerald-600/10' : 'text-zinc-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <IconComponent className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{opt.label}</span>
                    </div>
                    {isSel && <Check className="w-4 h-4 text-emerald-400" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          onClick={() => toggleAudioMode(false)}
          className="px-3.5 py-2 rounded-xl bg-amber-600/30 border border-amber-500/60 text-amber-300 flex items-center gap-2 shadow-lg backdrop-blur-md hover:bg-amber-600/50 transition-all font-extrabold"
          title="Switch Back to Video Player"
        >
          <Tv className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-outfit">Show Video</span>
        </button>
      </div>

      {/* Main Center Audio Player Card */}
      <div className="relative z-10 flex flex-col items-center max-w-md w-full gap-6">
        {/* Album Artwork Frame with Vinyl Ring */}
        <div className="relative group">
          <div className="w-64 h-64 md:w-72 md:h-72 rounded-3xl overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.9)] border border-white/15 relative z-10 bg-zinc-950">
            <MediaArtwork
              src={currentVideo.posterPath || (currentVideo as any).thumbnail}
              title={title}
              type={currentVideo.type}
              className="w-full h-full object-cover"
              aspectRatio="fill"
              showBadges={false}
            />
          </div>

          {/* Canvas Overlay for Visualizer */}
          {visualizerType !== 'none' && visualizerType !== 'static' && (
            <canvas
              ref={canvasRef}
              width={320}
              height={160}
              className="absolute -bottom-10 left-1/2 -translate-x-1/2 w-80 h-40 pointer-events-none z-20"
            />
          )}
        </div>

        {/* Track Title & Artist Info */}
        <div className="text-center space-y-1.5 w-full pt-4">
          <h2 className="text-2xl font-black text-white font-outfit truncate drop-shadow-md tracking-tight">
            {title}
          </h2>
          <p className="text-sm font-bold text-emerald-400 truncate">
            {artist} • <span className="text-zinc-400">{album}</span>
          </p>

          {/* Audio Codec & Technical Badges */}
          <div className="flex items-center justify-center gap-2 pt-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black font-mono bg-zinc-900/90 text-zinc-300 border border-white/10 uppercase tracking-widest shadow-inner">
              🎵 {codec}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black font-mono bg-zinc-900/90 text-zinc-300 border border-white/10 tracking-widest shadow-inner">
              {sampleRate}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black font-mono bg-zinc-900/90 text-zinc-300 border border-white/10 tracking-widest shadow-inner">
              {bitrate}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PlayerAudioView;
