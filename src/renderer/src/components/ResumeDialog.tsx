import React, { useMemo } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { cleanMovieTitle } from '../utils/mediaUtils';
import { useProfileStore } from '../stores/useProfileStore';
import { getProfileConfig } from '../config/profileConfig';

interface ResumeDialogProps {
  isOpen: boolean;
  videoTitle: string;
  savedPosition: number;
  onResume: () => void;
  onRestart: () => void;
}

export const ResumeDialog: React.FC<ResumeDialogProps> = ({
  isOpen,
  videoTitle,
  savedPosition,
  onResume,
  onRestart,
}) => {
  const activeProfile = useProfileStore((state) => state.activeProfile);
  const profileConfig = useMemo(() => getProfileConfig(activeProfile), [activeProfile]);
  const isStudyProfile = profileConfig.branding.type === 'education';

  if (!isOpen) return null;

  const displayTitle = cleanMovieTitle(videoTitle);

  const formatTime = (time: number) => {
    if (isNaN(time) || time <= 0) return '0:00';
    const hrs = Math.floor(time / 3600);
    const mins = Math.floor((time % 3600) / 60);
    const secs = Math.floor(time % 60);
    const formattedMins = mins.toString().padStart(2, '0');
    const formattedSecs = secs.toString().padStart(2, '0');
    return hrs > 0 ? `${hrs}:${formattedMins}:${formattedSecs}` : `${mins}:${formattedSecs}`;
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md animate-fade-in font-sans">
      <div className="w-full max-w-md p-6 bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl space-y-5 text-white">
        <div className="space-y-2">
          <span className={`text-xs font-semibold uppercase tracking-wider ${isStudyProfile ? 'text-emerald-400' : 'text-red-500'}`}>
            {profileConfig.labels.resumePlayback}
          </span>
          <h3 className="text-lg font-bold text-white truncate" title={displayTitle}>
            {displayTitle}
          </h3>
          <p className="text-sm text-zinc-400">
            {isStudyProfile ? 'You previously stopped learning at ' : 'You previously stopped watching at '}
            <span className="font-semibold text-white">{formatTime(savedPosition)}</span>.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            onClick={onResume}
            className={`flex-1 py-3 px-4 ${profileConfig.branding.primaryBtnClass} font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-2 active:scale-95`}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{isStudyProfile ? `Resume Learning from ${formatTime(savedPosition)}` : `Resume from ${formatTime(savedPosition)}`}</span>
          </button>
          
          <button
            onClick={onRestart}
            className="flex-1 py-3 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white font-semibold text-sm rounded-xl transition-all flex items-center justify-center gap-2 border border-zinc-700 active:scale-95"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{isStudyProfile ? 'Start Lesson from Beginning' : 'Play from Beginning'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ResumeDialog;
