import React, { useState } from 'react';
import { X, Tv, Power, CheckSquare, Square } from 'lucide-react';

interface FirstTimeCloseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmChoice: (action: 'tray' | 'exit', remember: boolean) => void;
}

export const FirstTimeCloseModal: React.FC<FirstTimeCloseModalProps> = ({
  isOpen,
  onClose,
  onConfirmChoice
}) => {
  const [remember, setRemember] = useState(true);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4 font-sans select-none animate-fade-in">
      <div className="bg-zinc-950 border border-white/15 rounded-3xl p-6 max-w-md w-full shadow-[0_20px_50px_rgba(0,0,0,0.9)] space-y-6 relative overflow-hidden">
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              <Tv className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white font-outfit">Background Playback</h3>
              <p className="text-xs text-zinc-400 font-medium">Window Close Behavior</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Message Content */}
        <div className="space-y-3">
          <p className="text-sm text-zinc-200 font-medium leading-relaxed">
            LocalFlix can continue playing your media in the background even when the main window is closed.
          </p>

          {/* Remember Checkbox */}
          <div 
            onClick={() => setRemember(!remember)}
            className="flex items-center gap-3 p-3 rounded-2xl bg-zinc-900/80 border border-white/10 cursor-pointer hover:border-white/20 transition-all"
          >
            {remember ? (
              <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <Square className="w-4 h-4 text-zinc-500 shrink-0" />
            )}
            <span className="text-xs font-semibold text-zinc-300">
              Remember my choice (Never ask again)
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3 pt-2">
          <button
            onClick={() => onConfirmChoice('tray', remember)}
            className="flex-1 px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-2 transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Tv className="w-4 h-4" />
            <span>Hide to Tray</span>
          </button>

          <button
            onClick={() => onConfirmChoice('exit', remember)}
            className="flex-1 px-4 py-3 rounded-2xl bg-zinc-900 hover:bg-red-600/30 text-zinc-300 hover:text-red-300 border border-white/10 hover:border-red-500/50 text-xs font-extrabold flex items-center justify-center gap-2 transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Power className="w-4 h-4" />
            <span>Exit Application</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default FirstTimeCloseModal;
