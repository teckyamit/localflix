import { app, BrowserWindow, dialog, ipcMain, protocol, net, Tray, Menu } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { pathToFileURL } from 'url';
import { IPC_CHANNELS } from '../shared/ipc-channels';
import { prisma, initializeAndVerifyDatabaseSchema } from './db';
import { scanFolderRecursive } from './services/scanner.service';
import { startExpressServer, stopExpressServer } from './server';
import { PlaybackHistoryService } from './services/playback-history.service';
import { StatisticsService } from './services/statistics.service';
import { ThumbnailService } from './services/thumbnail.service';
import { ProfileRepository } from './repositories/profile.repository';
import { VideoRepository } from './repositories/video.repository';
import { PlaylistRepository } from './repositories/playlist.repository';
import { TagRepository } from './repositories/tag.repository';
import { WatcherService } from './services/watcher.service';
import { VideoController } from './controllers/video.controller';

// Rename app brand
app.name = 'LocalFlix';

let mainWindow: BrowserWindow | null = null;
let splashWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let thumbnailService: ThumbnailService | null = null;

const playbackHistoryService = new PlaybackHistoryService();
const statisticsService = new StatisticsService();
const profileRepository = new ProfileRepository();
const videoRepository = new VideoRepository();
const playlistRepository = new PlaylistRepository();
const tagRepository = new TagRepository();
const watcherService = new WatcherService();

let appSettings = { theme: 'dark', accentColor: '#e11d48', tooltipsEnabled: true, onboardingCompleted: false };

