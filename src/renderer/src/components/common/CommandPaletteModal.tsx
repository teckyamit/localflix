import { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  X,
  Settings,
  Sparkles,
  Folder,
  Tag as TagIcon,
  ListMusic,
  Film,
  GraduationCap,
  Zap,
  CornerDownLeft
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useMediaStore } from '../../stores/useMediaStore';
import { usePlayerStore } from '../../stores/usePlayerStore';

interface CommandPaletteModalProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export default function CommandPaletteModal({ isOpen: externalIsOpen, onClose: externalOnClose }: CommandPaletteModalProps) {
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isOpen = externalIsOpen !== undefined ? externalIsOpen : internalIsOpen;

  const handleClose = () => {
    if (externalOnClose) externalOnClose();
    else setInternalIsOpen(false);
  };

  interface CommandPaletteItem {
    id: string;
    type: string;
    title: string;
    subtitle?: string;
    actionPayload?: { route?: string; action?: string };
  }
  interface CommandSearchResponse {
    totalResults?: number;
    executionTimeMs?: number;
    didYouMean?: string;
    categories?: Record<string, CommandPaletteItem[]>;
  }
  const [query, setQuery] = useState('');
  const [searchResponse, setSearchResponse] = useState<CommandSearchResponse | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const navigate = useNavigate();
  const playVideo = usePlayerStore((state) => state.playVideo);
  const { mediaItems } = useMediaStore();
  const inputRef = useRef<HTMLInputElement>(null);

