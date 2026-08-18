import { Trash2, AlertTriangle, ShieldAlert, Loader2, CheckCircle2 } from 'lucide-react';

export interface RemovalProgressInfo {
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

interface LibraryRemovalModalProps {
  removalInfo: RemovalProgressInfo | null;
  onCancelScanAndRemove: () => void;
  onCloseModal: () => void;
}

export const LibraryRemovalModal: React.FC<LibraryRemovalModalProps> = ({
  removalInfo,
  onCancelScanAndRemove,
  onCloseModal,
}) => {
  if (!removalInfo || removalInfo.stage === 'IDLE' || removalInfo.stage === 'COMPLETED') {
    return null;
  }

  const isPromptingScan = removalInfo.stage === 'PROMPT_ACTIVE_SCAN';
  const isFailed = removalInfo.stage === 'FAILED';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 sm:p-6 animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg rounded-3xl bg-zinc-950 border border-white/10 p-6 sm:p-8 shadow-2xl text-white">
        {/* Active Scan Prompt View */}
        {isPromptingScan ? (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 shrink-0">
                <ShieldAlert className="w-7 h-7 animate-bounce" />
              </div>
              <div>
                <h3 className="text-lg font-bold tracking-tight text-white">Active Scan in Progress</h3>
                <p className="text-xs text-zinc-400 mt-1 font-mono truncate max-w-xs" title={removalInfo.folderPath}>
                  {removalInfo.folderPath}
                </p>
              </div>
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed bg-amber-500/5 border border-amber-500/20 p-4 rounded-2xl">
              An active background scan is currently indexing files in this folder. Deleting the library while workers are active will interrupt scan operations safely.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-2">
              <button
                onClick={onCloseModal}
                className="px-4 py-2.5 text-xs font-semibold text-zinc-400 hover:text-white rounded-xl bg-white/5 hover:bg-white/10 transition-colors"
              >
                Cancel Action
              </button>

              <button
                onClick={onCancelScanAndRemove}
                className="flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-500 text-white transition-colors shadow-lg shadow-rose-600/20"
              >
                <Trash2 className="w-4 h-4" />
                Cancel Scan & Remove Library
              </button>
            </div>
          </div>
        ) : isFailed ? (
          /* Removal Failure View */
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 shrink-0">
                <AlertTriangle className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Library Removal Failed</h3>
                <p className="text-xs text-rose-400 mt-0.5">{removalInfo.error || 'An unexpected error occurred.'}</p>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={onCloseModal}
                className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white transition-colors"
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : (
          /* Live Removal Progress View */
          <div className="space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Removing Library...</h3>
                  <p className="text-xs text-zinc-400 font-mono truncate max-w-xs" title={removalInfo.folderPath}>
                    {removalInfo.folderPath}
                  </p>
                </div>
              </div>
            </div>

            {/* Progress Bar & Status Text */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-300">{removalInfo.stepMessage}</span>
                <span className="font-mono text-rose-400 font-bold">{removalInfo.progressPercent}%</span>
              </div>

              <div className="h-3 w-full bg-zinc-900 rounded-full overflow-hidden p-0.5 border border-white/5">
                <div
                  className="h-full bg-gradient-to-r from-rose-600 via-rose-500 to-pink-500 rounded-full transition-all duration-300"
                  style={{ width: `${removalInfo.progressPercent}%` }}
                />
              </div>
            </div>

            {/* Stage Steps Indicator */}
            <div className="grid grid-cols-2 gap-2 text-[11px] font-mono pt-2">
              <div className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                removalInfo.progressPercent >= 25 ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' : 'bg-white/[0.02] border-white/5 text-zinc-500'
              }`}>
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Workers Stopped</span>
              </div>

              <div className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                removalInfo.progressPercent >= 60 ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' : 'bg-white/[0.02] border-white/5 text-zinc-500'
              }`}>
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Cleaning Metadata</span>
              </div>

              <div className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                removalInfo.progressPercent >= 80 ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' : 'bg-white/[0.02] border-white/5 text-zinc-500'
              }`}>
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Deleting Thumbnails</span>
              </div>

              <div className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                removalInfo.progressPercent >= 95 ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' : 'bg-white/[0.02] border-white/5 text-zinc-500'
              }`}>
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Refreshing Library</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
