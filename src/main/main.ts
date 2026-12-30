import { realPreview } from './real-preview';
import {studyPlaylists} from './services/study-source';
import { app, BrowserWindow, dialog, protocol, net, Tray, Menu, session, shell, Notification, screen } from 'electron';
import { prisma, initializeAndVerifyDatabaseSchema } from './db';
import { describeProfile, workspaceHandlers } from './workspace';
import { PlaybackHistoryService } from './services/playback-history.service';
import { drainProgress, handle, setIpcOwner } from './ipc';
import { SettingsController } from './controllers/settings.controller';
import { ScanPipelineEngine } from './services/pipeline/scan-pipeline-engine';
import { stopMediaTools } from './native-tools';
import * as path from 'path';
import * as fs from 'fs';
import { pathToFileURL } from 'url';
import { IPC_CHANNELS } from '../shared/ipc-channels';
import { startExpressServer, stopExpressServer } from './server';
import { compatStreamService } from './services/compat-stream.service';
import { StatisticsService } from './services/statistics.service';
import { ThumbnailService } from './services/thumbnail.service';
import { ProfileRepository } from './repositories/profile.repository';
import { WatcherService } from './services/watcher.service';
import { VideoController } from './controllers/video.controller';
import { isValidMediaType, sanitizeWindowState, type WindowState } from './window-state';

// Rename app brand
app.name = 'LocalFlix';

let mainWindow: BrowserWindow | null = null;
let splashWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let thumbnailService: ThumbnailService | null = null;

const statisticsService = new StatisticsService();
const profileRepository = new ProfileRepository();
const watcherService = new WatcherService();

const settings=new SettingsController();
let streamBase='';
const devUrl = app.isPackaged ? undefined : process.env.VITE_DEV_SERVER_URL;
if (devUrl && !['http://localhost:5175', 'http://127.0.0.1:5175'].includes(devUrl.endsWith('/') ? devUrl.slice(0, -1) : devUrl))
  throw new Error('LocalFlix development requires its loopback server on port 5175.');
const controller=new VideoController(watcherService);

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
  <div class="version">v${app.getVersion()}</div>
  <div class="loader">
    <div class="loader-bar"></div>
  </div>
