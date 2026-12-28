import React from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Top-level renderer error boundary preventing blank screens on unexpected
 * runtime exceptions while offering safe local recovery controls.
 */
export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[ErrorBoundary] Unhandled renderer error:', error.message, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false });
  };

  private handleGoHome = () => {
    if (typeof window !== 'undefined') {
      window.location.hash = '#/home';
    }
    this.setState({ hasError: false });
  };

  private handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="w-screen h-screen bg-[#0B0B0B] text-white flex items-center justify-center p-6 font-sans select-none">
        <div className="max-w-md w-full bg-[#141414] border border-[#262626] rounded-2xl p-6 space-y-4 shadow-2xl">
          <div className="w-11 h-11 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-extrabold tracking-tight">Something went wrong</h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              LocalFlix ran into an unexpected interface error. Your media files, library database,
              playlists, and saved progress remain safe.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleReset}
              className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-colors"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              Return Home
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Reload App
            </button>
          </div>
        </div>
      </div>
    );
  }
}
