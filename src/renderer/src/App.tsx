import { useState, useEffect, useRef } from 'react';
import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import Profiles from './pages/Profiles';
import Home from './pages/Home';
import Movies from './pages/Movies';
import TvShows from './pages/TvShows';
import Library from './pages/Library';
import Music from './pages/Music';
import Settings from './pages/Settings';
import Player from './pages/Player';
import Playlists from './pages/Playlists';
import Search from './pages/Search';
import Statistics from './pages/Statistics';
import Tags from './pages/Tags';
import LearningHub from './pages/LearningHub';
import FeatureCenter from './pages/FeatureCenter';
import { useOnboardingStore } from './stores/useOnboardingStore';
import { useAppearanceStore } from './stores/useAppearanceStore';
import { useProfileStore } from './stores/useProfileStore';
import { AvailabilityProvider } from './hooks/useAvailability';
import ToastContainer from './components/ToastContainer';
import FirstLaunchModal from './components/onboarding/FirstLaunchModal';
import SpotlightOverlay from './components/onboarding/SpotlightOverlay';
import FloatingHelpButton from './components/onboarding/FloatingHelpButton';
import { GlobalTaskManagerWidget } from './components/common/GlobalTaskManagerWidget';
import { ScanDashboardModal } from './components/common/ScanDashboardModal';
import { LibraryRemovalModal } from './components/common/LibraryRemovalModal';
import { DevDiagnosticPanel } from './components/common/DevDiagnosticPanel';
import CommandPaletteModal from './components/common/CommandPaletteModal';
import { useMediaStore } from './stores/useMediaStore';
import { mediaSessionSync } from './services/mediaSessionSync';
import FirstTimeCloseModal from './components/common/FirstTimeCloseModal';
import GlobalNowPlayingBar from './components/common/GlobalNowPlayingBar';
import { usePlayerStore } from './stores/usePlayerStore';

export interface VideoRecord {
  id?: string;
  path: string;
  title: string;
  size: number;
  extension: string;
  createdAt: string;
}

function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-app-bg text-app-text">
      <Sidebar />
      <main data-sidebar-content className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {children}
      </main>
    </div>
  );
}

