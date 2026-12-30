import { formatByteSize } from '../../../shared/format';
import { useState, useMemo, useEffect } from 'react';
import {
  Sparkles,
  Zap,
  CheckCircle2,
  AlertTriangle,
  Database,
  Layers,
  Terminal,
  ShieldCheck,
  Info,
  Rocket,
  Wrench,
  Activity,
  FileText,
  Search,
  Filter,
  Download,
  Copy,
  Printer,
  BookOpen,
  History,
  GitBranch,
  CheckSquare,
  BarChart3,
  Clock
} from 'lucide-react';
import {
  APP_VERSION_INFO,
  RELEASE_NOTES_HISTORY,
  ROADMAP_DATA,
  KNOWN_ISSUES_DATA
} from '../../../shared/version';
import {
  DEVELOPMENT_JOURNAL,
  FEATURE_DATABASE,
  BUG_TRACKER_DATA,
  ARCHITECTURE_EVOLUTION,
  BUILD_HISTORY_DATA,
  REGRESSION_TEST_MATRIX,
  TECHNICAL_DEBT_DATA,
  PERFORMANCE_TRENDS_DATA,
  PROJECT_STATISTICS_DATA,
  FeatureRecord,
  BugRecord
} from '../../../shared/developerHub';
import { useMediaStore } from '../stores/useMediaStore';

type HubTab =
  | 'overview'
  | 'release-notes'
  | 'journal'
  | 'roadmap'
  | 'feature-db'
  | 'bug-tracker'
  | 'architecture'
  | 'performance'
  | 'diagnostics'
  | 'builds'
  | 'regression'
  | 'tech-debt'
  | 'issues'
  | 'stats'
  | 'timeline'
  | 'about';

