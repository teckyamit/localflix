import { create } from 'zustand';
import {switchLearning} from './useLearningStore'
import {selectStorage} from '../utils/profileStorage'
import {studySessionEngine} from '../services/studySessionEngine'
import {switchAppearance} from './useAppearanceStore'
import {switchPlayer,usePlayerStore} from './usePlayerStore'
import { invalidateLibrary, useMediaStore } from './useMediaStore';

export interface ProfileFolderInfo {
  id: string;
  name: string;
  path: string;
}

export interface UserProfile {
  kind?:'study'|'entertainment';
  id: string;
  name: string;
  avatar: string;
  isDefault: boolean;
  folders?: ProfileFolderInfo[];
  createdAt?: string;
}

interface ProfileState {
  profiles: UserProfile[];
  activeProfile: UserProfile | null;
  isLoading: boolean;
  isProfileModalOpen: boolean;
  fetchProfiles: () => Promise<void>;
  fetchActiveProfile: () => Promise<void>;
  setActiveProfile: (id: string) => Promise<void>;
  createProfile: (name: string, avatar?: string, isDefault?: boolean, folderIds?: string[],kind?:'study'|'entertainment') => Promise<UserProfile | null>;
  updateProfile: (id: string, data: { name?: string; avatar?: string; isDefault?: boolean; folderIds?: string[] }) => Promise<void>;
  deleteProfile: (id: string) => Promise<void>;
  setDefaultProfile: (id: string) => Promise<void>;
  setProfileModalOpen: (open: boolean) => void;
}

let switching=false,profileRequest=0;
const isApiAvailable = () => typeof window !== 'undefined' && Boolean(window.api);

export const useProfileStore = create<ProfileState>((set, get) => ({
  profiles: [],
  activeProfile: null,
  isLoading: false,
  isProfileModalOpen: false,

  fetchProfiles: async () => {
    if (isApiAvailable() && window.api.getProfiles) {
      try {
        set({ isLoading: true });
        const list = await window.api.getProfiles();
        set({ profiles: (list as UserProfile[]) || [], isLoading: false });
      } catch (err) {
        console.error('[ProfileStore] Failed to fetch profiles:', err);
        set({ isLoading: false });
      }
    }
  },

  fetchActiveProfile: async () => {
    if (isApiAvailable() && window.api.getActiveProfile) {
      try {
        const request=++profileRequest;
        const active = await window.api.getActiveProfile();
        if(switching||request!==profileRequest)return;
        set({ activeProfile: (active as UserProfile) || null });

        // Synchronize media store with active profile
        const mediaStore = useMediaStore.getState();
        await mediaStore.fetchLibrary();
        await mediaStore.fetchPlaylists();
        await mediaStore.fetchTags();
      } catch (err) {
        console.error('[ProfileStore] Failed to fetch active profile:', err);
      }
    }
  },

  setActiveProfile: async (id: string) => {
    if (isApiAvailable() && window.api.setActiveProfile) {
      if(switching)return;
      try {
        switching=true;profileRequest++
        const player=usePlayerStore.getState()
        if(player.currentVideo){
          await player.saveCurrentProgress()
          player.stopVideo()
        }
        studySessionEngine.finalizeCurrentSession(false)
        invalidateLibrary()
        useMediaStore.setState({isScanning:false,scanProgress:{current:0,total:0},mediaItems:[],libraryFolders:[],tags:[],playlists:[],selectedPlaylistId:null,selectedMediaItem:null})
        set({activeProfile:null})
        const active = await window.api.setActiveProfile(id);
        selectStorage(id);switchAppearance(id);switchPlayer(id);await switchLearning(id)
        const pref=await window.api.getSettings?.();
        if(typeof pref?.autoPlayNext==='boolean')usePlayerStore.setState({autoPlayNext:pref.autoPlayNext})
        set({ activeProfile: active as UserProfile });
        await get().fetchProfiles();

        // Refresh media store for new profile
        const mediaStore = useMediaStore.getState();
        await mediaStore.fetchLibrary();
        await mediaStore.fetchPlaylists();
        await mediaStore.fetchTags();
      } finally { switching=false }
    }
  },

  createProfile: async (name: string, avatar = '📚', isDefault = false, folderIds?: string[],kind?:'study'|'entertainment') => {
    if (isApiAvailable() && window.api.createProfile) {
      try {
        const created = await window.api.createProfile({ name, avatar, isDefault, folderIds,kind });
        await get().fetchProfiles();
        return created as UserProfile;
      } catch (err) {
        console.error('[ProfileStore] Failed to create profile:', err);
        return null;
      }
    }
    return null;
  },

  updateProfile: async (id: string, data) => {
    if (isApiAvailable() && window.api.updateProfile) {
      try {
        await window.api.updateProfile({ id, ...data });
        await get().fetchProfiles();
        if (get().activeProfile?.id === id) {
          await get().fetchActiveProfile();

          // Refresh media store if active profile folders/settings changed
          const mediaStore = useMediaStore.getState();
          await mediaStore.fetchLibrary();
          await mediaStore.fetchPlaylists();
          await mediaStore.fetchTags();
        }
      } catch (err) {
        console.error('[ProfileStore] Failed to update profile:', err);
      }
    }
  },

  deleteProfile: async (id: string) => {
    if (isApiAvailable() && window.api.deleteProfile) {
      try {
        await window.api.deleteProfile(id);
        await get().fetchProfiles();
        await get().fetchActiveProfile();

        // Refresh media store after profile deletion
        const mediaStore = useMediaStore.getState();
        await mediaStore.fetchLibrary();
        await mediaStore.fetchPlaylists();
        await mediaStore.fetchTags();
      } catch (err) {
        console.error('[ProfileStore] Failed to delete profile:', err);
      }
    }
  },

  setDefaultProfile: async (id: string) => {
    if (isApiAvailable() && window.api.setDefaultProfile) {
      try {
        await window.api.setDefaultProfile(id);
        await get().fetchProfiles();
        if (get().activeProfile?.id === id) {
          await get().fetchActiveProfile();
        }
      } catch (err) {
        console.error('[ProfileStore] Failed to set default profile:', err);
      }
    }
  },

  setProfileModalOpen: (open: boolean) => set({ isProfileModalOpen: open }),
}));
