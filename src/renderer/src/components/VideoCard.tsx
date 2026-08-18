import React, { useState, useEffect } from 'react';
import { Play } from 'lucide-react';
import { VideoRecord } from '../App';
import { cleanMovieTitle } from '../utils/mediaUtils';
import MediaArtwork from './common/MediaArtwork';

interface VideoCardProps {
  video: VideoRecord;
  onPlay: (video: VideoRecord) => void;
  formatBytes: (bytes: number) => string;
}

export const VideoCard: React.FC<VideoCardProps> = ({ video, onPlay }) => {
  const [localThumbnail, setLocalThumbnail] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    if (video.id && video.path && window.api?.getThumbnail) {
      window.api.getThumbnail(video.id, video.path).then((thumbPath) => {
        if (isMounted && thumbPath) {
          setLocalThumbnail(thumbPath);
        }
      }).catch(() => {});
    }
    return () => {
      isMounted = false;
    };
  }, [video.id, video.path]);

  const extClean = video.extension ? video.extension.replace('.', '').toUpperCase() : 'VIDEO';
  const displayTitle = cleanMovieTitle(video.title);

  return (
    <div
      onClick={() => onPlay(video)}
      className="relative flex-none w-40 sm:w-44 h-60 sm:h-64 rounded-2xl overflow-hidden group cursor-pointer border border-zinc-805 bg-zinc-900 transition-all duration-300 select-none shadow-xl hover:scale-105 hover:border-zinc-700 hover:shadow-2xl"
    >
      {/* Background Media Artwork */}
      <MediaArtwork
        src={localThumbnail}
        title={video.title}
        className="absolute inset-0 w-full h-full"
        aspectRatio="fill"
        showBadges={false}
      />

      {/* Top Right File Extension Badge */}
      <div className="absolute top-2.5 right-2.5 z-10 pointer-events-none">
        <span className="text-[9px] font-extrabold tracking-wider bg-zinc-900/90 text-zinc-400 border border-zinc-850 px-1.5 py-0.5 rounded uppercase shadow-md">
          {extClean}
        </span>
      </div>

      {/* Play Hover Action */}
      <div className="absolute inset-0 z-20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-black/45 backdrop-blur-[1px]">
        <button
          onClick={(e) => {
            e.stopPropagation();
            onPlay(video);
          }}
          className="p-3.5 rounded-full bg-red-605 hover:bg-red-505 text-white shadow-xl shadow-red-600/25 hover:scale-110 active:scale-95 transition-transform"
          title="Play Video"
        >
          <Play className="w-5 h-5 fill-white ml-0.5" />
        </button>
      </div>

      {/* Bottom Title Area */}
      <div className="absolute bottom-3 left-0 right-0 px-3 z-10 flex flex-col items-start text-left pointer-events-none group-hover:opacity-0 transition-opacity duration-300">
        <div className="w-full bg-gradient-to-t from-zinc-955 via-zinc-955/75 to-transparent absolute inset-0 -top-12 -bottom-3 -left-3 -right-3 -z-10" />
        <h3 className="font-bold text-xs sm:text-sm leading-snug text-zinc-150 line-clamp-2" title={displayTitle}>
          {displayTitle}
        </h3>
      </div>

      {/* Bottom Red Accent Line */}
      <div className="absolute bottom-0 left-0 right-0 h-1 rounded-b-2xl bg-zinc-800 group-hover:bg-red-650 transition-all duration-300 z-30" />
    </div>
  );
};
