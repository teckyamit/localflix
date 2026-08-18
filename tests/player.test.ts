import { describe, it, expect, beforeEach } from 'vitest';
import { usePlayerStore } from '../src/renderer/src/stores/usePlayerStore';
import { MediaItem } from '../src/renderer/src/stores/useMediaStore';

const mockVideo1: MediaItem = {
  id: 'v1',
  filePath: '/movies/1.mp4',
  fileName: '1.mp4',
  fileSize: 1000,
  title: 'Movie 1',
  type: 'MOVIE'
};

const mockVideo2: MediaItem = {
  id: 'v2',
  filePath: '/movies/2.mp4',
  fileName: '2.mp4',
  fileSize: 2000,
  title: 'Movie 2',
  type: 'MOVIE'
};

describe('usePlayerStore Player State Unit Tests', () => {
  beforeEach(() => {
    usePlayerStore.getState().stopVideo();
  });

  it('should initialize with default states', () => {
    const state = usePlayerStore.getState();
    expect(state.currentVideo).toBeNull();
    expect(state.isPlaying).toBe(false);
    expect(state.currentTime).toBe(0);
  });

  it('should start video playback and set queue correctly', () => {
    const store = usePlayerStore.getState();
    store.playVideo(mockVideo1, [mockVideo1, mockVideo2]);

    const state = usePlayerStore.getState();
    expect(state.currentVideo).toEqual(mockVideo1);
    expect(state.isPlaying).toBe(true);
    expect(state.videoQueue).toEqual([mockVideo1, mockVideo2]);
    expect(state.currentQueueIndex).toBe(0);
  });

  it('should transition to next video in queue', () => {
    const store = usePlayerStore.getState();
    store.playVideo(mockVideo1, [mockVideo1, mockVideo2]);

    store.playNext();
    const state = usePlayerStore.getState();
    expect(state.currentVideo).toEqual(mockVideo2);
    expect(state.currentQueueIndex).toBe(1);
  });

  it('should transition back to previous video in queue', () => {
    const store = usePlayerStore.getState();
    store.playVideo(mockVideo1, [mockVideo1, mockVideo2]);
    store.playNext();

    store.playPrevious();
    const state = usePlayerStore.getState();
    expect(state.currentVideo).toEqual(mockVideo1);
    expect(state.currentQueueIndex).toBe(0);
  });

  it('should adjust volume preferences', () => {
    const store = usePlayerStore.getState();
    store.setVolume(0.5);
    store.setMuted(true);

    const state = usePlayerStore.getState();
    expect(state.volume).toBe(0.5);
    expect(state.muted).toBe(true);
  });
});
