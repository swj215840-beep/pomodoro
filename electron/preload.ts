import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("pomo", {
  loadState: () => ipcRenderer.invoke("state:load"),
  saveState: (state: unknown) => ipcRenderer.invoke("state:save", state),
  setAlwaysOnTop: (value: boolean) => ipcRenderer.invoke("window:setAlwaysOnTop", value),
  setMiniMode: (value: boolean) => ipcRenderer.invoke("window:setMiniMode", value),
  minimize: () => ipcRenderer.invoke("window:minimize"),
  close: () => ipcRenderer.invoke("window:close"),
  notify: (title: string, body: string) => ipcRenderer.invoke("notify", title, body)
});