  // Global Ctrl+K / Ctrl+P Keyboard Shortcut Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'p')) {
        e.preventDefault();
        setInternalIsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setQuery('');
      setSearchResponse(null);
      setSelectedIndex(0);
    }
  }, [isOpen]);

  // Execute universal search query
  useEffect(() => {
    let isMounted = true;
    if (!isOpen) return;

    if (window.api?.universalSearch) {
      window.api.universalSearch(query).then((res) => {
        if (isMounted && res) {
          setSearchResponse(res as CommandSearchResponse);
          setSelectedIndex(0);
        }
      });
    }

    if (query.trim().length > 1 && window.api?.getSearchSuggestions) {
      window.api.getSearchSuggestions(query).then((sug) => {
        if (isMounted && sug) setSuggestions(sug);
      });
    } else {
      setSuggestions([]);
    }

    return () => {
      isMounted = false;
    };
  }, [query, isOpen]);

  // Flattened active results for keyboard arrow navigation
  const flatResults = useMemo(() => {
    if (!searchResponse || !searchResponse.categories) return [];
    const cats = searchResponse.categories;
    return [
      ...(cats.commands || []),
      ...(cats.videos || []),
      ...(cats.courses || []),
      ...(cats.playlists || []),
      ...(cats.folders || []),
      ...(cats.tags || [])
    ];
  }, [searchResponse]);

  const handleSelectItem = (item: CommandPaletteItem | undefined) => {
    if (!item) return;
    if (query.trim()) {
      window.api?.addSearchHistory?.({
        query: query.trim(), count: searchResponse?.totalResults, latencyMs: searchResponse?.executionTimeMs
      }).catch(error => console.warn('Could not save command history', error));
    }

    if (item.type === 'command') {
      if (item.actionPayload?.route) {
        navigate(item.actionPayload.route);
      } else if (item.actionPayload?.action === 'SCAN_LIBRARY') {
        navigate('/library');
      }
    } else if (item.type === 'video') {
      const match = mediaItems.find((m) => m.id === item.id);
      if (match) playVideo(match);
      else navigate('/library');
    } else if (item.type === 'course') {
      navigate('/learning-hub');
    } else if (item.type === 'playlist') {
      navigate('/playlists');
    } else if (item.type === 'tag') {
      navigate('/tags');
    }

    handleClose();
  };

  // Keyboard navigation inside Palette
  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (flatResults.length > 0 ? (prev + 1) % flatResults.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (flatResults.length > 0 ? (prev - 1 + flatResults.length) % flatResults.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (flatResults[selectedIndex]) {
        handleSelectItem(flatResults[selectedIndex]);
      }
    } else if (e.key === 'Tab' && suggestions.length > 0) {
      e.preventDefault();
      setQuery(suggestions[0]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-16 sm:pt-24 p-4 bg-black/80 backdrop-blur-md animate-fade-in text-white font-sans select-none">
      <div className="relative w-full max-w-3xl bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[80vh]">
        {/* Search Input Bar */}
        <div className="relative flex items-center px-6 py-4 border-b border-zinc-800/80 bg-zinc-950/60">
          <Search className="w-5 h-5 text-emerald-400 shrink-0 mr-3 animate-pulse" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search videos, courses, playlists, tags, settings or type a command... (Ctrl+K)"
            className="w-full bg-transparent text-white placeholder-zinc-500 font-medium text-base sm:text-lg focus:outline-none"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="p-1 rounded-lg text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors mr-2"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <span className="hidden sm:flex items-center gap-1 text-[10px] font-mono bg-zinc-800 text-zinc-400 px-2 py-1 rounded-md border border-zinc-700">
            ESC to close
          </span>
        </div>

        {/* Typo Correction & Autocomplete Pill Suggestions */}
        {(searchResponse?.didYouMean || suggestions.length > 0) && (
          <div className="px-6 py-2 bg-emerald-500/10 border-b border-emerald-500/20 flex flex-wrap items-center gap-2 text-xs">
            {searchResponse?.didYouMean && (
              <span className="text-emerald-300 font-medium flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                Did you mean:{' '}
                <button
                  onClick={() => setQuery(searchResponse.didYouMean ?? query)}
                  className="underline font-bold text-white hover:text-emerald-300"
                >
                  {searchResponse.didYouMean}
                </button>
              </span>
            )}
            {suggestions.map((sug, i) => (
              <button
                key={i}
                onClick={() => setQuery(sug)}
                className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[11px] px-2.5 py-0.5 rounded-full border border-zinc-700 transition-colors"
              >
                {sug}
              </button>
            ))}
          </div>
        )}

        {/* Results Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-zinc-800">
          {flatResults.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
              <Zap className="w-10 h-10 text-zinc-600 animate-bounce" />
              <div>
                <p className="text-sm font-bold text-white">Universal Search & Command Engine</p>
                <p className="text-xs text-zinc-400 max-w-sm mt-1">
                  Try searching for <span className="text-emerald-400 font-mono">&quot;4K videos&quot;</span>, <span className="text-emerald-400 font-mono">&quot;Python&quot;</span>, <span className="text-emerald-400 font-mono">&quot;Open Settings&quot;</span>, or <span className="text-emerald-400 font-mono">&quot;Unwatched&quot;</span>.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {flatResults.map((item, idx) => {
                const isSelected = idx === selectedIndex;
                return (
                  <div
                    key={item.id || idx}
                    onClick={() => handleSelectItem(item)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={`flex items-center justify-between p-3 rounded-2xl cursor-pointer transition-all border ${
                      isSelected
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-white shadow-lg'
                        : 'bg-zinc-950/40 hover:bg-zinc-900 border-zinc-850/80 text-zinc-300'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <div
                        className={`p-2.5 rounded-xl shrink-0 border ${
                          item.type === 'command'
                            ? 'bg-purple-500/10 text-purple-400 border-purple-500/20'
                            : item.type === 'video'
                            ? 'bg-red-500/10 text-red-400 border-red-500/20'
                            : item.type === 'course'
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                            : 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                        }`}
                      >
                        {item.type === 'command' && <Settings className="w-4 h-4" />}
                        {item.type === 'video' && <Film className="w-4 h-4" />}
                        {item.type === 'course' && <GraduationCap className="w-4 h-4" />}
                        {item.type === 'playlist' && <ListMusic className="w-4 h-4" />}
                        {item.type === 'tag' && <TagIcon className="w-4 h-4" />}
                        {item.type === 'folder' && <Folder className="w-4 h-4" />}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold truncate text-white">{item.title}</h4>
                          <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700">
                            {item.type}
                          </span>
                        </div>
                        {item.subtitle && (
                          <p className="text-xs text-zinc-400 truncate mt-0.5">{item.subtitle}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 ml-3">
                      {isSelected && (
                        <span className="text-xs text-emerald-400 font-bold flex items-center gap-1">
                          Press <CornerDownLeft className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Navigation Bar */}
        <div className="px-6 py-3 bg-zinc-950/80 border-t border-zinc-800 flex flex-wrap items-center justify-between text-[11px] text-zinc-400 font-mono">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <span className="bg-zinc-800 text-zinc-300 px-1.5 py-0.5 rounded border border-zinc-700">↑↓</span> Navigate
            </span>
            <span className="flex items-center gap-1">
              <span className="bg-zinc-800 text-zinc-300 px-1.5 py-0.5 rounded border border-zinc-700">↵</span> Select
            </span>
            <span className="flex items-center gap-1">
              <span className="bg-zinc-800 text-zinc-300 px-1.5 py-0.5 rounded border border-zinc-700">TAB</span> Suggest
            </span>
          </div>

          {searchResponse?.executionTimeMs !== undefined && (
            <span className="text-emerald-400 font-bold">
              Latency: {searchResponse.executionTimeMs}ms ({flatResults.length} items)
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
