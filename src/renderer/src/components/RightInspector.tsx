import React, { useState } from 'react';
import { VideoRecord } from '../App';

interface RightInspectorProps {
  isOpen: boolean;
  onClose: () => void;
  logs: string[];
  videoCount: number;
  selectedVideo: VideoRecord | null;
  formatBytes: (b: number) => string;
}

type InspectorTab = 'metadata' | 'logs' | 'stats';

export const RightInspector: React.FC<RightInspectorProps> = ({
  isOpen,
  onClose,
  logs,
  videoCount,
  selectedVideo,
  formatBytes,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTab>('metadata');

  if (!isOpen) return null;

  return (
    <aside className="w-80 h-full bg-zinc-950/95 border-l border-zinc-800/80 flex flex-col shrink-0 select-none z-20 transition-all duration-200">
      {/* Inspector Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800/60 h-16">
        <h3 className="font-bold text-xs uppercase tracking-wider text-zinc-300 flex items-center space-x-2">
          <span>📊 Inspector</span>
        </h3>
        <button
          onClick={onClose}
          className="text-zinc-500 hover:text-white p-1 rounded-md hover:bg-zinc-800 transition-colors text-xs"
          title="Close Inspector Drawer"
        >
          ✕
        </button>
      </div>

      {/* Inspector Tabs */}
      <div className="flex border-b border-zinc-800/60 bg-zinc-900/40 text-xs">
        <button
          onClick={() => setActiveTab('metadata')}
          className={`flex-1 py-2 text-center font-medium transition-colors border-b-2 ${
            activeTab === 'metadata'
              ? 'border-red-600 text-red-500 font-semibold'
              : 'border-transparent text-zinc-400 hover:text-white'
          }`}
        >
          Metadata
        </button>
        <button
          onClick={() => setActiveTab('logs')}
          className={`flex-1 py-2 text-center font-medium transition-colors border-b-2 ${
            activeTab === 'logs'
              ? 'border-red-600 text-red-500 font-semibold'
              : 'border-transparent text-zinc-400 hover:text-white'
          }`}
        >
          Logs ({logs.length})
        </button>
        <button
          onClick={() => setActiveTab('stats')}
          className={`flex-1 py-2 text-center font-medium transition-colors border-b-2 ${
            activeTab === 'stats'
              ? 'border-red-600 text-red-500 font-semibold'
              : 'border-transparent text-zinc-400 hover:text-white'
          }`}
        >
          Stats
        </button>
      </div>

      {/* Tab Contents */}
      <div className="flex-1 overflow-y-auto p-4 text-xs">
        {activeTab === 'metadata' && (
          <div>
            {selectedVideo ? (
              <div className="space-y-4">
                <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3">
                  <h4 className="font-semibold text-sm text-zinc-100 mb-1 leading-snug break-words">
                    {selectedVideo.title}
                  </h4>
                  <span className="inline-block text-[10px] font-bold tracking-wider bg-zinc-800 text-zinc-400 border border-zinc-700 px-1.5 py-0.5 rounded">
                    {selectedVideo.extension.replace('.', '').toUpperCase()}
                  </span>
                </div>

                <div className="space-y-2 text-zinc-400 font-mono text-[11px]">
                  <div>
                    <span className="text-zinc-500 block text-[10px] uppercase font-sans font-semibold">File Path</span>
                    <span className="text-zinc-300 break-all">{selectedVideo.path}</span>
                  </div>

                  <div>
                    <span className="text-zinc-500 block text-[10px] uppercase font-sans font-semibold">File Size</span>
                    <span className="text-zinc-300">{formatBytes(selectedVideo.size)}</span>
                  </div>

                  <div>
                    <span className="text-zinc-500 block text-[10px] uppercase font-sans font-semibold">Added On</span>
                    <span className="text-zinc-300">
                      {new Date(selectedVideo.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-10 text-zinc-500 italic font-mono text-[11px]">
                Click on any video in your library to inspect metadata details.
              </div>
            )}
          </div>
        )}

        {activeTab === 'logs' && (
          <div className="space-y-1.5 font-mono text-[11px] bg-black/60 p-3 rounded-lg border border-zinc-900 text-zinc-400 max-h-[calc(100vh-180px)] overflow-y-auto">
            {logs.length === 0 ? (
              <span className="text-zinc-600 italic">No system activity logged...</span>
            ) : (
              logs.map((log, i) => (
                <div
                  key={i}
                  className={`break-words ${
                    log.includes('CRITICAL')
                      ? 'text-red-400 font-bold'
                      : log.includes('error') || log.includes('Error') || log.includes('failed')
                      ? 'text-red-400'
                      : log.includes('ELECTRON')
                      ? 'text-purple-400'
                      : log.includes('PRELOAD')
                      ? 'text-blue-400'
                      : log.includes('SCANNER')
                      ? 'text-amber-400'
                      : log.includes('DATABASE')
                      ? 'text-emerald-400'
                      : 'text-zinc-300'
                  }`}
                >
                  {log}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'stats' && (
          <div className="space-y-3">
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3">
              <span className="text-zinc-500 text-[10px] font-semibold uppercase block">Total Videos</span>
              <span className="text-xl font-bold text-white">{videoCount}</span>
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3">
              <span className="text-zinc-500 text-[10px] font-semibold uppercase block">Prisma SQLite Status</span>
              <span className="text-emerald-400 font-semibold text-xs flex items-center space-x-1.5 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>Connected</span>
              </span>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
