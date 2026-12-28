// Aplikace pro Mac: spustí herní server a otevře okno s hrou.
import { app, BrowserWindow, Menu, shell, powerSaveBlocker, dialog } from 'electron';
import path from 'node:path'; import { startServer } from '../server/server.js';
if (!app.requestSingleInstanceLock()) app.quit();
let win; app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.whenReady().then(async () => {
  let s; for (let p = 7777; p < 7788 && !s; p++) try { s = await startServer({ port: p, dir: path.join(__dirname, 'client') }); } catch (e) { if (e.code !== 'EADDRINUSE') { dialog.showErrorBox('Hru se nepodařilo spustit', String(e.message)); return app.quit(); } }
  if (!s) { dialog.showErrorBox('Hru se nepodařilo spustit', 'Porty 7777 až 7787 používá jiný program. Zavři ho a spusť hru znovu.'); return app.quit(); }
  powerSaveBlocker.start('prevent-app-suspension');
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: 'Živly', submenu: [{ role: 'hide', label: 'Skrýt Živly' }, { type: 'separator' }, { role: 'quit', label: 'Ukončit Živly' }] }, { label: 'Úpravy', submenu: [{ role: 'cut', label: 'Vyjmout' }, { role: 'copy', label: 'Kopírovat' }, { role: 'paste', label: 'Vložit' }, { role: 'selectAll', label: 'Vybrat vše' }] }, { label: 'Okno', submenu: [{ role: 'togglefullscreen', label: 'Celá obrazovka' }, { role: 'minimize', label: 'Minimalizovat' }] }]));
  win = new BrowserWindow({ width: 1440, height: 900, minWidth: 1000, minHeight: 640, backgroundColor: '#10211d', title: 'Živly', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
  win.maximize(); const url = `http://127.0.0.1:${s.port}/?app=1`; win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; }); win.webContents.on('will-navigate', (e, u) => { if (!u.startsWith(`http://127.0.0.1:${s.port}/`)) e.preventDefault(); }); win.loadURL(url);
});
app.on('window-all-closed', () => app.quit());
