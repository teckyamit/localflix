import type {DetailedScanProgress} from '../../../shared/media-contracts';
import { create } from 'zustand';
import { TOUR_STEPS, TourStep } from '../config/tourSteps';

interface OnboardingState {
  isInitialized: boolean;
  isFirstLaunch: boolean;
  dontShowQuickStart: boolean;
  currentSetupScreen: number; // 1: Welcome, 2: Folders, 3: Theme, 4: Preferences, 5: Quick Tour Launch
  
  // Folders setup state
  selectedFolders: Array<{ path: string; sizeGb: number; estVideos: number }>;
  isScanning: boolean;
  scanProgress: DetailedScanProgress;

  // Tour engine state
  isTourActive: boolean;
  currentStepIndex: number;
  isPaused: boolean;
  tourCompleted: boolean;
  tourSkipped: boolean;
  tooltipsEnabled: boolean;

  // Visual & app preferences
  themeMode: 'dark' | 'light' | 'system';
  accentColor: 'red' | 'blue' | 'emerald' | 'purple' | 'orange';
  playbackSpeed: number;
  volume: number;
  thumbnailSize: 'small' | 'medium' | 'large';
  gridSize: 'compact' | 'medium' | 'expanded';
  autoScan: boolean;
  startupScan: boolean;
  continueWatchingEnabled: boolean;

  // Actions
  initOnboarding: () => Promise<void>;
  startSetup: () => void;
  setSetupScreen: (screen: number) => void;
  setDontShowQuickStart: (value: boolean) => void;
  showQuickStartAgain: () => void;
  addFolder: (folderPath: string) => Promise<void>;
  removeFolder: (folderPath: string) => void;
  setThemeMode: (mode: 'dark' | 'light' | 'system') => void;
  setAccentColor: (color: 'red' | 'blue' | 'emerald' | 'purple' | 'orange') => void;
  setPreferences: (prefs: Partial<OnboardingState>) => void;
  
  // Tour actions
  startTour: () => void;
  nextStep: () => void;
  prevStep: () => void;
  setStepIndex: (index: number) => void;
  pauseTour: () => void;
  resumeTour: () => void;
  skipTour: () => void;
  finishTour: () => void;
  restartTour: () => void;
  resetOnboarding: () => void;
  toggleTooltips: (enabled?: boolean) => void;
  getCurrentStep: () => TourStep | null;
}

