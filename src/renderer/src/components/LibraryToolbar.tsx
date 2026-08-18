import React from 'react';
import CustomSelect from './common/CustomSelect';

export type SortField = 'title' | 'size' | 'createdAt' | 'extension';
export type SortOrder = 'asc' | 'desc';
export type ViewMode = 'grid' | 'list';

interface LibraryToolbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  sortField: SortField;
  onSortFieldChange: (field: SortField) => void;
  sortOrder: SortOrder;
  onSortOrderChange: (order: SortOrder) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  selectedExtension: string;
  onExtensionChange: (ext: string) => void;
  availableExtensions: string[];
}

export const LibraryToolbar: React.FC<LibraryToolbarProps> = ({
  searchQuery,
  onSearchChange,
  sortField,
  onSortFieldChange,
  sortOrder,
  onSortOrderChange,
  viewMode,
  onViewModeChange,
  selectedExtension,
  onExtensionChange,
  availableExtensions,
}) => {
  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 bg-app-surface/50 border-b border-app-border">
      {/* Search Input */}
      <div className="relative flex-1 max-w-xs">
        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-app-text-muted text-xs">🔍</span>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Filter videos by title or path..."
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

      {/* Filter & Sort Controls */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {/* Extension Filter */}
        <CustomSelect
          options={[
            { value: 'ALL', label: 'All Extensions' },
            ...availableExtensions.map((ext) => ({ value: ext, label: ext.toUpperCase() }))
          ]}
          value={selectedExtension}
          onChange={onExtensionChange}
        />

        {/* Sort Field Selector */}
        <CustomSelect
          options={[
            { value: 'title', label: 'Sort by Title' },
            { value: 'size', label: 'Sort by Size' },
            { value: 'createdAt', label: 'Sort by Date Added' },
            { value: 'extension', label: 'Sort by Type' }
          ]}
          value={sortField}
          onChange={(val) => onSortFieldChange(val as SortField)}
        />

        {/* Sort Order Toggle */}
        <button
          onClick={() => onSortOrderChange(sortOrder === 'asc' ? 'desc' : 'asc')}
          className="bg-app-surface border border-app-border hover:border-app-border-hover text-app-text px-2.5 py-1.5 rounded-lg flex items-center space-x-1 transition-colors"
          title={`Order: ${sortOrder === 'asc' ? 'Ascending' : 'Descending'}`}
        >
          <span>{sortOrder === 'asc' ? '⬆️ Asc' : '⬇️ Desc'}</span>
        </button>

        {/* View Mode Toggle (Grid vs List) */}
        <div className="flex items-center bg-app-surface border border-app-border rounded-lg p-0.5">
          <button
            onClick={() => onViewModeChange('grid')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              viewMode === 'grid' ? 'bg-accent text-white shadow-sm' : 'text-app-text-muted hover:text-app-text'
            }`}
            title="Grid View"
          >
            田 Grid
          </button>
          <button
            onClick={() => onViewModeChange('list')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              viewMode === 'list' ? 'bg-accent text-white shadow-sm' : 'text-app-text-muted hover:text-app-text'
            }`}
            title="List View"
          >
            ≡ List
          </button>
        </div>
      </div>
    </div>
  );
};
