import path from 'path';
import { app } from 'electron';
import { APP_VERSION_INFO } from '../../shared/version';
import { documentationRegistryService } from './documentation-registry.service';

export interface AutoLogEntry {
  type: 'FEATURE' | 'BUG_FIX' | 'PERFORMANCE' | 'DATABASE' | 'ARCHITECTURE';
  title: string;
  description: string;
  filesModified?: string[];
}

export class DeveloperHubAutoLoggerService {
  private logPath: string;

  constructor() {
    const userData = app ? app.getPath('userData') : process.cwd();
    this.logPath = path.join(userData, 'developer-hub-autolog.json');
  }

  public getFullDeveloperHubData() {
    const livingDocs = documentationRegistryService.getFullDocumentation();
    return {
      versionInfo: APP_VERSION_INFO,
      releaseNotesHistory: livingDocs.releaseNotes,
      features: livingDocs.features,
      bugs: livingDocs.bugs,
      roadmap: livingDocs.roadmap,
      timeline: livingDocs.timeline,
      performance: livingDocs.performance,
      architecture: livingDocs.architecture,
      knownIssues: livingDocs.knownIssues,
      lastUpdated: livingDocs.lastUpdated
    };
  }

  public logChange(entry: AutoLogEntry) {
    try {
      const newTimelineEvent = documentationRegistryService.logTimelineEvent({
        type: entry.type.toLowerCase() as Parameters<typeof documentationRegistryService.logTimelineEvent>[0]['type'],
        componentName: 'App',
        version: APP_VERSION_INFO.version,
        title: entry.title,
        summary: entry.description,
        filesModified: entry.filesModified || [],
        author: 'LocalFlix Developer Engine'
      });
      return newTimelineEvent;
    } catch (err) {
      console.error('[DeveloperHubAutoLogger] Error logging change:', err);
      return null;
    }
  }

  public rebuildDocs() {
    return documentationRegistryService.rebuildDocumentation();
  }
}
