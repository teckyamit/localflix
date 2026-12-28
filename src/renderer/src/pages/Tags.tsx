import { formatByteSize } from '../../../shared/format';
import { useState, useEffect, useMemo } from 'react';
import {
  Tag as TagIcon,
  Plus,
  Trash2,
  Search,
  X,
  Edit2,
  FolderOpen,
  Play,
  Heart,
  Palette,
  ArrowRightLeft,
  PieChart,
  ListFilter,
  CheckSquare,
  ChevronDown,
  Info,
  Layers,
  Star,
  SlidersHorizontal
} from 'lucide-react';
import { useMediaStore, type MediaItem, type LibraryTag } from '../stores/useMediaStore';
import { useToastStore } from '../stores/useToastStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import { parseFileName } from '../utils/mediaUtils';
import MediaCard from '../components/MediaCard';
import MetricCard from '../components/common/MetricCard';

// 12 Premium Lightroom/Plex-inspired color themes
export const TAG_THEMES = [
  { id: 'red', label: 'Crimson', bg: 'bg-red-500/10 hover:bg-red-500/20', text: 'text-red-400', border: 'border-red-500/20', dotBg: 'bg-red-500', hex: '#ef4444' },
  { id: 'blue', label: 'Royal Blue', bg: 'bg-blue-500/10 hover:bg-blue-500/20', text: 'text-blue-400', border: 'border-blue-500/20', dotBg: 'bg-blue-500', hex: '#3b82f6' },
  { id: 'emerald', label: 'Emerald', bg: 'bg-emerald-500/10 hover:bg-emerald-500/20', text: 'text-emerald-400', border: 'border-emerald-500/20', dotBg: 'bg-emerald-500', hex: '#10b981' },
  { id: 'amber', label: 'Amber Gold', bg: 'bg-amber-500/10 hover:bg-amber-500/20', text: 'text-amber-400', border: 'border-amber-500/20', dotBg: 'bg-amber-500', hex: '#f59e0b' },
  { id: 'purple', label: 'Amethyst', bg: 'bg-purple-500/10 hover:bg-purple-500/20', text: 'text-purple-400', border: 'border-purple-500/20', dotBg: 'bg-purple-500', hex: '#8b5cf6' },
  { id: 'pink', label: 'Orchid Pink', bg: 'bg-pink-500/10 hover:bg-pink-500/20', text: 'text-pink-400', border: 'border-pink-500/20', dotBg: 'bg-pink-500', hex: '#ec4899' },
  { id: 'cyan', label: 'Sky Cyan', bg: 'bg-cyan-500/10 hover:bg-cyan-500/20', text: 'text-cyan-400', border: 'border-cyan-500/20', dotBg: 'bg-cyan-500', hex: '#06b6d4' },
  { id: 'orange', label: 'Sunset Orange', bg: 'bg-orange-500/10 hover:bg-orange-500/20', text: 'text-orange-400', border: 'border-orange-500/20', dotBg: 'bg-orange-550', hex: '#f97316' },
  { id: 'indigo', label: 'Indigo', bg: 'bg-indigo-500/10 hover:bg-indigo-500/20', text: 'text-indigo-400', border: 'border-indigo-500/20', dotBg: 'bg-indigo-500', hex: '#6366f1' },
  { id: 'rose', label: 'Rose Red', bg: 'bg-rose-500/10 hover:bg-rose-500/20', text: 'text-rose-400', border: 'border-rose-500/20', dotBg: 'bg-rose-505', hex: '#f43f5e' },
  { id: 'teal', label: 'Ocean Teal', bg: 'bg-teal-500/10 hover:bg-teal-500/20', text: 'text-teal-400', border: 'border-teal-500/20', dotBg: 'bg-teal-500', hex: '#0d9488' },
  { id: 'violet', label: 'Grape Violet', bg: 'bg-violet-500/10 hover:bg-violet-500/20', text: 'text-violet-400', border: 'border-violet-500/20', dotBg: 'bg-violet-550', hex: '#7c3aed' }
];

