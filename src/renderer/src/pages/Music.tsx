import { isMusic } from '../../../shared/catalog';
import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Music as MusicIcon, Search, X, FolderOpen } from 'lucide-react';
import { useMediaStore } from '../stores/useMediaStore';
import { useProfileStore } from '../stores/useProfileStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import MediaCard from '../components/MediaCard';
import EmptyState from '../components/common/EmptyState';
import CustomSelect, { SelectOption } from '../components/common/CustomSelect';
import { usePersistentSort } from '../hooks/usePersistentSort';

export default function Music() {
  const navigate = useNavigate();
  const activeProfile = useProfileStore((state) => state.activeProfile);
  const { mediaItems, fetchLibrary } = useMediaStore();
  const playVideo = usePlayerStore((state) => state.playVideo);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('All');
  const [selectedResolution, setSelectedResolution] = useState('All');
  const { sortOption: sortBy, setSortOption: setSortBy } = usePersistentSort<'name' | 'recent' | 'watched' | 'size'>(
    'music',
    'name',
    true,
    activeProfile
  );

  const sortOptions: SelectOption<'name' | 'recent' | 'watched' | 'size'>[] = useMemo(() => [
    { value: 'name', label: 'Sort: Alphabetical' },
    { value: 'recent', label: 'Sort: Recently Added' },
    { value: 'watched', label: 'Sort: Last Watched' },
    { value: 'size', label: 'Sort: File Size' },
  ], []);

  useEffect(() => {
    fetchLibrary();
  }, [fetchLibrary]);

  // Filter Music media (mediaType === 'MUSIC_VIDEO' or mediaType === 'MUSIC' or fallback)
  const musicItems = useMemo(() => {
    return mediaItems.filter(m=>activeProfile?.kind!=='study'&&m.profileId===activeProfile?.id&&isMusic(m));
  },[mediaItems,activeProfile]);

  // Compute unique genres & resolutions
  const uniqueGenres = useMemo(() => {
    const set = new Set<string>();
    musicItems.forEach((m) => {
      if (m.genre) {
        m.genre.split(',').forEach((g) => {
          const trimmed = g.trim();
          if (trimmed) set.add(trimmed);
        });
      }
    });
    return ['All', ...Array.from(set).sort()];
  }, [musicItems]);

  const uniqueResolutions = useMemo(() => {
    const set = new Set<string>();
    musicItems.forEach((m) => {
      if (m.resolution) set.add(m.resolution);
    });
    return ['All', ...Array.from(set).sort()];
  }, [musicItems]);

  // Filter & Sort
  const filteredMusic = useMemo(() => {
    let result = [...musicItems];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          (m.fileName && m.fileName.toLowerCase().includes(q))
      );
    }

    if (selectedGenre !== 'All') {
      result = result.filter(
        (m) => m.genre && m.genre.toLowerCase().includes(selectedGenre.toLowerCase())
      );
    }

    if (selectedResolution !== 'All') {
      result = result.filter((m) => m.resolution === selectedResolution);
    }

    if (sortBy === 'name') {
      result.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortBy === 'recent') {
      result.sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return dateB - dateA;
      });
    } else if (sortBy === 'watched') {
      result.sort((a, b) => {
        const dateA = a.watchHistory?.lastWatched ? new Date(a.watchHistory.lastWatched).getTime() : 0;
        const dateB = b.watchHistory?.lastWatched ? new Date(b.watchHistory.lastWatched).getTime() : 0;
        return dateB - dateA;
      });
    } else if (sortBy === 'size') {
      result.sort((a, b) => (b.fileSize || 0) - (a.fileSize || 0));
    }

    return result;
  }, [musicItems, searchQuery, selectedGenre, selectedResolution, sortBy]);

  return (
    <div className="flex-1 bg-app-bg overflow-y-auto h-full text-app-text p-8 animate-fade-in select-none">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-3">
          <div className="bg-purple-600/10 p-3 rounded-2xl text-purple-500">
            <MusicIcon className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-3xl font-extrabold font-outfit tracking-tight">Music</h1>
            <p className="text-sm text-app-text-muted mt-1">
              Browse your cataloged music videos and songs ({filteredMusic.length} of {musicItems.length} videos)
            </p>
          </div>
        </div>

        <button
          onClick={() => navigate('/library')}
          className="bg-app-surface hover:bg-app-card border border-app-border text-app-text px-4 py-2 rounded-2xl text-xs font-bold transition-all flex items-center gap-2"
        >
          <FolderOpen className="w-4 h-4 text-app-text-muted" />
          Manage Folders
        </button>
      </div>

      {/* Filter and Search Bar */}
      {musicItems.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 bg-app-surface p-4 rounded-2xl border border-app-border justify-between mb-8">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-app-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search music..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-app-card border border-app-card-border rounded-xl pl-9 pr-8 py-1.5 text-xs text-app-text placeholder:text-app-text-muted focus:outline-none focus:border-accent font-semibold"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-app-text-muted hover:text-app-text"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Genre Filter */}
            {uniqueGenres.length > 1 && (
              <CustomSelect
                options={uniqueGenres.map((g) => ({ value: g, label: `Genre: ${g}` }))}
                value={selectedGenre}
                onChange={setSelectedGenre}
              />
            )}

            {/* Resolution Filter */}
            {uniqueResolutions.length > 1 && (
              <CustomSelect
                options={uniqueResolutions.map((r) => ({ value: r, label: `Res: ${r}` }))}
                value={selectedResolution}
                onChange={setSelectedResolution}
              />
            )}
          </div>

          {/* Sort Select */}
          <CustomSelect
            options={sortOptions}
            value={sortBy}
            onChange={(val) => setSortBy(val as typeof sortBy)}
            align="right"
          />
        </div>
      )}

      {/* Grid Content */}
      {musicItems.length === 0 ? (
        <EmptyState type="library" onAction={() => navigate('/library')} />
      ) : filteredMusic.length === 0 ? (
        <div className="flex flex-col items-center justify-center border border-dashed border-app-border rounded-3xl py-20 text-app-text-muted bg-app-surface/20">
          <p className="text-sm font-bold text-app-text">No music videos match your active filters</p>
          <button
            onClick={() => {
              setSearchQuery('');
              setSelectedGenre('All');
              setSelectedResolution('All');
            }}
            className="mt-3 text-xs font-bold text-accent hover:underline"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-5">
          {filteredMusic.map((item) => (
            <MediaCard
              key={item.id}
              item={item}
              onSelect={(m) => playVideo(m)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