export const useOnboardingStore = create<OnboardingState>((set, get) => ({
  isInitialized: false,
  isFirstLaunch: false,
  dontShowQuickStart: false,
  currentSetupScreen: 1,

  selectedFolders: [],
  isScanning: false,
  scanProgress: { current: 0, total: 0 },

  isTourActive: false,
  currentStepIndex: 0,
  isPaused: false,
  tourCompleted: false,
  tourSkipped: false,
  tooltipsEnabled: true,

  themeMode: 'dark',
  accentColor: 'red',
  playbackSpeed: 1.0,
  volume: 0.8,
  thumbnailSize: 'medium',
  gridSize: 'medium',
  autoScan: true,
  startupScan: true,
  continueWatchingEnabled: true,

  initOnboarding: async () => {
    try {
      if (typeof window !== 'undefined' && window.api?.getSettings) {
        const settings = await window.api.getSettings();
        if (settings) {
          const dontShow = settings.dontShowQuickStart !== undefined
            ? !!settings.dontShowQuickStart
            : localStorage.getItem('dont_show_quick_start') === 'true';
          const completed = !!settings.onboardingCompleted;
          const skipped = !!settings.onboardingSkipped;
          const isFirst = !dontShow && !completed && !skipped;
          
          set({
            isInitialized: true,
            isFirstLaunch: isFirst,
            dontShowQuickStart: dontShow,
            tourCompleted: completed,
            tourSkipped: skipped,
            currentStepIndex: settings.onboardingStep || 0,
            tooltipsEnabled: settings.tooltipsEnabled !== undefined ? settings.tooltipsEnabled : true,
            themeMode: (settings.theme as 'dark' | 'light' | 'system') || 'dark',
            accentColor: (settings.accentColor as 'red' | 'blue' | 'emerald' | 'purple' | 'orange') || 'red',
            playbackSpeed: settings.playbackSpeed || 1.0,
            volume: settings.volume || 0.8,
            autoScan: settings.autoScan !== undefined ? settings.autoScan : true,
            startupScan: settings.startupScan !== undefined ? settings.startupScan : true,
            continueWatchingEnabled: settings.continueWatchingEnabled !== undefined ? settings.continueWatchingEnabled : true,
          });
          return;
        }
      }

      // LocalStorage Fallback
      const storedDontShow = localStorage.getItem('dont_show_quick_start') === 'true';
      const storedCompleted = localStorage.getItem('onboarding_completed') === 'true';
      const storedSkipped = localStorage.getItem('onboarding_skipped') === 'true';
      const storedStep = parseInt(localStorage.getItem('onboarding_step') || '0', 10);
      const isFirst = !storedDontShow && !storedCompleted && !storedSkipped;

      set({
        isInitialized: true,
        isFirstLaunch: isFirst,
        dontShowQuickStart: storedDontShow,
        tourCompleted: storedCompleted,
        tourSkipped: storedSkipped,
        currentStepIndex: storedStep,
      });
    } catch {
      set({ isInitialized: true, isFirstLaunch: true });
    }
  },

  startSetup: () => set({ isFirstLaunch: true, currentSetupScreen: 1 }),

  setDontShowQuickStart: (value) => {
    set({ dontShowQuickStart: value });
    if (value) {
      localStorage.setItem('dont_show_quick_start', 'true');
    } else {
      localStorage.setItem('dont_show_quick_start', 'false');
    }

    if (window.api?.updateSettings) {
      window.api.updateSettings({ dontShowQuickStart: value });
    }
  },

  showQuickStartAgain: () => {
    get().setDontShowQuickStart(false);
    set({
      isFirstLaunch: true,
      currentSetupScreen: 1,
      tourCompleted: false,
      tourSkipped: false,
    });
    localStorage.setItem('onboarding_completed', 'false');
    localStorage.setItem('onboarding_skipped', 'false');

    if (window.api?.updateSettings) {
      window.api.updateSettings({
        dontShowQuickStart: false,
        onboardingCompleted: false,
        onboardingSkipped: false,
      });
    }
  },

  setSetupScreen: (screen) => set({ currentSetupScreen: screen }),

  addFolder: async (folderPath) => {
    const existing = get().selectedFolders;
    if (existing.some((f) => f.path === folderPath)) return;

    set({ isScanning: true });

    // Estimate size & count (placeholder until scan completes)
    const simulatedSize = Math.floor(Math.random() * 120) + 10;
    const simulatedCount = Math.floor(Math.random() * 45) + 5;

    const updated = [...existing, { path: folderPath, sizeGb: simulatedSize, estVideos: simulatedCount }];
    set({ selectedFolders: updated });

    if (typeof window !== 'undefined' && window.api) {
      let registeredId:string|undefined;
      // Step 1: Register folder in DB — scanner requires a DB record to exist first
      if (window.api.createFolder) {
        try {
          registeredId=(await window.api.createFolder(folderPath)).id;
        } catch (err) {
          console.error('[OnboardingStore] createFolder failed:', err);
        }
      }

      // Step 2: Now scan the registered folder
      if (window.api.scanFolder) {
        const unsub = window.api.onScanProgress?.((prog) => {
          if(registeredId&&prog.folderId===registeredId)set({ scanProgress: prog });
        });

        try {
          await window.api.scanFolder(folderPath);
        } catch (err) {
          console.error('[OnboardingStore] scanFolder failed:', err);
        }

        if (unsub) unsub();
      }
    }

    set({ isScanning: false });
  },

  removeFolder: (folderPath) => {
    set((state) => ({
      selectedFolders: state.selectedFolders.filter((f) => f.path !== folderPath),
    }));
  },

  setThemeMode: (mode) => {
    set({ themeMode: mode });
    if (mode === 'light') {
      document.documentElement.classList.add('light-theme');
    } else {
      document.documentElement.classList.remove('light-theme');
    }
    localStorage.setItem('theme_mode', mode);

    if (window.api?.updateSettings) {
      window.api.updateSettings({ theme: mode });
    }
  },

  setAccentColor: (color) => {
    set({ accentColor: color });
    localStorage.setItem('theme_accent', color);
    if (window.api?.updateSettings) {
      window.api.updateSettings({ accentColor: color });
    }
  },

  setPreferences: (prefs) => {
    set(prefs);
    if (window.api?.updateSettings) {
      window.api.updateSettings(prefs as Record<string, unknown>);
    }
  },

  startTour: () => {
    set({
      isFirstLaunch: false,
      isTourActive: true,
      currentStepIndex: 0,
      isPaused: false,
    });
  },

  nextStep: () => {
    const nextIdx = get().currentStepIndex + 1;
    if (nextIdx >= TOUR_STEPS.length) {
      get().finishTour();
      return;
    }

    set({ currentStepIndex: nextIdx });
    localStorage.setItem('onboarding_step', nextIdx.toString());

    if (window.api?.updateSettings) {
      window.api.updateSettings({ onboardingStep: nextIdx });
    }
  },

  prevStep: () => {
    const prevIdx = Math.max(0, get().currentStepIndex - 1);
    set({ currentStepIndex: prevIdx });
    localStorage.setItem('onboarding_step', prevIdx.toString());

    if (window.api?.updateSettings) {
      window.api.updateSettings({ onboardingStep: prevIdx });
    }
  },

  setStepIndex: (index) => {
    set({ currentStepIndex: Math.min(Math.max(0, index), TOUR_STEPS.length - 1) });
  },

  pauseTour: () => set({ isPaused: true }),

  resumeTour: () => set({ isPaused: false }),

  skipTour: () => {
    set({
      isFirstLaunch: false,
      isTourActive: false,
      tourSkipped: true,
    });
    localStorage.setItem('onboarding_skipped', 'true');

    if (window.api?.updateSettings) {
      window.api.updateSettings({ onboardingSkipped: true });
    }
  },

  finishTour: () => {
    set({
      isFirstLaunch: false,
      isTourActive: false,
      tourCompleted: true,
      tourSkipped: false,
    });
    localStorage.setItem('onboarding_completed', 'true');

    if (window.api?.updateSettings) {
      window.api.updateSettings({ onboardingCompleted: true });
    }
  },

  restartTour: () => {
    set({
      isFirstLaunch: false,
      isTourActive: true,
      currentStepIndex: 0,
      isPaused: false,
      tourCompleted: false,
      tourSkipped: false,
    });
    localStorage.setItem('onboarding_completed', 'false');
    localStorage.setItem('onboarding_step', '0');

    if (window.api?.updateSettings) {
      window.api.updateSettings({ onboardingCompleted: false, onboardingStep: 0, onboardingSkipped: false });
    }
  },

  resetOnboarding: () => {
    set({
      isFirstLaunch: true,
      currentSetupScreen: 1,
      isTourActive: false,
      currentStepIndex: 0,
      isPaused: false,
      tourCompleted: false,
      tourSkipped: false,
      dontShowQuickStart: false,
    });
    localStorage.removeItem('onboarding_completed');
    localStorage.removeItem('onboarding_skipped');
    localStorage.removeItem('onboarding_step');
    localStorage.removeItem('dont_show_quick_start');

    if (window.api?.updateSettings) {
      window.api.updateSettings({ onboardingCompleted: false, onboardingStep: 0, onboardingSkipped: false, dontShowQuickStart: false });
    }
  },

  toggleTooltips: (enabled) => {
    const val = enabled !== undefined ? enabled : !get().tooltipsEnabled;
    set({ tooltipsEnabled: val });
    if (window.api?.updateSettings) {
      window.api.updateSettings({ tooltipsEnabled: val });
    }
  },

  getCurrentStep: () => {
    const { isTourActive, currentStepIndex } = get();
    if (!isTourActive || currentStepIndex < 0 || currentStepIndex >= TOUR_STEPS.length) return null;
    return TOUR_STEPS[currentStepIndex];
  },
}));