export default function FeatureCenter() {
  const [activeTab, setActiveTab] = useState<HubTab>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('All');
  const [copyStatus, setCopyStatus] = useState(false);
  interface DeveloperHubTimelineEntry {
    id: string;
    timestamp?: string | number;
    date?: string;
    time?: string;
    title?: string;
    description?: string;
    summary?: string;
    impact?: string;
  }
  interface DeveloperHubLiveData {
    features?: FeatureRecord[];
    bugs?: (BugRecord & { summary?: string; tags?: string[] })[];
    releaseNotesHistory?: typeof RELEASE_NOTES_HISTORY;
    roadmap?: typeof ROADMAP_DATA;
    timeline?: DeveloperHubTimelineEntry[];
  }
  const [liveHubData, setLiveHubData] = useState<DeveloperHubLiveData | null>(null);

  const fetchDocs = () => {
    if (window.api?.getDeveloperHubData) {
      window.api.getDeveloperHubData().then((data) => {
        if (data) setLiveHubData(data);
      });
    }
  };

  useEffect(() => {
    fetchDocs();
  }, []);

  const handleRebuildDocs = async () => {
    if (window.api?.rebuildDeveloperHubDocs) {
      await window.api.rebuildDeveloperHubDocs();
      fetchDocs();
    }
  };

  const { mediaItems, libraryFolders } = useMediaStore();

  const activeFeatures = liveHubData?.features || FEATURE_DATABASE;
  const activeBugs = liveHubData?.bugs || BUG_TRACKER_DATA;
  const activeReleaseNotes = liveHubData?.releaseNotesHistory || RELEASE_NOTES_HISTORY;
  const activeRoadmap = liveHubData?.roadmap || ROADMAP_DATA;
  const activeTimeline = liveHubData?.timeline || [];

  const totalVideos = mediaItems.length || PROJECT_STATISTICS_DATA.totalIndexedVideos;
  const totalFolders = libraryFolders.length || PROJECT_STATISTICS_DATA.totalIndexedFolders;
  const totalStorageBytes = mediaItems.reduce((acc, v) => acc + (v.fileSize || 0), 0);

  const formatStorage = (bytes: number) => {
    if (!bytes || bytes <= 0) return `${PROJECT_STATISTICS_DATA.totalStorageGB} GB`;
    return formatByteSize(bytes);
  };

  // Copy build info helper
  const handleCopyBuildInfo = () => {
    const buildInfoStr = `LocalFlix ${APP_VERSION_INFO.version} (Build ${APP_VERSION_INFO.buildNumber}) | Electron ${APP_VERSION_INFO.electronVersion} | Node ${APP_VERSION_INFO.nodeVersion} | React ${APP_VERSION_INFO.reactVersion} | DB ${APP_VERSION_INFO.databaseEngine}`;
    navigator.clipboard.writeText(buildInfoStr);
    setCopyStatus(true);
    setTimeout(() => setCopyStatus(false), 2000);
  };

  // Export JSON helper
  const handleExportJSON = () => {
    const exportData = {
      appVersion: APP_VERSION_INFO,
      livingDocs: liveHubData,
      featureDatabase: activeFeatures,
      bugTracker: activeBugs,
      releaseNotes: activeReleaseNotes,
      roadmap: activeRoadmap
    };
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportData, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `localflix_developer_hub_${APP_VERSION_INFO.version}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  // Filter journal entries
  const filteredJournal = useMemo(() => {
    return (DEVELOPMENT_JOURNAL || []).filter((entry) => {
      const matchesSearch =
        searchQuery === '' ||
        entry.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        entry.reason.toLowerCase().includes(searchQuery.toLowerCase()) ||
        entry.category.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesTag = selectedTag === 'All' || entry.tags.includes(selectedTag);
      return matchesSearch && matchesTag;
    });
  }, [searchQuery, selectedTag]);

  // Filter feature database
  const filteredFeatures = useMemo(() => {
    return activeFeatures.filter((feat: FeatureRecord & { tags?: string[] }) => {
      const matchesSearch =
        searchQuery === '' ||
        feat.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        feat.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesTag = selectedTag === 'All' || (feat.tags && feat.tags.includes(selectedTag));
      return matchesSearch && matchesTag;
    });
  }, [activeFeatures, searchQuery, selectedTag]);

  // Filter bug tracker
  const filteredBugs = useMemo(() => {
    return activeBugs.filter((bug: BugRecord & { summary?: string; tags?: string[] }) => {
      const matchesSearch =
        searchQuery === '' ||
        (bug.summary || bug.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (bug.description || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (bug.rootCause || '').toLowerCase().includes(searchQuery.toLowerCase());
      const matchesTag = selectedTag === 'All' || (bug.tags && bug.tags.includes(selectedTag));
      return matchesSearch && matchesTag;
    });
  }, [activeBugs, searchQuery, selectedTag]);

  const allAvailableTags = ['All', 'Performance', 'Bug Fix', 'Feature', 'Database', 'Electron', 'IPC', 'Scanner', 'Refactor', 'UI'];

  return (
    <div className="flex-1 h-full overflow-y-auto bg-app-bg text-app-text p-6 sm:p-10 space-y-8 scrollbar-thin scrollbar-thumb-app-border select-none">
      {/* Top Banner & Header */}
      <div className="relative overflow-hidden rounded-3xl bg-app-card p-8 border border-app-border shadow-2xl space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <div className="p-3.5 rounded-2xl bg-accent-soft border border-accent-subtle text-accent">
                <Sparkles className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-app-text">
                    Developer Hub & Living Documentation
                  </h1>
                  <span className="px-3 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    v{APP_VERSION_INFO.version} Enterprise
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-app-text-muted mt-1">
                  Living development notebook, release management center, architecture tracker, and diagnostics dashboard.
                </p>
              </div>
            </div>
          </div>

          {/* Export & Action Utility Toolbar */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              onClick={handleCopyBuildInfo}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-app-surface hover:bg-app-surface-hover border border-app-border text-app-text transition-all"
              title="Copy system build strings"
            >
              <Copy className="w-3.5 h-3.5 text-accent" />
              {copyStatus ? 'Copied!' : 'Copy Build Info'}
            </button>

            <button
              onClick={handleExportJSON}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-app-surface hover:bg-app-surface-hover border border-app-border text-app-text transition-all"
              title="Export complete Developer Hub database as JSON"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              Export JSON
            </button>

            <button
              onClick={handleRebuildDocs}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-400 transition-all"
              title="Re-synchronize living documentation database"
            >
              <Zap className="w-3.5 h-3.5 text-emerald-400" />
              Rebuild Living Docs
            </button>

            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-app-surface hover:bg-app-surface-hover border border-app-border text-app-text transition-all"
              title="Print release documentation"
            >
              <Printer className="w-3.5 h-3.5 text-amber-400" />
              Print
            </button>
          </div>
        </div>

        {/* Global Search & Multi-Tag Filter Controls */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-app-border">
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 text-app-text-muted absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search release notes, features, bugs, architecture, journal entries..."
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-app-surface border border-app-border text-xs text-app-text placeholder:text-app-text-muted focus:outline-none focus:border-accent transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none">
            <Filter className="w-3.5 h-3.5 text-app-text-muted shrink-0" />
            <div className="flex items-center gap-1.5">
              {allAvailableTags.slice(0, 5).map((tag) => (
                <button
                  key={tag}
                  onClick={() => setSelectedTag(tag)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold transition-all ${
                    selectedTag === tag
                      ? 'bg-accent text-white'
                      : 'bg-app-surface hover:bg-app-surface-hover text-app-text-muted'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Modular Navigation Tabs Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-thin scrollbar-thumb-zinc-800 pt-4 border-t border-white/10">
          {[
            { id: 'overview', label: "What's New", icon: Rocket },
            { id: 'release-notes', label: 'Release Notes', icon: FileText },
            { id: 'journal', label: 'Dev Journal', icon: BookOpen },
            { id: 'roadmap', label: 'Roadmap', icon: Layers },
            { id: 'feature-db', label: 'Feature DB', icon: Database },
            { id: 'bug-tracker', label: 'Bug Tracker', icon: Wrench },
            { id: 'architecture', label: 'Architecture', icon: GitBranch },
            { id: 'performance', label: 'Performance', icon: Zap },
            { id: 'diagnostics', label: 'Diagnostics', icon: Terminal },
            { id: 'builds', label: 'Builds', icon: History },
            { id: 'regression', label: 'Regression', icon: CheckSquare },
            { id: 'tech-debt', label: 'Tech Debt', icon: AlertTriangle },
            { id: 'issues', label: 'Known Issues', icon: ShieldCheck },
            { id: 'stats', label: 'Project Stats', icon: BarChart3 },
            { id: 'timeline', label: 'Timeline', icon: Clock },
            { id: 'about', label: 'About', icon: Info },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as HubTab)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all ${
                  isActive
                    ? 'bg-rose-600 text-white shadow-lg shadow-rose-600/25 border border-rose-500/40'
                    : 'bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab 1: What's New & Executive Overview */}
      {activeTab === 'overview' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Rocket className="w-5 h-5 text-rose-500" />
              Version {APP_VERSION_INFO.version} Highlights
            </h2>
            <span className="text-xs font-mono text-zinc-400">Released {APP_VERSION_INFO.releaseDate}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <div className="p-6 rounded-2xl bg-zinc-900/60 border border-white/10 space-y-3 hover:border-rose-500/30 transition-all">
              <div className="p-3 rounded-xl bg-rose-500/10 text-rose-400 w-fit">
                <Activity className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white text-base">Background Task Manager</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Steam & Plex style non-intrusive floating background widget. Indexing 10,000+ local video files runs in worker threads without freezing the application UI.
              </p>
              <div className="flex items-center gap-2 pt-2 border-t border-white/5 text-[10px] text-zinc-500">
                <span>Category: <strong className="text-zinc-300">Feature</strong></span>
                <span>•</span>
                <span>Status: <strong className="text-emerald-400">Released</strong></span>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-zinc-900/60 border border-white/10 space-y-3 hover:border-emerald-500/30 transition-all">
              <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-400 w-fit">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white text-base">Node Event Loop Protection</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Node.js main thread event loop delay sampling (&lt;15ms lag). Prevents Windows OS from ever displaying &quot;Not Responding&quot; dialogs under heavy workloads.
              </p>
              <div className="flex items-center gap-2 pt-2 border-t border-white/5 text-[10px] text-zinc-500">
                <span>Category: <strong className="text-zinc-300">Performance</strong></span>
                <span>•</span>
                <span>Status: <strong className="text-emerald-400">Released</strong></span>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-zinc-900/60 border border-white/10 space-y-3 hover:border-purple-500/30 transition-all">
              <div className="p-3 rounded-xl bg-purple-500/10 text-purple-400 w-fit">
                <Database className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white text-base">Safe Library Removal</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Atomic database transaction deletion with active scan interruption prompts, thumbnail poster unlinking from disk, and a 30-second Undo window.
              </p>
              <div className="flex items-center gap-2 pt-2 border-t border-white/5 text-[10px] text-zinc-500">
                <span>Category: <strong className="text-zinc-300">Database</strong></span>
                <span>•</span>
                <span>Status: <strong className="text-emerald-400">Released</strong></span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Release Notes */}
      {activeTab === 'release-notes' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          {RELEASE_NOTES_HISTORY.map((release) => (
            <div key={release.version} className="p-6 rounded-3xl bg-zinc-900/60 border border-white/10 space-y-4">
              <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <div className="flex items-center gap-3">
                  <span className="px-3 py-1 rounded-xl text-xs font-mono font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                    v{release.version}
                  </span>
                  <h3 className="text-lg font-bold text-white">{release.title}</h3>
                </div>
                <span className="text-xs font-mono text-zinc-400">{release.releaseDate}</span>
              </div>

              <p className="text-xs text-zinc-300 leading-relaxed">{release.summary}</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-2">
                <div className="space-y-2 bg-white/[0.02] p-4 rounded-2xl border border-white/5">
                  <span className="font-bold text-emerald-400 flex items-center gap-1.5 uppercase text-[10px] tracking-wider">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Added & Improved
                  </span>
                  <ul className="space-y-1.5 text-zinc-300 list-disc list-inside">
                    {release.highlights.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2 bg-white/[0.02] p-4 rounded-2xl border border-white/5">
                  <span className="font-bold text-rose-400 flex items-center gap-1.5 uppercase text-[10px] tracking-wider">
                    <Wrench className="w-3.5 h-3.5" /> Fixed & Optimized
                  </span>
                  <ul className="space-y-1.5 text-zinc-300 list-disc list-inside">
                    {release.bugFixes.concat(release.performanceImprovements).map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 3: Development Journal */}
      {activeTab === 'journal' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-rose-500" />
              Engineering Development Notebook ({filteredJournal.length} Entries)
            </h2>
          </div>

          <div className="space-y-4">
            {filteredJournal.map((entry) => (
              <div key={entry.id} className="p-6 rounded-2xl bg-zinc-900/60 border border-white/10 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                      {entry.category}
                    </span>
                    <span className="text-xs font-mono text-zinc-400">{entry.date} at {entry.time}</span>
                    <span className="text-xs text-zinc-500">• v{entry.version}</span>
                  </div>
                  <span className="text-xs font-semibold text-emerald-400">{entry.status}</span>
                </div>

                <h3 className="font-bold text-white text-sm">{entry.description}</h3>
                <p className="text-xs text-zinc-300 leading-relaxed"><strong className="text-zinc-200">Reason: </strong>{entry.reason}</p>
                <p className="text-xs text-zinc-400"><strong className="text-zinc-300">Impact: </strong>{entry.impact}</p>

                <div className="flex items-center gap-2 pt-2 text-[10px] font-mono text-zinc-500 flex-wrap">
                  <span className="text-zinc-400 font-bold">Files: </span>
                  {entry.filesModified.map((f) => (
                    <span key={f} className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-zinc-300">{f}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: Roadmap */}
      {activeTab === 'roadmap' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-rose-500" />
              LocalFlix Product Roadmap
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ROADMAP_DATA.map((item) => (
              <div key={item.id} className="p-5 rounded-2xl bg-zinc-900/60 border border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider ${
                    item.category === 'COMPLETED' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                    item.category === 'CURRENT_SPRINT' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' :
                    item.category === 'EXPERIMENTAL' ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30' :
                    'bg-zinc-800 text-zinc-400 border border-zinc-700'
                  }`}>
                    {item.category.replace('_', ' ')}
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400">{item.status}</span>
                </div>

                <h3 className="font-bold text-white text-sm">{item.title}</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 5: Feature Database */}
      {activeTab === 'feature-db' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Database className="w-5 h-5 text-rose-500" />
            Searchable Feature Database Registry ({filteredFeatures.length} Features)
          </h2>

          <div className="space-y-4">
            {filteredFeatures.map((feat: FeatureRecord) => (
              <div key={feat.id} className="p-6 rounded-2xl bg-zinc-900/60 border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                      {feat.status}
                    </span>
                    <span className="text-xs font-mono text-zinc-400">Added: v{feat.versionAdded}</span>
                  </div>
                  <span className="text-xs font-mono text-zinc-500">Category: {feat.category}</span>
                </div>

                <h3 className="font-bold text-white text-base">{feat.name}</h3>
                <p className="text-xs text-zinc-300">{feat.description}</p>

                {feat.settings && (
                  <p className="text-xs text-zinc-400"><strong className="text-zinc-200">Settings: </strong>{feat.settings}</p>
                )}

                <div className="flex items-center gap-2 pt-2 text-[10px] font-mono text-zinc-500 flex-wrap">
                  <span className="text-zinc-400 font-bold">Source Files: </span>
                  {(feat.files || []).map((f: string) => (
                    <span key={f} className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-zinc-300">{f}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 6: Bug Tracker */}
      {activeTab === 'bug-tracker' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Wrench className="w-5 h-5 text-rose-500" />
            Bug Tracker & Resolution History ({filteredBugs.length} Items)
          </h2>

          <div className="space-y-4">
            {filteredBugs.map((bug: BugRecord) => (
              <div key={bug.id} className="p-6 rounded-2xl bg-zinc-900/60 border border-white/10 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      bug.severity === 'Critical' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                    }`}>
                      {bug.severity}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                      {bug.status}
                    </span>
                  </div>
                  <span className="text-xs font-mono text-zinc-400">Fixed: {bug.dateFixed} in v{bug.versionFixed}</span>
                </div>

                <h3 className="font-bold text-white text-base">{bug.title}</h3>
                <p className="text-xs text-zinc-300">{bug.description}</p>
                <p className="text-xs text-zinc-400"><strong className="text-zinc-200">Root Cause: </strong>{bug.rootCause}</p>

                <div className="flex items-center gap-2 pt-2 text-[10px] font-mono text-zinc-500 flex-wrap">
                  <span className="text-zinc-400 font-bold">Files Changed: </span>
                  {(bug.filesChanged || []).map((f: string) => (
                    <span key={f} className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-zinc-300">{f}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 7: Architecture Evolution */}
      {activeTab === 'architecture' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <GitBranch className="w-5 h-5 text-rose-500" />
            Architecture Evolution Tracker
          </h2>

          <div className="space-y-6">
            {ARCHITECTURE_EVOLUTION.map((item) => (
              <div key={item.id} className="p-6 rounded-3xl bg-zinc-900/60 border border-white/10 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-white/10">
                  <h3 className="font-bold text-white text-base">{item.subsystem}</h3>
                  <span className="text-xs font-mono text-rose-400">Architecture Shift</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 space-y-1 text-rose-300">
                    <span className="font-bold block text-[10px] uppercase tracking-wider text-rose-400">Old Architecture & Problem</span>
                    <p className="font-mono">{item.oldArchitecture}</p>
                    <p className="text-rose-200/80 pt-1">⚠️ {item.problem}</p>
                  </div>

                  <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 space-y-1 text-emerald-300">
                    <span className="font-bold block text-[10px] uppercase tracking-wider text-emerald-400">New Architecture & Benefits</span>
                    <p className="font-mono">{item.newArchitecture}</p>
                    <ul className="list-disc list-inside text-emerald-200/80 pt-1">
                      {item.benefits.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 8: Performance Dashboard */}
      {activeTab === 'performance' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Zap className="w-5 h-5 text-emerald-400" />
            Performance Metric Improvement Trends
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {PERFORMANCE_TRENDS_DATA.map((t) => (
              <div key={t.metric} className="p-5 rounded-2xl bg-zinc-900/60 border border-white/10 space-y-2">
                <span className="text-xs text-zinc-400 font-medium block">{t.metric}</span>
                <div className="flex items-baseline justify-between">
                  <span className="text-xl font-extrabold text-emerald-400 font-mono">{t.currentValue}</span>
                  <span className="text-xs font-mono font-bold text-rose-400">{t.improvementPercentage}</span>
                </div>
                <div className="text-[10px] font-mono text-zinc-500 flex justify-between pt-2 border-t border-white/5">
                  <span>Prev: {t.previousValue}</span>
                  <span>Target: {t.targetValue}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 9: System Diagnostics */}
      {activeTab === 'diagnostics' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Terminal className="w-5 h-5 text-rose-500" />
            System Diagnostics & Process Telemetry
          </h2>

          <div className="p-6 rounded-3xl bg-zinc-900/60 border border-white/10 space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs font-mono">
              <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                <span className="text-zinc-500 text-[10px] block">Electron Runtime</span>
                <span className="text-white font-bold">{APP_VERSION_INFO.electronVersion}</span>
              </div>
              <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                <span className="text-zinc-500 text-[10px] block">Node.js Engine</span>
                <span className="text-white font-bold">{APP_VERSION_INFO.nodeVersion}</span>
              </div>
              <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                <span className="text-zinc-500 text-[10px] block">React UI Library</span>
                <span className="text-white font-bold">{APP_VERSION_INFO.reactVersion}</span>
              </div>
              <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                <span className="text-zinc-500 text-[10px] block">Prisma / SQLite</span>
                <span className="text-white font-bold">{APP_VERSION_INFO.prismaVersion}</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 text-xs text-zinc-300 space-y-1 font-mono">
              <p>⚡ Press <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-white font-bold">Ctrl+Shift+D</kbd> anywhere to toggle live FPS counter and event loop lag sampling.</p>
            </div>
          </div>
        </div>
      )}

      {/* Tab 10: Build History */}
      {activeTab === 'builds' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <History className="w-5 h-5 text-rose-500" />
            Build History & Commit Release Matrix
          </h2>

          <div className="space-y-4">
            {BUILD_HISTORY_DATA.map((build) => (
              <div key={build.buildNumber} className="p-5 rounded-2xl bg-zinc-900/60 border border-white/10 space-y-3 font-mono text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-emerald-400 font-extrabold text-sm">Build {build.buildNumber}</span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    {build.channel} Channel
                  </span>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-zinc-400 pt-2 border-t border-white/5">
                  <div>Commit: <strong className="text-zinc-200">{build.commit}</strong></div>
                  <div>Branch: <strong className="text-zinc-200">{build.branch}</strong></div>
                  <div>Size: <strong className="text-zinc-200">{build.buildSize}</strong></div>
                  <div>Date: <strong className="text-zinc-200">{build.releaseDate}</strong></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 11: Regression Test Report */}
      {activeTab === 'regression' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <CheckSquare className="w-5 h-5 text-emerald-400" />
            Regression Test Matrix & Verification Coverage
          </h2>

          <div className="space-y-3">
            {REGRESSION_TEST_MATRIX.map((reg) => (
              <div key={reg.id} className="p-4 rounded-2xl bg-zinc-900/60 border border-white/10 flex items-center justify-between text-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white">{reg.moduleName}</span>
                    <span className="text-[10px] text-zinc-500 font-mono">({reg.category})</span>
                  </div>
                  <p className="text-zinc-400 text-[11px]">{reg.notes}</p>
                </div>

                <span className="px-2.5 py-1 rounded-xl font-mono font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  ✓ {reg.status} ({reg.testCaseCount} tests)
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 12: Technical Debt */}
      {activeTab === 'tech-debt' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-400" />
            Technical Debt Ledger
          </h2>

          <div className="space-y-4">
            {TECHNICAL_DEBT_DATA.map((debt) => (
              <div key={debt.id} className="p-5 rounded-2xl bg-zinc-900/60 border border-white/10 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-white text-sm">{debt.title}</h3>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                    Priority: {debt.priority}
                  </span>
                </div>
                <p className="text-zinc-300">{debt.description}</p>
                <p className="text-zinc-400"><strong className="text-zinc-200">Reason: </strong>{debt.reason}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 13: Known Issues */}
      {activeTab === 'issues' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-400" />
            Tracked Known Issues & Workarounds
          </h2>

          <div className="space-y-4">
            {KNOWN_ISSUES_DATA.map((issue) => (
              <div key={issue.id} className="p-5 rounded-2xl bg-zinc-900/60 border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-white text-sm">{issue.title}</h3>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                      Severity: {issue.severity}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                      {issue.status}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-zinc-300">{issue.description}</p>

                {issue.workaround && (
                  <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5 text-xs text-zinc-400">
                    <span className="font-bold text-zinc-200">Workaround: </span>
                    {issue.workaround}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 14: Project Lifetime Statistics */}
      {activeTab === 'stats' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-rose-500" />
            Project Lifetime Statistics & Metrics
          </h2>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs font-mono">
            <div className="p-4 rounded-2xl bg-zinc-900/60 border border-white/10">
              <span className="text-zinc-500 text-[10px] block">Total Releases</span>
              <span className="text-xl font-extrabold text-white">{PROJECT_STATISTICS_DATA.totalReleases}</span>
            </div>
            <div className="p-4 rounded-2xl bg-zinc-900/60 border border-white/10">
              <span className="text-zinc-500 text-[10px] block">Features Built</span>
              <span className="text-xl font-extrabold text-emerald-400">{PROJECT_STATISTICS_DATA.totalFeatures}</span>
            </div>
            <div className="p-4 rounded-2xl bg-zinc-900/60 border border-white/10">
              <span className="text-zinc-500 text-[10px] block">Bugs Resolved</span>
              <span className="text-xl font-extrabold text-rose-400">{PROJECT_STATISTICS_DATA.totalBugsFixed}</span>
            </div>
            <div className="p-4 rounded-2xl bg-zinc-900/60 border border-white/10">
              <span className="text-zinc-500 text-[10px] block">Avg Scan Speed</span>
              <span className="text-xl font-extrabold text-amber-400">{PROJECT_STATISTICS_DATA.avgScanTimePer1kFiles}</span>
            </div>
          </div>
        </div>
      )}

      {/* Tab 15: Chronological Timeline */}
      {activeTab === 'timeline' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Clock className="w-5 h-5 text-rose-500" />
            Chronological Development Timeline
          </h2>

          <div className="space-y-4 border-l-2 border-rose-500/30 pl-6 ml-2">
            {(activeTimeline.length > 0 ? activeTimeline : DEVELOPMENT_JOURNAL).map((entry: DeveloperHubTimelineEntry) => (
              <div key={entry.id} className="relative space-y-1">
                <div className="absolute -left-[31px] top-1 w-3.5 h-3.5 rounded-full bg-rose-500 border-4 border-zinc-950" />
                <span className="text-[10px] font-mono text-zinc-500">{entry.timestamp ? new Date(entry.timestamp).toLocaleString() : `${entry.date} at ${entry.time}`}</span>
                <h3 className="font-bold text-white text-sm">{entry.title || entry.description}</h3>
                <p className="text-xs text-zinc-400">{entry.summary || entry.impact}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 16: About LocalFlix */}
      {activeTab === 'about' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <div className="p-8 rounded-3xl bg-zinc-900/60 border border-white/10 space-y-6">
            <div className="flex items-center gap-4 pb-6 border-b border-white/10">
              <div className="p-4 rounded-2xl bg-rose-600 text-white font-extrabold text-xl shadow-lg shadow-rose-600/30">
                LF
              </div>
              <div>
                <h3 className="text-xl font-extrabold text-white">{APP_VERSION_INFO.releaseName}</h3>
                <p className="text-xs text-zinc-400 mt-0.5">Developed by {APP_VERSION_INFO.author} • Licensed under {APP_VERSION_INFO.license}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-xs">
              <div>
                <span className="text-zinc-500 block">Electron Framework</span>
                <span className="font-mono font-bold text-white mt-0.5 block">{APP_VERSION_INFO.electronVersion}</span>
              </div>
              <div>
                <span className="text-zinc-500 block">Node.js Runtime</span>
                <span className="font-mono font-bold text-white mt-0.5 block">{APP_VERSION_INFO.nodeVersion}</span>
              </div>
              <div>
                <span className="text-zinc-500 block">React Library</span>
                <span className="font-mono font-bold text-white mt-0.5 block">{APP_VERSION_INFO.reactVersion}</span>
              </div>
              <div>
                <span className="text-zinc-500 block">Database Layer</span>
                <span className="font-mono font-bold text-white mt-0.5 block">{APP_VERSION_INFO.databaseEngine}</span>
              </div>
            </div>

            <div className="pt-6 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5">
                <span className="text-zinc-500 text-xs block">Indexed Libraries</span>
                <span className="text-lg font-bold text-white mt-1 block">{totalFolders} folders</span>
              </div>

              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5">
                <span className="text-zinc-500 text-xs block">Cataloged Videos</span>
                <span className="text-lg font-bold text-white mt-1 block">{totalVideos.toLocaleString()} videos</span>
              </div>

              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5">
                <span className="text-zinc-500 text-xs block">Total Storage Managed</span>
                <span className="text-lg font-bold text-emerald-400 mt-1 block">{formatStorage(totalStorageBytes)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
