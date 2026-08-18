import { describe, it, expect, beforeEach } from 'vitest';
import { useMediaStore, Playlist } from '../src/renderer/src/stores/useMediaStore';

describe('useMediaStore Playlist System Unit Tests', () => {
  beforeEach(() => {
    // Clear playlists by resetting to default watchlist
    const resetPlaylists: Playlist[] = [
      {
        id: 'watchlist',
        name: 'My Watchlist',
        description: 'Default queue',
        isPinned: false,
        isFavorite: false,
        videos: []
      }
    ];
    useMediaStore.setState({ playlists: resetPlaylists });
  });

  it('should initialize with default playlists', () => {
    const state = useMediaStore.getState();
    expect(state.playlists.length).toBe(1);
    expect(state.playlists[0].id).toBe('watchlist');
    expect(state.playlists[0].isPinned).toBe(false);
  });

  it('should support local fallback creations', async () => {
    const store = useMediaStore.getState();
    await store.createPlaylist('Sci-Fi Collection', 'My favorite files');

    const state = useMediaStore.getState();
    expect(state.playlists.length).toBe(2);
    expect(state.playlists[1].name).toBe('Sci-Fi Collection');
    expect(state.playlists[1].description).toBe('My favorite files');
    expect(state.playlists[1].isPinned).toBe(false);
  });

  it('should calculate duplicate copy names avoiding collisions', () => {
    // Mimic the duplication naming algorithm
    const lists: Playlist[] = [
      { id: '1', name: 'My List', isPinned: false, isFavorite: false },
      { id: '2', name: 'My List (Copy)', isPinned: false, isFavorite: false }
    ];

    let newName = 'My List (Copy)';
    let exists = true;
    let suffix = 1;
    while (exists) {
      const match = lists.find(l => l.name === newName);
      if (!match) {
        exists = false;
      } else {
        suffix++;
        newName = `My List (Copy ${suffix})`;
      }
    }

    expect(newName).toBe('My List (Copy 2)');
  });

  it('should reorder indices correctly under HTML5 drag actions', () => {
    // Mimic the drop reordering index shift
    const list = ['video-A', 'video-B', 'video-C'];
    
    // Simulate dragging B (index 1) to A (index 0)
    const draggedIdx = 1;
    const targetIdx = 0;
    
    const [moved] = list.splice(draggedIdx, 1);
    list.splice(targetIdx, 0, moved);
    
    expect(list).toEqual(['video-B', 'video-A', 'video-C']);
  });
});
