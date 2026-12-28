import { usePlayerStore } from '../stores/usePlayerStore';
import { parseFileName } from '../utils/mediaUtils';

class MediaSessionSync {
  private initialized = false;
  private unsubscribe?: () => void;
  private lastMediaId: string | null = null;

  public init() {
    if (this.initialized || typeof window === 'undefined' || !('mediaSession' in navigator)) return;

    this.initialized = true;

    // Attach Windows OS Media Key Handlers
    try {
      navigator.mediaSession.setActionHandler('play', () => {
        usePlayerStore.getState().setIsPlaying(true);
      });

      navigator.mediaSession.setActionHandler('pause', () => {
        usePlayerStore.getState().setIsPlaying(false);
      });

      navigator.mediaSession.setActionHandler('previoustrack', () => {
        usePlayerStore.getState().playPrevious();
      });

      navigator.mediaSession.setActionHandler('nexttrack', () => {
        usePlayerStore.getState().playNext();
      });

      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime !== undefined && details.seekTime !== null) {
          usePlayerStore.getState().setProgress(details.seekTime, usePlayerStore.getState().duration);
        }
      });
    } catch (err) {
      console.warn('[MEDIA_SESSION] Failed to bind navigator.mediaSession handlers:', err);
    }

    // Subscribe to Zustand store updates
    this.unsubscribe = usePlayerStore.subscribe((state) => {
      this.syncState(state);
    });
  }

  public dispose() {
    if (!this.initialized) return;
    this.initialized = false;
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.lastMediaId = null;
    const actions: MediaSessionAction[] = ['play','pause','previoustrack','nexttrack','seekto'];
    for (const action of actions) {
      try {
        navigator.mediaSession.setActionHandler(action, null);
      } catch (error) {
        console.warn('Could not release media key', action, error);
      }
    }
  }

  private syncState(state: ReturnType<typeof usePlayerStore.getState>) {
    if (!('mediaSession' in navigator)) return;
    if (!state.currentVideo) {
      if (this.lastMediaId) {
        this.lastMediaId = null;
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.playbackState = 'none';
      }
      return;
    }

    const currentVideo = state.currentVideo;
    const parsed = parseFileName(currentVideo.title || currentVideo.fileName);
    const title = parsed.title;
    const artist = currentVideo.artist || 'LocalFlix';
    const album = currentVideo.album || 'Offline Media';

    // Update MediaMetadata if media changed
    if (this.lastMediaId !== currentVideo.id) {
      this.lastMediaId = currentVideo.id;

      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: title,
          artist: artist,
          album: album,
          artwork: [
            {
              src: currentVideo.posterPath || currentVideo.thumbnail || 'media://icon.png',
              sizes: '512x512',
              type: 'image/png'
            }
          ]
        });

        // Trigger Windows OS Notification on track change
        if (window.api?.showNotification) {
          void window.api.showNotification({
            title: `Now Playing: ${title}`,
            body: `${artist} • ${album}`,
            icon: currentVideo.posterPath || currentVideo.thumbnail || undefined
          }).catch(error => console.warn('Notification failed', error));
        }
      } catch (err) {
        console.warn('[MEDIA_SESSION] Failed setting MediaMetadata:', err);
      }
    }

    // Update playback state
    navigator.mediaSession.playbackState = state.isPlaying ? 'playing' : 'paused';

    // Update Position State
    if ('setPositionState' in navigator.mediaSession && state.duration > 0) {
      try {
        navigator.mediaSession.setPositionState({
          duration: state.duration,
          playbackRate: state.playbackSpeed || 1.0,
          position: Math.max(0, Math.min(state.currentTime, state.duration))
        });
      } catch (error) {
        console.warn('Invalid media session position', error);
      }
    }
  }
}

export const mediaSessionSync = new MediaSessionSync();
