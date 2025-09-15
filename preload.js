const { contextBridge, ipcRenderer } = require('electron');

// This script securely exposes specific functions from the main process (main.js)
// to the renderer process (your HTML file), without exposing the entire Node.js environment.
contextBridge.exposeInMainWorld('electronAPI', {
  runCommand: (data) => ipcRenderer.send('run-command', data),
  openFileLocation: (path) => ipcRenderer.send('open-file-location', path),
  onDownloadFeedback: (callback) => ipcRenderer.on('download-feedback', (_event, value) => callback(value)),
  onDownloadProgress: (callback) => ipcRenderer.on('download-progress', (_event, value) => callback(value)),
  onDownloadLog: (callback) => ipcRenderer.on('download-log', (_event, value) => callback(value)),
  
  // History functions
  getHistory: () => ipcRenderer.invoke('get-history'),
  addHistoryItem: (item) => ipcRenderer.send('add-history-item', item),

  // Metadata function
  fetchMetadata: (url) => ipcRenderer.invoke('fetch-metadata', url)
});

