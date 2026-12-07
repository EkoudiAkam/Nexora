const { app, BrowserWindow, Menu, shell, dialog, session, ipcMain } = require('electron');
const { autoUpdater } = require('electron-updater');
const { spawn, execSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');

let mainWindow = null;
let serverProcess = null;
let appPort = null;
let isQuitting = false;
let updaterInitialized = false;
let manualUpdateCheck = false;
let updateCheckInFlight = false;

const DEFAULT_MASTER_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

app.setName('NEXORA ERP');
const targetUserData = process.env.NEXORA_USER_DATA_DIR || path.join(app.getPath('appData'), 'NEXORA ERP');
app.setPath('userData', targetUserData);

function getPaths() {
  const userDataDir = app.getPath('userData');
  const dbPath = path.join(userDataDir, 'nexora.db');
  const logPath = path.join(userDataDir, 'nexora-desktop.log');
  const secretsPath = path.join(userDataDir, '.nexora-secrets.json');

  if (app.isPackaged) {
    return {
      userDataDir,
      dbPath,
      logPath,
      secretsPath,
      standaloneRoot: path.join(process.resourcesPath, 'standalone'),
      templateDbPath: path.join(process.resourcesPath, 'nexora-template.db'),
      iconPath: path.join(__dirname, 'assets', 'icon.png'),
    };
  }

  return {
    userDataDir,
    dbPath,
    logPath,
    secretsPath,
    standaloneRoot: path.join(__dirname, 'bundle', 'standalone'),
    templateDbPath: path.join(__dirname, 'bundle', 'nexora-template.db'),
    iconPath: path.join(__dirname, 'assets', 'icon.png'),
  };
}

function appendLog(logPath, message) {
  try {
    const line = `[${new Date().toISOString()}] ${message}\n`;
    fs.appendFileSync(logPath, line, 'utf8');
  } catch {
    // ignore logging failure
  }
}

function ensureUserDataInitialized(paths) {
  fs.mkdirSync(paths.userDataDir, { recursive: true });

  if (!fs.existsSync(paths.dbPath)) {
    if (!fs.existsSync(paths.templateDbPath)) {
      throw new Error(`Base SQLite modèle introuvable : ${paths.templateDbPath}`);
    }
    fs.copyFileSync(paths.templateDbPath, paths.dbPath);
    appendLog(paths.logPath, `Initialised SQLite DB at ${paths.dbPath}`);
  }

  let secrets = null;
  if (fs.existsSync(paths.secretsPath)) {
    try {
      secrets = JSON.parse(fs.readFileSync(paths.secretsPath, 'utf8'));
    } catch {
      secrets = null;
    }
  }
  if (!secrets || !secrets.SESSION_SECRET || !secrets.ENCRYPTION_MASTER_KEY) {
    secrets = {
      SESSION_SECRET: crypto.randomBytes(32).toString('hex'),
      ENCRYPTION_MASTER_KEY: DEFAULT_MASTER_KEY,
    };
    fs.writeFileSync(paths.secretsPath, JSON.stringify(secrets, null, 2), 'utf8');
  }

  return secrets;
}

function findAvailablePort(preferredPort = 34100) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.on('error', () => {
      const fallback = net.createServer();
      fallback.unref();
      fallback.listen(0, '127.0.0.1', () => {
        const { port } = fallback.address();
        fallback.close(() => resolve(port));
      });
    });
    server.listen(preferredPort, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function resolveServerEntry(standaloneRoot) {
  const monoRepoEntry = path.join(standaloneRoot, 'apps', 'web', 'server.js');
  if (fs.existsSync(monoRepoEntry)) {
    return monoRepoEntry;
  }
  const directEntry = path.join(standaloneRoot, 'server.js');
  if (fs.existsSync(directEntry)) {
    return directEntry;
  }
  throw new Error(`Serveur Next.js standalone introuvable dans : ${standaloneRoot}`);
}

function waitForHealth(port, childProc, timeoutMs = 25000) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      if (childProc && childProc.exitCode !== null) {
        reject(new Error(`Le serveur interne s'est arrêté prématurément (code ${childProc.exitCode}).`));
        return;
      }

      const req = http.get(`http://127.0.0.1:${port}/api/health`, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode < 500) {
          resolve();
        } else if (Date.now() - startedAt > timeoutMs) {
          reject(new Error(`Serveur non prêt (HTTP ${res.statusCode}).`));
        } else {
          setTimeout(check, 200);
        }
      });

      req.on('error', () => {
        if (Date.now() - startedAt > timeoutMs) {
          reject(new Error('Délai dépassé lors du démarrage du serveur local NEXORA.'));
        } else {
          setTimeout(check, 200);
        }
      });
    };

    check();
  });
}

