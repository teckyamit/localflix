import { useState, useEffect } from 'react';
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
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {children}
      </main>
    </div>
  );
}

export default function App() {
  const initOnboarding = useOnboardingStore((state) => state.initOnboarding);
  const { removalProgressInfo, setRemovalProgressInfo, removeFolderSafely } = useMediaStore();
  const [showFirstCloseModal, setShowFirstCloseModal] = useState(false);

  useEffect(() => {
    initOnboarding();
    useAppearanceStore.getState().applyDOMTokens();
    mediaSessionSync.init();

    let unbindClose: (() => void) | undefined;
    let unbindTray: (() => void) | undefined;

    if ((window.api as any)?.onCloseRequested) {
      unbindClose = (window.api as any).onCloseRequested(() => {
        setShowFirstCloseModal(true);
      });
    }

    if ((window.api as any)?.onTrayCommand) {
      unbindTray = (window.api as any).onTrayCommand((cmd: string) => {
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
      if ((window.api as any)?.hideToTray) (window.api as any).hideToTray();
    } else {
      if ((window.api as any)?.exitApp) (window.api as any).exitApp();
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

        {/* Toast Container & Global Task Manager */}
        <ToastContainer />
        <GlobalTaskManagerWidget />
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
        <FloatingHelpButton />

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
