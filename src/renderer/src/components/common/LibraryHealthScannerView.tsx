import React, { useState, useEffect } from 'react';
import { Activity, ShieldCheck, AlertTriangle, RefreshCw, Wrench, FolderSync } from 'lucide-react';

interface HealthIssueItem {
  id: string;
  severity: 'ERROR' | 'WARNING' | 'INFO' | string;
  title: string;
  description: string;
  autoFixable?: boolean;
}

interface HealthReport {
  overallHealthScore: number;
  totalIssuesCount: number;
  scannedAt: string | number;
  issues: HealthIssueItem[];
}

export const LibraryHealthScannerView: React.FC = () => {
  const [report, setReport] = useState<HealthReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [repairing, setRepairing] = useState(false);

  const runDiagnostics = async () => {
    setLoading(true);
    try {
      if (window.api?.runHealthDiagnostics) {
        const res = await window.api.runHealthDiagnostics();
        setReport(res);
      }
    } catch (e) {
      console.error('Health diagnostics failed', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runDiagnostics();
  }, []);

  const handleRepairAll = async () => {
    if (!report || report.issues.length === 0) return;
    setRepairing(true);
    try {
      const issueIds = report.issues.map((i) => i.id);
      if (window.api?.executeHealthRepair) {
        await window.api.executeHealthRepair({ issueIds, action: 'repair_all' });
        await runDiagnostics();
      }
    } catch (e) {
      console.error('Repair failed', e);
    } finally {
      setRepairing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex items-center justify-between bg-zinc-950 p-5 rounded-2xl border border-white/10 shadow-xl">
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <Activity className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">Library Health Scanner</h2>
            <p className="text-xs text-zinc-400">
              Detect broken thumbnails, missing files, empty folders, and corrupted metadata
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={runDiagnostics}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium text-xs border border-white/10 transition-all"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Scanning...' : 'Rescan Library'}
          </button>

          {report && report.issues?.length > 0 && (
            <button
              onClick={handleRepairAll}
              disabled={repairing}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs transition-all shadow-lg shadow-rose-900/30"
            >
              <Wrench className="w-3.5 h-3.5" />
              {repairing ? 'Repairing...' : 'Repair All Issues'}
            </button>
          )}
        </div>
      </div>

      {/* Metrics score card */}
      {report && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-zinc-950 border border-white/10 p-5 rounded-2xl flex items-center justify-between">
            <div>
              <span className="text-xs text-zinc-400 font-medium">Overall Health Score</span>
              <div className="text-2xl font-black text-white mt-1">{report.overallHealthScore}%</div>
            </div>
            <div
              className={`p-3 rounded-full ${
                report.overallHealthScore >= 90
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
              }`}
            >
              <ShieldCheck className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-zinc-950 border border-white/10 p-5 rounded-2xl flex items-center justify-between">
            <div>
              <span className="text-xs text-zinc-400 font-medium">Issues Detected</span>
              <div className="text-2xl font-black text-white mt-1">{report.totalIssuesCount}</div>
            </div>
            <div className="p-3 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20">
              <AlertTriangle className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-zinc-950 border border-white/10 p-5 rounded-2xl flex items-center justify-between">
            <div>
              <span className="text-xs text-zinc-400 font-medium">Last Diagnostic Scan</span>
              <div className="text-xs font-mono text-zinc-300 mt-2">
                {new Date(report.scannedAt).toLocaleTimeString()}
              </div>
            </div>
            <div className="p-3 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <FolderSync className="w-6 h-6" />
            </div>
          </div>
        </div>
      )}

      {/* Diagnostics List */}
      <div className="bg-zinc-950 border border-white/10 rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-white">Diagnostic Results</h3>

        {loading ? (
          <div className="py-12 text-center text-zinc-500 text-xs">Running diagnostic tests on your library...</div>
        ) : !report || report.issues?.length === 0 ? (
          <div className="py-12 flex flex-col items-center gap-2 text-center">
            <ShieldCheck className="w-10 h-10 text-emerald-400" />
            <p className="text-sm font-bold text-white">Your Library is 100% Healthy!</p>
            <p className="text-xs text-zinc-400">No broken metadata, missing thumbnails, or orphaned files found.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {report.issues.map((issue) => (
              <div
                key={issue.id}
                className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-900/60 border border-white/5 text-xs hover:border-white/10 transition-all"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] ${
                      issue.severity === 'ERROR'
                        ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        : issue.severity === 'WARNING'
                        ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                        : 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                    }`}
                  >
                    {issue.severity}
                  </span>
                  <div>
                    <h4 className="font-semibold text-white">{issue.title}</h4>
                    <p className="text-zinc-400">{issue.description}</p>
                  </div>
                </div>

                {issue.autoFixable && (
                  <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                    Auto-Fix Available
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