function startNextServer(paths, secrets, port) {
  const serverEntry = resolveServerEntry(paths.standaloneRoot);
  const serverCwd = path.dirname(serverEntry);
  const dbUrl = `file:${paths.dbPath}`;

  appendLog(paths.logPath, `Starting Next.js standalone (${serverEntry}) on 127.0.0.1:${port}`);

  const child = spawn(process.execPath, [serverEntry], {
    cwd: serverCwd,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      PORT: String(port),
      HOSTNAME: '127.0.0.1',
      NEXORA_DB_PATH: paths.dbPath,
      DATABASE_URL: dbUrl,
      SESSION_SECRET: secrets.SESSION_SECRET,
      ENCRYPTION_MASTER_KEY: secrets.ENCRYPTION_MASTER_KEY,
      COOKIE_SECURE: 'false',
      COOKIE_SAME_SITE: 'lax',
      DEFAULT_CURRENCY: 'FCFA',
      DEFAULT_TIMEZONE: 'Africa/Dakar',
      DEFAULT_LANGUAGE: 'fr',
    },
  });

  child.stdout?.on('data', (chunk) => appendLog(paths.logPath, `[SERVER] ${chunk.toString().trimEnd()}`));
  child.stderr?.on('data', (chunk) => appendLog(paths.logPath, `[SERVER ERR] ${chunk.toString().trimEnd()}`));

  return child;
}

function stopServer() {
  if (!serverProcess || serverProcess.killed) return;
  const pid = serverProcess.pid;
  try {
    serverProcess.kill();
    if (process.platform === 'win32' && pid) {
      execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' });
    }
  } catch {
    // ignore if already exited
  }
  serverProcess = null;
}

