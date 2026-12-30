import {effectiveCourse} from '../utils/courseOrder';
import {activeScan,acceptsScan} from '../../../shared/scan-progress';
import type {DetailedScanProgress} from '../../../shared/media-contracts';
import {usePlayerStore} from '../stores/usePlayerStore';
import {available} from '../stores/useMediaStore';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { updateAvailability, useMediaStore, type MediaItem } from '../stores/useMediaStore';
import { useProfileStore } from '../stores/useProfileStore';

interface AvailabilityContextValue {
  missing: Set<string> | null;
  resume: MediaItem[];
  revision: number;
  refresh: () => void;
}

const AvailabilityContext = createContext<AvailabilityContextValue>({
  missing: null,
  resume: [],
  revision: 0,
  refresh: () => undefined,
});

/**
 * Headless profile-scoped file availability provider for the original LocalFlix UI.
 * Replaces the discontinued redesign workspace context without adding any UI or CSS.
 */
export function AvailabilityProvider({ children }: { children: ReactNode }) {
  const profile = useProfileStore((state) => state.activeProfile);
  const items = useMediaStore((state) => state.mediaItems);
  const [missing, setMissing] = useState<Set<string> | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!window.api?.onWorkspaceChanged) return undefined;
    return window.api.onWorkspaceChanged((id) => {
      if (id === profile?.id) setRevision((n) => n + 1);
    });
  }, [profile?.id]);

  useEffect(()=>{
    if(profile?.kind!=='study')return;
    const dispose=window.api?.onStudyPlaylistChanged?.(id=>{
      if(id!==profile.id)return;
      const media=useMediaStore.getState();
      void media.fetchLibrary();
      void media.fetchPlaylists();
    });
    // Only follow a full Study playlist. Explicit subsets, shuffled and custom
    // queues keep their snapshots. Leave the playing element and clock alone.
    const unsubscribe=useMediaStore.subscribe((media,previous)=>{
      if(media.playlists===previous.playlists&&media.mediaItems===previous.mediaItems)return;
      const player=usePlayerStore.getState();
      const {currentVideo,studyPlaylistId,shuffle}=player;
      if(!studyPlaylistId||!currentVideo||shuffle||currentVideo.profileId!==profile.id)return;
      const list=media.playlists.find(p=>p.id===studyPlaylistId);
      if(!list)return;
      const videoQueue=effectiveCourse(list,media.mediaItems,profile.id).filter(v=>v.profileId===profile.id&&available(v));
      const currentQueueIndex=videoQueue.findIndex(v=>v.id===currentVideo.id);
      if(currentQueueIndex<0)return;
      if(videoQueue.length===player.videoQueue.length&&videoQueue.every((v,i)=>v.id===player.videoQueue[i].id))return;
      usePlayerStore.setState({videoQueue,currentQueueIndex});
    });
    return ()=>{unsubscribe();dispose?.();};
  },[profile?.id,profile?.kind]);

  // One engine serializes all manual, watcher and queued scans.
  useEffect(()=>{
    if(!profile?.id||!window.api?.onScanProgress)return;
    const id=profile.id;
    let live=true;
    const receive=(p:DetailedScanProgress)=>{
      const store=useMediaStore.getState();
      if(!live||useProfileStore.getState().activeProfile?.id!==id||!acceptsScan(store.scanProgress,p,id))return;
      const active=activeScan(p);
      useMediaStore.setState({scanProgress:p,isScanning:active});
      if(!active){
        void store.fetchLibrary();
        if(p.thumbnailsGenerated||p.status!=='COMPLETED')void store.fetchPlaylists();
        setRevision(n=>n+1);
      }else if(p.committed && !store.scanProgress.committed && profile.kind!=='study'){
        void store.fetchLibrary();
      }
    };
    const off=window.api.onScanProgress(receive);
    void window.api.getScanStatus?.().then(p=>{if(live&&activeScan(p))receive(p)}).catch(()=>{});
    return ()=>{live=false;off();};
  },[profile?.id,profile?.kind]);

  const pathSignature = useMemo(() => items.map((v) => v.id + v.filePath).join('\n'), [items]);

  useEffect(() => {
    if (!profile || !pathSignature || !window.api?.availability) {
      setMissing(profile ? new Set() : null);
      return undefined;
    }
    let live = true;
    window.api
      .availability()
      .then((ids) => {
        if (!live) return;
        updateAvailability(ids);
        setMissing(new Set(ids));
      })
      .catch(() => {
        if (live) setMissing(null);
      });
    return () => {
      live = false;
    };
  }, [profile, pathSignature, revision]);

  useEffect(() => {
    const update = () => setRevision((n) => n + 1);
    window.addEventListener('focus', update);
    return () => {
      window.removeEventListener('focus', update);
    };
  }, []);

  const resume = useMemo(
    () =>
      items
        .filter(
          (v) =>
            v.watchHistory &&
            !v.watchHistory.completed &&
            v.watchHistory.lastPosition > 0 &&
            missing !== null &&
            !missing.has(v.id)
        )
        .sort(
          (a, b) =>
            new Date(b.watchHistory!.lastWatched).getTime() -
            new Date(a.watchHistory!.lastWatched).getTime()
        ),
    [items, missing]
  );

  const value = useMemo<AvailabilityContextValue>(
    () => ({
      missing,
      resume,
      revision,
      refresh: () => setRevision((n) => n + 1),
    }),
    [missing, resume, revision]
  );

  return <AvailabilityContext.Provider value={value}>{children}</AvailabilityContext.Provider>;
}

export function useAvailability() {
  return useContext(AvailabilityContext);
}
