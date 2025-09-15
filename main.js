const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');

let mainWindow;
const historyPath = path.join(app.getPath('userData'), 'history.json');

function readHistory() {
  try {
    if (fs.existsSync(historyPath)) {
      const data = fs.readFileSync(historyPath, 'utf-8');
      if (data.trim() === '') return [];
      return JSON.parse(data);
    }
  } catch (error) {
    console.error('Failed to read or parse history:', error);
    return [];
  }
  return [];
}

function writeHistory(history) {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(historyPath, JSON.stringify(history, null, 2));
  } catch (error) {
    console.error('Failed to write history:', error);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 950,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mainWindow.loadFile('hls-clip-downloader.html');
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('get-history', () => {
  return readHistory();
});

ipcMain.on('add-history-item', (event, item) => {
    if (!item || !item.originalUrl) return;
    const history = readHistory();
    const existingIndex = history.findIndex(h => h.originalUrl === item.originalUrl);
    if (existingIndex > -1) {
        history.splice(existingIndex, 1);
    }
    history.unshift(item);
    writeHistory(history.slice(0, 50));
});

ipcMain.handle('fetch-metadata', (event, url) => {
    return new Promise((resolve, reject) => {
        const command = `yt-dlp --dump-json --extractor-args "generic:impersonate" "${url}"`;
        const child = spawn(command, { shell: true });
        let jsonData = '';
        let errorData = '';

        child.stdout.on('data', (data) => { jsonData += data.toString(); });
        child.stderr.on('data', (data) => { errorData += data.toString(); });

        child.on('close', (code) => {
            if (code === 0 && jsonData) {
                try {
                    const parsedData = JSON.parse(jsonData);
                    resolve({
                        title: parsedData.title || 'Unknown Title',
                        duration: parsedData.duration || 0,
                        streamUrl: parsedData.url || url,
                    });
                } catch (e) {
                    reject({ message: 'Failed to parse video metadata.' });
                }
            } else {
                if (errorData.includes('403')) reject({ message: 'Access denied (403). The video may be private or protected.' });
                else if (errorData.includes('Unsupported URL')) reject({ message: 'Unsupported URL. Could not find a video on this page.' });
                else reject({ message: `Could not fetch metadata. Error: ${errorData || 'Unknown error'}` });
            }
        });
        child.on('error', (err) => reject({ message: 'Failed to start yt-dlp process.' }));
    });
});

ipcMain.on('run-command', async (event, { command, duration }) => {
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Save Video Clip',
    defaultPath: `my_clip.mp4`,
    filters: [{ name: 'Movies', extensions: ['mp4'] }],
  });

  if (canceled || !filePath) {
    mainWindow.webContents.send('download-feedback', { status: 'cancelled' });
    return;
  }
  
  const finalCommand = command.replace("final_clip.mp4", `"${filePath}"`);
  const child = spawn(finalCommand, { shell: true });

  child.stderr.on('data', (data) => {
    const text = data.toString();
    mainWindow.webContents.send('download-log', { log: text });
    
    const ytdlpMatch = text.match(/\[download\]\s+([\d\.]+)%/);
    if (ytdlpMatch?.[1]) {
      mainWindow.webContents.send('download-progress', { progress: parseFloat(ytdlpMatch[1]) });
      return; 
    }

    const ffmpegMatch = text.match(/time=(\d{2}):(\d{2}):(\d{2})\.(\d{2})/);
    if (ffmpegMatch && duration > 0) {
      const currentTime = parseInt(ffmpegMatch[1]) * 3600 + parseInt(ffmpegMatch[2]) * 60 + parseInt(ffmpegMatch[3]);
      const progress = Math.min(100, (currentTime / duration) * 100);
      mainWindow.webContents.send('download-progress', { progress });
    }
  });

  child.on('close', (code) => {
    mainWindow.webContents.send('download-feedback', { status: code === 0 ? 'success' : 'error', path: filePath, message: `Download failed. Process exited with code ${code}` });
  });
  child.on('error', () => mainWindow.webContents.send('download-feedback', { status: 'error', message: 'Failed to start the download process.' }));
});

ipcMain.on('open-file-location', (event, filePath) => {
    shell.showItemInFolder(filePath);
});

