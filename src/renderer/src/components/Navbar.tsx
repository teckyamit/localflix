import React from 'react';

export type NavTab = 
  | 'home' 
  | 'movies' 
  | 'music_videos' 
  | 'favorites' 
  | 'library' 
  | 'playlists' 
  | 'continue_watching' 
  | 'settings' 
  | 'devtools';

interface NavbarProps {
  activeTab: NavTab;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onRefresh: () => void;
  isInspectorOpen: boolean;
  onToggleInspector: () => void;
  onAddFolderClick: () => void;
  onScanFolderClick: () => void;
  selectedFolder: string | null;
  isScanning: boolean;
}

const TAB_TITLES: Record<NavTab, { title: string; subtitle: string }> = {
  home: { title: 'Home Dashboard', subtitle: 'Overview of your LocalFlix media library' },
  movies: { title: 'Movies', subtitle: 'Browse feature films and videos' },
  music_videos: { title: 'Music Videos', subtitle: 'Your music video collection' },
  favorites: { title: 'Favorites', subtitle: 'Your starred and favorite media' },
  library: { title: 'Media Library', subtitle: 'All local video files' },
  playlists: { title: 'Playlists', subtitle: 'Custom curated playlists' },
  continue_watching: { title: 'Continue Watching', subtitle: 'Resume playback position' },
  settings: { title: 'Application Settings', subtitle: 'Customize playback, scanner, and themes' },
  devtools: { title: 'Developer Tools', subtitle: 'Real-time IPC, Database, and Scanner diagnostics' },
};

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  searchQuery,
  onSearchChange,
  onRefresh,
  isInspectorOpen,
  onToggleInspector,
  onAddFolderClick,
  onScanFolderClick,
  selectedFolder,
  isScanning,
}) => {
  const currentTab = TAB_TITLES[activeTab] || { title: 'Local Flix', subtitle: 'Media Center' };

  return (
    <header className="h-16 border-b border-app-border bg-app-bg/80 backdrop-blur-md px-6 flex items-center justify-between z-10 shrink-0 select-none">
      {/* Title & Subtitle */}
      <div className="min-w-0">
        <h2 className="font-bold text-base text-app-text tracking-tight leading-tight truncate">
          {currentTab.title}
        </h2>
        <p className="text-[11px] text-app-text-muted truncate">{currentTab.subtitle}</p>
      </div>

      {/* Center Search / Action Area */}
      <div className="flex items-center space-x-3">
        {/* Quick Search Input */}
        <div className="relative w-64 hidden md:block">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-app-text-muted text-xs">🔍</span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search media..."
            className="w-full bg-app-surface border border-app-border focus:border-accent rounded-lg pl-8 pr-3 py-1.5 text-xs text-app-text placeholder:text-app-text-muted outline-none transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-app-text-muted hover:text-app-text text-xs"
            >
              ✕
            </button>
          )}
        </div>

        {/* Action Buttons */}
        <button
          onClick={onAddFolderClick}
          className="px-3 py-1.5 bg-app-surface hover:bg-app-card text-app-text text-xs font-medium rounded-lg transition-colors border border-app-border flex items-center space-x-1.5 shadow-sm"
          title="Add new video folder"
        >
          <span>📂</span>
          <span className="hidden sm:inline">Add Folder</span>
        </button>

        <button
          onClick={onScanFolderClick}
          disabled={!selectedFolder || isScanning}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center space-x-1.5 shadow-md ${
            !selectedFolder || isScanning
              ? 'bg-app-surface text-app-text-muted border border-app-border cursor-not-allowed'
              : 'bg-accent hover:bg-accent-hover text-white shadow-accent'
          }`}
          title={selectedFolder ? `Scan folder: ${selectedFolder}` : 'Select a folder first'}
        >
          <span>{isScanning ? '⏳' : '🔍'}</span>
          <span className="hidden sm:inline">{isScanning ? 'Scanning...' : 'Scan'}</span>
        </button>

        <button
          onClick={onRefresh}
          className="p-1.5 text-app-text-muted hover:text-app-text bg-app-surface hover:bg-app-card border border-app-border rounded-lg transition-colors text-xs"
          title="Refresh Library"
        >
          🔄
        </button>

        {/* Right Inspector Toggle */}
        <button
          onClick={onToggleInspector}
          className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors flex items-center space-x-1.5 ${
            isInspectorOpen
              ? 'bg-accent-subtle text-accent border-accent-subtle font-semibold'
              : 'bg-app-surface text-app-text-muted hover:text-app-text border-app-border hover:bg-app-card'
          }`}
          title="Toggle System Activity Drawer"
        >
          <span>📊</span>
          <span className="hidden lg:inline">Inspector</span>
        </button>
      </div>
    </header>
  );
};