function buildAppMenu(paths, port) {
  const template = [
    {
      label: 'Fichier',
      submenu: [
        {
          label: 'Actualiser',
          accelerator: 'CmdOrCtrl+R',
          click: () => mainWindow?.reload(),
        },
        {
          label: 'Accueil (Tableau de bord)',
          click: () => {
            if (mainWindow && port) {
              mainWindow.loadURL(`http://127.0.0.1:${port}/`);
            }
          },
        },
        { type: 'separator' },
        {
          label: 'Ouvrir le dossier de données SQLite',
          click: () => {
            shell.showItemInFolder(paths.dbPath);
          },
        },
        { type: 'separator' },
        {
          label: 'Quitter NEXORA',
          accelerator: 'Alt+F4',
          click: () => app.quit(),
        },
      ],
    },
    {
      label: 'Édition',
      submenu: [
        { label: 'Annuler', role: 'undo' },
        { label: 'Rétablir', role: 'redo' },
        { type: 'separator' },
        { label: 'Couper', role: 'cut' },
        { label: 'Copier', role: 'copy' },
        { label: 'Coller', role: 'paste' },
        { label: 'Tout sélectionner', role: 'selectAll' },
      ],
    },
    {
      label: 'Affichage',
      submenu: [
        { label: 'Zoom avant', role: 'zoomIn' },
        { label: 'Zoom arrière', role: 'zoomOut' },
        { label: 'Taille réelle', role: 'resetZoom' },
        { type: 'separator' },
        { label: 'Plein écran', role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Aide',
      submenu: [
        {
          label: 'Vérifier les mises à jour...',
          click: () => {
            triggerUpdateCheck(paths, true);
          },
        },
        { type: 'separator' },
        {
          label: 'À propos de NEXORA ERP',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'À propos de NEXORA ERP',
              message: `NEXORA ERP v${app.getVersion()}`,
              detail: `Application Desktop autonome avec base SQLite locale.\n\nBase de données :\n${paths.dbPath}`,
              buttons: ['Fermer'],
            });
          },
        },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function setupAutoUpdater(paths) {
  if (updaterInitialized) return;
  updaterInitialized = true;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.disableWebInstaller = true;
  autoUpdater.logger = {
    info: (msg) => appendLog(paths.logPath, `[UPDATER] ${msg}`),
    warn: (msg) => appendLog(paths.logPath, `[UPDATER WARN] ${msg}`),
    error: (msg) => appendLog(paths.logPath, `[UPDATER ERR] ${msg}`),
    debug: () => {},
  };

  autoUpdater.on('update-available', async (info) => {
    const isManual = manualUpdateCheck;
    manualUpdateCheck = false;
    updateCheckInFlight = false;

    if (!mainWindow || mainWindow.isDestroyed()) return;

    if (process.env.PORTABLE_EXECUTABLE_FILE) {
      const res = await dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Mise à jour disponible — NEXORA ERP',
        message: `Nouvelle version v${info.version} disponible`,
        detail: `Vous utilisez la version portable v${app.getVersion()}.\n\nSouhaitez-vous ouvrir la page GitHub Releases pour télécharger le nouvel installeur ?`,
        buttons: ['Ouvrir GitHub Releases', 'Plus tard'],
        defaultId: 0,
        cancelId: 1,
      });
      if (res.response === 0) {
        shell.openExternal('https://github.com/EkoudiAkam/Nexora/releases/latest');
      }
      return;
    }

    const res = await dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'Mise à jour disponible — NEXORA ERP',
      message: `Nouvelle version v${info.version} disponible`,
      detail: `Version installée : v${app.getVersion()}\nNouvelle version : v${info.version}\n\nVotre base de données locale et vos paramètres resteront intacts.\nVoulez-vous télécharger et installer cette mise à jour ?`,
      buttons: ['Télécharger maintenant', 'Plus tard'],
      defaultId: 0,
      cancelId: 1,
    });

    if (res.response === 0) {
      try {
        await autoUpdater.downloadUpdate();
      } catch (err) {
        appendLog(paths.logPath, `[UPDATER DOWNLOAD ERR] ${err.message}`);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.setProgressBar(-1);
          if (isManual) {
            dialog.showMessageBox(mainWindow, {
              type: 'warning',
              title: 'Téléchargement interrompu',
              message: 'Impossible de télécharger la mise à jour.',
              detail: 'Vérifiez votre connexion Internet puis réessayez.',
              buttons: ['Fermer'],
            });
          }
        }
      }
    }
  });

  autoUpdater.on('download-progress', (progress) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      const ratio = Math.min(1, Math.max(0.02, (Number(progress?.percent) || 0) / 100));
      mainWindow.setProgressBar(ratio);
    }
  });

  autoUpdater.on('update-downloaded', async (info) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setProgressBar(-1);
      const res = await dialog.showMessageBox(mainWindow, {
        type: 'question',
        title: 'Mise à jour prête — NEXORA ERP',
        message: `La mise à jour v${info.version} est prête !`,
        detail: 'NEXORA ERP va redémarrer quelques secondes pour installer la mise à jour.\nVos données et votre base locale sont conservées.',
        buttons: ['Redémarrer et installer', 'Installer à la fermeture'],
        defaultId: 0,
        cancelId: 1,
      });
      if (res.response === 0) {
        isQuitting = true;
        stopServer();
        autoUpdater.quitAndInstall(false, true);
      }
    }
  });

  autoUpdater.on('update-not-available', () => {
    const isManual = manualUpdateCheck;
    manualUpdateCheck = false;
    updateCheckInFlight = false;
    if (isManual && mainWindow && !mainWindow.isDestroyed()) {
      dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Mises à jour — NEXORA ERP',
        message: `Vous êtes déjà à jour (v${app.getVersion()})`,
        detail: 'Aucune nouvelle version n’est disponible pour le moment.',
        buttons: ['OK'],
      });
    }
  });

  autoUpdater.on('error', (err) => {
    const isManual = manualUpdateCheck;
    manualUpdateCheck = false;
    updateCheckInFlight = false;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setProgressBar(-1);
    }
    appendLog(paths.logPath, `[UPDATER ERR] ${err?.message || err}`);
    if (isManual && mainWindow && !mainWindow.isDestroyed()) {
      dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Vérification hors-ligne — NEXORA ERP',
        message: 'Impossible de contacter le serveur de mises à jour.',
        detail: 'Vérifiez votre connexion Internet (ou qu’une release GitHub est publiée). L’application continue de fonctionner hors-ligne.',
        buttons: ['OK'],
      });
    }
  });

  autoUpdater.on('before-quit-for-update', () => {
    isQuitting = true;
    stopServer();
  });
}

