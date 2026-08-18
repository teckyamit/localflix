import { describe, it, expect } from 'vitest';
import { useMediaStore } from '../src/renderer/src/stores/useMediaStore';
import { usePlayerStore } from '../src/renderer/src/stores/usePlayerStore';

describe('LocalFlix Zustand Stores', () => {
  it('should initialize with empty media items and library folders', () => {
    const { mediaItems, libraryFolders } = useMediaStore.getState();
    expect(mediaItems).toEqual([]);
    expect(libraryFolders).toEqual([]);
  });

  it('should support adding and removing library folder targets', async () => {
    const store = useMediaStore.getState();
    expect(store.libraryFolders.length).toBe(0);

    await useMediaStore.getState().addFolder('C:\\Videos');
    expect(useMediaStore.getState().libraryFolders.some((f) => f.path === 'C:\\Videos')).toBe(true);

    const addedFolder = useMediaStore.getState().libraryFolders.find((f) => f.path === 'C:\\Videos');
    if (addedFolder) {
      await useMediaStore.getState().removeFolder(addedFolder.id);
    }
    expect(useMediaStore.getState().libraryFolders.length).toBe(0);
  });

  it('should handle video selection and playback toggles', () => {
    const playerStore = usePlayerStore.getState();

    expect(playerStore.currentVideo).toBeNull();
    expect(playerStore.isPlaying).toBe(false);

    const mockVideo: any = {
      id: 'mock-1',
      title: 'Inception',
      filePath: 'C:\\Videos\\Inception.mp4',
      fileName: 'Inception.mp4',
      fileSize: 1024,
      type: 'MOVIE',
    };

    usePlayerStore.getState().playVideo(mockVideo);

    expect(usePlayerStore.getState().currentVideo).toEqual(mockVideo);
    expect(usePlayerStore.getState().isPlaying).toBe(true);

    usePlayerStore.getState().stopVideo();
    expect(usePlayerStore.getState().currentVideo).toBeNull();
    expect(usePlayerStore.getState().isPlaying).toBe(false);
  });
});
