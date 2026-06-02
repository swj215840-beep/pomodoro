import { app, BrowserWindow, ipcMain, Notification } from "electron";
import fs from "node:fs";
import path from "node:path";

type Bounds = {
  x?: number;
  y?: number;
  width: number;
  height: number;
};

type Todo = {
  id: string;
  text: string;
  completed: boolean;
  createdAt: number;
};

type Settings = {
  focusMinutes: number;
  breakMinutes: number;
  alwaysOnTop: boolean;
  soundEnabled: boolean;
  restoreLastPosition: boolean;
  miniMode: boolean;
};

type PersistedState = {
  todos: Todo[];
  selectedTodoId: string | null;
  settings: Settings;
  windowBounds: Bounds;
};

const defaultState: PersistedState = {
  todos: [],
  selectedTodoId: null,
  settings: {
    focusMinutes: 25,
    breakMinutes: 5,
    alwaysOnTop: true,
    soundEnabled: true,
    restoreLastPosition: true,
    miniMode: false
  },
  windowBounds: {
    width: 280,
    height: 360
  }
};

let mainWindow: BrowserWindow | null = null;
let stateCache: PersistedState = defaultState;
let boundsSaveTimer: NodeJS.Timeout | null = null;

function getStatePath() {
  return path.join(app.getPath("userData"), "state.json");
}

function mergeState(value: Partial<PersistedState>): PersistedState {
  return {
    ...defaultState,
    ...value,
    settings: {
      ...defaultState.settings,
      ...value.settings
    },
    windowBounds: {
      ...defaultState.windowBounds,
      ...value.windowBounds
    }
  };
}

function loadState(): PersistedState {
  try {
    const raw = fs.readFileSync(getStatePath(), "utf-8");
    stateCache = mergeState(JSON.parse(raw) as Partial<PersistedState>);
  } catch {
    stateCache = defaultState;
  }

  return stateCache;
}

function saveState(nextState: PersistedState) {
  stateCache = mergeState(nextState);
  fs.mkdirSync(path.dirname(getStatePath()), { recursive: true });
  fs.writeFileSync(getStatePath(), JSON.stringify(stateCache, null, 2), "utf-8");
}

function getWindowBoundsForSave(settings: Settings = stateCache.settings): Bounds {
  if (!mainWindow) {
    return stateCache.windowBounds;
  }

  const bounds = mainWindow.getBounds();

  if (settings.miniMode) {
    return {
      ...stateCache.windowBounds,
      x: bounds.x,
      y: bounds.y
    };
  }

  return bounds;
}

function saveWindowBounds() {
  saveState({
    ...stateCache,
    windowBounds: getWindowBoundsForSave()
  });
}

function scheduleWindowBoundsSave() {
  if (boundsSaveTimer) {
    clearTimeout(boundsSaveTimer);
  }

  boundsSaveTimer = setTimeout(saveWindowBounds, 250);
}

function flushWindowBoundsSave() {
  if (boundsSaveTimer) {
    clearTimeout(boundsSaveTimer);
    boundsSaveTimer = null;
  }

  saveWindowBounds();
}

function createWindow() {
  const state = loadState();
  const savedBounds = state.settings.restoreLastPosition ? state.windowBounds : defaultState.windowBounds;
  const width = state.settings.miniMode ? 220 : savedBounds.width || 280;
  const height = state.settings.miniMode ? 84 : savedBounds.height || 360;
  let rendererReloaded = false;

  mainWindow = new BrowserWindow({
    width,
    height,
    x: savedBounds.x,
    y: savedBounds.y,
    minWidth: 220,
    minHeight: 84,
    frame: false,
    resizable: true,
    show: false,
    alwaysOnTop: state.settings.alwaysOnTop,
    backgroundColor: "#f8f8f8",
    title: "PomoTodo",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  if (!app.isPackaged) {
    void mainWindow.loadURL("http://127.0.0.1:5173");
  } else {
    void mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }

  mainWindow.on("move", scheduleWindowBoundsSave);
  mainWindow.on("resize", scheduleWindowBoundsSave);
  mainWindow.on("close", flushWindowBoundsSave);

  mainWindow.webContents.on("did-finish-load", () => {
    setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        return;
      }

      mainWindow.webContents
        .executeJavaScript("Boolean(document.getElementById('root')?.childElementCount)", true)
        .then((hasRendered) => {
          if (!mainWindow || mainWindow.isDestroyed()) {
            return;
          }

          if (!hasRendered && !rendererReloaded) {
            rendererReloaded = true;
            setTimeout(() => {
              if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.reloadIgnoringCache();
              }
            }, 2500);
            return;
          }

          if (!mainWindow.isVisible()) {
            mainWindow.show();
          }
        })
        .catch(() => {
          if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
            mainWindow.show();
          }
        });
    }, 600);
  });
}

app.whenReady().then(() => {
  app.setAppUserModelId("com.pomotodo.app");
  createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

ipcMain.handle("state:load", () => loadState());

ipcMain.handle("state:save", (_event, nextState: PersistedState) => {
  saveState({
    ...nextState,
    windowBounds: getWindowBoundsForSave(nextState.settings)
  });
  return stateCache;
});

ipcMain.handle("window:setAlwaysOnTop", (_event, value: boolean) => {
  mainWindow?.setAlwaysOnTop(value);
  saveState({
    ...stateCache,
    settings: {
      ...stateCache.settings,
      alwaysOnTop: value
    }
  });
  return value;
});

ipcMain.handle("window:setMiniMode", (_event, value: boolean) => {
  const normalBounds = mainWindow?.getBounds() ?? stateCache.windowBounds;

  if (mainWindow) {
    if (value) {
      mainWindow.setSize(220, 84);
    } else {
      mainWindow.setSize(Math.max(stateCache.windowBounds.width, 280), Math.max(stateCache.windowBounds.height, 360));
    }
  }

  saveState({
    ...stateCache,
    settings: {
      ...stateCache.settings,
      miniMode: value
    },
    windowBounds: value ? normalBounds : getWindowBoundsForSave({ ...stateCache.settings, miniMode: false })
  });

  return value;
});

ipcMain.handle("window:minimize", () => mainWindow?.minimize());
ipcMain.handle("window:close", () => mainWindow?.close());

ipcMain.handle("notify", (_event, title: string, body: string) => {
  if (Notification.isSupported()) {
    new Notification({ title, body }).show();
  }
});
