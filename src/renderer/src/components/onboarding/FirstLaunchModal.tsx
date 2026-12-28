import {scanDisplay} from '../../../../shared/scan-progress';
import { useState } from 'react';
import { Play, Sparkles, FolderPlus, Check, ArrowRight, ShieldCheck, Sun, Moon, Laptop, Volume2, Gauge, LayoutGrid, Trash2, Loader2, Info } from 'lucide-react';
import { useOnboardingStore } from '../../stores/useOnboardingStore';

export default function FirstLaunchModal() {
  const {
    isFirstLaunch,
    currentSetupScreen,
    setSetupScreen,
    startTour,
    skipTour,
    setDontShowQuickStart,
    selectedFolders,
    addFolder,
    removeFolder,
    isScanning,
    scanProgress,
    themeMode,
    setThemeMode,
    accentColor,
    setAccentColor,
    playbackSpeed,
    volume,
    thumbnailSize,
    gridSize,
    autoScan,
    startupScan,
    continueWatchingEnabled,
    setPreferences,
  } = useOnboardingStore();

  const [showLearnMore, setShowLearnMore] = useState(false);
  const [dontShowChecked, setDontShowChecked] = useState(false);

  if (!isFirstLaunch) return null;

  const handleStartSetup = () => {
    if (dontShowChecked) {
      setDontShowQuickStart(true);
    }
    setSetupScreen(2);
  };

  const handleSkipSetup = () => {
    if (dontShowChecked) {
      setDontShowQuickStart(true);
    }
    skipTour();
  };

  const handleSelectFolder = async () => {
    try {
      let folderPath: string | null = null;
      if (typeof window !== 'undefined' && window.api?.selectFolder) {
        folderPath = await window.api.selectFolder();
      } else if (typeof window !== 'undefined' && 'showDirectoryPicker' in window) {
        try {
          // @ts-expect-error Web directory picker API fallback for browser environment
          const handle = await window.showDirectoryPicker();
          folderPath = handle.name;
        } catch (err) {
          if ((err as Error).name === 'AbortError') return;
        }
      }

      if (folderPath) {
        await addFolder(folderPath);
      }
    } catch (err) {
      console.error('[FirstLaunchModal] Failed to select folder:', err);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-xl flex items-center justify-center p-4 sm:p-6 animate-fade-in select-none">
      <div className="w-full max-w-2xl bg-zinc-950 border border-zinc-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col relative">
        {/* Top Progress bar */}
        <div className="h-1 bg-zinc-900 w-full">
          <div
            className="h-full bg-gradient-to-r from-red-600 to-red-500 transition-all duration-500"
            style={{ width: `${(currentSetupScreen / 5) * 100}%` }}
          />
        </div>

        {/* SCREEN 1: WELCOME */}
        {currentSetupScreen === 1 && (
          <div className="p-8 sm:p-10 space-y-8 animate-fade-in text-center flex flex-col items-center">
            <div className="relative">
              <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-red-600 to-red-800 p-4 flex items-center justify-center shadow-2xl shadow-red-600/30 ring-4 ring-red-600/20">
                <Play className="fill-white text-white w-10 h-10 ml-1" />
              </div>
              <div className="absolute -top-2 -right-2 bg-zinc-900 border border-zinc-700 text-red-500 p-1.5 rounded-full shadow-lg">
                <Sparkles className="w-4 h-4" />
              </div>
            </div>

            <div className="space-y-3 max-w-lg">
              <h1 className="text-3xl sm:text-4xl font-black font-outfit text-white tracking-tight">
                Welcome to LocalFlix 🎬
              </h1>
              <p className="text-zinc-400 text-sm leading-relaxed">
                Organize your offline videos like Netflix. Create playlists. Resume videos where you left off. Search instantly. Never lose track of your favorite videos again.
              </p>
            </div>

            {/* Sub-feature points */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full max-w-lg pt-2 text-left">
              <div className="p-3 bg-zinc-900/60 border border-zinc-850 rounded-2xl space-y-1">
                <span className="text-xs font-bold text-white block">Fast Search</span>
                <span className="text-[10px] text-zinc-400">Instant regex catalog query</span>
              </div>
              <div className="p-3 bg-zinc-900/60 border border-zinc-850 rounded-2xl space-y-1">
                <span className="text-xs font-bold text-white block">Auto Resume</span>
                <span className="text-[10px] text-zinc-400">Position saved to SQLite</span>
              </div>
              <div className="p-3 bg-zinc-900/60 border border-zinc-850 rounded-2xl space-y-1">
                <span className="text-xs font-bold text-white block">Playlists</span>
                <span className="text-[10px] text-zinc-400">Custom reordering & tags</span>
              </div>
              <div className="p-3 bg-zinc-900/60 border border-zinc-850 rounded-2xl space-y-1">
                <span className="text-xs font-bold text-white block">100% Offline</span>
                <span className="text-[10px] text-zinc-400">Private local disk processing</span>
              </div>
            </div>

            {/* Don't show again checkbox option */}
            <label className="flex items-center gap-2 cursor-pointer pt-2 select-none group">
              <input
                type="checkbox"
                checked={dontShowChecked}
                onChange={(e) => setDontShowChecked(e.target.checked)}
                className="w-4 h-4 accent-red-600 rounded cursor-pointer"
              />
              <span className="text-xs text-zinc-400 group-hover:text-zinc-200 transition-colors">
                Don&apos;t show this again
              </span>
            </label>

            {/* Action buttons */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2 w-full">
              <button
                onClick={handleStartSetup}
                className="bg-red-600 hover:bg-red-700 text-white font-bold text-sm px-8 py-3.5 rounded-2xl transition-all shadow-xl shadow-red-600/20 hover:scale-105 active:scale-95 flex items-center gap-2"
              >
                Start Setup <ArrowRight className="w-4 h-4" />
              </button>

              <button
                onClick={handleSkipSetup}
                className="bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 text-zinc-300 font-semibold text-xs px-5 py-3.5 rounded-2xl transition-all hover:text-white"
              >
                Skip Setup
              </button>

              <button
                onClick={() => setShowLearnMore(true)}
                className="text-zinc-500 hover:text-zinc-300 text-xs font-medium px-4 py-3 flex items-center gap-1.5"
              >
                <Info className="w-3.5 h-3.5" /> Learn More
              </button>
            </div>
          </div>
        )}

        {/* SCREEN 2: CHOOSE MEDIA FOLDERS */}
        {currentSetupScreen === 2 && (
          <div className="p-8 space-y-6 animate-fade-in">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-red-500">Step 1 of 3</span>
              <h2 className="text-2xl font-black font-outfit text-white tracking-tight">Choose Media Folders</h2>
              <p className="text-zinc-400 text-xs">
                Before we begin, select the local folders where your videos are stored. We support Movies, TV Shows, Anime, Courses, and Personal Videos.
              </p>
            </div>

            {/* Folder Selection Action */}
            <div className="p-4 bg-zinc-900/80 border border-zinc-800 rounded-2xl flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="bg-red-600/10 p-2.5 rounded-xl border border-red-500/20 text-red-500">
                  <FolderPlus className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-bold text-white block">Add Media Directory</span>
                  <span className="text-[10px] text-zinc-400">Supports .mp4, .mkv, .avi, .webm, .mov</span>
                </div>
              </div>

              <button
                onClick={handleSelectFolder}
                disabled={isScanning}
                className="bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-semibold text-xs px-5 py-2.5 rounded-xl transition-all flex items-center gap-2 shadow-lg shrink-0"
              >
                {isScanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <FolderPlus className="w-4 h-4" />}
                Select Folder
              </button>
            </div>

            {/* Selected folders list */}
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {selectedFolders.length === 0 ? (
                <div className="p-8 border border-dashed border-zinc-800 rounded-2xl text-center text-zinc-500 text-xs">
                  No folders added yet. Click &quot;Select Folder&quot; above to scan your local drive.
                </div>
              ) : (
                selectedFolders.map((f, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-zinc-900/40 border border-zinc-850 rounded-xl flex items-center justify-between text-xs"
                  >
                    <div className="space-y-0.5">
                      <span className="font-semibold text-white block font-mono">{f.path}</span>
                      <span className="text-[10px] text-zinc-400">
                        {f.sizeGb} GB • ~{f.estVideos} videos indexed
                      </span>
                    </div>
                    <button
                      onClick={() => removeFolder(f.path)}
                      className="p-1.5 text-zinc-500 hover:text-red-400 rounded-lg hover:bg-zinc-800"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Scan progress indicator */}
            {isScanning && (
              <div className="p-4 bg-zinc-900/90 border border-zinc-800 rounded-2xl space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-300">
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 text-red-500 animate-spin" />
                    {scanDisplay(scanProgress).label}
                  </span>
                  <span className="font-mono text-zinc-400">
                    {scanDisplay(scanProgress).text}
                  </span>
                </div>
                <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-red-600 transition-all duration-300"
                    style={{
                      width: `${scanDisplay(scanProgress).percent??0}%`,
                    }}
                  />
                </div>
                {scanProgress.file && (
                  <p className="text-[10px] text-zinc-500 truncate font-mono">{scanProgress.file}</p>
                )}
              </div>
            )}

            {/* Navigation buttons */}
            <div className="flex items-center justify-between pt-4 border-t border-zinc-850">
              <button
                onClick={() => setSetupScreen(1)}
                className="text-xs font-semibold text-zinc-400 hover:text-white px-4 py-2"
              >
                Back
              </button>
              <button
                onClick={() => setSetupScreen(3)}
                className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-6 py-3 rounded-xl transition-all flex items-center gap-2 shadow-lg"
              >
                Continue <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* SCREEN 3: THEME */}
        {currentSetupScreen === 3 && (
          <div className="p-8 space-y-6 animate-fade-in">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-red-500">Step 2 of 3</span>
              <h2 className="text-2xl font-black font-outfit text-white tracking-tight">Appearance & Accent Hues</h2>
              <p className="text-zinc-400 text-xs">
                Select your preferred visual mode and accent theme color. Previews apply instantly.
              </p>
            </div>

            {/* Theme Mode selector */}
            <div className="space-y-3">
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 block">Theme Mode</label>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { id: 'dark', label: 'Dark Mode', icon: Moon },
                  { id: 'light', label: 'Light Mode', icon: Sun },
                  { id: 'system', label: 'System Sync', icon: Laptop },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = themeMode === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setThemeMode(item.id as 'dark' | 'light' | 'system')}
                      className={`p-4 rounded-2xl border flex flex-col items-center gap-2 text-xs font-semibold transition-all ${
                        active
                          ? 'bg-red-600/10 border-red-600 text-white shadow-lg ring-2 ring-red-600/20'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-white'
                      }`}
                    >
                      <Icon className={`w-5 h-5 ${active ? 'text-red-500' : 'text-zinc-400'}`} />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Accent color picker */}
            <div className="space-y-3 pt-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 block">
                Accent Theme Color
              </label>
              <div className="flex gap-4">
                {[
                  { id: 'red', name: 'Netflix Red', bg: 'bg-red-600', ring: 'ring-red-500' },
                  { id: 'blue', name: 'Sapphire Blue', bg: 'bg-blue-600', ring: 'ring-blue-500' },
                  { id: 'emerald', name: 'Emerald Green', bg: 'bg-emerald-600', ring: 'ring-emerald-500' },
                  { id: 'purple', name: 'Amethyst Purple', bg: 'bg-purple-600', ring: 'ring-purple-500' },
                  { id: 'orange', name: 'Sunset Orange', bg: 'bg-orange-600', ring: 'ring-orange-500' },
                ].map((c) => {
                  const active = accentColor === c.id;
                  return (
                    <button
                      key={c.id}
                      onClick={() => setAccentColor(c.id as 'red' | 'blue' | 'emerald' | 'purple' | 'orange')}
                      className={`w-10 h-10 rounded-2xl ${c.bg} border border-white/20 flex items-center justify-center transition-all ${
                        active ? 'scale-110 ring-4 ring-white/30 shadow-xl' : 'opacity-70 hover:opacity-100'
                      }`}
                      title={c.name}
                    >
                      {active && <Check className="w-4 h-4 text-white stroke-[3]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Navigation buttons */}
            <div className="flex items-center justify-between pt-6 border-t border-zinc-850">
              <button
                onClick={() => setSetupScreen(2)}
                className="text-xs font-semibold text-zinc-400 hover:text-white px-4 py-2"
              >
                Back
              </button>
              <button
                onClick={() => setSetupScreen(4)}
                className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-6 py-3 rounded-xl transition-all flex items-center gap-2 shadow-lg"
              >
                Continue <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* SCREEN 4: PREFERENCES */}
        {currentSetupScreen === 4 && (
          <div className="p-8 space-y-6 animate-fade-in">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-red-500">Step 3 of 3</span>
              <h2 className="text-2xl font-black font-outfit text-white tracking-tight">System Preferences</h2>
              <p className="text-zinc-400 text-xs">
                Configure default playback behaviors, layout sizes, and folder scan toggles.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              {/* Speed multiplier */}
              <div className="p-4 bg-zinc-900 border border-zinc-850 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white flex items-center gap-2">
                    <Gauge className="w-4 h-4 text-red-500" /> Default Speed
                  </span>
                  <span className="font-mono text-zinc-300 font-bold">{playbackSpeed}x</span>
                </div>
                <select
                  value={playbackSpeed}
                  onChange={(e) => setPreferences({ playbackSpeed: parseFloat(e.target.value) })}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-red-600"
                >
                  <option value={0.75}>0.75x</option>
                  <option value={1.0}>1.0x (Normal)</option>
                  <option value={1.25}>1.25x</option>
                  <option value={1.5}>1.5x</option>
                  <option value={2.0}>2.0x</option>
                </select>
              </div>

              {/* Volume */}
              <div className="p-4 bg-zinc-900 border border-zinc-850 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-red-500" /> Default Volume
                  </span>
                  <span className="font-mono text-zinc-300 font-bold">{Math.round(volume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={volume}
                  onChange={(e) => setPreferences({ volume: parseFloat(e.target.value) })}
                  className="w-full accent-red-600"
                />
              </div>

              {/* Thumbnail Size */}
              <div className="p-4 bg-zinc-900 border border-zinc-850 rounded-2xl space-y-2">
                <span className="font-semibold text-white flex items-center gap-2">
                  <LayoutGrid className="w-4 h-4 text-red-500" /> Thumbnail Size
                </span>
                <div className="flex gap-2">
                  {(['small', 'medium', 'large'] as const).map((sz) => (
                    <button
                      key={sz}
                      onClick={() => setPreferences({ thumbnailSize: sz })}
                      className={`flex-1 py-1.5 rounded-lg border text-[11px] font-semibold capitalize ${
                        thumbnailSize === sz
                          ? 'bg-red-600 text-white border-red-500'
                          : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>

              {/* Grid Layout */}
              <div className="p-4 bg-zinc-900 border border-zinc-850 rounded-2xl space-y-2">
                <span className="font-semibold text-white flex items-center gap-2">
                  <LayoutGrid className="w-4 h-4 text-red-500" /> Grid Layout
                </span>
                <div className="flex gap-2">
                  {(['compact', 'medium', 'expanded'] as const).map((g) => (
                    <button
                      key={g}
                      onClick={() => setPreferences({ gridSize: g })}
                      className={`flex-1 py-1.5 rounded-lg border text-[11px] font-semibold capitalize ${
                        gridSize === g
                          ? 'bg-red-600 text-white border-red-500'
                          : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Checkbox toggles */}
            <div className="space-y-3 pt-2">
              <label className="flex items-center gap-3 p-3 bg-zinc-900/60 border border-zinc-850 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoScan}
                  onChange={(e) => setPreferences({ autoScan: e.target.checked })}
                  className="w-4 h-4 accent-red-600 rounded"
                />
                <div>
                  <span className="text-xs font-semibold text-white block">Auto Scan Media Folders</span>
                  <span className="text-[10px] text-zinc-400">Background file watcher syncs directory additions</span>
                </div>
              </label>

              <label className="flex items-center gap-3 p-3 bg-zinc-900/60 border border-zinc-850 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={startupScan}
                  onChange={(e) => setPreferences({ startupScan: e.target.checked })}
                  className="w-4 h-4 accent-red-600 rounded"
                />
                <div>
                  <span className="text-xs font-semibold text-white block">Scan Folders on App Startup</span>
                  <span className="text-[10px] text-zinc-400">Scans all catalog paths when LocalFlix launches</span>
                </div>
              </label>

              <label className="flex items-center gap-3 p-3 bg-zinc-900/60 border border-zinc-850 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={continueWatchingEnabled}
                  onChange={(e) => setPreferences({ continueWatchingEnabled: e.target.checked })}
                  className="w-4 h-4 accent-red-600 rounded"
                />
                <div>
                  <span className="text-xs font-semibold text-white block">Enable Continue Watching</span>
                  <span className="text-[10px] text-zinc-400">Automatically persist playback resume timestamps</span>
                </div>
              </label>
            </div>

            {/* Navigation buttons */}
            <div className="flex items-center justify-between pt-4 border-t border-zinc-850">
              <button
                onClick={() => setSetupScreen(3)}
                className="text-xs font-semibold text-zinc-400 hover:text-white px-4 py-2"
              >
                Back
              </button>
              <button
                onClick={() => setSetupScreen(5)}
                className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-6 py-3 rounded-xl transition-all flex items-center gap-2 shadow-lg"
              >
                Save Preferences <Check className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* SCREEN 5: QUICK TOUR LAUNCH TRANSITION */}
        {currentSetupScreen === 5 && (
          <div className="p-10 space-y-6 text-center animate-fade-in flex flex-col items-center">
            <div className="w-20 h-20 rounded-3xl bg-emerald-600/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center shadow-2xl">
              <ShieldCheck className="w-10 h-10" />
            </div>

            <div className="space-y-2 max-w-md">
              <h2 className="text-3xl font-extrabold font-outfit text-white tracking-tight">Preferences Saved!</h2>
              <p className="text-zinc-400 text-xs leading-relaxed">
                Your media folders and visual themes are locked in. Now let&apos;s start an interactive 14-step feature tour to explore how your new LocalFlix app works.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4 w-full max-w-xs">
              <button
                onClick={startTour}
                className="w-full bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-6 py-3.5 rounded-xl transition-all flex items-center justify-center gap-2 shadow-xl hover:scale-105"
              >
                Start Interactive Tour <ArrowRight className="w-4 h-4" />
              </button>

              <button
                onClick={skipTour}
                className="w-full bg-zinc-900 hover:bg-zinc-850 text-zinc-400 hover:text-white font-semibold text-xs px-4 py-3 rounded-xl transition-all border border-zinc-800"
              >
                Skip Walkthrough
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Learn More Modal Overlay */}
      {showLearnMore && (
        <div className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-lg bg-zinc-950 border border-zinc-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="text-xl font-extrabold font-outfit text-white">About LocalFlix</h3>
            <p className="text-zinc-400 text-xs leading-relaxed">
              LocalFlix is built with Electron, React, TailwindCSS, and a SQLite + Prisma data catalyst. It streams videos using HTTP Range Requests for instant scrubbing, handles background file watchers, and stores video catalogs completely offline on your device.
            </p>
            <div className="flex justify-end pt-2">
              <button
                onClick={() => setShowLearnMore(false)}
                className="bg-red-600 hover:bg-red-700 text-white font-semibold text-xs px-5 py-2 rounded-xl"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
