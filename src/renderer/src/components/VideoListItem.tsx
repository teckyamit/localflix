import React from 'react';
import { VideoRecord } from '../App';
import { cleanMovieTitle } from '../utils/mediaUtils';

interface VideoListItemProps {
  video: VideoRecord;
  onPlay: (video: VideoRecord) => void;
  formatBytes: (bytes: number) => string;
}

export const VideoListItem: React.FC<VideoListItemProps> = ({ video, onPlay, formatBytes }) => {
  const extClean = video.extension ? video.extension.replace('.', '').toUpperCase() : 'VIDEO';
  const displayTitle = cleanMovieTitle(video.title);

  const dateFormatted = video.createdAt
    ? new Date(video.createdAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '';

  return (
    <div className="bg-zinc-900/90 border border-zinc-800/80 hover:border-zinc-700 hover:bg-zinc-905 rounded-lg px-4 py-3 flex items-center justify-between gap-4 group transition-all duration-150">
      <div className="flex items-center space-x-3 min-w-0 flex-1">
        {/* Play icon button */}
        <button
          onClick={() => onPlay(video)}
          className="w-8 h-8 rounded-full bg-zinc-800 group-hover:bg-red-650 text-zinc-300 group-hover:text-white flex items-center justify-center text-xs transition-colors shrink-0"
          title="Play video"
        >
          ▶
        </button>

        {/* Title & path */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center space-x-2">
            <h4 className="font-semibold text-sm text-zinc-100 truncate group-hover:text-red-400 transition-colors">
              {displayTitle}
            </h4>
            <span className="text-[9px] font-bold bg-zinc-800 text-zinc-400 px-1.5 py-0.5 rounded border border-zinc-700 shrink-0">
              {extClean}
            </span>
          </div>
          <p className="text-[11px] text-zinc-500 font-mono truncate" title={video.path}>
            {video.path}
          </p>
        </div>
      </div>

      {/* Size, Date, & Play button */}
      <div className="flex items-center space-x-6 shrink-0 text-xs">
        <div className="text-right hidden sm:block">
          <span className="font-medium text-zinc-300 block">{formatBytes(video.size)}</span>
          {dateFormatted && <span className="text-[10px] text-zinc-500 block">{dateFormatted}</span>}
        </div>

        <button
          onClick={() => onPlay(video)}
          className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white font-bold rounded-md transition-colors text-xs shadow-md shadow-red-605/10"
        >
          Play
        </button>
      </div>
    </div>
  );
};
