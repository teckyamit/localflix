import {scanDisplay} from '../../../../shared/scan-progress';
import React from 'react';
import { useMediaStore } from '../../stores/useMediaStore';
import { Play, Pause, X, FolderSearch, Film, FileText, Image as ImageIcon, Loader2 } from 'lucide-react';

export const ScanProgressOverlay: React.FC = () => {
  const { isScanning, scanProgress, pauseScan, resumeScan, cancelScan } = useMediaStore();

  if (!isScanning && scanProgress.status !== 'PAUSED') {
    return null;
  }

  const status = scanProgress.status || (isScanning ? 'SCANNING' : 'IDLE');
  const foldersScanned = scanProgress.foldersScanned || 0;
  const videosFound = scanProgress.videosFound || scanProgress.total || 0;
  const metadataProcessed = scanProgress.metadataProcessed || scanProgress.current || 0;
  const thumbnailsGenerated = scanProgress.thumbnailsGenerated || 0;
  const currentFile = scanProgress.file || 'Scanning filesystem...';

  const display=scanDisplay(scanProgress);

  return (
    <div className="fixed bottom-6 right-6 z-50 w-96 rounded-2xl bg-zinc-950/90 p-5 shadow-2xl backdrop-blur-xl border border-white/10 text-white transition-all duration-300 animate-in fade-in slide-in-from-bottom-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-4">
        <div className="flex items-center gap-3">
          <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500">
            {status === 'PAUSED' ? (
              <Pause className="w-5 h-5" />
            ) : (
              <Loader2 className="w-5 h-5 animate-spin" />
            )}
          </div>
          <div>
            <h4 className="font-semibold text-sm tracking-tight text-white flex items-center gap-2">
              Media Indexer
              <span
                className={`text-[10px] uppercase font-bold tracking-widest px-2 py-0.5 rounded-full ${
                  status === 'PAUSED'
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                    : 'bg-rose-500/20 text-rose-400 border border-rose-500/30 animate-pulse'
                }`}
              >
                {display.label}
              </span>
            </h4>
            <p className="text-xs text-zinc-400 font-mono truncate max-w-[180px]" title={currentFile}>
              {currentFile}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5">
          {status === 'PAUSED' ? (
            <button
              onClick={() => resumeScan()}
              title="Resume Scan"
              className="p-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/30 transition-colors"
            >
              <Play className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={() => pauseScan()}
              title="Pause Scan"
              className="p-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 border border-amber-500/30 transition-colors"
            >
              <Pause className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={() => cancelScan()}
            title="Cancel Scan"
            className="p-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-400 border border-rose-500/30 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mb-4">
        <div className="flex justify-between items-center text-xs text-zinc-400 mb-1.5">
          <span>{display.text}</span>
          <span className="font-semibold font-mono text-rose-400">{display.percentText}</span>
        </div>
        <div className="h-2 w-full bg-zinc-800 rounded-full overflow-hidden p-0.5 border border-white/5">
          <div
            className="h-full bg-gradient-to-r from-rose-600 via-rose-500 to-pink-500 rounded-full transition-all duration-300"
            style={{ width: `${display.percent ?? 0}%` }}
          />
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white/[0.03] border border-white/5">
          <FolderSearch className="w-4 h-4 text-blue-400 shrink-0" />
          <div className="truncate">
            <div className="text-[10px] text-zinc-400">Folders</div>
            <div className="font-semibold text-zinc-200 font-mono">{foldersScanned.toLocaleString()}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white/[0.03] border border-white/5">
          <Film className="w-4 h-4 text-purple-400 shrink-0" />
          <div className="truncate">
            <div className="text-[10px] text-zinc-400">Discovered</div>
            <div className="font-semibold text-zinc-200 font-mono">{videosFound.toLocaleString()}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white/[0.03] border border-white/5">
          <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="truncate">
            <div className="text-[10px] text-zinc-400">Metadata</div>
            <div className="font-semibold text-zinc-200 font-mono">{metadataProcessed.toLocaleString()}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white/[0.03] border border-white/5">
          <ImageIcon className="w-4 h-4 text-amber-400 shrink-0" />
          <div className="truncate">
            <div className="text-[10px] text-zinc-400">Thumbnails</div>
            <div className="font-semibold text-zinc-200 font-mono">{thumbnailsGenerated.toLocaleString()} new · {scanProgress.cacheHits??0} cached · {display.failed} failed · {display.skipped} skipped</div>
          </div>
        </div>
      </div>
    </div>
  );
};
