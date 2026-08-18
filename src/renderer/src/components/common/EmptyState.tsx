import { FolderPlus, Heart, ListPlus, Film, Clock, PlayCircle, BarChart2, GraduationCap, Sparkles } from 'lucide-react';
import { useProfileStore } from '../../stores/useProfileStore';
import { getProfileConfig } from '../../config/profileConfig';

export type EmptyStateType = 'library' | 'playlists' | 'favorites' | 'history' | 'continue' | 'statistics' | 'search';

interface EmptyStateProps {
  type: EmptyStateType;
  title?: string;
  description?: string;
  actionText?: string;
  onAction?: () => void;
}

export default function EmptyState({ type, title, description, actionText, onAction }: EmptyStateProps) {
  const activeProfile = useProfileStore((state) => state.activeProfile);
  const profileConfig = getProfileConfig(activeProfile);

  const isEdu = profileConfig.branding.type === 'education';
  const isKids = profileConfig.branding.type === 'kids';

  const defaults = {
    library: {
      icon: FolderPlus,
      title: isEdu ? 'No course folders cataloged yet.' : 'No media has been added yet.',
      description: isEdu ? 'Add a folder target containing your course modules or lectures.' : 'Add a folder target containing your local videos to build your offline streaming catalog.',
      actionText: 'Add Folder Target',
    },
    playlists: {
      icon: ListPlus,
      title: isEdu ? "You haven't created any course playlists." : "You haven't created any playlists.",
      description: isEdu ? 'Create playlists to organize courses into structured learning paths.' : 'Create playlists to group videos by genre, topic, series, or personal favorites.',
      actionText: 'Create Playlist',
    },
    favorites: {
      icon: Heart,
      title: isEdu ? 'No favorite courses yet.' : 'No favorite videos yet.',
      description: isEdu ? 'Click the Heart icon on any course or lesson to save it to your Favorites.' : 'Click the Heart icon on any video card or player controls to save it to your Favorites.',
      actionText: 'Browse Catalog',
    },
    history: {
      icon: Clock,
      title: isEdu ? "You haven't studied anything yet." : "You haven't watched anything yet.",
      description: isEdu ? 'Start watching course lectures to build your learning progress and track study time.' : 'Start playing movies or series to build your watch history and track progress.',
      actionText: 'Browse Catalog',
    },
    continue: {
      icon: PlayCircle,
      title: isEdu ? 'Start a course to see it here.' : 'Start watching a video to see it here.',
      description: isEdu ? 'Your unfinished lessons will automatically appear here so you can resume learning anytime.' : 'Your unfinished video streams will automatically appear here so you can resume anytime.',
      actionText: 'Browse Catalog',
    },
    statistics: {
      icon: BarChart2,
      title: 'Statistics will appear after importing media.',
      description: isEdu ? 'Scan course folders to calculate module counts, storage usage, and track study time.' : 'Scan local media folders to calculate video counts, storage usage, and view playback analytics.',
      actionText: 'Configure Folders',
    },
    search: {
      icon: isEdu ? GraduationCap : isKids ? Sparkles : Film,
      title: isEdu ? 'No matching courses found' : 'No matching videos found',
      description: isEdu ? 'Try searching by a different course title, tag, resolution filter, or folder path.' : 'Try searching by a different title, tag, resolution filter, or folder path.',
      actionText: 'Clear Search',
    },
  };

  const current = defaults[type] || defaults.library;
  const Icon = current.icon;

  const containerBg = isEdu
    ? 'bg-emerald-600/10 border-emerald-500/20 text-emerald-400'
    : isKids
    ? 'bg-amber-600/10 border-amber-500/20 text-amber-400'
    : 'bg-red-600/10 border-red-500/20 text-red-500';

  const buttonBg = isEdu
    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
    : isKids
    ? 'bg-amber-600 hover:bg-amber-700 text-white'
    : 'bg-red-600 hover:bg-red-700 text-white';

  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center animate-fade-in">
      <div className={`w-20 h-20 rounded-3xl border flex items-center justify-center mb-6 shadow-2xl ${containerBg}`}>
        <Icon className="w-10 h-10 stroke-[1.5]" />
      </div>

      <h3 className="text-2xl font-extrabold font-outfit text-white mb-2 tracking-tight">
        {title || current.title}
      </h3>
      
      <p className="text-zinc-400 max-w-md text-sm leading-relaxed mb-8">
        {description || current.description}
      </p>

      {onAction && (
        <button
          onClick={onAction}
          className={`font-semibold text-xs px-6 py-3 rounded-xl transition-all shadow-lg hover:scale-105 active:scale-95 flex items-center gap-2 ${buttonBg}`}
        >
          {actionText || current.actionText}
        </button>
      )}
    </div>
  );
}
