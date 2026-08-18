import React from 'react';
import { VideoRecord } from '../App';

interface BottomPlayerProps {
  video: VideoRecord | null;
  onOpenFullPlayer: () => void;
  onClosePlayer: () => void;
  formatBytes: (b: number) => string;
}

export const BottomPlayer: React.FC<BottomPlayerProps> = ({
  video,
  onOpenFullPlayer,
  onClosePlayer,
  formatBytes,
}) => {
  if (!video) return null;

  const extClean = video.extension ? video.extension.replace('.', '').toUpperCase() : 'VIDEO';

  return (
    <div className="h-16 bg-zinc-950 border-t border-zinc-800/80 px-6 flex items-center justify-between z-30 select-none shrink-0 shadow-2xl">
      {/* Currently Playing Track Info */}
      <div className="flex items-center space-x-3 min-w-0 max-w-md">
        <div
          onClick={onOpenFullPlayer}
          className="w-10 h-10 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-red-600 flex items-center justify-center text-red-500 font-bold text-sm cursor-pointer shrink-0 transition-colors shadow-md"
          title="Open Fullscreen Player"
        >
          ▶
        </div>

        <div className="min-w-0">
          <div className="flex items-center space-x-2">
            <h4
              onClick={onOpenFullPlayer}
              className="font-bold text-xs text-white truncate cursor-pointer hover:text-red-400 transition-colors"
              title={video.title}
            >
              {video.title}
            </h4>
            <span className="text-[9px] font-bold bg-zinc-800 text-zinc-400 border border-zinc-700 px-1 py-0.2 rounded shrink-0">
              {extClean}
            </span>
          </div>
          <p className="text-[10px] text-zinc-500 font-mono truncate" title={video.path}>
            {video.path}
          </p>
        </div>
      </div>

      {/* Mini-Player Quick Controls */}
      <div className="flex items-center space-x-4">
        <span className="text-xs text-zinc-400 font-medium hidden sm:inline">{formatBytes(video.size)}</span>

        <button
          onClick={onOpenFullPlayer}
          className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white font-bold text-xs rounded-lg transition-colors shadow-md shadow-red-600/20 flex items-center space-x-1.5"
        >
          <span>⤢</span>
          <span>Full Player</span>
        </button>

        <button
          onClick={onClosePlayer}
          className="text-zinc-500 hover:text-white p-1 text-xs font-bold transition-colors"
          title="Stop & Close Player"
        >
          ✕
        </button>
      </div>
    </div>
  );
};
