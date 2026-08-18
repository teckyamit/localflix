import React, { useState, useEffect } from 'react';
import { useMediaStore } from '../../stores/useMediaStore';
import { Activity, Play, Pause, Maximize2, Zap, Clock, ShieldAlert, CheckCircle2 } from 'lucide-react';

const formatSize = (bytes: number): string => {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
};

const formatDuration = (ms: number): string => {
  if (!ms || ms <= 0) return '0s';
  const totalSecs = Math.floor(ms / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
};

const GlobalTaskManagerWidgetComponent: React.FC = () => {
  const { isScanning, scanProgress, pauseScan, resumeScan, setIsDashboardOpen } = useMediaStore();

  const [dismissedSessionId, setDismissedSessionId] = useState<string | null>(null);
  const [isFadingOut, setIsFadingOut] = useState(false);

  const status = scanProgress.status || (isScanning ? 'SCANNING' : 'IDLE');
  const sessionId = scanProgress.sessionId || 'active_session';
  const isCompleted = status === 'COMPLETED';

  useEffect(() => {
    let fadeTimer: NodeJS.Timeout | undefined;
    let timer: NodeJS.Timeout | undefined;

    if (isCompleted && sessionId && dismissedSessionId !== sessionId) {
      timer = setTimeout(() => {
        setIsFadingOut(true);
        fadeTimer = setTimeout(() => {
          setDismissedSessionId(sessionId);
          setIsFadingOut(false);
        }, 700);
      }, 4000);
    }

    return () => {
      if (timer) clearTimeout(timer);
      if (fadeTimer) clearTimeout(fadeTimer);
    };
  }, [isCompleted, sessionId, dismissedSessionId]);

  if (dismissedSessionId === sessionId && !isScanning && !isCompleted) {
    return null;
  }

  const isVisibleStage =
    isScanning ||
    isCompleted ||
    status === 'PAUSED' ||
    status === 'PREPARING' ||
    status === 'DISCOVERING' ||
    status === 'EXTRACTING_METADATA' ||
    status === 'GENERATING_THUMBNAILS' ||
    status === 'UPDATING_DATABASE' ||
    status === 'FINALIZING';

  if (!isVisibleStage || dismissedSessionId === sessionId) {
    return null;
  }

  const metadataProcessed = scanProgress.metadataProcessed || scanProgress.current || 0;
  const videosFound = scanProgress.videosFound || scanProgress.total || 0;
  const percent = isCompleted
    ? 100
    : videosFound > 0
    ? Math.min(99, Math.round((metadataProcessed / videosFound) * 100))
    : 0;

  const speed = scanProgress.itemsPerMinute || 0;
  const isStalled = scanProgress.stallInfo?.isStalled30s;
  const finalSummary = scanProgress.finalSummary;

  const formatEta = (ms?: number) => {
    if (!ms || ms <= 0 || !isFinite(ms)) return 'Calculating...';
    const totalSecs = Math.round(ms / 1000);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins}m ${secs}s`;
  };

  return (
    <div
      className={`fixed bottom-6 right-6 z-40 flex items-center gap-3 bg-zinc-950/95 p-3.5 pl-4 rounded-2xl border shadow-2xl backdrop-blur-xl transition-all duration-700 text-white group ${
        isCompleted
          ? 'border-emerald-500/40 bg-emerald-950/30 shadow-emerald-900/20'
          : 'border-white/10 hover:bg-zinc-950'
      } ${isFadingOut ? 'opacity-0 translate-y-4 scale-95' : 'opacity-100 animate-in fade-in slide-in-from-bottom-4'}`}
    >
      {/* Status Ring / Icon */}
      <div
        className={`relative flex items-center justify-center w-10 h-10 rounded-xl border shrink-0 ${
          isCompleted
            ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
            : status === 'PAUSED'
            ? 'bg-amber-500/10 border-amber-500/20 text-amber-400'
            : isStalled
            ? 'bg-amber-500/10 border-amber-500/20 text-amber-400'
            : 'bg-rose-500/10 border-rose-500/20 text-rose-500'
        }`}
      >
        {isCompleted ? (
          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
        ) : status === 'PAUSED' ? (
          <Pause className="w-5 h-5" />
        ) : isStalled ? (
          <ShieldAlert className="w-5 h-5 text-amber-400 animate-bounce" />
        ) : (
          <Activity className="w-5 h-5 animate-pulse" />
        )}
      </div>

      {/* Main Info */}
      <div className="flex flex-col min-w-[190px] max-w-[260px]">
        {isCompleted ? (
          <div className="space-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-emerald-400 flex items-center gap-1">
                ✓ Scan Completed
              </span>
              <span className="text-[10px] text-zinc-400 font-mono">
                {formatDuration(finalSummary?.totalDurationMs ?? scanProgress.elapsedMs ?? 0)}
              </span>
            </div>
            <p className="text-[11px] text-zinc-300 font-medium truncate">
              {(finalSummary?.totalVideosIndexed ?? videosFound).toLocaleString()} Videos Indexed • {formatSize(finalSummary?.totalSizeBytes ?? 0)}
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-tight flex items-center gap-1.5">
                <span className="capitalize">{status.toLowerCase().replace('_', ' ')}</span>
                <span className="text-[10px] font-mono text-rose-400 bg-rose-500/10 px-1.5 py-0.2 rounded border border-rose-500/20">
                  {percent}%
                </span>
              </span>
              <span className="text-[10px] text-zinc-400 font-mono flex items-center gap-1">
                <Clock className="w-2.5 h-2.5" />
                {formatEta(scanProgress.estimatedRemainingMs)}
              </span>
            </div>

            {/* Mini progress bar */}
            <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden my-1">
              <div
                className="h-full bg-gradient-to-r from-rose-600 to-pink-500 rounded-full transition-all duration-300"
                style={{ width: `${percent}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[10px] text-zinc-400 font-mono">
              <span>{metadataProcessed.toLocaleString()} / {videosFound.toLocaleString()} vids</span>
              {speed > 0 && (
                <span className="text-emerald-400 flex items-center gap-0.5">
                  <Zap className="w-2.5 h-2.5" />
                  {speed} v/min
                </span>
              )}
            </div>
          </>
        )}
      </div>

      {/* Action Controls */}
      {!isCompleted && (
        <div className="flex items-center gap-1 pl-2 border-l border-white/10">
          {status === 'PAUSED' ? (
            <button
              onClick={() => resumeScan()}
              title="Resume Scan"
              className="p-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/30 transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              onClick={() => pauseScan()}
              title="Pause Scan"
              className="p-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 border border-amber-500/30 transition-colors"
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={() => setIsDashboardOpen(true)}
            title="Open Task Dashboard"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 border border-white/10 transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

export const GlobalTaskManagerWidget = React.memo(GlobalTaskManagerWidgetComponent);
