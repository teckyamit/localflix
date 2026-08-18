import React, { useState, useEffect } from 'react';
import { useMediaStore } from '../../stores/useMediaStore';
import { Activity, Terminal, X } from 'lucide-react';

export const DevDiagnosticPanel: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [fps, setFps] = useState(60);
  const [frameTimeMs, setFrameTimeMs] = useState(16.6);
  const { scanProgress, isScanning } = useMediaStore();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Toggle panel on Ctrl+Shift+D or Cmd+Shift+D
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'D' || e.key === 'd')) {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Real-time Renderer FPS Sampler
  useEffect(() => {
    if (!isOpen) return;

    let animFrameId: number;
    let lastTime = performance.now();
    let frameCount = 0;

    const sampleFps = (now: number) => {
      frameCount++;
      const delta = now - lastTime;
      if (delta >= 1000) {
        const currentFps = Math.round((frameCount * 1000) / delta);
        setFps(currentFps);
        setFrameTimeMs(parseFloat((delta / frameCount).toFixed(1)));
        frameCount = 0;
        lastTime = now;
      }
      animFrameId = requestAnimationFrame(sampleFps);
    };

    animFrameId = requestAnimationFrame(sampleFps);
    return () => cancelAnimationFrame(animFrameId);
  }, [isOpen]);

  if (!isOpen) return null;

  const sessionId = scanProgress.sessionId || 'N/A (Idle)';
  const stage = scanProgress.status || (isScanning ? 'SCANNING' : 'IDLE');
  const metadataWorkers = `${scanProgress.workerStatus?.metadataActive ?? 0} / ${scanProgress.workerStatus?.metadataMax ?? 4}`;
  const thumbnailWorkers = `${scanProgress.workerStatus?.thumbnailActive ?? 0} / ${scanProgress.workerStatus?.thumbnailMax ?? 2}`;

  const isPerformanceMode = Boolean(scanProgress.isPerformanceMode);
  const eventLoopLag = scanProgress.eventLoopLagMs ?? 0;

  return (
    <div className="fixed top-6 right-6 z-50 w-84 rounded-2xl bg-zinc-950/95 border border-emerald-500/30 p-4 shadow-2xl backdrop-blur-xl text-white font-mono text-xs animate-in fade-in duration-200">
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/10">
        <div className="flex items-center gap-2 text-emerald-400 font-bold">
          <Terminal className="w-4 h-4" />
          <span>DESKTOP PERFORMANCE DIAGNOSTICS</span>
        </div>
        <button
          onClick={() => setIsOpen(false)}
          className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="space-y-2.5">
        {/* Performance Mode & Lag Indicator */}
        <div className="flex items-center justify-between p-2 rounded-xl border bg-white/[0.02] border-white/10">
          <div className="flex items-center gap-1.5">
            <Activity className={`w-3.5 h-3.5 ${isPerformanceMode ? 'text-amber-400 animate-pulse' : 'text-emerald-400'}`} />
            <span className="text-[10px] font-bold uppercase tracking-wider">
              {isPerformanceMode ? 'Performance Mode' : 'Normal Mode'}
            </span>
          </div>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
            eventLoopLag > 100 ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
          }`}>
            Lag: {eventLoopLag}ms
          </span>
        </div>

        {/* Renderer FPS & Frame Time */}
        <div className="grid grid-cols-2 gap-2 text-[11px] p-2 rounded-xl bg-zinc-900/60 border border-white/5">
          <div>
            <span className="text-zinc-500 block text-[10px]">Renderer FPS</span>
            <span className={`font-extrabold text-sm ${fps >= 55 ? 'text-emerald-400' : fps >= 30 ? 'text-amber-400' : 'text-rose-400'}`}>
              {fps} FPS
            </span>
          </div>
          <div>
            <span className="text-zinc-500 block text-[10px]">Frame Time</span>
            <span className="text-zinc-200 font-bold text-sm">{frameTimeMs} ms</span>
          </div>
        </div>

        <div>
          <span className="text-zinc-500 block text-[10px] uppercase tracking-wider">Session ID</span>
          <span className="text-emerald-300 font-extrabold truncate block">{sessionId}</span>
        </div>

        <div className="grid grid-cols-2 gap-2 py-1.5 border-y border-white/5">
          <div>
            <span className="text-zinc-500 block text-[10px]">Pipeline Stage</span>
            <span className="text-amber-400 font-bold text-[11px]">{stage}</span>
          </div>

          <div>
            <span className="text-zinc-500 block text-[10px]">IPC Frequency</span>
            <span className="text-zinc-300 font-bold text-[11px]">
              {isPerformanceMode ? '2 msgs/sec (500ms)' : '4 msgs/sec (250ms)'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div>
            <span className="text-zinc-500 block text-[10px]">Metadata Workers</span>
            <span className="text-rose-400 font-bold">{metadataWorkers}</span>
          </div>

          <div>
            <span className="text-zinc-500 block text-[10px]">Thumb Workers</span>
            <span className="text-purple-400 font-bold">{thumbnailWorkers}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div>
            <span className="text-zinc-500 block text-[10px]">Discovered / Meta</span>
            <span className="text-zinc-300 font-semibold">{scanProgress.videosFound || 0} / {scanProgress.metadataProcessed || 0}</span>
          </div>

          <div>
            <span className="text-zinc-500 block text-[10px]">DB Batches</span>
            <span className="text-emerald-400 font-semibold">{scanProgress.dbWritesCount || 0} writes</span>
          </div>
        </div>

        {scanProgress.stallInfo?.isStalled30s && (
          <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[10px]">
            ⚠️ Stall detected: {scanProgress.stallInfo.filePath.split('\\').pop()}
          </div>
        )}

        <div className="pt-2 text-[10px] text-zinc-500 border-t border-white/5 text-center">
          Press <kbd className="px-1 py-0.5 bg-zinc-800 rounded border border-zinc-700 text-zinc-300">Ctrl+Shift+D</kbd> to hide
        </div>
      </div>
    </div>
  );
};
