# ContextBridge IPC API & Services Guide

This document details the ContextBridge IPC API exposed via `window.api` between Electron's Main Process and the Renderer Process.

---

## 1. ContextBridge Interface (`window.api`)

Exposed in `src/main/preload.ts` under `window.api`:

```ts
export interface ElectronAPI {
  // Folder & Catalog Management
  getFolders: () => Promise<FolderRecord[]>;
  getLibrary: () => Promise<VideoRecord[]>;
  addFolder: (folderPath: string) => Promise<{ success: boolean; count: number; folder: FolderRecord }>;
  removeFolder: (folderId: string) => Promise<{ success: boolean; error?: string }>;
  removeFolderSafely: (folderId: string) => Promise<{ success: boolean; error?: string }>;
  
  // Interactive Scan Pipeline Controls
  scanFolder: (folderPath: string) => Promise<{ success: boolean; count: number; totalSize: number }>;
  pauseScan: () => Promise<{ success: boolean }>;
  resumeScan: () => Promise<{ success: boolean }>;
  cancelScan: () => Promise<{ success: boolean }>;
  skipCurrentFile: () => Promise<{ success: boolean }>;
  forceRescan: (folderPath?: string) => Promise<{ success: boolean }>;
  rebuildMetadata: (folderPath?: string) => Promise<{ success: boolean }>;
  rebuildThumbnails: (folderPath?: string) => Promise<{ success: boolean }>;
  retryFailed: () => Promise<{ success: boolean }>;

  // Progress Event Subscriptions
  onScanProgress: (callback: (stats: UIProgressStats) => void) => () => void;
  onBatchCommitted: (callback: (count: number) => void) => () => void;
  onRemovalProgress: (callback: (progress: RemovalProgress) => void) => () => void;

  // OS Integration
  selectFolder: () => Promise<string | null>;
  openInExplorer: (filePath: string) => Promise<void>;
  openExternalUrl: (url: string) => Promise<void>;
}
```

---

## 2. Main Process Controllers (`video.controller.ts`)

IPC invocation calls registered via `ipcMain.handle()`:

| Channel Name | Description | Return Type |
| :--- | :--- | :--- |
| `video:get-library` | Fetches catalog video items for active profile | `Promise<VideoRecord[]>` |
| `video:scan-folder` | Launches `ScanPipelineEngine` stream scan | `Promise<{ success: boolean }>` |
| `video:pause-scan` | Pauses active background scan | `Promise<{ success: boolean }>` |
| `video:resume-scan` | Resumes paused background scan | `Promise<{ success: boolean }>` |
| `video:cancel-scan` | Cancels active background scan | `Promise<{ success: boolean }>` |
| `video:remove-folder-safely` | Executes `SafeRemovalService` atomic removal | `Promise<{ success: boolean }>` |