async function triggerUpdateCheck(paths, isManual = false) {
  if (process.env.NEXORA_DISABLE_UPDATER === '1') return;
  if (!app.isPackaged) {
    if (isManual && mainWindow && !mainWindow.isDestroyed()) {
      dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Mode développement',
        message: `NEXORA ERP v${app.getVersion()} (mode non packagé)`,
        detail: 'La mise à jour automatique s’active uniquement sur l’application packagée et installée.',
        buttons: ['OK'],
      });
    }
    return;
  }

  setupAutoUpdater(paths);
  if (updateCheckInFlight) return;
  updateCheckInFlight = true;
  manualUpdateCheck = isManual;

  try {
    await autoUpdater.checkForUpdates();
  } catch {
    updateCheckInFlight = false;
  }
}

function createWindow(paths, port) {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: 'NEXORA ERP',
    icon: fs.existsSync(paths.iconPath) ? paths.iconPath : undefined,
    backgroundColor: '#f8fafc',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  buildAppMenu(paths, port);

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.loadFile(path.join(__dirname, 'splash.html'));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(`http://127.0.0.1:${port}/`)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 1100,
          height: 800,
          autoHideMenuBar: true,
          title: 'Aperçu Document — NEXORA ERP',
          icon: fs.existsSync(paths.iconPath) ? paths.iconPath : undefined,
        },
      };
    }
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    const paths = getPaths();

    session.defaultSession.on('will-download', (_event, item) => {
      const filename = item.getFilename();
      item.setSaveDialogOptions({
        title: 'Enregistrer le document NEXORA',
        defaultPath: path.join(app.getPath('downloads'), filename),
      });
    });

    ipcMain.handle('nexora:check-for-updates', async () => {
      await triggerUpdateCheck(paths, true);
      return { ok: true, version: app.getVersion() };
    });

    try {
      const secrets = ensureUserDataInitialized(paths);
      appPort = await findAvailablePort(34100);
      createWindow(paths, appPort);

      serverProcess = startNextServer(paths, secrets, appPort);
      await waitForHealth(appPort, serverProcess);

      if (mainWindow && !mainWindow.isDestroyed()) {
        await mainWindow.loadURL(`http://127.0.0.1:${appPort}/`);
      }

      if (app.isPackaged && process.env.NEXORA_DISABLE_UPDATER !== '1') {
        setTimeout(() => {
          triggerUpdateCheck(paths, false);
        }, 5000);
      }
    } catch (error) {
      appendLog(paths.logPath, `FATAL: ${error.stack || error.message}`);
      dialog.showErrorBox(
        'Erreur de démarrage — NEXORA ERP',
        `Impossible de démarrer l'application locale :\n\n${error.message}\n\nJournal : ${paths.logPath}`
      );
      stopServer();
      app.quit();
    }
  });

  app.on('before-quit', () => {
    isQuitting = true;
    stopServer();
  });

  app.on('window-all-closed', () => {
    if (!isQuitting) {
      stopServer();
    }
    app.quit();
  });
}