export function getCustomTagTheme(tagId: string, tagName: string): typeof TAG_THEMES[0] {
  const storedColors = typeof localStorage !== 'undefined' ? localStorage.getItem('tag-colors') : null;
  if (storedColors) {
    try {
      const parsed = JSON.parse(storedColors);
      const colorId = parsed[tagId];
      if (colorId) {
        const matched = TAG_THEMES.find(t => t.id === colorId);
        if (matched) return matched;
      }
    } catch (e) {
      console.error('Failed to parse tag-colors from localStorage', e);
    }
  }

  let hash = 0;
  for (let i = 0; i < tagName.length; i++) {
    hash = tagName.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % TAG_THEMES.length;
  return TAG_THEMES[index];
}

export function setCustomTagColor(tagId: string, colorId: string) {
  if (typeof localStorage === 'undefined') return;
  const storedColors = localStorage.getItem('tag-colors') || '{}';
  try {
    const parsed = JSON.parse(storedColors);
    parsed[tagId] = colorId;
    localStorage.setItem('tag-colors', JSON.stringify(parsed));
  } catch (e) {
    console.error('Failed to save tag color', e);
  }
}

export function getTagStyles(tagName: string) {
  return getCustomTagTheme('dummy-id', tagName);
}

export default function Tags() {
  const {
    tags,
    mediaItems,
    fetchTags,
    fetchLibrary,
    createTag,
    deleteTag,
    bulkTag,
    toggleFavorite,
    linkTag,
    unlinkTag
  } = useMediaStore();

  const addToast = useToastStore((state) => state.addToast);
  const playVideo = usePlayerStore((state) => state.playVideo);

  // Search filter inputs
  const [mediaSearch, setMediaSearch] = useState('');
  const [manageSearch, setManageSearch] = useState('');

  // Active filters & status pill selection
  const [selectedFilters, setSelectedFilters] = useState<string[]>([]);
  const [activePillFilter, setActivePillFilter] = useState<'all' | 'tagged' | 'untagged' | 'favorites' | 'recent'>('all');

  // Input states for new tag creation
  const [newTagName, setNewTagName] = useState('');
  const [newTagColorId, setNewTagColorId] = useState<string>('red');
  const [isNewCategoryOpen, setIsNewCategoryOpen] = useState(false);
  
  // Selection/Bulk assignment states
  const [selectedVideoIds, setSelectedVideoIds] = useState<string[]>([]);
  const [bulkTagNamesInput, setBulkTagNamesInput] = useState('');
  const [bulkSelectedTagIds, setBulkSelectedTagIds] = useState<string[]>([]);

  // Modals & Popovers
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const [contextMenuTag, setContextMenuTag] = useState<LibraryTag | null>(null);
  
  const [mediaContextMenuVideo, setMediaContextMenuVideo] = useState<MediaItem | null>(null);
  const [mediaContextMenuPosition, setMediaContextMenuPosition] = useState<{ x: number; y: number } | null>(null);

  // Detail Inspector Modal state
  const [inspectVideo, setInspectVideo] = useState<MediaItem | null>(null);

  // Sub-modals for Category Actions
  const [isRenameOpen, setIsRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [isMergeOpen, setIsMergeOpen] = useState(false);
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [isColorOpen, setIsColorOpen] = useState(false);
  const [isAssignTagsOpen, setIsAssignTagsOpen] = useState(false);
  
  // Single-video quick tag assignment trigger
  const [activeQuickTagVideoId, setActiveQuickTagVideoId] = useState<string | null>(null);

  // Collapsible Statistics Cards State
  const [isStatsExpanded, setIsStatsExpanded] = useState<boolean>(() => {
    return typeof localStorage !== 'undefined' ? localStorage.getItem('tags-stats-expanded') !== 'false' : true;
  });

  useEffect(() => {
    fetchTags();
    fetchLibrary();
  }, [fetchTags, fetchLibrary]);

  // Context menu dismissal handler
  useEffect(() => {
    const handleClose = () => {
      setTimeout(() => {
        setContextMenuTag(null);
        setMediaContextMenuVideo(null);
        setMediaContextMenuPosition(null);
      }, 50);
    };
    window.addEventListener('click', handleClose);
    return () => window.removeEventListener('click', handleClose);
  }, []);

  const handleToggleStatsExpand = () => {
    const next = !isStatsExpanded;
    setIsStatsExpanded(next);
    localStorage.setItem('tags-stats-expanded', String(next));
  };

  const handleCreateCategorySubmit = async () => {
    if (!newTagName.trim()) return;
    const tagName = newTagName.trim();
    await createTag(tagName);
    
    // Set selected color theme for newly created tag
    const updatedTags = useMediaStore.getState().tags;
    const createdTagObj = updatedTags.find(t => t.name.toLowerCase() === tagName.toLowerCase());
    if (createdTagObj) {
      setCustomTagColor(createdTagObj.id, newTagColorId);
    }
    
    addToast(`Category "${tagName}" created successfully.`, 'success');
    setNewTagName('');
    setIsNewCategoryOpen(false);
  };

  const handleDeleteTag = async (id: string, name: string) => {
    if (confirm(`Are you sure you want to delete category "${name}"? This removes it from all videos.`)) {
      await deleteTag(id);
      addToast(`Category "${name}" deleted.`, 'success');
      setSelectedFilters(prev => prev.filter(f => f !== name));
    }
  };

  const handleRenameSubmit = async () => {
    if (!contextMenuTag || !renameValue.trim()) return;
    const oldName = contextMenuTag.name;
    const newName = renameValue.trim();

    try {
      await createTag(newName);
      const videoIds = contextMenuTag.videos?.map((vt) => vt.videoId) || [];
      if (videoIds.length > 0) {
        await bulkTag(videoIds, [newName]);
      }
      await deleteTag(contextMenuTag.id);

      const colorId = (typeof localStorage !== 'undefined') ? JSON.parse(localStorage.getItem('tag-colors') || '{}')[contextMenuTag.id] : null;
      if (colorId) {
        const updatedTags = useMediaStore.getState().tags;
        const newTagObj = updatedTags.find(t => t.name.toLowerCase() === newName.toLowerCase());
        if (newTagObj) {
          const parsed = JSON.parse(localStorage.getItem('tag-colors') || '{}');
          parsed[newTagObj.id] = colorId;
          delete parsed[contextMenuTag.id];
          localStorage.setItem('tag-colors', JSON.stringify(parsed));
        }
      }

      await fetchTags();
      await fetchLibrary();
      setSelectedFilters(prev => prev.map(f => f === oldName ? newName : f));

      addToast(`Renamed category "${oldName}" to "${newName}".`, 'success');
      setIsRenameOpen(false);
    } catch (err) {
      console.error(err);
      addToast('Failed to rename category.', 'error');
    }
  };

  const handleMergeSubmit = async () => {
    if (!contextMenuTag || !mergeTargetId) return;
    const targetTag = tags.find(t => t.id === mergeTargetId);
    if (!targetTag) return;

    const sourceTagName = contextMenuTag.name;
    const videoIds = contextMenuTag.videos?.map((vt) => vt.videoId) || [];

    try {
      if (videoIds.length > 0) {
        await bulkTag(videoIds, [targetTag.name]);
      }
      await deleteTag(contextMenuTag.id);
      await fetchTags();
      await fetchLibrary();
      setSelectedFilters(prev => prev.filter(f => f !== sourceTagName));

      addToast(`Merged "${sourceTagName}" into "${targetTag.name}".`, 'success');
      setIsMergeOpen(false);
      setMergeTargetId('');
    } catch (err) {
      console.error(err);
      addToast('Failed to merge categories.', 'error');
    }
  };

  const handleColorSelect = (colorId: string) => {
    if (!contextMenuTag) return;
    setCustomTagColor(contextMenuTag.id, colorId);
    addToast(`Updated color for "${contextMenuTag.name}".`, 'info');
    setIsColorOpen(false);
  };

  const toggleFilter = (tagName: string) => {
    setSelectedFilters((prev) =>
      prev.includes(tagName) ? prev.filter((n) => n !== tagName) : [...prev, tagName]
    );
  };

  // Combined video source display list inside catalog grid
  const displayedVideos = useMemo(() => {
    let list = mediaItems;
    
    if (activePillFilter === 'tagged') {
      list = mediaItems.filter(item => item.tags && item.tags.length > 0);
    } else if (activePillFilter === 'untagged') {
      list = mediaItems.filter(item => !item.tags || item.tags.length === 0);
    } else if (activePillFilter === 'favorites') {
      list = mediaItems.filter(item => Boolean(item.favorites));
    } else if (activePillFilter === 'recent') {
      list = [...mediaItems].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    }

    if (selectedFilters.length > 0) {
      list = list.filter((item) =>
        selectedFilters.every((filterName) =>
          item.tags?.some((vt) => vt.tag.name.toLowerCase() === filterName.toLowerCase())
        )
      );
    }

    if (!mediaSearch.trim()) return list;
    return list.filter((item) => {
      const cleanTitle = parseFileName(item.title || item.fileName || '').title;
      return cleanTitle.toLowerCase().includes(mediaSearch.toLowerCase()) || 
             item.filePath.toLowerCase().includes(mediaSearch.toLowerCase());
    });
  }, [mediaItems, activePillFilter, selectedFilters, mediaSearch]);

  const toggleVideoSelection = (id: string) => {
    setSelectedVideoIds((prev) =>
      prev.includes(id) ? prev.filter((vid) => vid !== id) : [...prev, id]
    );
  };

  const toggleAllVideos = () => {
    if (selectedVideoIds.length === displayedVideos.length) {
      setSelectedVideoIds([]);
    } else {
      setSelectedVideoIds(displayedVideos.map((v) => v.id));
    }
  };

  const handleBulkAssignSubmit = async () => {
    const rawInputTags = bulkTagNamesInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const selectedTagNamesFromBoxes = tags
      .filter((t) => bulkSelectedTagIds.includes(t.id))
      .map((t) => t.name);

    const combinedTagNames = Array.from(
      new Set([...rawInputTags, ...selectedTagNamesFromBoxes])
    );

    if (combinedTagNames.length === 0 || selectedVideoIds.length === 0) return;

    await bulkTag(selectedVideoIds, combinedTagNames);
    addToast(`Successfully assigned tags to ${selectedVideoIds.length} video(s).`, 'success');
    setSelectedVideoIds([]);
    setBulkTagNamesInput('');
    setBulkSelectedTagIds([]);
    setIsAssignTagsOpen(false);
  };

  const handleBulkRemoveTags = async () => {
    if (selectedVideoIds.length === 0 || selectedFilters.length === 0) return;
    for (const videoId of selectedVideoIds) {
      const videoItem = mediaItems.find((m) => m.id === videoId);
      if (videoItem && videoItem.tags) {
        for (const vt of videoItem.tags) {
          if (selectedFilters.some((f) => f.toLowerCase() === vt.tag.name.toLowerCase())) {
            await unlinkTag(videoId, vt.tag.id);
          }
        }
      }
    }
    await fetchTags();
    await fetchLibrary();
    addToast(`Removed selected tags from ${selectedVideoIds.length} video(s).`, 'info');
  };

  const stats = useMemo(() => {
    const totalTags = tags.length;
    const totalTaggedItems = mediaItems.filter((i) => i.tags && i.tags.length > 0).length;
    const unusedTags = tags.filter((t) => !t.videos || t.videos.length === 0).length;
    const sorted = [...tags].sort((a, b) => (b.videos?.length || 0) - (a.videos?.length || 0));
    const mostUsed = sorted.length > 0 && sorted[0].videos && sorted[0].videos.length > 0 ? sorted[0] : null;

    return { totalTags, totalTaggedItems, unusedTags, mostUsed };
  }, [tags, mediaItems]);

  const handleMediaContextMenu = (e: React.MouseEvent, video: MediaItem) => {
    e.preventDefault();
    setMediaContextMenuVideo(video);
    setMediaContextMenuPosition({ x: e.clientX, y: e.clientY });
  };

  // Split visible ribbon tags vs overflow tags
  const VISIBLE_TAG_LIMIT = 6;
  const visibleRibbonTags = tags.slice(0, VISIBLE_TAG_LIMIT);
  const overflowRibbonTags = tags.slice(VISIBLE_TAG_LIMIT);

  const managedTagList = useMemo(() => {
    if (!manageSearch.trim()) return tags;
    const q = manageSearch.toLowerCase();
    return tags.filter((t) => t.name.toLowerCase().includes(q));
  }, [tags, manageSearch]);

  return (
    <div className="flex-1 bg-app-bg text-app-text flex flex-col h-full overflow-hidden select-none font-sans relative">
      
      {/* Header Banner */}
      <div className="px-8 py-5 border-b border-app-border flex items-center justify-between shrink-0 bg-app-bg/80 backdrop-blur-md">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-app-text font-sans">Tags Workspace</h1>
          <p className="text-xs text-app-text-muted mt-0.5 font-medium">Organize, categorize and filter your media library using color themes.</p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleToggleStatsExpand}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-app-surface hover:bg-app-card border border-app-border text-app-text-secondary hover:text-app-text rounded-xl text-xs font-bold transition-all"
            title={isStatsExpanded ? 'Hide Statistics' : 'Show Statistics'}
          >
            <PieChart className="w-3.5 h-3.5 text-app-text-muted" />
            <span>Statistics</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isStatsExpanded ? '' : '-rotate-90'}`} />
          </button>
        </div>
      </div>

      {/* Collapsible Statistics Row */}
      {isStatsExpanded && (
        <div className="px-8 py-3 bg-[#121212]/80 border-b border-zinc-900 shrink-0 grid grid-cols-2 sm:grid-cols-4 gap-4 animate-fade-in">
          <MetricCard
            title="Total Tags"
            value={stats.totalTags}
            icon={TagIcon}
            variant="emerald"
          />
          <MetricCard
            title="Tagged Media"
            value={stats.totalTaggedItems}
            icon={Layers}
            variant="blue"
          />
          <MetricCard
            title="Unused Tags"
            value={stats.unusedTags}
            icon={CheckSquare}
            variant="amber"
          />
          <MetricCard
            title="Top Category"
            value={stats.mostUsed ? `${stats.mostUsed.name} (${stats.mostUsed.videos?.length})` : 'None'}
            icon={Star}
            variant="purple"
          />
        </div>
      )}

      {/* HORIZONTAL CATEGORY RIBBON */}
      <div className="px-8 py-3.5 bg-app-surface border-b border-app-border flex items-center justify-between gap-4 shrink-0 overflow-x-auto scrollbar-none">
        <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-x-auto scrollbar-none py-1">
          <span className="text-xs font-extrabold text-app-text-muted uppercase tracking-wider flex items-center gap-1.5 shrink-0 mr-1">
            <TagIcon className="w-3.5 h-3.5 text-accent" />
            Categories ({tags.length})
          </span>

          {tags.length === 0 ? (
            <div className="flex items-center gap-3 py-1 text-xs font-bold text-app-text-muted">
              <span>🏷 No Categories Yet. Create your first custom category.</span>
            </div>
          ) : (
            visibleRibbonTags.map((tag) => {
              const isSelected = selectedFilters.includes(tag.name);
              const theme = getCustomTagTheme(tag.id, tag.name);
              const count = tag.videos?.length || 0;

              return (
                <button
                  key={tag.id}
                  onClick={() => toggleFilter(tag.name)}
                  className={`px-3.5 py-1.8 rounded-full text-xs font-bold transition-all flex items-center gap-2 shrink-0 border ${
                    isSelected
                      ? `${theme.bg} ${theme.border} ${theme.text} ring-2 ring-accent shadow-md`
                      : 'bg-app-card hover:bg-app-card-hover text-app-text-secondary border-app-card-border'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${theme.dotBg}`} />
                  <span>{tag.name}</span>
                  <span className="text-[10px] font-extrabold text-app-text-muted bg-app-bg/50 px-1.5 py-0.2 rounded-md">
                    {count}
                  </span>
                </button>
              );
            })
          )}

          {/* +X More Overflow Button */}
          {overflowRibbonTags.length > 0 && (
            <button
              onClick={() => setIsDrawerOpen(true)}
              className="px-3.5 py-1.8 rounded-full text-xs font-bold bg-app-card hover:bg-app-card-hover text-app-text-secondary border border-app-card-border shrink-0 transition-colors"
            >
              +{overflowRibbonTags.length} More
            </button>
          )}
        </div>

        {/* Action Controls: + New Category & Manage */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setIsNewCategoryOpen(true)}
            className="px-3.5 py-1.8 rounded-xl text-xs font-bold bg-accent hover:opacity-90 text-white flex items-center gap-1.5 transition-all shadow-md active:scale-95"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
            <span>New Category</span>
          </button>

          <button
            onClick={() => setIsManageOpen(true)}
            className="px-3.5 py-1.8 rounded-xl text-xs font-bold bg-app-surface hover:bg-app-card text-app-text-secondary border border-app-border flex items-center gap-1.5 transition-all active:scale-95"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-app-text-muted" />
            <span>Manage</span>
          </button>
        </div>
      </div>

      {/* MAIN WORKSPACE BODY & FULL-WIDTH MOVIE GRID */}
      <main className="flex-1 bg-app-bg flex flex-col min-h-0 overflow-y-auto p-8 space-y-4 select-none">
        
        {/* Status Filter Pills Bar & Search Input */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-2 border-b border-app-border shrink-0">
          {/* Status Pills */}
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none py-1">
            {[
              { id: 'all', label: `All (${mediaItems.length})` },
              { id: 'tagged', label: `Tagged (${stats.totalTaggedItems})` },
              { id: 'untagged', label: `Untagged (${mediaItems.length - stats.totalTaggedItems})` },
              { id: 'favorites', label: `Favorites (${mediaItems.filter(i => Boolean(i.favorites)).length})` },
              { id: 'recent', label: 'Recently Added' },
            ].map((pill) => {
              const active = activePillFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  onClick={() => setActivePillFilter(pill.id as typeof activePillFilter)}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all whitespace-nowrap border ${
                    active
                      ? 'bg-accent text-white border-transparent shadow-md'
                      : 'bg-app-surface hover:bg-app-card text-app-text-muted hover:text-app-text border-app-border'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {/* Media Search input */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-zinc-550 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search media..."
              value={mediaSearch}
              onChange={(e) => setMediaSearch(e.target.value)}
              className="w-full bg-[#141414] border border-zinc-850 rounded-xl pl-9 pr-7 py-1.8 text-xs text-white placeholder-zinc-650 focus:outline-none focus:border-red-655 transition-all font-semibold"
            />
            {mediaSearch && (
              <button onClick={() => setMediaSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-550 hover:text-white">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Active Tag Filter Chips */}
        {selectedFilters.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap text-xs font-bold pt-1">
            <span className="text-zinc-500 flex items-center gap-1">
              <ListFilter className="w-3.5 h-3.5 text-[#E50914]" />
              Active Category Filters:
            </span>
            {selectedFilters.map((filterName) => {
              const tagObj = tags.find(t => t.name.toLowerCase() === filterName.toLowerCase());
              const theme = tagObj ? getCustomTagTheme(tagObj.id, tagObj.name) : TAG_THEMES[0];
              return (
                <span
                  key={filterName}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold border ${theme.bg} ${theme.border} ${theme.text}`}
                >
                  {filterName}
                  <button onClick={() => toggleFilter(filterName)} className="hover:bg-zinc-950/20 rounded p-0.5">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              );
            })}
            <button
              onClick={() => setSelectedFilters([])}
              className="text-[10px] text-zinc-500 hover:text-white uppercase tracking-wider font-extrabold ml-2"
            >
              Clear Filters
            </button>
          </div>
        )}

        {/* FLOATING ACTION DASHBOARD FOR MULTI-SELECTION */}
        {selectedVideoIds.length > 0 && (
          <div className="bg-[#151515] border border-red-955/50 px-6 py-3 rounded-2xl shadow-2xl flex items-center justify-between gap-4 animate-fade-in shrink-0">
            <div className="flex items-center gap-3">
              <span className="w-2.5 h-2.5 rounded-full bg-[#E50914] animate-pulse" />
              <span className="text-xs font-black text-white uppercase tracking-wider font-sans">
                Selected: {selectedVideoIds.length} {selectedVideoIds.length === 1 ? 'movie' : 'movies'}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={() => setIsAssignTagsOpen(true)}
                className="bg-[#E50914] hover:bg-red-600 active:scale-95 text-white px-4 py-1.8 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-md"
              >
                <Palette className="w-3.5 h-3.5" />
                <span>Assign Tags</span>
              </button>

              {selectedFilters.length > 0 && (
                <button
                  onClick={handleBulkRemoveTags}
                  className="bg-[#101010] hover:bg-zinc-900 border border-zinc-800 text-red-400 px-3.5 py-1.8 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Tags</span>
                </button>
              )}

              <button
                onClick={toggleAllVideos}
                className="text-xs text-zinc-300 hover:text-white font-bold px-3 py-1.8 hover:bg-zinc-900 border border-zinc-800 rounded-xl transition-colors"
              >
                {selectedVideoIds.length === displayedVideos.length ? 'Deselect All' : `Select All (${displayedVideos.length})`}
              </button>

              <button
                onClick={() => setSelectedVideoIds([])}
                className="text-xs text-zinc-400 hover:text-white font-bold px-3 py-1.8 hover:bg-zinc-900 rounded-xl transition-colors"
              >
                Clear Selection
              </button>
            </div>
          </div>
        )}

        {/* Media Grid (Using Shared MediaCard component across 4-6 columns) */}
        <div className="flex-1 overflow-y-auto min-h-0 scrollbar-thin">
          {displayedVideos.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center p-8 border border-dashed border-zinc-850 rounded-3xl bg-zinc-950/20">
              <FolderOpen className="w-12 h-12 text-zinc-800 mb-4 stroke-1" />
              <h4 className="text-sm font-bold text-zinc-400">No Matching Media</h4>
              <p className="text-xs text-zinc-600 max-w-xs mt-1 leading-relaxed">No video files match the active tags filter, search query, or status filter.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-6 pb-20">
              {displayedVideos.map((video) => {
                const isChecked = selectedVideoIds.includes(video.id);
                return (
                  <MediaCard
                    key={video.id}
                    item={video}
                    onSelect={(item) => setInspectVideo(item)}
                    isSelected={isChecked}
                    onToggleSelect={() => toggleVideoSelection(video.id)}
                    onQuickTag={() => setActiveQuickTagVideoId(video.id)}
                    onContextMenu={(e, item) => handleMediaContextMenu(e, item)}
                  />
                );
              })}
            </div>
          )}
        </div>

      </main>

      {/* NEW CATEGORY COMPACT MODAL */}
      {isNewCategoryOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4 shadow-2xl animate-fade-in">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Create Learning Category</h3>
              <button onClick={() => setIsNewCategoryOpen(false)} className="text-zinc-500 hover:text-white"><X className="w-4 h-4" /></button>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] text-zinc-400 font-extrabold uppercase tracking-wider block">Suggested Learning Presets</label>
              <div className="flex flex-wrap gap-1.5">
                {['Programming', 'Data Analysis', 'AI & ML', 'Networking', 'Projects', 'Interview Prep', 'Assignments', 'Revision'].map((preset) => (
                  <button
                    key={preset}
                    onClick={() => setNewTagName(preset)}
                    className="px-2.5 py-1 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-semibold text-zinc-300 rounded-lg transition-colors"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] text-zinc-500 font-extrabold uppercase tracking-wider block">Category Name</label>
              <input
                type="text"
                placeholder="e.g. Programming, Machine Learning, Assignments..."
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleCreateCategorySubmit()}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-red-600 font-semibold"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] text-zinc-500 font-extrabold uppercase tracking-wider block">Color Theme</label>
              <div className="grid grid-cols-4 gap-2 max-h-36 overflow-y-auto p-1 scrollbar-thin">
                {TAG_THEMES.map((theme) => (
                  <button
                    key={theme.id}
                    onClick={() => setNewTagColorId(theme.id)}
                    className={`p-2 rounded-lg border flex flex-col items-center gap-1 transition-all ${
                      newTagColorId === theme.id ? `${theme.bg} ${theme.border} ring-2 ring-red-500` : 'bg-zinc-950 border-zinc-850'
                    }`}
                  >
                    <span className={`w-3 h-3 rounded-full ${theme.dotBg}`} />
                    <span className="text-[9px] font-bold text-zinc-300">{theme.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2 justify-end text-xs font-bold pt-2">
              <button onClick={() => setIsNewCategoryOpen(false)} className="px-4 py-2 bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white rounded-xl">Cancel</button>
              <button onClick={handleCreateCategorySubmit} className="px-4 py-2 bg-[#E50914] text-white rounded-xl">Create Category</button>
            </div>
          </div>
        </div>
      )}

      {/* MANAGE CATEGORIES MODAL */}
      {isManageOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4 shadow-2xl flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-white">Manage Categories</h3>
                <p className="text-xs text-zinc-400">Rename, recolor, merge, or delete custom categories.</p>
              </div>
              <button onClick={() => setIsManageOpen(false)} className="text-zinc-500 hover:text-white"><X className="w-5 h-5" /></button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search categories..."
                value={manageSearch}
                onChange={(e) => setManageSearch(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-9 pr-4 py-2 text-xs text-white focus:outline-none focus:border-red-600 font-semibold"
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 scrollbar-thin">
              {managedTagList.map((tag) => {
                const theme = getCustomTagTheme(tag.id, tag.name);
                const count = tag.videos?.length || 0;

                return (
                  <div key={tag.id} className="p-3 bg-zinc-950 border border-zinc-850 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className={`w-3.5 h-3.5 rounded-full ${theme.dotBg}`} />
                      <span className="text-xs font-bold text-white">{tag.name}</span>
                      <span className="text-[10px] font-extrabold text-zinc-500 bg-zinc-900 border border-zinc-800 px-2 py-0.5 rounded">
                        {count} {count === 1 ? 'file' : 'files'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setContextMenuTag(tag);
                          setRenameValue(tag.name);
                          setIsRenameOpen(true);
                        }}
                        className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg text-xs flex items-center gap-1"
                        title="Rename Category"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          setContextMenuTag(tag);
                          setIsColorOpen(true);
                        }}
                        className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg text-xs flex items-center gap-1"
                        title="Change Color Theme"
                      >
                        <Palette className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          setContextMenuTag(tag);
                          setIsMergeOpen(true);
                        }}
                        className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg text-xs flex items-center gap-1"
                        title="Merge Category into..."
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteTag(tag.id, tag.name)}
                        className="p-1.5 text-red-500 hover:text-red-400 hover:bg-red-950/30 rounded-lg text-xs"
                        title="Delete Category"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-2">
              <button onClick={() => setIsManageOpen(false)} className="px-4 py-2 bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white text-xs font-bold rounded-xl">Done</button>
            </div>
          </div>
        </div>
      )}

      {/* OVERFLOW CATEGORIES DRAWER MODAL */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4 shadow-2xl flex flex-col max-h-[80vh]">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">All Categories ({tags.length})</h3>
              <button onClick={() => setIsDrawerOpen(false)} className="text-zinc-500 hover:text-white"><X className="w-4 h-4" /></button>
            </div>

            <div className="flex flex-wrap gap-2 max-h-96 overflow-y-auto p-2 bg-zinc-950 border border-zinc-850 rounded-xl scrollbar-thin">
              {tags.map((tag) => {
                const isSelected = selectedFilters.includes(tag.name);
                const theme = getCustomTagTheme(tag.id, tag.name);
                const count = tag.videos?.length || 0;

                return (
                  <button
                    key={tag.id}
                    onClick={() => {
                      toggleFilter(tag.name);
                      setIsDrawerOpen(false);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 ${
                      isSelected ? `${theme.bg} ${theme.border} ${theme.text} ring-2 ring-red-500` : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full ${theme.dotBg}`} />
                    <span>{tag.name}</span>
                    <span className="text-[10px] text-zinc-500 font-extrabold">({count})</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* RENAME TAG MODAL */}
      {isRenameOpen && contextMenuTag && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">Rename Category</h3>
            <input
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-red-600 font-bold"
            />
            <div className="flex gap-2 justify-end text-xs font-bold pt-2">
              <button onClick={() => setIsRenameOpen(false)} className="px-4 py-2 bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white rounded-xl">Cancel</button>
              <button onClick={handleRenameSubmit} className="px-4 py-2 bg-[#E50914] text-white rounded-xl">Save</button>
            </div>
          </div>
        </div>
      )}

      {/* MERGE TAG MODAL */}
      {isMergeOpen && contextMenuTag && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">Merge &quot;{contextMenuTag.name}&quot; into...</h3>
            <select
              value={mergeTargetId}
              onChange={(e) => setMergeTargetId(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-red-600 font-bold"
            >
              <option value="">Select target category...</option>
              {tags.filter(t => t.id !== contextMenuTag.id).map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
            <div className="flex gap-2 justify-end text-xs font-bold pt-2">
              <button onClick={() => setIsMergeOpen(false)} className="px-4 py-2 bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white rounded-xl">Cancel</button>
              <button onClick={handleMergeSubmit} className="px-4 py-2 bg-[#E50914] text-white rounded-xl">Merge Categories</button>
            </div>
          </div>
        </div>
      )}

      {/* COLOR PICKER MODAL */}
      {isColorOpen && contextMenuTag && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">Customize Color Theme</h3>
            <div className="grid grid-cols-4 gap-3">
              {TAG_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  onClick={() => handleColorSelect(theme.id)}
                  className={`p-3 rounded-xl border flex flex-col items-center gap-1.5 transition-all ${theme.bg} ${theme.border}`}
                >
                  <span className={`w-4 h-4 rounded-full ${theme.dotBg}`} />
                  <span className={`text-[10px] font-bold ${theme.text}`}>{theme.label}</span>
                </button>
              ))}
            </div>
            <div className="flex justify-end text-xs font-bold pt-2">
              <button onClick={() => setIsColorOpen(false)} className="px-4 py-2 bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white rounded-xl">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* ASSIGN TAGS MODAL */}
      {isAssignTagsOpen && selectedVideoIds.length > 0 && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">Assign Tags ({selectedVideoIds.length} videos)</h3>
            
            <div className="space-y-2">
              <label className="text-[10px] text-zinc-500 font-extrabold uppercase tracking-wider block">Existing Categories</label>
              <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto p-2 bg-zinc-950 border border-zinc-850 rounded-xl">
                {tags.map((t) => {
                  const active = bulkSelectedTagIds.includes(t.id);
                  const theme = getCustomTagTheme(t.id, t.name);
                  return (
                    <button
                      key={t.id}
                      onClick={() => {
                        setBulkSelectedTagIds(prev => prev.includes(t.id) ? prev.filter(id => id !== t.id) : [...prev, t.id]);
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold border transition-all ${
                        active ? `${theme.bg} ${theme.border} ${theme.text} ring-2 ring-red-500` : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      {t.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] text-zinc-500 font-extrabold uppercase tracking-wider block">New Categories (comma-separated)</label>
              <input
                type="text"
                placeholder="e.g. Action, 4K, Favorites"
                value={bulkTagNamesInput}
                onChange={(e) => setBulkTagNamesInput(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-red-655 font-semibold"
              />
            </div>

            <div className="flex gap-2 justify-end text-xs font-bold pt-2">
              <button onClick={() => setIsAssignTagsOpen(false)} className="px-4 py-2 bg-zinc-950 border border-zinc-850 text-zinc-400 hover:text-white rounded-xl">Cancel</button>
              <button onClick={handleBulkAssignSubmit} className="px-4 py-2 bg-[#E50914] text-white rounded-xl">Apply Tags</button>
            </div>
          </div>
        </div>
      )}

      {/* SINGLE-VIDEO QUICK TAG POPUP */}
      {activeQuickTagVideoId && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                Manage Tags for &quot;{parseFileName(mediaItems.find(v => v.id === activeQuickTagVideoId)?.title || '').title}&quot;
              </h3>
              <button onClick={() => setActiveQuickTagVideoId(null)} className="text-zinc-500 hover:text-white"><X className="w-4 h-4" /></button>
            </div>

            <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto p-2 bg-zinc-950 border border-zinc-850 rounded-xl">
              {tags.map((t) => {
                const vid = mediaItems.find(v => v.id === activeQuickTagVideoId);
                const hasTag = vid?.tags?.some(vt => vt.tag.id === t.id);
                const theme = getCustomTagTheme(t.id, t.name);

                return (
                  <button
                    key={t.id}
                    onClick={async () => {
                      if (hasTag) {
                        await unlinkTag(activeQuickTagVideoId, t.id);
                      } else {
                        await linkTag(activeQuickTagVideoId, t.id);
                      }
                      await fetchLibrary();
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-bold border transition-all ${
                      hasTag ? `${theme.bg} ${theme.border} ${theme.text} ring-2 ring-red-500` : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MEDIA RIGHT-CLICK CONTEXT MENU */}
      {mediaContextMenuVideo && mediaContextMenuPosition && (
        <div
          style={{ top: mediaContextMenuPosition.y, left: mediaContextMenuPosition.x }}
          className="fixed z-50 bg-zinc-900 border border-zinc-850 rounded-xl shadow-2xl p-1.5 space-y-1 w-48 text-xs animate-fade-in"
        >
          <button
            onClick={() => {
              playVideo(mediaContextMenuVideo);
              setMediaContextMenuVideo(null);
            }}
            className="w-full px-3 py-2 rounded-lg text-left hover:bg-zinc-800 text-zinc-300 hover:text-white flex items-center gap-2 font-bold"
          >
            <Play className="w-3.5 h-3.5 text-red-500 fill-red-500" />
            Play Video
          </button>
          <button
            onClick={() => {
              toggleFavorite(mediaContextMenuVideo.id);
              setMediaContextMenuVideo(null);
            }}
            className="w-full px-3 py-2 rounded-lg text-left hover:bg-zinc-800 text-zinc-300 hover:text-white flex items-center gap-2 font-bold"
          >
            <Heart className={`w-3.5 h-3.5 ${mediaContextMenuVideo.favorites ? 'text-red-500 fill-red-500' : 'text-zinc-400'}`} />
            {mediaContextMenuVideo.favorites ? 'Remove Favorite' : 'Add Favorite'}
          </button>
          <button
            onClick={() => {
              setActiveQuickTagVideoId(mediaContextMenuVideo.id);
              setMediaContextMenuVideo(null);
            }}
            className="w-full px-3 py-2 rounded-lg text-left hover:bg-zinc-800 text-zinc-300 hover:text-white flex items-center gap-2 font-bold"
          >
            <TagIcon className="w-3.5 h-3.5 text-zinc-400" />
            Manage Tags...
          </button>
          <button
            onClick={() => {
              setInspectVideo(mediaContextMenuVideo);
              setMediaContextMenuVideo(null);
            }}
            className="w-full px-3 py-2 rounded-lg text-left hover:bg-zinc-800 text-zinc-300 hover:text-white flex items-center gap-2 font-bold"
          >
            <Info className="w-3.5 h-3.5 text-zinc-400" />
            Inspect Details
          </button>
        </div>
      )}

      {/* INSPECT DETAILS MODAL */}
      {inspectVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4 shadow-2xl">
            <button
              onClick={() => setInspectVideo(null)}
              className="absolute top-4 right-4 text-zinc-500 hover:text-white p-1 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-xl font-black text-white font-sans">
              {parseFileName(inspectVideo.title || inspectVideo.fileName).title}
            </h2>
            <div className="space-y-2 text-xs text-zinc-400 font-mono bg-zinc-950 p-4 rounded-xl border border-zinc-850 truncate">
              <div><span className="text-zinc-600 font-bold uppercase block text-[9px]">File Path</span> {inspectVideo.filePath}</div>
              <div><span className="text-zinc-600 font-bold uppercase block text-[9px]">File Size</span> {formatByteSize(inspectVideo.fileSize)}</div>
            </div>
            <div className="flex justify-end gap-2 text-xs font-bold pt-2">
              <button
                onClick={() => {
                  playVideo(inspectVideo);
                  setInspectVideo(null);
                }}
                className="bg-[#E50914] text-white px-4 py-2 rounded-xl flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                Play Video
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