// Splash HTML self-contained template
const splashHtmlString = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>LocalFlix</title>
  <style>
    body {
      background-color: #09090b;
      color: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100vh;
      overflow: hidden;
      user-select: none;
      -webkit-app-region: drag;
    }
    .logo-container {
      position: relative;
      margin-bottom: 24px;
    }
    .logo {
      width: 96px;
      height: 96px;
      border-radius: 28px;
      box-shadow: 0 20px 40px rgba(225, 29, 72, 0.2);
    }
    .title {
      font-size: 28px;
      font-weight: 900;
      letter-spacing: -0.05em;
      margin: 0;
      background: linear-gradient(135deg, #ffffff 30%, #a1a1aa 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .version {
      font-size: 11px;
      color: #71717a;
      margin-top: 4px;
      font-weight: 600;
      letter-spacing: 0.05em;
    }
    .loader {
      margin-top: 32px;
      width: 40px;
      height: 4px;
      background-color: #27272a;
      border-radius: 2px;
      overflow: hidden;
      position: relative;
    }
    .loader-bar {
      width: 50%;
      height: 100%;
      background: linear-gradient(90deg, #e11d48, #f43f5e);
      border-radius: 2px;
      position: absolute;
      animation: loading 1.5s infinite ease-in-out;
    }
    @keyframes loading {
      0% { left: -50%; }
      50% { left: 100%; }
      100% { left: -50%; }
    }
  </style>
</head>
<body>
  <div class="logo-container">
    <svg class="logo" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="100" height="100" rx="28" fill="url(#hexagonGrad)" />
      <path d="M42 32L68 50L42 68V32Z" fill="#ffffff" />
      <defs>
        <linearGradient id="hexagonGrad" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop stop-color="#e11d48" />
          <stop offset="1" stop-color="#9f1239" />
        </linearGradient>
      </defs>
    </svg>
  </div>
  <div class="title">LocalFlix</div>
  <div class="version">v1.0.0</div>
  <div class="loader">
    <div class="loader-bar"></div>
  </div>
</body>
</html>
`;

// Window state storage helpers
interface WindowState {
  width: number;
  height: number;
  x?: number;
  y?: number;
}

function getSavedWindowState(): WindowState {
  const defaultState = { width: 1280, height: 850 };
  try {
    const stateFile = path.join(app.getPath('userData'), 'window-state.json');
    if (fs.existsSync(stateFile)) {
      return JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    }
  } catch (err) {
    console.warn('[Window State] Failed to load window state:', err);
  }
  return defaultState;
}

function saveWindowState(window: BrowserWindow) {
  try {
    const stateFile = path.join(app.getPath('userData'), 'window-state.json');
    const bounds = window.getBounds();
    fs.writeFileSync(stateFile, JSON.stringify({
      width: bounds.width,
      height: bounds.height,
      x: bounds.x,
      y: bounds.y
    }, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Window State] Failed to save window state:', err);
  }
}

let isQuitting = false;

// System tray manager
function createTray() {
  try {
    let iconPath = path.join(app.getAppPath(), 'build/icons/icon.png');
    if (!fs.existsSync(iconPath)) {
      iconPath = path.join(__dirname, '../build/icons/icon.png');
    }
    if (!fs.existsSync(iconPath)) {
      iconPath = path.join(__dirname, 'icon.png');
    }

    if (fs.existsSync(iconPath)) {
      tray = new Tray(iconPath);
      const contextMenu = Menu.buildFromTemplate([
        { label: 'Restore LocalFlix', click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
          }
        }},
        { label: 'Play / Pause', click: () => {
          mainWindow?.webContents.send('app:tray-command', 'play-pause');
        }},
        { label: 'Previous Track', click: () => {
          mainWindow?.webContents.send('app:tray-command', 'previous');
        }},
        { label: 'Next Track', click: () => {
          mainWindow?.webContents.send('app:tray-command', 'next');
        }},
        { label: 'Toggle Mini Player', click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
            mainWindow.webContents.send('app:tray-command', 'mini-player');
          }
        }},
        { type: 'separator' },
        { label: 'Exit LocalFlix', click: () => {
          isQuitting = true;
          app.quit();
        }}
      ]);
      tray.setToolTip('LocalFlix Media Player');
      tray.setContextMenu(contextMenu);
      tray.on('double-click', () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      });
      console.info('[TRAY] Tray icon initialized successfully.');
    }
  } catch (err) {
    console.warn('[TRAY] Tray initialization failed:', err);
  }
}

// Register custom privileged scheme for video streaming
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      bypassCSP: true,
    },
  },
]);

async function createWindow() {
  let preloadPath = path.join(__dirname, 'preload.js');
  if (!fs.existsSync(preloadPath)) {
    const altPath = path.join(__dirname, '../preload.js');
    if (fs.existsSync(altPath)) {
      preloadPath = altPath;
    }
  }

  console.info('[ELECTRON] Preload script path resolved to:', preloadPath);

  // Initialize Splash Screen Window
  splashWindow = new BrowserWindow({
    width: 480,
    height: 360,
    transparent: true,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    backgroundColor: '#09090b',
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  splashWindow.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(splashHtmlString));
  splashWindow.once('ready-to-show', () => {
    if (splashWindow) splashWindow.show();
  });

  const state = getSavedWindowState();

  mainWindow = new BrowserWindow({
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 1024,
    minHeight: 700,
    frame: true,
    titleBarStyle: 'default',
    backgroundColor: '#09090b',
    show: false,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    // Fade transitions to mimic modern commercial apps
    setTimeout(() => {
      if (splashWindow) {
        splashWindow.close();
        splashWindow = null;
      }
      if (mainWindow) {
        mainWindow.show();
        mainWindow.focus();
      }
    }, 1800); // 1.8s splash screen duration
  });

  mainWindow.on('close', (e) => {
    if (mainWindow) {
      saveWindowState(mainWindow);
    }

    if (isQuitting) return;

    const action = (appSettings as any).closeAction || 'ask';

    if (action === 'tray') {
      e.preventDefault();
      mainWindow?.hide();
    } else if (action === 'ask') {
      e.preventDefault();
      mainWindow?.webContents.send('app:confirm-close');
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    await mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    await mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }
}

app.whenReady().then(async () => {
  console.info('==================================================');
  console.info('[ELECTRON] LocalFlix started successfully');
  console.info('==================================================');

  // Register AppUserModelId for Windows Notifications
  app.setAppUserModelId('com.localflix.app');

  await initializeAndVerifyDatabaseSchema();
  await profileRepository.ensureDefaultProfiles();

  // Thumbnail generation is optional - never block app startup
  try {
    thumbnailService = new ThumbnailService();
    thumbnailService.generateAllThumbnailsInBackground();
  } catch (err) {
    console.warn('[ELECTRON] ThumbnailService failed to initialize. App continues without thumbnails.', err);
    thumbnailService = null;
  }

  try {
    await startExpressServer(4000);
    console.info('[ELECTRON] Express streaming server started on port 4000');
  } catch (err) {
    console.error('[ELECTRON] Failed to start Express streaming server:', err);
  }

  // Media protocol handler for streaming local video files
  protocol.handle('media', async (request) => {
    try {
      const parsedUrl = new URL(request.url);
      let targetPath = parsedUrl.searchParams.get('path');

      if (!targetPath) {
        let raw = decodeURIComponent(request.url.replace(/^media:\/\/?/, ''));
        if (raw.startsWith('/') && /^\/[a-zA-Z]:/.test(raw)) {
          raw = raw.substring(1);
        }
        targetPath = raw;
      }

      targetPath = path.normalize(targetPath);
      let exists = fs.existsSync(targetPath);

      if (!exists && (targetPath.startsWith('\\') || targetPath.startsWith('/'))) {
        targetPath = targetPath.substring(1);
        exists = fs.existsSync(targetPath);
      }

      if (!exists) {
        return new Response(`File Not Found: ${targetPath}`, { status: 404 });
      }

      const fileUrl = pathToFileURL(targetPath).toString();
      return await net.fetch(fileUrl);
    } catch (err) {
      console.error('[ELECTRON] Error handling media protocol:', err);
      return new Response('Internal Protocol Error', { status: 500 });
    }
  });

  // 1. Profile IPC Handlers
  ipcMain.handle('profile:get-all', async () => {
    return await profileRepository.getAll();
  });

  ipcMain.handle('profile:get-active', async () => {
    return await profileRepository.getActive();
  });

  ipcMain.handle('profile:create', async (_event, payload: { name: string; avatar?: string; isDefault?: boolean }) => {
    return await profileRepository.create(payload.name, payload.avatar, payload.isDefault);
  });

  ipcMain.handle('profile:update', async (_event, payload: { id: string; name?: string; avatar?: string; isDefault?: boolean }) => {
    return await profileRepository.update(payload.id, { name: payload.name, avatar: payload.avatar, isDefault: payload.isDefault });
  });

  ipcMain.handle('profile:delete', async (_event, id: string) => {
    return await profileRepository.delete(id);
  });

  ipcMain.handle('profile:set-active', async (_event, id: string) => {
    return await profileRepository.setActive(id);
  });

  ipcMain.handle('profile:set-default', async (_event, id: string) => {
    return await profileRepository.setDefault(id);
  });

  // 2. Statistics & Settings IPC Handlers
  ipcMain.handle('statistics:get', async () => {
    try {
      const activeProfile = await profileRepository.getActive();
      return await statisticsService.getStatistics(activeProfile?.id);
    } catch (err) {
      console.error('[ELECTRON] Failed to fetch statistics:', err);
      return null;
    }
  });

  ipcMain.handle('settings:get', async () => {
    const dbSettings = await prisma.settings.findUnique({ where: { id: 'global_settings' } });
    return { ...appSettings, ...dbSettings };
  });

  ipcMain.handle('settings:update', async (_event, data: Record<string, unknown>) => {
    appSettings = { ...appSettings, ...data };
    await prisma.settings.upsert({
      where: { id: 'global_settings' },
      create: { id: 'global_settings', ...data },
      update: data,
    });
    return { success: true };
  });

  ipcMain.handle('media:open-location', async (_event, filePath: string) => {
    try {
      const { shell } = require('electron');
      if (fs.existsSync(filePath)) {
        shell.showItemInFolder(filePath);
        return true;
      }
      return false;
    } catch (err) {
      console.error('Failed to open file location:', err);
      return false;
    }
  });

  ipcMain.handle('video:update-media-type', async (_event, payload: { id: string; mediaType: string }) => {
    try {
      return await prisma.video.update({
        where: { id: payload.id },
        data: { mediaType: payload.mediaType }
      });
    } catch (err) {
      console.error('Failed to update video mediaType:', err);
      throw err;
    }
  });

  // Background Playback Window & Notification IPC Handlers
  ipcMain.handle('app:hide-to-tray', async () => {
    mainWindow?.hide();
    return true;
  });

  ipcMain.handle('app:restore-window', async () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
    return true;
  });

  ipcMain.handle('app:exit-app', async () => {
    isQuitting = true;
    app.quit();
  });

  ipcMain.handle('app:show-notification', async (_event, payload: { title: string; body: string; icon?: string }) => {
    try {
      const { Notification } = require('electron');
      if (Notification.isSupported()) {
        new Notification({
          title: payload.title || 'LocalFlix Media Player',
          body: payload.body || '',
          icon: payload.icon
        }).show();
      }
      return true;
    } catch (err) {
      console.warn('Failed to display OS notification:', err);
      return false;
    }
  });

  await createWindow();
  createTray();
  new VideoController(watcherService).registerHandlers(mainWindow);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  stopExpressServer();
  watcherService.stopAll();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
