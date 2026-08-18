import React, { useState, useEffect, useRef, useMemo } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { 
  Home, FolderOpen, Settings, Play, List, Search, BarChart2, Tag, 
  ChevronUp, ChevronDown, Check, Plus, GripVertical, Pin, Heart, Trash2, 
  Copy, Edit2, Download, Upload, Music as MusicIcon, Film, Tv, GraduationCap, Sparkles
} from 'lucide-react';
import { useProfileStore, UserProfile } from '../stores/useProfileStore';
import { getProfileConfig } from '../config/profileConfig';
import { useMediaStore, Playlist, mapDbVideoToMediaItem } from '../stores/useMediaStore';
import { useToastStore } from '../stores/useToastStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useAppearanceStore } from '../stores/useAppearanceStore';
import ProfileManagementModal from './profile/ProfileManagementModal';
import ContextMenu, { ContextMenuItem } from './ContextMenu';
import { PlaylistCoverCollage } from '../pages/Playlists';
import { formatPlaylistSubtitle } from '../utils/mediaUtils';

export default function Sidebar() {
  const { profiles, activeProfile, fetchProfiles, fetchActiveProfile, setActiveProfile } = useProfileStore();
  const { 
    playlists, 
    fetchPlaylists, 
    selectedPlaylistId, 
    setSelectedPlaylistId,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    duplicatePlaylist,
    togglePlaylistPin,
    togglePlaylistFavorite,
    exportPlaylist
  } = useMediaStore();

  const { sidebarMode, sidebarShowText, sidebarShowPlaylists, sidebarShowStats } = useAppearanceStore();

  const playVideo = usePlayerStore((state) => state.playVideo);
  const currentVideo = usePlayerStore((state) => state.currentVideo);
  const setPlayerMode = usePlayerStore((state) => state.setPlayerMode);
  const addToast = useToastStore((state) => state.addToast);
  const navigate = useNavigate();
  const location = useLocation();

  const [showDropdown, setShowDropdown] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Collapsible state
  const [isPlaylistsExpanded, setIsPlaylistsExpanded] = useState<boolean>(() => {
    return typeof localStorage !== 'undefined' ? localStorage.getItem('my-playlists-expanded') !== 'false' : true;
  });

  // Drag & drop index state
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  // Context menu state
  const [playlistContextMenu, setPlaylistContextMenu] = useState<{ x: number; y: number; playlist: Playlist } | null>(null);

  // Create & Rename modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [smartType, setSmartType] = useState('regular');

  const [showRenameModal, setShowRenameModal] = useState<string | null>(null);
  const [renameName, setRenameName] = useState('');
  const [renameDesc, setRenameDesc] = useState('');

  // Target playlist for custom cover file upload
  const [coverTargetPlaylistId, setCoverTargetPlaylistId] = useState<string | null>(null);
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetchActiveProfile();
    fetchProfiles();
    fetchPlaylists();
  }, [fetchActiveProfile, fetchProfiles, fetchPlaylists]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleToggleExpand = () => {
    const next = !isPlaylistsExpanded;
    setIsPlaylistsExpanded(next);
    localStorage.setItem('my-playlists-expanded', String(next));
  };

  const handleSelectProfile = async (p: UserProfile) => {
    await setActiveProfile(p.id);
    setShowDropdown(false);
  };

  const [configVersion, setConfigVersion] = useState(0);

  useEffect(() => {
    const handleConfigUpdate = () => setConfigVersion((v) => v + 1);
    window.addEventListener('profile-config-updated', handleConfigUpdate);
    return () => window.removeEventListener('profile-config-updated', handleConfigUpdate);
  }, []);

  const profileConfig = useMemo(() => {
    return getProfileConfig(activeProfile);
  }, [activeProfile, configVersion]);
  const isStudyProfile = profileConfig.branding.type === 'education';

  // Sidebar drag & drop ordering
  const sidebarOrderedPlaylists = useMemo(() => {
    let list = [...playlists];
    const savedOrder = typeof localStorage !== 'undefined' ? localStorage.getItem('playlists-sidebar-order') : null;
    
    if (savedOrder) {
      try {
        const orderIds: string[] = JSON.parse(savedOrder);
        list.sort((a, b) => {
          const idxA = orderIds.indexOf(a.id);
          const idxB = orderIds.indexOf(b.id);
          if (idxA !== -1 && idxB !== -1) return idxA - idxB;
          if (idxA !== -1) return -1;
          if (idxB !== -1) return 1;
          return a.name.localeCompare(b.name);
        });
        return list;
      } catch {
        // Fallback to default sorting
      }
    }

    return list.sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      return a.name.localeCompare(b.name);
    });
  }, [playlists]);

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (targetIndex: number) => {
    if (draggedIndex === null || draggedIndex === targetIndex) return;

    const reordered = [...sidebarOrderedPlaylists];
    const [moved] = reordered.splice(draggedIndex, 1);
    reordered.splice(targetIndex, 0, moved);

    const newOrderIds = reordered.map(p => p.id);
    localStorage.setItem('playlists-sidebar-order', JSON.stringify(newOrderIds));
    setDraggedIndex(null);
  };

  const handlePlaylistClick = (playlistId: string) => {
    console.info(`[Playlist Navigation] Playlist clicked: id=${playlistId}`);
    setSelectedPlaylistId(playlistId);
    if (location.pathname !== '/playlists') {
      navigate('/playlists');
    }
  };

  const handlePlaylistContextMenu = (e: React.MouseEvent, playlist: Playlist) => {
    e.preventDefault();
    setPlaylistContextMenu({
      x: e.clientX,
      y: e.clientY,
      playlist
    });
  };

  const handleCreateSubmit = async () => {
    if (!newPlaylistName.trim()) return;
    await createPlaylist(newPlaylistName.trim(), newPlaylistDesc.trim());
    setNewPlaylistName('');
    setNewPlaylistDesc('');
    setSmartType('regular');
    setShowCreateModal(false);
    if (location.pathname !== '/playlists') {
      navigate('/playlists');
    }
  };

  const handleRenameSubmit = async () => {
    if (!showRenameModal || !renameName.trim()) return;
    await renamePlaylist(showRenameModal, renameName.trim(), renameDesc.trim());
    setShowRenameModal(null);
  };

  const handleTriggerCoverUpload = (playlistId: string) => {
    setCoverTargetPlaylistId(playlistId);
    coverFileInputRef.current?.click();
  };

  const handleCoverFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!coverTargetPlaylistId) return;
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        localStorage.setItem(`playlist-cover-${coverTargetPlaylistId}`, dataUrl);
        addToast('Playlist cover updated successfully.', 'success');
        setCoverTargetPlaylistId(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const getContextMenuItems = (): ContextMenuItem[] => {
    if (!playlistContextMenu) return [];
    const { playlist } = playlistContextMenu;

    return [
      {
        label: 'Play Playlist',
        icon: <Play className="w-3.5 h-3.5 fill-current" />,
        onClick: () => {
          if (playlist.videos && playlist.videos.length > 0) {
            const list = playlist.videos.sort((a,b) => a.order - b.order).map(pv => mapDbVideoToMediaItem(pv.video));
            playVideo(list[0], list);
          }
        }
      },
      {
        label: playlist.isPinned ? 'Unpin Playlist' : 'Pin Playlist',
        icon: <Pin className="w-3.5 h-3.5" />,
        onClick: () => togglePlaylistPin(playlist.id)
      },
      {
        label: playlist.isFavorite ? 'Remove from Favorites' : 'Add to Favorites',
        icon: <Heart className={`w-3.5 h-3.5 ${playlist.isFavorite ? 'fill-red-500 text-red-500' : ''}`} />,
        onClick: () => togglePlaylistFavorite(playlist.id)
      },
      {
        label: 'Rename...',
        icon: <Edit2 className="w-3.5 h-3.5" />,
        onClick: () => {
          setRenameName(playlist.name);
          setRenameDesc(playlist.description || '');
          setShowRenameModal(playlist.id);
        }
      },
      {
        label: 'Duplicate Playlist',
        icon: <Copy className="w-3.5 h-3.5" />,
        onClick: () => duplicatePlaylist(playlist.id)
      },
      {
        label: 'Export Playlist',
        icon: <Download className="w-3.5 h-3.5" />,
        onClick: () => exportPlaylist(playlist.id)
      },
      {
        label: 'Edit Cover',
        icon: <Upload className="w-3.5 h-3.5" />,
        onClick: () => handleTriggerCoverUpload(playlist.id)
      },
      {
        label: 'Delete Playlist',
        icon: <Trash2 className="w-3.5 h-3.5 text-red-500" />,
        onClick: () => {
          if (confirm(`Are you sure you want to delete "${playlist.name}"?`)) {
            deletePlaylist(playlist.id);
            if (selectedPlaylistId === playlist.id) {
              setSelectedPlaylistId(null);
            }
          }
        }
      }
    ];
  };

  const isCompact = sidebarMode === 'compact';

  return (
    <aside className={`${isCompact ? 'w-20' : 'w-64'} bg-app-surface border-r border-app-border flex flex-col h-full select-none relative shrink-0 transition-all duration-200`}>
      
      {/* Hidden cover upload input */}
      <input
        type="file"
        ref={coverFileInputRef}
        onChange={handleCoverFileChange}
        accept="image/*"
        className="hidden"
      />

      {/* Brand logo */}
      <div className="h-20 flex items-center px-6 border-b border-app-border shrink-0">
        <div className="flex items-center gap-2">
          <div className={`p-1.5 rounded-lg flex items-center justify-center ${
            profileConfig.branding.type === 'education' ? 'bg-emerald-600' :
            profileConfig.branding.type === 'kids' ? 'bg-amber-500' : 'bg-accent'
          }`}>
            {profileConfig.branding.type === 'education' ? (
              <GraduationCap className="text-white w-5 h-5" />
            ) : profileConfig.branding.type === 'kids' ? (
              <Sparkles className="text-white w-5 h-5" />
            ) : (
              <Play className="fill-white text-white w-5 h-5" />
            )}
          </div>
          <span className="font-extrabold text-xl tracking-tight text-white font-sans">
            {profileConfig.branding.type === 'education' ? (
              <>LOCAL<span className="text-emerald-500">STUDY</span></>
            ) : profileConfig.branding.type === 'kids' ? (
              <>LOCAL<span className="text-amber-500">KIDS</span></>
            ) : (
              <>LOCAL<span className="text-accent">FLIX</span></>
            )}
          </span>
        </div>
      </div>

      {/* Navigation routes */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 scrollbar-thin scrollbar-thumb-zinc-850">
        
        {/* Primary App Navigation */}
        <nav className="space-y-1">
          {currentVideo && (
            <button
              onClick={() => setPlayerMode('normal')}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-extrabold text-xs shadow-lg shadow-emerald-500/10 hover:bg-emerald-500/25 transition-all animate-pulse mb-2"
              title="Restore Full Media Player"
            >
              <Play className="w-4 h-4 fill-emerald-400 text-emerald-400 shrink-0" />
              {sidebarShowText && <span className="font-outfit uppercase tracking-wider">Now Playing</span>}
            </button>
          )}
          {profileConfig.nav.home && (
            <NavLink
              to="/home"
              data-tour="sidebar-home"
              className={({ isActive }) =>
                `flex items-center gap-4 px-4 py-2.5 rounded-xl transition-all duration-200 group relative ${
                  isActive
                    ? 'bg-accent-subtle text-accent font-extrabold border-l-4 border-accent pl-3 rounded-l-none'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900/45 pl-4'
                }`
              }
            >
              <Home className="w-4.5 h-4.5 transition-transform group-hover:scale-105" />
              {sidebarShowText && <span className="text-xs font-semibold">Home</span>}
            </NavLink>
          )}

          {profileConfig.nav.movies && (
            <NavLink
              to="/movies"
              data-tour="sidebar-movies"
              className={({ isActive }) =>
                `flex items-center gap-4 px-4 py-2.5 rounded-xl transition-all duration-200 group relative ${
                  isActive
                    ? 'bg-accent-subtle text-accent font-extrabold border-l-4 border-accent pl-3 rounded-l-none'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900/45 pl-4'
                }`
              }
            >
              <Film className="w-4.5 h-4.5 transition-transform group-hover:scale-105" />
              {sidebarShowText && <span className="text-xs font-semibold">{profileConfig.labels.movies}</span>}
            </NavLink>
          )}

          {profileConfig.nav.tvShows && (
            <NavLink
              to="/tv"
              data-tour="sidebar-tv"
              className={({ isActive }) =>
                `flex items-center gap-4 px-4 py-2.5 rounded-xl transition-all duration-200 group relative ${
                  isActive
                    ? 'bg-accent-subtle text-accent font-extrabold border-l-4 border-accent pl-3 rounded-l-none'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900/45 pl-4'
                }`
              }
            >
              <Tv className="w-4.5 h-4.5 transition-transform group-hover:scale-105" />
              {sidebarShowText && <span className="text-xs font-semibold">{profileConfig.labels.tvShows}</span>}
            </NavLink>
          )}

          {profileConfig.nav.music && (
            <NavLink
              to="/music"
              data-tour="sidebar-music"
              className={({ isActive }) =>
                `flex items-center gap-4 px-4 py-2.5 rounded-xl transition-all duration-200 group relative ${
                  isActive
                    ? 'bg-accent-subtle text-accent font-extrabold border-l-4 border-accent pl-3 rounded-l-none'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900/45 pl-4'
                }`
              }
            >
              <MusicIcon className="w-4.5 h-4.5 transition-transform group-hover:scale-105" />
              {sidebarShowText && <span className="text-xs font-semibold">{profileConfig.labels.music}</span>}
            </NavLink>
          )}

          {profileConfig.nav.search && (
            <NavLink
              to="/search"
              data-tour="sidebar-search"
              className={({ isActive }) =>
                `flex items-center gap-4 px-4 py-2.5 rounded-xl transition-all duration-200 group relative ${
                  isActive
                    ? 'bg-accent-subtle text-accent font-extrabold border-l-4 border-accent pl-3 rounded-l-none'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900/45 pl-4'
                }`
              }
            >
              <Search className="w-4.5 h-4.5 transition-transform group-hover:scale-105" />
              {sidebarShowText && <span className="text-xs font-semibold">Search</span>}
            </NavLink>
          )}

          {profileConfig.nav.library && (
            <NavLink
              to="/library"
              data-tour="sidebar-library"
              className={({ isActive }) =>
                `flex items-center gap-4 px-4 py-2.5 rounded-xl transition-all duration-200 group relative ${
                  isActive
                    ? 'bg-accent-subtle text-accent font-extrabold border-l-4 border-accent pl-3 rounded-l-none'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900/45 pl-4'
                }`
              }
            >
              <FolderOpen className="w-4.5 h-4.5 transition-transform group-hover:scale-105" />
              {sidebarShowText && <span className="text-xs font-semibold">{profileConfig.labels.library}</span>}
            </NavLink>
          )}

          {profileConfig.nav.playlists && (
            <NavLink
              to="/playlists"
              data-tour="sidebar-playlists"
              className={({ isActive }) =>
                `flex items-center gap-4 px-4 py-2.5 rounded-xl transition-all duration-200 group relative ${
                  isActive
                    ? 'bg-accent-subtle text-accent font-extrabold border-l-4 border-accent pl-3 rounded-l-none'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900/45 pl-4'
                }`
              }
            >
              <List className="w-4.5 h-4.5 transition-transform group-hover:scale-105" />
              {sidebarShowText && <span className="text-xs font-semibold">{profileConfig.labels.playlists}</span>}
            </NavLink>
          )}

          {profileConfig.nav.learningHub && (
            <NavLink
              to="/learning-hub"
              data-tour="sidebar-learning-hub"
              className={({ isActive }) =>
                `flex items-center gap-4 px-4 py-2.5 rounded-xl transition-all duration-200 group relative ${
                  isActive
                    ? 'bg-accent-subtle text-accent font-extrabold border-l-4 border-accent pl-3 rounded-l-none'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900/45 pl-4'
                }`
              }
            >
              <GraduationCap className="w-4.5 h-4.5 transition-transform group-hover:scale-105" />
              {sidebarShowText && <span className="text-xs font-semibold">Learning Hub</span>}
            </NavLink>
          )}

          {profileConfig.nav.tags && (
            <NavLink
              to="/tags"
              className={({ isActive }) =>
                `flex items-center gap-4 px-4 py-2.5 rounded-xl transition-all duration-200 group relative ${
                  isActive
                    ? 'bg-accent-subtle text-accent font-extrabold border-l-4 border-accent pl-3 rounded-l-none'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900/45 pl-4'
                }`
              }
            >
              <Tag className="w-4.5 h-4.5 transition-transform group-hover:scale-105" />
              {sidebarShowText && <span className="text-xs font-semibold">Tags</span>}
            </NavLink>
          )}

          {profileConfig.nav.statistics && sidebarShowStats && (
            <NavLink
              to="/statistics"
              className={({ isActive }) =>
                `flex items-center gap-4 px-4 py-2.5 rounded-xl transition-all duration-200 group relative ${
                  isActive
                    ? 'bg-accent-subtle text-accent font-extrabold border-l-4 border-accent pl-3 rounded-l-none'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900/45 pl-4'
                }`
              }
            >
              <BarChart2 className="w-4.5 h-4.5 transition-transform group-hover:scale-105" />
              {sidebarShowText && <span className="text-xs font-semibold">Statistics</span>}
            </NavLink>
          )}

          {profileConfig.nav.settings && (
            <NavLink
              to="/settings"
              data-tour="sidebar-settings"
              className={({ isActive }) =>
                `flex items-center gap-4 px-4 py-2.5 rounded-xl transition-all duration-200 group relative ${
                  isActive
                    ? 'bg-accent-subtle text-accent font-extrabold border-l-4 border-accent pl-3 rounded-l-none'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900/45 pl-4'
                }`
              }
            >
              <Settings className="w-4.5 h-4.5 transition-transform group-hover:scale-105" />
              {sidebarShowText && <span className="text-xs font-semibold">Settings</span>}
            </NavLink>
          )}
        </nav>

        {/* Separator */}
        {sidebarShowPlaylists && <div className="pt-2 border-t border-zinc-900/80" />}

        {/* Collapsible MY PLAYLISTS section */}
        {sidebarShowPlaylists && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-2 cursor-pointer group" onClick={handleToggleExpand}>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-black uppercase text-zinc-500 tracking-wider group-hover:text-zinc-300 transition-colors">
                My Playlists
              </span>
            </div>
            
            <div className="flex items-center gap-1">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowCreateModal(true);
                }}
                className="p-1 text-zinc-500 hover:text-white transition-colors"
                title="Create Playlist"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              </button>
              
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleExpand();
                }}
                className="p-1 text-zinc-500 hover:text-white transition-colors"
                title={isPlaylistsExpanded ? 'Collapse' : 'Expand'}
              >
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isPlaylistsExpanded ? '' : '-rotate-90'}`} />
              </button>
            </div>
          </div>

          {/* List of Playlists in Sidebar */}
          {isPlaylistsExpanded && (
            <div 
              onContextMenu={(e) => {
                // If right-clicked on empty area inside playlist list, offer Create Playlist option
                if (e.target === e.currentTarget) {
                  e.preventDefault();
                  setShowCreateModal(true);
                }
              }}
              className="space-y-1 pt-1 min-h-[40px]"
            >
              {sidebarOrderedPlaylists.length === 0 ? (
                <div className="px-2 py-3 text-zinc-650 text-xs font-semibold text-center">
                  No playlists created.
                </div>
              ) : (
                sidebarOrderedPlaylists.map((playlist, idx) => {
                  const isActive = location.pathname === '/playlists' && (selectedPlaylistId === playlist.id || (!selectedPlaylistId && idx === 0));

                  return (
                    <div
                      key={playlist.id}
                      draggable
                      onDragStart={() => handleDragStart(idx)}
                      onDragOver={handleDragOver}
                      onDrop={() => handleDrop(idx)}
                      onClick={() => handlePlaylistClick(playlist.id)}
                      onContextMenu={(e) => handlePlaylistContextMenu(e, playlist)}
                      className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center gap-3 transition-all duration-200 group border cursor-pointer ${
                        isActive
                          ? 'bg-[#1a0508]/40 border-red-955/45 text-red-500 font-bold border-l-red-550 border-l-2'
                          : 'hover:bg-zinc-900/60 text-zinc-400 hover:text-white border-transparent'
                      } ${draggedIndex === idx ? 'opacity-35 border-red-655 bg-red-655/5' : ''}`}
                    >
                      {profileConfig.branding.type !== 'education' && (
                        <PlaylistCoverCollage videos={playlist.videos || []} size="small" playlistId={playlist.id} playlistName={playlist.name} />
                      )}
                      
                      <div className="flex-1 min-w-0 flex flex-col justify-center">
                        <span className="text-xs font-bold truncate text-zinc-150 group-hover:text-white">{playlist.name}</span>
                        <span className="text-[10px] text-zinc-555 mt-0.5 font-semibold">
                          {formatPlaylistSubtitle(playlist.videos, profileConfig.branding.type === 'education')}
                        </span>
                      </div>
                      
                      <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                        <GripVertical className="w-3.5 h-3.5 text-zinc-650" />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
        )}

      </div>

      {/* Profile Popover Dropdown */}
      {showDropdown && (
        <div
          ref={dropdownRef}
          className="absolute bottom-20 left-4 right-4 bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl p-2 z-50 animate-fade-in space-y-1"
        >
          <div className="px-3 py-2 text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 border-b border-zinc-800/80">
            Switch Profile
          </div>
          <div className="max-h-56 overflow-y-auto space-y-1 py-1">
            {profiles.map((p) => {
              const isActive = activeProfile?.id === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => handleSelectProfile(p)}
                  className={`w-full p-2.5 rounded-xl flex items-center justify-between text-left transition-colors ${
                    isActive ? 'bg-red-950/40 border border-red-800/50 text-white' : 'hover:bg-zinc-800 text-zinc-300 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xl flex-shrink-0">{p.avatar || '📚'}</span>
                    <span className="text-xs font-bold truncate">{p.name}</span>
                  </div>
                  {isActive && <Check className="w-4 h-4 text-red-500 flex-shrink-0" />}
                </button>
              );
            })}
          </div>
          <div className="pt-1 border-t border-zinc-800/80">
            <button
              onClick={() => {
                setShowDropdown(false);
                setIsModalOpen(true);
              }}
              className="w-full py-2 px-3 bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors border border-zinc-700"
            >
              <Settings className="w-3.5 h-3.5 text-red-500" />
              <span>Manage Profiles</span>
            </button>
          </div>
        </div>
      )}

      {/* User profile footer */}
      <div
        onClick={() => setShowDropdown(!showDropdown)}
        className="p-4 border-t border-zinc-900 bg-zinc-950/50 flex items-center gap-3 cursor-pointer hover:bg-zinc-900/60 transition-colors group shrink-0"
      >
        <div className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-2xl flex-shrink-0 group-hover:border-red-600/50 transition-colors">
          {activeProfile?.avatar || '📚'}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-white truncate flex items-center gap-1.5">
            {activeProfile?.name || 'Study'}
            {activeProfile?.isDefault && (
              <span className="text-[9px] bg-red-950/80 border border-red-800/50 text-red-400 px-1.5 py-0.2 rounded font-extrabold uppercase">
                Def
              </span>
            )}
          </p>
          <p className="text-[10px] text-zinc-550 truncate font-medium">Purpose Profile</p>
        </div>
        <ChevronUp className={`w-4 h-4 text-zinc-500 transition-transform ${showDropdown ? 'rotate-180 text-white' : 'group-hover:text-white'}`} />
      </div>

      <ProfileManagementModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />

      {/* CREATE Playlist Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white font-outfit">Create New Playlist</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-zinc-555 block mb-1 font-bold uppercase tracking-wider text-[9px]">Playlist Name</label>
                <input
                  type="text"
                  placeholder="e.g. Bollywood Favorites"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-2.5 text-white placeholder-zinc-650 focus:outline-none focus:border-red-600 font-semibold"
                />
              </div>
              <div>
                <label className="text-zinc-555 block mb-1 font-bold uppercase tracking-wider text-[9px]">Playlist Type</label>
                <select
                  value={smartType}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSmartType(val);
                    if (val !== 'regular') {
                      setNewPlaylistDesc(`[Smart:${val}] Dynamic playlist for ${val} videos`);
                    } else {
                      setNewPlaylistDesc('');
                    }
                  }}
                  className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-red-655 font-semibold text-xs"
                >
                  <option value="regular">{isStudyProfile ? 'Manual (Add Lessons Manually)' : 'Regular (Add Movies Manually)'}</option>
                  <option value="RecentlyAdded">Smart: {profileConfig.labels.smartPlaylistAdded}</option>
                  <option value="RecentlyWatched">Smart: {profileConfig.labels.smartPlaylistRecent}</option>
                  <option value="Favorites">Smart: {profileConfig.labels.smartPlaylistFavorites}</option>
                  <option value="Completed">Smart: {profileConfig.labels.smartPlaylistCompleted}</option>
                </select>
              </div>
              <div>
                <label className="text-zinc-555 block mb-1 font-bold uppercase tracking-wider text-[9px]">Description (Optional)</label>
                <textarea
                  placeholder="e.g. My favorite sci-fi series files"
                  value={newPlaylistDesc}
                  onChange={(e) => setNewPlaylistDesc(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-2.5 text-white placeholder-zinc-650 focus:outline-none focus:border-red-600 resize-none h-20 font-semibold"
                  disabled={smartType !== 'regular'}
                />
              </div>
            </div>
            <div className="flex gap-2 justify-end text-xs font-bold pt-2">
              <button 
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 bg-zinc-950 border border-zinc-850 hover:bg-zinc-900 text-zinc-400 hover:text-white rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button 
                onClick={handleCreateSubmit}
                className="px-4 py-2 bg-red-655 hover:bg-red-600 text-white rounded-xl transition-colors"
              >
                Create Playlist
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RENAME Playlist Modal */}
      {showRenameModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white font-outfit">Edit Playlist Details</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-zinc-555 block mb-1 font-bold uppercase tracking-wider text-[9px]">Playlist Name</label>
                <input
                  type="text"
                  value={renameName}
                  onChange={(e) => setRenameName(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-red-600 font-semibold"
                />
              </div>
              <div>
                <label className="text-zinc-555 block mb-1 font-bold uppercase tracking-wider text-[9px]">Description (Optional)</label>
                <textarea
                  value={renameDesc}
                  onChange={(e) => setRenameDesc(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-red-600 resize-none h-20 font-semibold"
                />
              </div>
            </div>
            <div className="flex gap-2 justify-end text-xs font-bold pt-2">
              <button 
                onClick={() => setShowRenameModal(null)}
                className="px-4 py-2 bg-zinc-950 border border-zinc-850 text-zinc-400 hover:text-white rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button 
                onClick={handleRenameSubmit}
                className="px-4 py-2 bg-red-655 hover:bg-red-600 text-white rounded-xl transition-colors"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Playlist Context Menu */}
      {playlistContextMenu && (
        <ContextMenu
          x={playlistContextMenu.x}
          y={playlistContextMenu.y}
          items={getContextMenuItems()}
          onClose={() => setPlaylistContextMenu(null)}
        />
      )}
    </aside>
  );
}