</body>
</html>
`;

function getSavedWindowState(): WindowState {
  try {
    const stateFile = path.join(app.getPath('userData'), 'window-state.json');
    if (fs.existsSync(stateFile)) {
      const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      const areas = screen.getAllDisplays().map((d) => d.workArea);
      return sanitizeWindowState(parsed, areas);
    }
  } catch (err) {
    console.warn('[Window State] Failed to load window state:', err);
  }
  return { width: 1280, height: 850, isMaximized: false };
}

function saveWindowState(window: BrowserWindow) {
  try {
    const stateFile = path.join(app.getPath('userData'), 'window-state.json');
    const isMaximized = window.isMaximized();
    const bounds = isMaximized ? window.getNormalBounds() : window.getBounds();
    fs.writeFileSync(stateFile, JSON.stringify({
      width: bounds.width,
      height: bounds.height,
      x: bounds.x,
      y: bounds.y,
      isMaximized
    }, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Window State] Failed to save window state:', err);
  }
}

let isQuitting = false;

// System tray manager
function createTray() {
  try {
    const iconPath = path.join(app.getAppPath(), 'build/icon.ico');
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
      corsEnabled: true,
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

  if(!fs.existsSync(preloadPath))throw new Error('LocalFlix preload missing. Reinstall the application.');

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
      contextIsolation: true,
      sandbox: true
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
    autoHideMenuBar: true,
    title: 'LocalFlix',
    backgroundColor: '#09090b',
    show: false,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      sandbox:true,
      additionalArguments:['--localflix-stream='+streamBase],
    },
  });

  setIpcOwner(mainWindow);
  controller.registerHandlers(mainWindow);
  mainWindow.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  mainWindow.webContents.on('will-navigate',event=>event.preventDefault());
  mainWindow.webContents.on('render-process-gone',(_event,details)=>{
    if(!isQuitting)startupError(new Error('Renderer stopped: '+details.reason));
  });
  mainWindow.once('ready-to-show', () => {
    // Fade transitions to mimic modern commercial apps
    setTimeout(() => {
      if (splashWindow) {
        splashWindow.close();
        splashWindow = null;
      }
      if (mainWindow) {
        if (state.isMaximized) mainWindow.maximize();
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

    const action = settings.closeAction;

    if (action === 'tray' && tray) {
      e.preventDefault();
      mainWindow?.hide();
    } else if (action === 'ask') {
      e.preventDefault();
      mainWindow?.webContents.send('app:confirm-close');
    } else {
      e.preventDefault();
      app.quit();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (devUrl) {
    await mainWindow.loadURL(devUrl);
  } else {
    await mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
    if(!await mainWindow.webContents.executeJavaScript("Boolean(window.api && document.getElementById('root')?.childElementCount)")){
      await new Promise(resolve=>setTimeout(resolve,1000));
      if(!await mainWindow?.webContents.executeJavaScript("Boolean(window.api && document.getElementById('root')?.childElementCount)"))throw new Error('Unable to initialize LocalFlix interface. Reinstall the application.');
    }
  }
}

function startupError(error:unknown){
  console.error('LocalFlix startup failed',error);
  dialog.showErrorBox('LocalFlix could not start',String(error).slice(0,500)+'\nCheck available disk space and access to the LocalFlix data folder. Keep your database and backups.');
  app.exit(1);
}
const primary=app.requestSingleInstanceLock();
if(!primary)app.quit();
else app.on('second-instance',()=>{
  if(mainWindow?.isMinimized())mainWindow.restore();
  mainWindow?.show();
  mainWindow?.focus();
});

if(primary)app.whenReady().then(async () => {
  if (realPreview) session.defaultSession.on('will-download', event => event.preventDefault());
  session.defaultSession.setPermissionRequestHandler((_contents,permission,callback)=>callback(permission==='fullscreen'||permission==='mediaKeySystem'));
  session.defaultSession.setPermissionCheckHandler((_contents,permission)=>permission==='fullscreen');
  console.info('==================================================');
  console.info('[ELECTRON] LocalFlix started successfully');
  console.info('==================================================');

  // Register AppUserModelId for Windows Notifications
  app.setAppUserModelId('com.localflix.app');

  // Remove default Electron dev/reload menu entries in packaged Windows builds while keeping Edit shortcuts
  if (app.isPackaged) {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        { role: 'editMenu' },
        { role: 'windowMenu' },
      ])
    );
  }

  await initializeAndVerifyDatabaseSchema();
  if (!realPreview) await studyPlaylists.reconcile().catch(error=>console.warn('Study startup sync deferred',error));
  await profileRepository.ensureDefaultProfiles();

  await profileRepository.getActive();
  await prisma.folder.updateMany({where:{status:'SCANNING'},data:{status:'IDLE'}});
  await settings.registerHandlers();
  thumbnailService=new ThumbnailService();
  streamBase=await startExpressServer(0,devUrl?new URL(devUrl).origin:'null');
  protocol.handle('media',async request=>{
    const url=new URL(request.url);
    const file=url.searchParams.get('path');
    if(url.hostname==='icon.png')return net.fetch(pathToFileURL(path.join(app.getAppPath(),'build/icon.png')).href);
    if(!file||url.hostname!=='artwork'||!path.isAbsolute(file))return new Response(null,{status:404});
    const root=path.join(app.getPath('userData'),'thumbnails');
    const screenshotRoot=path.join(app.getPath('userData'),'player_data','screenshots');
    try {
      const real=await fs.promises.realpath(file);
      const parent=path.resolve(path.dirname(real)).toLowerCase();
      const allowedRoots=[root,screenshotRoot].map(d=>path.resolve(d).toLowerCase());
      if(!allowedRoots.includes(parent)||!/^[-\w]+\.(jpg|jpeg|png|webp)$/i.test(path.basename(real)))return new Response(null,{status:403});
      return await net.fetch(pathToFileURL(real).href);
    } catch{return new Response(null,{status:404});}
  });
  handle(IPC_CHANNELS.PING,()=> 'pong');
  workspaceHandlers();
  // 1. Profile IPC Handlers
  handle('profile:get-all', async () => {
    return (await profileRepository.getAll()).map(p=>describeProfile(p));
  });

  handle('profile:get-active', async () => {
    const p=await profileRepository.getActive(); return p && describeProfile(p);
  });

  handle('profile:create', async (_event, payload: { name: string; kind?:'study'|'entertainment'; avatar?: string; isDefault?: boolean }) => {
    return describeProfile(await profileRepository.create(payload.name, payload.avatar, payload.isDefault),payload.kind==='study'||payload.kind==='entertainment'?payload.kind:undefined);
  });

  handle('profile:update', async (_event, payload: { id: string; name?: string; avatar?: string; isDefault?: boolean }) => {
    return await profileRepository.update(payload.id, { name: payload.name, avatar: payload.avatar, isDefault: payload.isDefault });
  });

  handle('profile:delete', async (_event, id: string) => {
    await ScanPipelineEngine.getInstance().cancelAndWait();
    const profile=await profileRepository.getById(id);
    if(profile)for(const folder of profile.folders)await watcherService.stopWatching(folder.path,id);
    return await profileRepository.delete(id);
  });

  handle('profile:set-active', async (_event, id: string) => {
    compatStreamService.stopAll();
    return describeProfile(await profileRepository.setActive(id));
  });

  handle('playback:stop-compat', () => {
    compatStreamService.stopAll();
    return { success: true };
  });

  handle('profile:set-default', async (_event, id: string) => {
    return await profileRepository.setDefault(id);
  });

  // 2. Statistics & Settings IPC Handlers
  handle('statistics:get', async () => {
    try {
      const activeProfile = await profileRepository.getActive();
      return await statisticsService.getStatistics(activeProfile?.id);
    } catch (err) {
      console.error('[ELECTRON] Failed to fetch statistics:', err);
      return null;
    }
  });

  handle('media:open-location', async (_event, filePath: string) => {
    try {
      const activeProfile = await profileRepository.getActive();
      if (!activeProfile) return false;
      if (
        typeof filePath === 'string' &&
        path.isAbsolute(filePath) &&
        ((await prisma.video.findFirst({ where: { filePath, profileId: activeProfile.id }, select: { id: true } })) ||
          (await prisma.folder.findFirst({ where: { path: filePath, profileId: activeProfile.id }, select: { id: true } }))) &&
        fs.existsSync(filePath)
      ) {
        shell.showItemInFolder(filePath);
        return true;
      }
      return false;
    } catch (err) {
      console.error('Failed to open file location:', err);
      return false;
    }
  });

  handle('video:update-media-type', async (_event, payload: { id: string; mediaType: string }) => {
    try {
      if (!payload || typeof payload.id !== 'string' || !isValidMediaType(payload.mediaType)) {
        throw new Error('Invalid media type update request');
      }
      const activeProfile = await profileRepository.getActive();
      if (!activeProfile) throw new Error('Please select a workspace');
      const updated = await prisma.video.updateMany({
        where: { id: payload.id, profileId: activeProfile.id },
        data: { mediaType: payload.mediaType, isManualType: true }
      });
      if (updated.count === 0) throw new Error('Video not found in active workspace');
      return await prisma.video.findFirst({ where: { id: payload.id, profileId: activeProfile.id } });
    } catch (err) {
      console.error('Failed to update video mediaType:', err);
      throw err;
    }
  });

  // Background Playback Window & Notification IPC Handlers
  handle('app:hide-to-tray', async () => {
    if(!tray)return false;
    mainWindow?.hide();
    return true;
  });

  handle('app:restore-window', async () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
    return true;
  });

  handle('app:exit-app', async () => {
    isQuitting = true;
    app.quit();
  });

  handle('app:show-notification', async (_event, payload: { title: string; body: string; icon?: string }) => {
    try {
      if (Notification.isSupported()) {
        new Notification({
          title: payload.title || 'LocalFlix Media Player',
          body: payload.body || '',
          icon: path.join(app.getAppPath(),'build/icon.ico')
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
  if (!realPreview) void watcherService.restore().catch(error=>console.warn('Watcher startup failed',error));
  void thumbnailService.generateAllThumbnailsInBackground();
  app.on('activate',()=>{
    if(BrowserWindow.getAllWindows().length===0)void createWindow().catch(startupError);
  });
}).catch(startupError);

async function flushPlayback() {
  const contents = mainWindow?.webContents;
  let timeout: NodeJS.Timeout | undefined;
  try {
    if (!contents || contents.isDestroyed() || contents.isCrashed()) return;
    const state = await Promise.race([
      contents.executeJavaScript(`(() => {
        const v = document.querySelector('video[data-localflix-player]');
        if (!v || v.readyState < 2) return null;
        const offset = Number(v.dataset.compatOffset || 0) || 0;
        const effectiveTime = offset + (v.currentTime || 0);
        if (effectiveTime <= 0) return null;
        const compatDur = Number(v.dataset.compatDuration || 0) || 0;
        const effectiveDur = compatDur > 0 ? compatDur : v.duration;
        v.pause();
        return { src: v.currentSrc, time: effectiveTime, duration: effectiveDur };
      })()`),
      new Promise<null>(resolve => { timeout = setTimeout(() => resolve(null), 1500); }),
    ]);
    await drainProgress();
    const prefix = streamBase + '/stream/';
    if (!state || typeof state.src !== 'string' || !state.src.startsWith(prefix)) return;
    const id = decodeURIComponent(state.src.slice(prefix.length).split('?')[0]);
    const profile = await profileRepository.getActive();
    if (profile && Number.isFinite(state.time) && Number.isFinite(state.duration)) {
      await new PlaybackHistoryService().saveProgress(profile.id, id, state.time, state.duration);
    }
  } finally {
    clearTimeout(timeout);
    await drainProgress();
  }
}

let stopping=false;
app.on('before-quit',event=>{
  if(!primary)return;
  event.preventDefault();
  if(stopping)return;
  stopping=true;
  isQuitting=true;
  tray?.destroy();
  stopMediaTools();
  void flushPlayback().catch(error => console.warn('Final progress save failed', error))
    .then(()=>Promise.allSettled([stopExpressServer(),watcherService.stopAll(),ScanPipelineEngine.shutdown(),ThumbnailService.close()]))
    .then(()=>prisma.$disconnect()).catch(error=>console.warn('Shutdown failed',error)).finally(()=>app.exit(0));
});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
