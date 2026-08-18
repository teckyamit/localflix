import { useState, useEffect, useMemo } from 'react';
import { 
  Folder, Plus, Trash2, RefreshCw, Layers, HardDrive, FileText, 
  CheckCircle2, AlertTriangle, Search, X, Calendar, Play, 
  Clock
} from 'lucide-react';
import { useMediaStore } from '../stores/useMediaStore';
import { useToastStore } from '../stores/useToastStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import { cleanMovieTitle } from '../utils/mediaUtils';
import VirtualList from '../components/VirtualList';
import EmptyState from '../components/common/EmptyState';
import MediaArtwork from '../components/common/MediaArtwork';
import CustomSelect from '../components/common/CustomSelect';
import { usePersistentSort } from '../hooks/usePersistentSort';
import { AdvancedFilterPanel } from '../components/common/AdvancedFilterPanel';
import { DuplicateDetectionModal } from '../components/common/DuplicateDetectionModal';
import { LibraryHealthScannerView } from '../components/common/LibraryHealthScannerView';
import { useAdvancedFilterStore } from '../stores/useAdvancedFilterStore';

export default function Library() {
  const { 
    libraryFolders, 
    mediaItems, 
    isScanning, 
    scanProgress, 
    addFolder, 
    removeFolderSafely,
    triggerScan,
    fetchLibrary,
    toggleFolderWatcher,
    rescanFolder
  } = useMediaStore();
  
  const addToast = useToastStore((s) => s.addToast);

  const [activeTab, setActiveTab] = useState<'folders' | 'files' | 'health'>('folders');
  const [isDuplicateModalOpen, setIsDuplicateModalOpen] = useState(false);
  const [duplicateFolderModal, setDuplicateFolderModal] = useState<{ isOpen: boolean; folderPath: string }>({
    isOpen: false,
    folderPath: '',
  });
  const [scanningFolders, setScanningFolders] = useState<Set<string>>(new Set());
  const filterVideos = useAdvancedFilterStore((s) => s.filterVideos);



  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('All');
  const [selectedMediaType, setSelectedMediaType] = useState<'All' | 'MOVIE' | 'TV_SHOW' | 'MUSIC_VIDEO'>('All');
  const [selectedResolution, setSelectedResolution] = useState('All');
  const [selectedYear, setSelectedYear] = useState('All');
  const [selectedExtension, setSelectedExtension] = useState('All');
  const { sortOption: sortBy, setSortOption: setSortBy } = usePersistentSort<'name' | 'recent' | 'watched' | 'size'>(
    'library',
    'name',
    true
  );
  
  // Diagnostic view states
  const [filterDuplicatesOnly, setFilterDuplicatesOnly] = useState(false);
  const [filterMissingOnly, setFilterMissingOnly] = useState(false);
  const [fileStatus, setFileStatus] = useState<Record<string, boolean>>({});
  const [inspectVideo, setInspectVideo] = useState<any | null>(null);

  // Verify file existence on disk
  useEffect(() => {
    if (mediaItems.length > 0 && window.api?.verifyFiles) {
      window.api.verifyFiles(mediaItems.map((m) => m.id)).then((status) => {
        setFileStatus(status);
      }).catch((err) => {
        console.error('Failed to verify files:', err);
      });
    }
  }, [mediaItems]);

  // Subscribe to scan:completed events from the main process.
  // When a scan fully commits to the DB, immediately reload library + folders
  // without any fixed-delay hacks.
  useEffect(() => {
    if (!window.api?.onScanCompleted) return;
    const unsub = window.api.onScanCompleted((info) => {
      console.log(
        `[Library] scan:completed received — folderId=${info.folderId ?? 'n/a'}, count=${info.count}. Reloading library...`,
      );
      fetchLibrary();
    });
    return () => { unsub(); };
  }, [fetchLibrary]);

  const handleSelectFolder = async () => {
    console.log('[Library] handleSelectFolder — opening folder picker...');
    try {
      let folderPath: string | null = null;

      if (window.api?.selectFolder) {
        console.log('[Library]   Using Electron dialog.showOpenDialog');
        folderPath = await window.api.selectFolder();
        console.log(`[Library]   Dialog returned: ${folderPath ?? '(cancelled)'}`);
      } else if (typeof window !== 'undefined' && 'showDirectoryPicker' in window) {
        console.log('[Library]   Falling back to browser showDirectoryPicker');
        try {
          // @ts-expect-error Web directory picker API fallback for browser environment
          const handle = await window.showDirectoryPicker();
          folderPath = handle.name;
          console.log(`[Library]   showDirectoryPicker returned handle name: ${folderPath}`);
        } catch (err) {
          if ((err as Error).name === 'AbortError') {
            console.log('[Library]   showDirectoryPicker aborted by user');
            return;
          }
        }
      } else {
        console.warn('[Library]   No folder picker API available (no window.api and no showDirectoryPicker)');
      }

      // If user pressed Cancel or dialog returned null, DO NOTHING!
      if (!folderPath) {
        console.log('[Library]   Folder picker returned null — no action taken');
        return;
      }

      // Validate folder access & permissions
      if (window.api?.validateFolder) {
        console.log(`[Library]   Validating folder access for: ${folderPath}`);
        const val = await window.api.validateFolder(folderPath);
        if (!val.valid) {
          console.warn(`[Library]   Folder validation FAILED: ${val.error}`);
          addToast(val.error || 'Selected directory is invalid or inaccessible.', 'error');
          return;
        }
        console.log(`[Library]   ✓ Folder validation passed`);
      }

      // Check if folder is already added
      if (libraryFolders.some((f) => f.path === folderPath)) {
        console.log(`[Library]   Duplicate folder detected: ${folderPath}`);
        setDuplicateFolderModal({ isOpen: true, folderPath });
        return;
      }

      // Add folder to DB and trigger initial scan
      console.log(`[Library]   Adding folder and triggering scan: ${folderPath}`);
      await addFolder(folderPath);
      console.log(`[Library]   ✓ addFolder complete for: ${folderPath}`);
      addToast(`Added and started scanning folder target: ${folderPath}`, 'success');
    } catch (error) {
      console.error('[Library] handleSelectFolder FAILED:', error);
      addToast(`Folder selection error: ${(error as Error).message}`, 'error');
    }
  };

  const handleManualScan = async (folderId: string) => {
    if (scanningFolders.has(folderId)) {
      console.log(`[Library] handleManualScan — scan already in progress for id=${folderId}, ignoring`);
      return;
    }
    setScanningFolders((prev) => new Set(prev).add(folderId));
    const folder = libraryFolders.find((f) => f.id === folderId);
    const folderName = folder ? folder.name : 'folder';
    console.log(`[Library] handleManualScan — rescanning "${folderName}" (id=${folderId})`);
    try {
      const res = await rescanFolder(folderId);
      if (res && !res.success) {
        console.error(`[Library] Rescan FAILED for "${folderName}": ${res.error}`);
        addToast(`Scan failed for “${folderName}”: ${res.error || 'Folder path does not exist on disk.'}`, 'error');
      } else {
        console.log(`[Library] ✓ Rescan complete for "${folderName}" — ${res?.count ?? 'n/a'} file(s) in library`);
        addToast(`Scan complete for “${folderName}”. Library has been refreshed.`, 'success');
      }
    } finally {
      setScanningFolders((prev) => { const next = new Set(prev); next.delete(folderId); return next; });
    }
  };

  // Dynamically computed unique genres
  const uniqueGenres = useMemo(() => {
    const genres = new Set<string>();
    mediaItems.forEach((m) => {
      if (m.genre) {
        m.genre.split(',').forEach((g: string) => {
          const trimmed = g.trim();
          if (trimmed) genres.add(trimmed);
        });
      }
    });
    return ['All', ...Array.from(genres)];
  }, [mediaItems]);

  // Dynamically computed unique resolutions
  const uniqueResolutions = useMemo(() => {
    const resolutions = new Set<string>();
    mediaItems.forEach((m) => {
      if (m.resolution && m.resolution !== 'Unknown') {
        resolutions.add(m.resolution);
      }
    });
    return ['All', ...Array.from(resolutions)];
  }, [mediaItems]);

  // Dynamically computed unique years
  const uniqueYears = useMemo(() => {
    const years = new Set<string>();
    mediaItems.forEach((m) => {
      if (m.year) {
        years.add(String(m.year));
      }
    });
    return ['All', ...Array.from(years).sort((a, b) => b.localeCompare(a))];
  }, [mediaItems]);

  // Dynamically computed unique file extensions
  const uniqueExtensions = useMemo(() => {
    const extensions = new Set<string>();
    mediaItems.forEach((m) => {
      if (m.filePath) {
        const ext = m.filePath.split('.').pop()?.toLowerCase();
        if (ext) extensions.add(ext);
      }
    });
    return ['All', ...Array.from(extensions).map((e) => e.toUpperCase())];
  }, [mediaItems]);

  // Duplicate items detection
  const duplicates = useMemo(() => {
    const counts: Record<string, number> = {};
    mediaItems.forEach((item) => {
      const key = item.title.toLowerCase();
      counts[key] = (counts[key] || 0) + 1;
    });
    return mediaItems.filter((item) => counts[item.title.toLowerCase()] > 1);
  }, [mediaItems]);

  // Missing items count
  const missingCount = useMemo(() => {
    return Object.values(fileStatus).filter((status) => status === false).length;
  }, [fileStatus]);

  // Filtered & Sorted items for list view
  const filteredAndSortedItems = useMemo(() => {
    // Exclude audio/music files from the movies library list
    let result = mediaItems.filter(
      (m) => m.mediaType !== 'MUSIC' && m.type !== 'MUSIC' && !m.filePath.match(/\.(mp3|flac|wav|aac|m4a|ogg|opus|wma|aiff|alac)$/i)
    );

    result = filterVideos(result);

    if (filterDuplicatesOnly) {
      const counts: Record<string, number> = {};
      mediaItems.forEach((item) => {
        const key = item.title.toLowerCase();
        counts[key] = (counts[key] || 0) + 1;
      });
      result = result.filter((item) => counts[item.title.toLowerCase()] > 1);
    }

    if (filterMissingOnly) {
      result = result.filter((item) => fileStatus[item.id] === false);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter((m) => 
        m.title.toLowerCase().includes(q) ||
        (m.fileName && m.fileName.toLowerCase().includes(q))
      );
    }

    if (selectedMediaType !== 'All') {
      result = result.filter((m) => m.mediaType === selectedMediaType);
    }

    if (selectedGenre !== 'All') {
      result = result.filter((m) => 
        m.genre && m.genre.toLowerCase().includes(selectedGenre.toLowerCase())
      );
    }

    if (selectedResolution !== 'All') {
      result = result.filter((m) => m.resolution === selectedResolution);
    }

    if (selectedYear !== 'All') {
      result = result.filter((m) => String(m.year) === selectedYear);
    }

    if (selectedExtension !== 'All') {
      result = result.filter((m) => {
        const ext = m.filePath?.split('.').pop()?.toLowerCase() || '';
        return ext === selectedExtension.toLowerCase();
      });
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
  }, [mediaItems, searchQuery, selectedGenre, selectedMediaType, selectedResolution, selectedYear, selectedExtension, sortBy, filterDuplicatesOnly, filterMissingOnly, fileStatus]);

  // Compute total size
  const totalBytes = mediaItems.reduce((acc, item) => acc + item.fileSize, 0);
  const totalGb = (totalBytes / (1024 * 1024 * 1024)).toFixed(2);

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0.00 GB';
    const gb = bytes / (1024 * 1024 * 1024);
    return `${gb.toFixed(2)} GB`;
  };

  const formatDate = (dateVal: string | Date | null | undefined) => {
    if (!dateVal) return 'Never';
    const d = new Date(dateVal);
    return d.toLocaleString();
  };

  return (
    <div className="flex-1 bg-app-bg overflow-y-auto h-full text-app-text p-8 animate-fade-in select-none">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-extrabold font-outfit tracking-tight">My Library</h1>
          <p className="text-sm text-app-text-muted mt-1">Configure folder targets, scan folders, and manage catalog files.</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsDuplicateModalOpen(true)}
            className="bg-zinc-900 hover:bg-zinc-800 text-rose-400 border border-rose-500/20 px-4 py-2.5 rounded-2xl font-bold text-xs transition-all flex items-center gap-2"
          >
            <Layers className="w-4 h-4" />
            Smart Duplicate Finder
          </button>

          <button
            onClick={handleSelectFolder}
            className="bg-accent hover:opacity-90 active:scale-95 text-white px-5 py-2.5 rounded-2xl font-bold text-sm transition-all shadow-lg flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Add Folder Target
          </button>
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-8">
        <div className="bg-app-card border border-app-card-border p-6 rounded-3xl flex items-center gap-4">
          <div className="bg-accent-soft p-3 rounded-2xl text-accent">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-app-text-muted uppercase tracking-wider block">Total Assets</span>
            <span className="text-2xl font-black font-outfit text-app-text">{mediaItems.length} items</span>
          </div>
        </div>

        <div className="bg-app-card border border-app-card-border p-6 rounded-3xl flex items-center gap-4">
          <div className="bg-emerald-600/10 p-3 rounded-2xl text-emerald-500">
            <HardDrive className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-app-text-muted uppercase tracking-wider block">Library Size</span>
            <span className="text-2xl font-black font-outfit text-app-text">{totalGb} GB</span>
          </div>
        </div>

        <div className="bg-app-card border border-app-card-border p-6 rounded-3xl flex items-center gap-4">
          <div className="bg-blue-600/10 p-3 rounded-2xl text-blue-500">
            <Folder className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-app-text-muted uppercase tracking-wider block">Scanned Roots</span>
            <span className="text-2xl font-black font-outfit text-app-text">{libraryFolders.length} folders</span>
          </div>
        </div>
      </div>

      {/* Tabs Menu */}
      <div className="flex border-b border-app-border gap-6 mb-6 select-none">
        <button
          onClick={() => setActiveTab('folders')}
          className={`pb-3 font-bold text-sm border-b-2 transition-all ${
            activeTab === 'folders' 
              ? 'border-accent text-app-text' 
              : 'border-transparent text-app-text-muted hover:text-app-text'
          }`}
        >
          Folder Targets ({libraryFolders.length})
        </button>
        <button
          onClick={() => setActiveTab('files')}
          className={`pb-3 font-bold text-sm border-b-2 transition-all ${
            activeTab === 'files' 
              ? 'border-accent text-app-text' 
              : 'border-transparent text-app-text-muted hover:text-app-text'
          }`}
        >
          All Scanned Files ({mediaItems.length})
        </button>
        <button
          onClick={() => setActiveTab('health')}
          className={`pb-3 font-bold text-sm border-b-2 transition-all ${
            activeTab === 'health' 
              ? 'border-accent text-app-text' 
              : 'border-transparent text-app-text-muted hover:text-app-text'
          }`}
        >
          Library Diagnostics & Health
        </button>
      </div>

      {/* Global scan progress indicator */}
      {isScanning && (
        <div className="bg-app-card border border-app-card-border p-5 rounded-3xl mb-8 animate-pulse shadow-xl">
          <div className="flex items-center justify-between gap-4 mb-3">
            <div className="flex items-center gap-2">
              <RefreshCw className="w-5 h-5 text-accent animate-spin" />
              <span className="font-bold text-sm">Scanning folders in progress...</span>
            </div>
            <span className="text-xs text-accent font-bold">
              {scanProgress.total > 0 ? Math.round((scanProgress.current / scanProgress.total) * 100) : 0}%
            </span>
          </div>
          
          <div className="w-full bg-app-surface h-2 rounded-full overflow-hidden mb-2">
            <div 
              className="bg-accent h-full transition-all duration-300"
              style={{ width: `${scanProgress.total > 0 ? (scanProgress.current / scanProgress.total) * 100 : 0}%` }}
            />
          </div>
          <p className="text-xs text-app-text-muted font-mono truncate">{scanProgress.file}</p>
        </div>
      )}

      {/* Tab Contents */}
      {activeTab === 'folders' ? (
        libraryFolders.length === 0 ? (
          <EmptyState type="library" onAction={handleSelectFolder} />
        ) : (
          /* Folders List Layout */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {libraryFolders.map((folder) => (
              <div 
                key={folder.id} 
                className="bg-app-card border border-app-card-border p-6 rounded-3xl flex flex-col justify-between gap-4 shadow-lg hover:border-app-border-hover transition-colors"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="bg-accent-soft p-3 rounded-2xl text-accent flex-shrink-0">
                      <Folder className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-base font-extrabold text-app-text truncate block" title={folder.name}>
                        {cleanMovieTitle(folder.name)}
                      </span>
                      <span className="text-xs text-app-text-muted block mt-0.5 truncate font-mono" title={folder.path}>
                        {folder.path}
                      </span>
                    </div>
                  </div>

                  <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                    isScanning || scanningFolders.has(folder.id) ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30 animate-pulse' :
                    folder.status === 'SCANNING' ? 'bg-amber-600/10 text-amber-500 border border-amber-500/20' :
                    folder.status === 'COMPLETED' ? 'bg-emerald-600/10 text-emerald-500 border border-emerald-500/20' :
                    folder.status === 'ERROR' ? 'bg-red-600/10 text-red-500 border border-red-500/20' :
                    'bg-app-surface text-app-text-muted'
                  }`}>
                    {isScanning || scanningFolders.has(folder.id) ? (scanProgress.status || 'SCANNING') : folder.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 py-2 border-y border-zinc-850/60 text-xs">
                  <div>
                    <span className="text-zinc-500 block">Total Videos</span>
                    <span className="font-extrabold text-zinc-200 mt-0.5 block font-mono">
                      {isScanning || scanningFolders.has(folder.id)
                        ? `${(scanProgress.metadataProcessed || scanProgress.current || 0).toLocaleString()} / ${(scanProgress.videosFound || scanProgress.total || 0).toLocaleString()} files`
                        : `${folder.totalFiles} files`}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block">Folder Size</span>
                    <span className="font-extrabold text-zinc-200 mt-0.5 block">{formatSize(folder.totalSize)}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-zinc-500 block">Last Scan Execution</span>
                    <span className="font-semibold text-zinc-300 mt-0.5 block">{formatDate(folder.lastScan)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 pt-2">
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-zinc-500 font-semibold">Watching Enabled</span>
                    <button
                      onClick={() => toggleFolderWatcher(folder.id, !folder.watcherEnabled)}
                      className={`w-9 h-5 rounded-full transition-all relative ${
                        folder.watcherEnabled ? 'bg-red-600' : 'bg-zinc-800'
                      }`}
                    >
                      <div className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-all ${
                        folder.watcherEnabled ? 'translate-x-4' : ''
                      }`} />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      disabled={isScanning || scanningFolders.has(folder.id)}
                      onClick={() => handleManualScan(folder.id)}
                      className="bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-white p-2.5 rounded-xl transition-colors border border-zinc-750 flex items-center gap-1.5 text-xs font-semibold"
                      title="Rescan folder files manually"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${scanningFolders.has(folder.id) ? 'animate-spin' : ''}`} />
                      {scanningFolders.has(folder.id) ? 'Scanning...' : 'Scan'}
                    </button>
                    <button
                      onClick={async () => {
                        const folderId = folder.id;
                        const folderName = folder.name;
                        const res = await removeFolderSafely(folderId, false);
                        if (res && res.success) {
                          addToast(`Library folder "${folderName}" removed.`, 'info', 5000);
                        }
                      }}
                      className="bg-red-600/10 hover:bg-red-600 text-red-500 hover:text-white p-2.5 rounded-xl transition-colors flex items-center gap-1.5 text-xs font-semibold"
                      title="Remove folder target safely"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : activeTab === 'health' ? (
        <LibraryHealthScannerView />
      ) : (
        /* Scanned Files List Table */
        mediaItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center border border-dashed border-zinc-800 rounded-3xl py-20 text-zinc-500 bg-zinc-900/10">
            <FileText className="w-16 h-16 stroke-1 text-zinc-700 mb-4" />
            <h3 className="font-bold text-white text-lg">No Cataloged Video Files</h3>
            <p className="text-sm mt-1">Please scan folder targets to catalog movie collections.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <AdvancedFilterPanel />
            
            {/* Filter and Search Row */}
            <div className="flex flex-wrap items-center gap-3 bg-zinc-900 p-4 rounded-2xl border border-zinc-800/80 justify-between select-none">
              
              <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
                {/* Instant search */}
                <div className="relative flex-grow max-w-xs">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-505" />
                  <input
                    type="text"
                    placeholder="Search cataloged files..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-850 rounded-xl py-1.5 pl-9 pr-6 text-xs text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-750 transition-colors"
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white">
                      <X className="w-3 h-3" />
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

                {/* Category Filter */}
                <CustomSelect
                  options={[
                    { value: 'All', label: 'Category: All' },
                    { value: 'MOVIE', label: '🎬 Movies' },
                    { value: 'TV_SHOW', label: '📺 TV Shows' },
                    { value: 'MUSIC_VIDEO', label: '🎵 Music' }
                  ]}
                  value={selectedMediaType}
                  onChange={(val) => setSelectedMediaType(val as any)}
                />

                {/* Resolution Filter */}
                {uniqueResolutions.length > 1 && (
                  <CustomSelect
                    options={uniqueResolutions.map((r) => ({ value: r, label: `Res: ${r}` }))}
                    value={selectedResolution}
                    onChange={setSelectedResolution}
                  />
                )}

                {/* Year Filter */}
                {uniqueYears.length > 1 && (
                  <CustomSelect
                    options={uniqueYears.map((y) => ({ value: y, label: `Year: ${y}` }))}
                    value={selectedYear}
                    onChange={setSelectedYear}
                  />
                )}

                {/* File extension Filter */}
                {uniqueExtensions.length > 1 && (
                  <CustomSelect
                    options={uniqueExtensions.map((ext) => ({ value: ext, label: `Ext: ${ext}` }))}
                    value={selectedExtension}
                    onChange={setSelectedExtension}
                  />
                )}
              </div>

              {/* Sorting options select */}
              <CustomSelect
                options={[
                  { value: 'name', label: 'Sort: Alphabetical' },
                  { value: 'recent', label: 'Sort: Recently Added' },
                  { value: 'watched', label: 'Sort: Recently Watched' },
                  { value: 'size', label: 'Sort: Largest Files' }
                ]}
                value={sortBy}
                onChange={(val) => setSortBy(val as any)}
                align="right"
              />

            </div>

            {/* Diagnostic Badges Summary Row */}
            {(duplicates.length > 0 || missingCount > 0) && (
              <div className="flex flex-wrap items-center gap-2 select-none">
                {duplicates.length > 0 && (
                  <button
                    onClick={() => {
                      setFilterDuplicatesOnly(!filterDuplicatesOnly);
                      setFilterMissingOnly(false);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
                      filterDuplicatesOnly
                        ? 'bg-amber-600 border-transparent text-white'
                        : 'bg-amber-600/10 border-amber-500/20 text-amber-400 hover:border-amber-500/40'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{duplicates.length} Duplicates Detected</span>
                  </button>
                )}

                {missingCount > 0 && (
                  <button
                    onClick={() => {
                      setFilterMissingOnly(!filterMissingOnly);
                      setFilterDuplicatesOnly(false);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
                      filterMissingOnly
                        ? 'bg-red-600 border-transparent text-white'
                        : 'bg-red-600/10 border-red-500/20 text-red-400 hover:border-red-500/40'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{missingCount} Missing/Broken Files Detected</span>
                  </button>
                )}

                {(filterDuplicatesOnly || filterMissingOnly) && (
                  <button
                    onClick={() => {
                      setFilterDuplicatesOnly(false);
                      setFilterMissingOnly(false);
                    }}
                    className="text-zinc-550 hover:text-white text-[10px] font-black uppercase tracking-wider pl-2"
                  >
                    Clear Filter
                  </button>
                )}
              </div>
            )}

            {/* Scanned Files Table */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-xl">
              <div className="w-full text-left border-collapse">
                <div className="flex items-center border-b border-zinc-800 text-[10px] font-black uppercase tracking-widest text-zinc-500 bg-zinc-950/40 py-4 px-6 select-none h-12">
                  <div className="w-1/3">Title</div>
                  <div className="w-1/6">Resolution / Codec</div>
                  <div className="w-1/3">File Name</div>
                  <div className="w-1/12">Duration</div>
                  <div className="w-1/12 text-right pr-2">Status</div>
                </div>
              </div>

              {filteredAndSortedItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-zinc-550 text-center">
                  <FileText className="w-12 h-12 stroke-1 mb-2 text-zinc-700" />
                  <p className="text-xs font-bold text-zinc-400">No items match your active filters</p>
                </div>
              ) : (
                <VirtualList
                  items={filteredAndSortedItems}
                  itemHeight={58}
                  containerHeight={420}
                  renderItem={(item) => {
                    const isMissing = fileStatus[item.id] === false;
                    const isDuplicate = duplicates.some(d => d.id === item.id);
                    
                    return (
                      <div 
                        key={item.id} 
                        onClick={() => setInspectVideo(item)}
                        className="flex items-center text-sm border-b border-zinc-850 hover:bg-zinc-800/30 transition-colors h-[58px] px-6 cursor-pointer select-none"
                      >
                        <div className="w-1/3 font-semibold text-white truncate pr-4 flex items-center gap-2">
                          <span className="truncate">{cleanMovieTitle(item.title)}</span>
                          {isMissing && (
                            <span className="bg-red-600/10 text-red-505 border border-red-500/25 text-[8px] font-bold px-1.5 py-0.2 rounded uppercase shrink-0">
                              Missing
                            </span>
                          )}
                          {isDuplicate && (
                            <span className="bg-amber-600/10 text-amber-505 border border-amber-500/25 text-[8px] font-bold px-1.5 py-0.2 rounded uppercase shrink-0">
                              Duplicate
                            </span>
                          )}
                        </div>
                        <div className="w-1/6 flex items-center gap-2">
                          <span className="bg-zinc-800 text-zinc-400 px-2 py-0.5 rounded text-xs font-semibold shrink-0">
                            {item.resolution || 'SD'}
                          </span>
                          {item.codec && item.codec !== 'Unknown' && (
                            <span className="text-[10px] text-zinc-550 font-bold font-mono">
                              {item.codec}
                            </span>
                          )}
                        </div>
                        <div className="w-1/3 font-mono text-xs text-zinc-500 truncate pr-4" title={item.filePath}>
                          {item.fileName}
                        </div>
                        <div className="w-1/12 text-zinc-400">
                          {item.duration ? `${Math.round(item.duration / 60)}m` : '--'}
                        </div>
                        <div className="w-1/12 flex items-center justify-end gap-1.5 text-xs text-emerald-500 font-semibold pr-2 select-none">
                          {isMissing ? (
                            <span className="text-red-500 flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Broken
                            </span>
                          ) : (
                            <span className="text-emerald-500 flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Verified
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  }}
                />
              )}
            </div>
          </div>
        )
      )}

      {/* Duplicate Folder Target Modal */}
      {duplicateFolderModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in select-none">
          <div className="w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-red-500">
              <div className="p-2 bg-red-600/10 border border-red-500/20 rounded-xl">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-white text-base font-outfit">Duplicate Folder Target</h3>
                <p className="text-xs text-zinc-400">This folder has already been added.</p>
              </div>
            </div>

            <div className="p-3 bg-zinc-900 border border-zinc-850 rounded-xl font-mono text-xs text-zinc-300 truncate">
              {duplicateFolderModal.folderPath}
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed">
              The selected directory is already registered in your library catalog. You can rescan its files to index any updates or cancel.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setDuplicateFolderModal({ isOpen: false, folderPath: '' })}
                className="px-4 py-2 bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 text-zinc-300 font-semibold text-xs rounded-xl"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const path = duplicateFolderModal.folderPath;
                  setDuplicateFolderModal({ isOpen: false, folderPath: '' });
                  await triggerScan(path);
                  await fetchLibrary();
                  addToast(`Rescanning directory files for ${path}`, 'info');
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-lg"
              >
                Rescan Folder
              </button>
            </div>
          </div>
        </div>
      )}

      {inspectVideo && (
        <DetailModal
          item={inspectVideo}
          onClose={() => setInspectVideo(null)}
        />
      )}

      <DuplicateDetectionModal
        isOpen={isDuplicateModalOpen}
        onClose={() => setIsDuplicateModalOpen(false)}
      />
    </div>
  );
}

function DetailModal({ item, onClose }: { item: any; onClose: () => void }) {
  const playVideo = usePlayerStore((state) => state.playVideo);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in text-white font-sans">
      <div className="relative w-full max-w-4xl bg-zinc-900 border border-zinc-850 rounded-3xl overflow-hidden shadow-2xl select-none">
        
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 bg-black/60 border border-zinc-800 text-zinc-400 hover:text-white p-2 rounded-full backdrop-blur-sm transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="relative h-64 md:h-96 bg-zinc-950">
          <MediaArtwork
            src={item.posterPath || item.thumbnail}
            title={item.title}
            fileName={item.fileName}
            type={item.type}
            className="w-full h-full"
            aspectRatio="fill"
            showBadges={false}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-transparent to-transparent" />
          <div className="absolute bottom-6 left-6 md:left-8 flex flex-col items-start">
            <h2 className="text-3xl md:text-4xl font-black font-outfit text-white tracking-tight mb-4 drop-shadow">
              {cleanMovieTitle(item.title)}
            </h2>
            <button
              onClick={() => {
                playVideo(item);
                onClose();
              }}
              className="bg-white hover:bg-zinc-200 text-black px-6 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all transform hover:scale-105"
            >
              <Play className="w-3.5 h-3.5 fill-black text-black" />
              Resume/Play Now
            </button>
          </div>
        </div>

        <div className="p-6 md:p-8 grid md:grid-cols-3 gap-6 bg-zinc-900">
          <div className="md:col-span-2 space-y-4">
            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-zinc-400">
              {item.year && (
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {item.year}
                </span>
              )}
              {item.duration && (
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {Math.round(item.duration / 60)}m
                </span>
              )}
              <span className="bg-red-600/10 text-red-500 px-2 py-0.5 rounded border border-red-500/20 uppercase">
                {item.type}
              </span>
              {item.resolution && (
                <span className="bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded">
                  {item.resolution}
                </span>
              )}
            </div>

            <p className="text-sm md:text-base text-zinc-350 leading-relaxed">
              {item.description || 'No description available for this local file.'}
            </p>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <span className="text-zinc-500 block mb-1">Genres</span>
              <span className="text-zinc-350 font-medium">{item.genres || 'Unknown'}</span>
            </div>
            <div>
              <span className="text-zinc-500 block mb-1">File Info</span>
              <span className="text-zinc-355 block font-mono font-medium truncate" title={item.filePath}>
                {item.fileName}
              </span>
              <span className="text-zinc-400 font-mono text-[10px]">
                Size: {item.fileSize ? (item.fileSize / (1024 * 1024 * 1024)).toFixed(2) : (item.size / (1024 * 1024 * 1024)).toFixed(2)} GB
              </span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