export default function App() {
  const profileId = useProfileStore((state) => state.activeProfile?.id);
  const initOnboarding = useOnboardingStore((state) => state.initOnboarding);
  const removalProgressInfo = useMediaStore(state => state.removalProgressInfo);
  const setRemovalProgressInfo = useMediaStore(state => state.setRemovalProgressInfo);
  const removeFolderSafely = useMediaStore(state => state.removeFolderSafely);
  const mini=usePlayerStore(s=>!!s.currentVideo&&s.playerMode==='mini');
  const [floatingBottom,setFloatingBottom]=useState<number>();
  useEffect(()=>{
    const player=mini?document.querySelector('[data-tour="player-overlay"]'):null;
    if(!player){setFloatingBottom(undefined);return;}
    const resize=()=>setFloatingBottom(window.innerHeight-player.getBoundingClientRect().top+14);
    const observer=new ResizeObserver(resize);
    resize();
    observer.observe(player);
    window.addEventListener('resize',resize);
    return ()=>{observer.disconnect();window.removeEventListener('resize',resize);};
  },[mini]);
  const floatingControls = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controls = floatingControls.current;
    if (!controls) return;
    // Let the last folder row scroll clear of the actual floating stack.
    const root = document.documentElement;
    const measure = () => {
      const space = window.innerHeight - controls.getBoundingClientRect().top + 14;
      root.style.setProperty('--floating-clearance', Math.ceil(space) + 'px');
    };
    const observer = new ResizeObserver(measure);
    observer.observe(controls);
    measure();
    return () => {
      observer.disconnect();
      root.style.removeProperty('--floating-clearance');
    };
  }, [profileId, floatingBottom]);
  const [showFirstCloseModal, setShowFirstCloseModal] = useState(false);

  useEffect(() => {
    initOnboarding();
    useAppearanceStore.getState().applyDOMTokens();
    mediaSessionSync.init();

    let unbindClose: (() => void) | undefined;
    let unbindTray: (() => void) | undefined;

    if (window.api?.onCloseRequested) {
      unbindClose = window.api.onCloseRequested(() => {
        setShowFirstCloseModal(true);
      });
    }

    if (window.api?.onTrayCommand) {
      unbindTray = window.api.onTrayCommand((cmd: string) => {
        const playerState = usePlayerStore.getState();
        if (cmd === 'play-pause') {
          playerState.setIsPlaying(!playerState.isPlaying);
        } else if (cmd === 'next') {
          playerState.playNext();
        } else if (cmd === 'previous') {
          playerState.playPrevious();
        } else if (cmd === 'mini-player') {
          playerState.setPlayerMode('mini');
        }
      });
    }

    return () => {
      mediaSessionSync.dispose();
      if (unbindClose) unbindClose();
      if (unbindTray) unbindTray();
    };
  }, [initOnboarding]);

  const handleConfirmFirstClose = (action: 'tray' | 'exit', remember: boolean) => {
    setShowFirstCloseModal(false);
    if (remember) {
      localStorage.setItem('localflix_close_action', action);
      if (window.api?.updateSettings) {
        window.api.updateSettings({ closeAction: action });
      }
    }
    if (action === 'tray') {
      void window.api?.hideToTray?.().catch(error => console.warn('Could not minimize to tray', error));
    } else {
      void window.api?.exitApp?.().catch(error => console.warn('Could not exit', error));
    }
  };

  const handleCancelScanAndRemove = async () => {
    if (removalProgressInfo && removalProgressInfo.folderId) {
      const folderId = removalProgressInfo.folderId;
      setRemovalProgressInfo(null);
      await removeFolderSafely(folderId, true);
    }
  };

  return (
    <Router>
      <div className="relative w-screen h-screen overflow-hidden bg-app-bg text-app-text font-sans">
        <AvailabilityProvider key={profileId}>
          <Routes>
            <Route path="/" element={<Profiles />} />

            <Route
              path="/home"
              element={
                <AppLayout>
                  <Home />
                </AppLayout>
              }
            />

            <Route
              path="/movies"
              element={
                <AppLayout>
                  <Movies />
                </AppLayout>
              }
            />

            <Route
              path="/tv"
              element={
                <AppLayout>
                  <TvShows />
                </AppLayout>
              }
            />

            <Route
              path="/tv/:seriesId"
              element={
                <AppLayout>
                  <TvShows />
                </AppLayout>
              }
            />

            <Route
              path="/library"
              element={
                <AppLayout>
                  <Library />
                </AppLayout>
              }
            />

            <Route
              path="/music"
              element={
                <AppLayout>
                  <Music />
                </AppLayout>
              }
            />

            <Route
              path="/search"
              element={
                <AppLayout>
                  <Search />
                </AppLayout>
              }
            />

            <Route
              path="/statistics"
              element={
                <AppLayout>
                  <Statistics />
                </AppLayout>
              }
            />

            <Route
              path="/tags"
              element={
                <AppLayout>
                  <Tags />
                </AppLayout>
              }
            />

            <Route
              path="/settings"
              element={
                <AppLayout>
                  <Settings />
                </AppLayout>
              }
            />

            <Route
              path="/playlists"
              element={
                <AppLayout>
                  <Playlists />
                </AppLayout>
              }
            />

            <Route
              path="/learning-hub"
              element={
                <AppLayout>
                  <LearningHub />
                </AppLayout>
              }
            />

            <Route
              path="/features"
              element={
                <AppLayout>
                  <FeatureCenter />
                </AppLayout>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>

          {/* Global Now Playing Universal Return Dock */}
          <GlobalNowPlayingBar />

          {/* Video Player overlay */}
          <Player />
        </AvailabilityProvider>

        {/* Toast Container & Global Task Manager */}
        <div ref={floatingControls} className="fixed right-6 z-40 pointer-events-none flex flex-col items-end max-w-[calc(100vw-48px)]" style={{bottom:floatingBottom??'1.5rem'}}>
          <ToastContainer />
          <FloatingHelpButton />
          <GlobalTaskManagerWidget />
        </div>
        <ScanDashboardModal />
        <LibraryRemovalModal
          removalInfo={removalProgressInfo}
          onCancelScanAndRemove={handleCancelScanAndRemove}
          onCloseModal={() => setRemovalProgressInfo(null)}
        />
        <DevDiagnosticPanel />
        <CommandPaletteModal />

        {/* Onboarding Setup & Interactive Tour */}
        <FirstLaunchModal />
        <SpotlightOverlay />

        {/* First Time Window Close Confirmation Modal */}
        <FirstTimeCloseModal
          isOpen={showFirstCloseModal}
          onClose={() => setShowFirstCloseModal(false)}
          onConfirmChoice={handleConfirmFirstClose}
        />
      </div>
    </Router>
  );
}
