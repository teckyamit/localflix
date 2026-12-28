import { useState } from 'react';
import { HelpCircle, RotateCcw, Keyboard, BookOpen, X, Search, Sparkles, MessageCircle, Video } from 'lucide-react';
import { useOnboardingStore } from '../../stores/useOnboardingStore';

export default function FloatingHelpButton() {
  const [isOpen, setIsOpen] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [helpSearch, setHelpSearch] = useState('');

  const restartTour = useOnboardingStore((s) => s.restartTour);

  const faqs = [
    { q: 'How do I add new video folders?', a: 'Go to Settings > Media Folders, click "Select Folder", and choose your local directories.' },
    { q: 'Can I resume videos where I left off?', a: 'Yes! Playback positions are saved automatically to SQLite whenever you pause or close.' },
    { q: 'How do I create a custom playlist?', a: 'Navigate to Playlists in the sidebar and click "Create Playlist", then drag or add videos.' },
    { q: 'What video formats are supported?', a: 'Native HTML5 formats (MP4, WebM, OGG). MKV/AVI play smoothly via local range streaming.' },
  ];

  const filteredFaqs = faqs.filter(
    (f) => f.q.toLowerCase().includes(helpSearch.toLowerCase()) || f.a.toLowerCase().includes(helpSearch.toLowerCase())
  );

  return (
    <>
      {/* Floating help launcher */}
      <button
        onClick={() => setIsOpen(true)}
        aria-label="Help & Tips"
        className="pointer-events-auto relative box-border h-[50px] w-[50px] shrink-0 overflow-hidden rounded-full bg-zinc-900/90 hover:bg-red-600 focus-visible:bg-red-600 border border-zinc-700/60 hover:border-red-500 text-white shadow-2xl transition-[width,background-color] duration-300 motion-reduce:transition-none hover:w-[158px] focus-visible:w-[158px] group flex items-center backdrop-blur-md"
        title="Help & Tutorial System"
        data-tour="shortcuts-trigger"
      >
        <HelpCircle aria-hidden="true" className="absolute left-[14px] w-[20px] h-[20px] text-red-500 group-hover:text-white group-focus-visible:text-white" />
        <span aria-hidden="true" className="absolute left-[44px] text-xs font-bold font-outfit w-0 opacity-0 overflow-hidden group-hover:w-[106px] group-focus-visible:w-[106px] group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-300 motion-reduce:transition-none whitespace-nowrap text-left">
          Help & Tips
        </span>
      </button>

      {/* Help Modal Drawer */}
      {isOpen && (
        <div className="pointer-events-auto fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-end p-4 sm:p-6 animate-fade-in">
          <div className="w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            {/* Header */}
            <div className="p-5 border-b border-zinc-850 flex items-center justify-between bg-zinc-900/40">
              <div className="flex items-center gap-2.5">
                <div className="bg-red-600/20 p-2 rounded-xl text-red-500 border border-red-500/20">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-white font-outfit tracking-tight">Help & Documentation</h3>
                  <p className="text-[11px] text-zinc-400">LocalFlix App Guide</p>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-850 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content body */}
            <div className="p-5 space-y-5 overflow-y-auto custom-scrollbar flex-1">
              {/* Quick Action buttons */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => {
                    setIsOpen(false);
                    restartTour();
                  }}
                  className="p-3 bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 rounded-2xl flex flex-col items-start gap-1.5 text-left transition-all hover:border-red-600/40 group"
                >
                  <RotateCcw className="w-4 h-4 text-red-500 group-hover:rotate-180 transition-transform duration-500" />
                  <span className="text-xs font-bold text-white font-outfit">Restart Tour</span>
                  <span className="text-[10px] text-zinc-400">Interactive walkthrough</span>
                </button>

                <button
                  onClick={() => setShowShortcuts(true)}
                  className="p-3 bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 rounded-2xl flex flex-col items-start gap-1.5 text-left transition-all hover:border-red-600/40 group"
                >
                  <Keyboard className="w-4 h-4 text-blue-500" />
                  <span className="text-xs font-bold text-white font-outfit">Keyboard Keys</span>
                  <span className="text-[10px] text-zinc-400">Hotkeys & shortcuts</span>
                </button>
              </div>

              {/* Search FAQ */}
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={helpSearch}
                    onChange={(e) => setHelpSearch(e.target.value)}
                    placeholder="Search help topics & FAQ..."
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-red-600 transition-colors"
                  />
                </div>

                <div className="space-y-2 pt-1">
                  {filteredFaqs.map((faq, idx) => (
                    <div key={idx} className="p-3 bg-zinc-900/50 border border-zinc-850 rounded-xl text-xs space-y-1">
                      <p className="font-semibold text-zinc-200 flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-red-500 shrink-0" />
                        {faq.q}
                      </p>
                      <p className="text-zinc-400 text-[11px] pl-5 leading-relaxed">{faq.a}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Support Links */}
              <div className="pt-2 border-t border-zinc-850 flex items-center justify-between text-[11px] text-zinc-400">
                <span className="flex items-center gap-1 hover:text-white cursor-pointer">
                  <Video className="w-3.5 h-3.5 text-emerald-500" /> Video Tutorials
                </span>
                <span className="flex items-center gap-1 hover:text-white cursor-pointer">
                  <MessageCircle className="w-3.5 h-3.5 text-purple-500" /> Contact Support
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Modal Overlay */}
      {showShortcuts && (
        <div className="pointer-events-auto fixed inset-0 z-[60] bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-lg bg-zinc-950 border border-zinc-800 rounded-3xl p-6 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-zinc-850 pb-4">
              <div className="flex items-center gap-2.5">
                <Keyboard className="w-5 h-5 text-red-500" />
                <h3 className="text-lg font-extrabold font-outfit text-white tracking-tight">Keyboard Shortcuts</h3>
              </div>
              <button
                onClick={() => setShowShortcuts(false)}
                className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-850"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="flex items-center justify-between p-2.5 bg-zinc-900 border border-zinc-850 rounded-xl">
                <span className="text-zinc-300">Play / Pause</span>
                <kbd className="px-2 py-1 bg-zinc-800 border border-zinc-700 rounded text-[10px] font-mono text-zinc-200">Space</kbd>
              </div>
              <div className="flex items-center justify-between p-2.5 bg-zinc-900 border border-zinc-850 rounded-xl">
                <span className="text-zinc-300">Toggle Fullscreen</span>
                <kbd className="px-2 py-1 bg-zinc-800 border border-zinc-700 rounded text-[10px] font-mono text-zinc-200">F</kbd>
              </div>
              <div className="flex items-center justify-between p-2.5 bg-zinc-900 border border-zinc-850 rounded-xl">
                <span className="text-zinc-300">Seek -5s / +5s</span>
                <kbd className="px-2 py-1 bg-zinc-800 border border-zinc-700 rounded text-[10px] font-mono text-zinc-200">← / →</kbd>
              </div>
              <div className="flex items-center justify-between p-2.5 bg-zinc-900 border border-zinc-850 rounded-xl">
                <span className="text-zinc-300">Mute Audio</span>
                <kbd className="px-2 py-1 bg-zinc-800 border border-zinc-700 rounded text-[10px] font-mono text-zinc-200">M</kbd>
              </div>
              <div className="flex items-center justify-between p-2.5 bg-zinc-900 border border-zinc-850 rounded-xl">
                <span className="text-zinc-300">Search Catalog</span>
                <kbd className="px-2 py-1 bg-zinc-800 border border-zinc-700 rounded text-[10px] font-mono text-zinc-200">Ctrl + F</kbd>
              </div>
              <div className="flex items-center justify-between p-2.5 bg-zinc-900 border border-zinc-850 rounded-xl">
                <span className="text-zinc-300">Playlists</span>
                <kbd className="px-2 py-1 bg-zinc-800 border border-zinc-700 rounded text-[10px] font-mono text-zinc-200">Ctrl + P</kbd>
              </div>
              <div className="flex items-center justify-between p-2.5 bg-zinc-900 border border-zinc-850 rounded-xl">
                <span className="text-zinc-300">Exit Player / Modal</span>
                <kbd className="px-2 py-1 bg-zinc-800 border border-zinc-700 rounded text-[10px] font-mono text-zinc-200">Esc</kbd>
              </div>
              <div className="flex items-center justify-between p-2.5 bg-zinc-900 border border-zinc-850 rounded-xl">
                <span className="text-zinc-300">Volume Up / Down</span>
                <kbd className="px-2 py-1 bg-zinc-800 border border-zinc-700 rounded text-[10px] font-mono text-zinc-200">↑ / ↓</kbd>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setShowShortcuts(false)}
                className="bg-red-600 hover:bg-red-700 text-white font-semibold text-xs px-5 py-2.5 rounded-xl transition-all"
              >
                Close Shortcuts
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
