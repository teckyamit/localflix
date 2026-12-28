import React, { useState } from 'react';
import { Filter, RotateCcw, ChevronDown, Check, Sparkles } from 'lucide-react';
import { useAdvancedFilterStore } from '../../stores/useAdvancedFilterStore';
import { useMediaStore } from '../../stores/useMediaStore';

export const AdvancedFilterPanel: React.FC = () => {
  const {
    mediaType,
    setMediaType,
    watchStatus,
    setWatchStatus,
    minDurationMins,
    setMinDurationMins,
    maxDurationMins,
    setMaxDurationMins,
    resolution,
    setResolution,
    selectedTagIds,
    toggleTagId,
    courseOnly,
    setCourseOnly,
    resetFilters,
    isFiltered
  } = useAdvancedFilterStore();

  const { tags } = useMediaStore();
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="bg-zinc-950 border border-white/10 rounded-2xl p-4 shadow-xl transition-all">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <Filter className="w-4 h-4" />
          </div>
          <span className="text-xs font-bold text-white tracking-wide uppercase">Smart Filter System</span>
          {isFiltered() && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 border border-rose-500/30">
              Active Filters
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isFiltered() && (
            <button
              onClick={resetFilters}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white text-xs transition-colors"
            >
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
          )}
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-white text-xs font-semibold border border-white/10 transition-colors"
          >
            {isExpanded ? 'Collapse' : 'Expand Filters'}
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {/* Primary Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 mt-3 text-xs">
        {/* Watch Status Quick Chips */}
        {(['ALL', 'UNWATCHED', 'IN_PROGRESS', 'COMPLETED'] as const).map((status) => (
          <button
            key={status}
            onClick={() => setWatchStatus(status)}
            className={`px-3 py-1.5 rounded-xl font-medium transition-all border ${
              watchStatus === status
                ? 'bg-rose-600 text-white border-rose-500 shadow-md shadow-rose-900/20'
                : 'bg-zinc-900 text-zinc-400 border-white/5 hover:bg-zinc-850 hover:text-zinc-200'
            }`}
          >
            {status.replace('_', ' ')}
          </button>
        ))}

        {/* Resolution Filter */}
        <select
          value={resolution}
          onChange={(e) => setResolution(e.target.value)}
          className="bg-zinc-900 border border-white/10 text-zinc-300 rounded-xl px-3 py-1.5 text-xs font-medium focus:outline-none focus:border-rose-500/50"
        >
          <option value="ALL">All Resolutions</option>
          <option value="4K">4K / 2160p</option>
          <option value="1080p">1080p Full HD</option>
          <option value="720p">720p HD</option>
        </select>

        {/* Course Filter toggle */}
        <button
          onClick={() => setCourseOnly(!courseOnly)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-medium border transition-all ${
            courseOnly
              ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
              : 'bg-zinc-900 text-zinc-400 border-white/5 hover:bg-zinc-850'
          }`}
        >
          <Sparkles className="w-3 h-3 text-emerald-400" />
          Courses Only
        </button>
      </div>

      {/* Expanded Multi-Condition Panel */}
      {isExpanded && (
        <div className="pt-4 mt-3 border-t border-white/10 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {/* Media Type */}
          <div className="space-y-1.5">
            <label className="text-zinc-400 font-medium">Media Category</label>
            <select
              value={mediaType}
              onChange={(e) => setMediaType(e.target.value)}
              className="w-full bg-zinc-900 border border-white/10 text-white rounded-xl px-3 py-2 text-xs focus:outline-none"
            >
              <option value="ALL">All Media Types</option>
              <option value="MOVIE">Movies</option>
              <option value="TV_SHOW">TV Shows</option>
              <option value="COURSE">Educational Courses</option>
              <option value="DOCUMENTARY">Documentaries</option>
              <option value="MUSIC_VIDEO">Music Videos</option>
            </select>
          </div>

          {/* Min / Max Duration */}
          <div className="space-y-1.5">
            <label className="text-zinc-400 font-medium">Duration Range (Minutes)</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                placeholder="Min mins"
                value={minDurationMins || ''}
                onChange={(e) => setMinDurationMins(Number(e.target.value))}
                className="w-1/2 bg-zinc-900 border border-white/10 text-white rounded-xl px-3 py-2 text-xs focus:outline-none"
              />
              <span className="text-zinc-500">-</span>
              <input
                type="number"
                placeholder="Max mins"
                value={maxDurationMins || ''}
                onChange={(e) => setMaxDurationMins(Number(e.target.value))}
                className="w-1/2 bg-zinc-900 border border-white/10 text-white rounded-xl px-3 py-2 text-xs focus:outline-none"
              />
            </div>
          </div>

          {/* Tags Multi-select */}
          <div className="space-y-1.5">
            <label className="text-zinc-400 font-medium">Tags ({selectedTagIds.length} selected)</label>
            <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto p-2 bg-zinc-900 rounded-xl border border-white/10">
              {tags.length === 0 ? (
                <span className="text-[11px] text-zinc-500">No tags defined</span>
              ) : (
                tags.map((t) => {
                  const isSelected = selectedTagIds.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      onClick={() => toggleTagId(t.id)}
                      className={`text-[10px] px-2 py-0.5 rounded-lg flex items-center gap-1 transition-all ${
                        isSelected
                          ? 'bg-rose-500 text-white font-bold'
                          : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                      }`}
                    >
                      {isSelected && <Check className="w-2.5 h-2.5" />}
                      {t.name}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
