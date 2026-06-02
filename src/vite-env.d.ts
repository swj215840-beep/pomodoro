/// <reference types="vite/client" />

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
  windowBounds: {
    x?: number;
    y?: number;
    width: number;
    height: number;
  };
};

interface Window {
  pomo: {
    loadState: () => Promise<PersistedState>;
    saveState: (state: PersistedState) => Promise<PersistedState>;
    setAlwaysOnTop: (value: boolean) => Promise<boolean>;
    setMiniMode: (value: boolean) => Promise<boolean>;
    minimize: () => Promise<void>;
    close: () => Promise<void>;
    notify: (title: string, body: string) => Promise<void>;
  };
}
