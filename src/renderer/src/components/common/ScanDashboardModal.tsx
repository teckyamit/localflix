import {scanDisplay} from '../../../../shared/scan-progress';
import React from 'react';
import { useMediaStore } from '../../stores/useMediaStore';
import {
  X,
  Play,
  Pause,
  RefreshCw,
  Zap,
  Clock,
  FolderSearch,
  Film,
  FileText,
  Image as ImageIcon,
  Database,
  Cpu,
  ShieldAlert,
  SkipForward,
  RotateCcw,
  Wrench
} from 'lucide-react';

const ScanDashboardModalComponent: React.FC = () => {
  const {
    isDashboardOpen,
    setIsDashboardOpen,
    scanProgress,
    pauseScan,
    resumeScan,
    cancelScan,
    skipCurrentFile,
    forceRescan,
    rebuildMetadata,
    rebuildThumbnails,
    retryFailed
  } = useMediaStore();

  if (!isDashboardOpen) return null;

  const status = scanProgress.status || 'IDLE';
  const foldersScanned = scanProgress.foldersScanned || 0;
  const videosFound = scanProgress.videosFound || scanProgress.total || 0;
  const metadataProcessed = scanProgress.metadataProcessed || scanProgress.current || 0;
  const thumbnailsGenerated = scanProgress.thumbnailsGenerated || 0;
  const dbWritesCount = scanProgress.dbWritesCount || 0;
  const currentFile = scanProgress.file || 'Idle';

  const display=scanDisplay(scanProgress);
  const speed = scanProgress.itemsPerMinute || 0;
  const workerStatus = scanProgress.workerStatus || { metadataActive: 0, metadataMax: 4, thumbnailActive: 0, thumbnailMax: 2 };
  const stallInfo = scanProgress.stallInfo;

  const formatTime = (ms?: number) => {
    if (!ms || ms <= 0 || !isFinite(ms)) return '00:00';
    const totalSecs = Math.floor(ms / 1000);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const getStatusBadgeColor = (st: string) => {
    switch (st) {
      case 'PAUSED':
        return 'bg-amber-500/20 text-amber-400 border-amber-500/30';
      case 'COMPLETED':
        return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
      case 'FAILED':
      case 'CANCELLED':
        return 'bg-rose-500/20 text-rose-400 border-rose-500/30';
      default:
        return 'bg-rose-500/20 text-rose-400 border-rose-500/30 animate-pulse';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 sm:p-6 animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl bg-zinc-950 border border-white/10 p-6 sm:p-8 shadow-2xl text-white custom-scrollbar">
        {/* Header */}
        <div className="flex items-center justify-between pb-6 border-b border-white/10 mb-6">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500">
              <Cpu className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-xl font-bold tracking-tight text-white">Background Task Manager</h2>
                <span
                  className={`text-xs uppercase font-extrabold tracking-widest px-3 py-1 rounded-full border ${getStatusBadgeColor(
                    status
                  )}`}
                >
                  {display.label}
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Multi-threaded background media indexing engine & queue manager
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsDashboardOpen(false)}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stall Alert Banner */}
        {stallInfo && stallInfo.isStalled30s && (
          <div className="mb-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center gap-3">
              <ShieldAlert className="w-6 h-6 text-amber-400 shrink-0 animate-bounce" />
              <div>
                <h4 className="font-semibold text-sm text-amber-300">
                  This file is taking longer than expected ({Math.round(stallInfo.elapsedMs / 1000)}s)
                </h4>
                <p className="text-xs font-mono text-amber-200/80 truncate max-w-md" title={stallInfo.filePath}>
                  {stallInfo.filePath}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                onClick={() => skipCurrentFile()}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-amber-300 transition-colors"
              >
                <SkipForward className="w-3.5 h-3.5" />
                Skip File
              </button>

              <button
                onClick={() => resumeScan()}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 transition-colors"
              >
                Continue
              </button>
            </div>
          </div>
        )}

        {/* Main Progress Bar & ETA Header */}
        <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 mb-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <span className="text-xs text-zinc-400 uppercase tracking-wider font-semibold">{display.text}</span>
              <div className="text-2xl font-black font-mono text-white mt-0.5">{display.percentText}</div>
            </div>

            <div className="flex items-center gap-6 text-right font-mono">
              <div>
                <div className="text-[10px] text-zinc-400 uppercase">Elapsed</div>
                <div className="text-sm font-semibold text-zinc-200 flex items-center gap-1 justify-end">
                  <Clock className="w-3.5 h-3.5 text-zinc-500" />
                  {formatTime(scanProgress.elapsedMs)}
                </div>
              </div>

              <div>
                <div className="text-[10px] text-zinc-400 uppercase">Remaining ETA</div>
                <div className="text-sm font-semibold text-rose-400 flex items-center gap-1 justify-end">
                  <Clock className="w-3.5 h-3.5" />
                  {!display.thumbs&&scanProgress.estimatedRemainingMs?formatTime(scanProgress.estimatedRemainingMs):'—'}
                </div>
              </div>

              <div>
                <div className="text-[10px] text-zinc-400 uppercase">Speed</div>
                <div className="text-sm font-semibold text-emerald-400 flex items-center gap-1 justify-end">
                  <Zap className="w-3.5 h-3.5" />
                  {speed} v/min
                </div>
              </div>
            </div>
          </div>

          <div className="h-3 w-full bg-zinc-900 rounded-full overflow-hidden p-0.5 border border-white/5">
            <div
              className="h-full bg-gradient-to-r from-rose-600 via-rose-500 to-pink-500 rounded-full transition-all duration-300"
              style={{ width: `${display.percent ?? 0}%` }}
            />
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 mb-6 text-xs">
          <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/5">
            <div className="flex items-center gap-2 text-blue-400 mb-1">
              <FolderSearch className="w-4 h-4" />
              <span className="text-[10px] text-zinc-400 font-medium">Folders</span>
            </div>
            <div className="font-bold text-base text-zinc-100 font-mono">{foldersScanned.toLocaleString()}</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/5">
            <div className="flex items-center gap-2 text-purple-400 mb-1">
              <Film className="w-4 h-4" />
              <span className="text-[10px] text-zinc-400 font-medium">Videos Discovered</span>
            </div>
            <div className="font-bold text-base text-zinc-100 font-mono">{videosFound.toLocaleString()}</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/5">
            <div className="flex items-center gap-2 text-emerald-400 mb-1">
              <FileText className="w-4 h-4" />
              <span className="text-[10px] text-zinc-400 font-medium">Metadata Completed</span>
            </div>
            <div className="font-bold text-base text-zinc-100 font-mono">{metadataProcessed.toLocaleString()}</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/5">
            <div className="flex items-center gap-2 text-amber-400 mb-1">
              <ImageIcon className="w-4 h-4" />
              <span className="text-[10px] text-zinc-400 font-medium">Thumbnails</span>
            </div>
            <div className="font-bold text-base text-zinc-100 font-mono">{thumbnailsGenerated.toLocaleString()} new · {scanProgress.cacheHits??0} cached · {display.failed} failed · {display.skipped} skipped</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/5">
            <div className="flex items-center gap-2 text-cyan-400 mb-1">
              <Database className="w-4 h-4" />
              <span className="text-[10px] text-zinc-400 font-medium">DB Writes</span>
            </div>
            <div className="font-bold text-base text-zinc-100 font-mono">{dbWritesCount.toLocaleString()}</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/5">
            <div className="flex items-center gap-2 text-pink-400 mb-1">
              <Zap className="w-4 h-4" />
              <span className="text-[10px] text-zinc-400 font-medium">Throughput</span>
            </div>
            <div className="font-bold text-base text-zinc-100 font-mono">{speed} v/m</div>
          </div>
        </div>

        {/* Worker Pool Status & Current File */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          {/* Worker Status Cards */}
          <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
            <h4 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider flex items-center gap-2">
              <Cpu className="w-4 h-4 text-rose-500" />
              Worker Pools Status
            </h4>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-900 border border-white/5">
                <span className="text-zinc-300 font-medium">Metadata Worker Threads (ffprobe)</span>
                <span className="font-mono font-bold text-rose-400">
                  {workerStatus.metadataActive} / {workerStatus.metadataMax} Active
                </span>
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-900 border border-white/5">
                <span className="text-zinc-300 font-medium">Thumbnail Worker Pool (ffmpeg)</span>
                <span className="font-mono font-bold text-amber-400">
                  {workerStatus.thumbnailActive} / {workerStatus.thumbnailMax} Active
                </span>
              </div>
            </div>
          </div>

          {/* Current File Activity */}
          <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
            <h4 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
              Active File Processing
            </h4>
            <div className="p-3 rounded-xl bg-zinc-900 border border-white/5 font-mono text-xs text-zinc-300 truncate" title={currentFile}>
              {currentFile || 'No file actively executing'}
            </div>
            <div className="text-[10px] text-zinc-500 flex items-center justify-between">
              <span>Streaming file queue listener</span>
              <span>Yielding setImmediate</span>
            </div>
          </div>
        </div>

        {/* Task Control Toolbar */}
        <div className="pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          {/* Primary Controls */}
          <div className="flex items-center gap-2">
            {status === 'PAUSED' ? (
              <button
                onClick={() => resumeScan()}
                className="flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shadow-lg shadow-emerald-600/20"
              >
                <Play className="w-4 h-4 fill-white" />
                Resume Scan
              </button>
            ) : (
              <button
                onClick={() => pauseScan()}
                className="flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl bg-amber-600 hover:bg-amber-500 text-white transition-colors shadow-lg shadow-amber-600/20"
              >
                <Pause className="w-4 h-4 fill-white" />
                Pause Scan
              </button>
            )}

            <button
              onClick={() => cancelScan()}
              className="flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 text-rose-400 transition-colors"
            >
              <X className="w-4 h-4" />
              Cancel Scan
            </button>
          </div>

          {/* Maintenance & Rebuild Tools */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => forceRescan()}
              title="Ignore cache and perform full rescan"
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 text-blue-400" />
              Force Rescan
            </button>

            <button
              onClick={() => rebuildMetadata()}
              title="Force re-probing metadata for all files"
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 transition-colors"
            >
              <Wrench className="w-3.5 h-3.5 text-emerald-400" />
              Rebuild Metadata
            </button>

            <button
              onClick={() => rebuildThumbnails()}
              title="Re-generate all video poster thumbnails"
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 transition-colors"
            >
              <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
              Rebuild Thumbnails
            </button>

            {(scanProgress.failedCount || 0) > 0 && (
              <button
                onClick={() => retryFailed()}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 text-rose-300 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry Failed ({scanProgress.failedCount})
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const ScanDashboardModal = React.memo(ScanDashboardModalComponent);
