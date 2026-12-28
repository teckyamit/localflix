import React, { useState, useEffect } from 'react';
import { Copy, Trash2, FolderOpen, Play, ShieldAlert, CheckCircle2, X } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import type { MediaItem } from '../../stores/useMediaStore';

interface DuplicateReasonItem {
  label: string;
  matched: boolean;
}

interface DuplicatePairItem {
  id: string;
  confidenceScore: number;
  detectionLevel: number;
  reasons: DuplicateReasonItem[];
  originalVideo: MediaItem;
  duplicateVideo: MediaItem;
}

export interface DuplicateDetectionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DuplicateDetectionModal: React.FC<DuplicateDetectionModalProps> = ({ isOpen, onClose }) => {
  const { playVideo } = usePlayerStore();
  const [duplicates, setDuplicates] = useState<DuplicatePairItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeActionId, setActiveActionId] = useState<string | null>(null);

  const loadDuplicates = async () => {
    setLoading(true);
    try {
      if (window.api?.getDuplicates) {
        const res = await window.api.getDuplicates();
        setDuplicates((res as DuplicatePairItem[]) || []);
      }
    } catch (e) {
      console.error('Failed to scan duplicates', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadDuplicates();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAction = async (
    pairId: string,
    action: 'play_original' | 'play_duplicate' | 'reveal_original' | 'reveal_duplicate' | 'delete_duplicate' | 'ignore',
    originalId: string,
    duplicateId: string
  ) => {
    if(action==='delete_duplicate' && !window.confirm('Remove this duplicate from the library? The original file will stay on disk.'))return;
    setActiveActionId(pairId);
    try {
      if (action === 'play_original') {
        const item = duplicates.find((d) => d.id === pairId)?.originalVideo;
        if (item) playVideo(item);
      } else if (action === 'play_duplicate') {
        const item = duplicates.find((d) => d.id === pairId)?.duplicateVideo;
        if (item) playVideo(item);
      } else if (window.api?.resolveDuplicateAction) {
        await window.api.resolveDuplicateAction({
          pairId,
          action,
          originalId,
          duplicateId
        });
        setDuplicates((prev) => prev.filter((d) => d.id !== pairId));
      }
    } catch (e) {
      console.error('Duplicate action failed', e);
    } finally {
      setActiveActionId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-6">
      <div className="relative w-full max-w-4xl max-h-[85vh] bg-zinc-950 border border-white/10 rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-white/10 bg-zinc-900/50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400">
              <Copy className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Smart Duplicate Detection</h2>
              <p className="text-xs text-zinc-400">
                Multi-level engine (SHA-256 Hash, File Size, Duration, Name & Folder similarity)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content list */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-zinc-400 gap-3">
              <ShieldAlert className="w-8 h-8 text-rose-400 animate-pulse" />
              <p className="text-sm font-medium">Scanning library for duplicate files...</p>
            </div>
          ) : duplicates.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-zinc-400 gap-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-400" />
              <h3 className="text-base font-bold text-white">No Duplicates Found</h3>
              <p className="text-xs text-zinc-400 max-w-md text-center">
                Your video library is clean! All files appear to be unique.
              </p>
            </div>
          ) : (
            duplicates.map((pair) => (
              <div
                key={pair.id}
                className="bg-zinc-900/60 border border-white/10 rounded-xl p-4 space-y-3 hover:border-white/20 transition-all"
              >
                <div className="flex items-center justify-between border-b border-white/5 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20">
                      {pair.confidenceScore}% Confidence
                    </span>
                    <span className="text-xs text-zinc-400">Detection Level {pair.detectionLevel}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {pair.reasons.map((r, idx: number) => (
                      <span
                        key={idx}
                        className={`text-[10px] px-2 py-0.5 rounded font-mono ${
                          r.matched
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                            : 'bg-zinc-800 text-zinc-500 line-through'
                        }`}
                      >
                        {r.matched ? '✔' : '✖'} {r.label}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs">
                  {/* Original File */}
                  <div className="p-3 bg-zinc-950/80 rounded-lg border border-emerald-500/20 space-y-1.5">
                    <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
                      Original File
                    </span>
                    <p className="font-semibold text-white truncate">{pair.originalVideo.title}</p>
                    <p className="text-[11px] text-zinc-400 truncate">{pair.originalVideo.filePath}</p>
                    <div className="flex items-center gap-2 text-[10px] text-zinc-400 pt-1">
                      <button
                        onClick={() =>
                          handleAction(pair.id, 'play_original', pair.originalVideo.id, pair.duplicateVideo.id)
                        }
                        className="flex items-center gap-1 px-2 py-1 rounded bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 transition-colors"
                      >
                        <Play className="w-3 h-3" /> Play
                      </button>
                      <button
                        onClick={() =>
                          handleAction(pair.id, 'reveal_original', pair.originalVideo.id, pair.duplicateVideo.id)
                        }
                        className="flex items-center gap-1 px-2 py-1 rounded bg-white/5 text-zinc-300 hover:bg-white/10 transition-colors"
                      >
                        <FolderOpen className="w-3 h-3" /> Reveal
                      </button>
                    </div>
                  </div>

                  {/* Duplicate File */}
                  <div className="p-3 bg-zinc-950/80 rounded-lg border border-rose-500/20 space-y-1.5">
                    <span className="text-[10px] font-bold text-rose-400 uppercase tracking-wider">
                      Duplicate File
                    </span>
                    <p className="font-semibold text-white truncate">{pair.duplicateVideo.title}</p>
                    <p className="text-[11px] text-zinc-400 truncate">{pair.duplicateVideo.filePath}</p>
                    <div className="flex items-center justify-between pt-1 text-[10px]">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() =>
                            handleAction(pair.id, 'play_duplicate', pair.originalVideo.id, pair.duplicateVideo.id)
                          }
                          className="flex items-center gap-1 px-2 py-1 rounded bg-rose-500/20 text-rose-400 hover:bg-rose-500/30 transition-colors"
                        >
                          <Play className="w-3 h-3" /> Play
                        </button>
                        <button
                          onClick={() =>
                            handleAction(pair.id, 'reveal_duplicate', pair.originalVideo.id, pair.duplicateVideo.id)
                          }
                          className="flex items-center gap-1 px-2 py-1 rounded bg-white/5 text-zinc-300 hover:bg-white/10 transition-colors"
                        >
                          <FolderOpen className="w-3 h-3" /> Reveal
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() =>
                            handleAction(pair.id, 'ignore', pair.originalVideo.id, pair.duplicateVideo.id)
                          }
                          className="px-2 py-1 rounded bg-zinc-800 text-zinc-400 hover:bg-zinc-700 transition-colors"
                        >
                          Ignore
                        </button>
                        <button
                          onClick={() =>
                            handleAction(pair.id, 'delete_duplicate', pair.originalVideo.id, pair.duplicateVideo.id)
                          }
                          disabled={activeActionId === pair.id}
                          className="flex items-center gap-1 px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white transition-colors"
                        >
                          <Trash2 className="w-3 h-3" /> Remove
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
