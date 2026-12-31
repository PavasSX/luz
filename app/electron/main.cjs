const { app, BrowserWindow, Menu, Tray, dialog, globalShortcut, ipcMain, nativeImage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { isIPv4 } = require('node:net');
const { Lamp } = require('./lamp.cjs');
const { findLamp } = require('./discover.cjs');
const { initial, applyDps, change, brightnessOf } = require('./state.cjs');
const { fromKey } = require('./keys.cjs');

const DEFAULTS = {
  name: 'Quarto',
  ip: '192.168.1.21',
  keyFile: '',
  shortcuts: {
    toggle: { accelerator: 'Control+Alt+L', keys: ['Ctrl', 'Alt', 'L'] },
    brighter: { accelerator: 'Control+Alt+Up', keys: ['Ctrl', 'Alt', '↑'] },
    dimmer: { accelerator: 'Control+Alt+Down', keys: ['Ctrl', 'Alt', '↓'] },
  },
};
const ACTIONS = Object.keys(DEFAULTS.shortcuts);
const IN_USE = 'Essa tecla já está em uso por outro programa.';
const NO_ANSWER = 'Sem resposta. Confira o interruptor da parede.';
const SEARCHING = 'Procurando a lâmpada na rede…';
const NO_KEY = 'Falta a chave da lâmpada. Escolha o devices.json nos Ajustes.';

let win, tray, lamp, config, quitting = false, capturing = false;
let state = initial(), lastCommand = 0, settle, poll, lastToggle = 0;
let searching = null, lastSearch = 0, checking = false;
const errors = {};

// ---------- configuracao ----------
const configFile = () => path.join(app.getPath('userData'), 'config.json');
function loadConfig() {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(configFile(), 'utf8')); } catch { /* primeira vez */ }
  config = { ...DEFAULTS, ...saved, shortcuts: { ...DEFAULTS.shortcuts, ...saved.shortcuts } };
}
function saveConfig() {
  fs.mkdirSync(path.dirname(configFile()), { recursive: true });
  fs.writeFileSync(configFile(), JSON.stringify(config, null, 2));
}
function readDevice(file) {
  try {
    const d = JSON.parse(fs.readFileSync(file, 'utf8')).find((x) => x.id && x.key?.length === 16);
    return d && { id: d.id, key: d.key };
  } catch { return null; }
}
function findDevice() {
  const exe = path.dirname(app.getPath('exe'));
  const places = [config.keyFile, path.join(exe, 'devices.json'), path.join(exe, '..', 'devices.json'),
    path.join(app.getAppPath(), '..', 'devices.json')];
  for (const p of places) { const d = p && readDevice(p); if (d) return d; }
  return null;
}
const settings = () => ({
  name: config.name, ip: config.ip, hasKey: !!lamp, errors: { ...errors },
  shortcuts: Object.fromEntries(ACTIONS.map((a) => [a, config.shortcuts[a]?.keys ?? null])),
  autostart: app.getLoginItemSettings(loginItem()).openAtLogin,
});
const loginItem = () => ({ path: process.execPath, args: ['--escondido'] });
const pushSettings = () => win?.webContents.send('settings', settings());

// ---------- lampada ----------
function setState(next) {
  state = next;
  win?.webContents.send('state', state);
  updateTray();
}
function connectLamp() {
  lamp?.close();
  lamp?.removeAllListeners();
  const device = findDevice();
  lamp = device && new Lamp({ ...device, ip: config.ip });
  if (!lamp) return setState({ ...state, ready: false, message: NO_KEY });
  lamp.on('dps', (dps) => {
    // logo apos um comando a lampada ainda ecoa valores antigos
    if (Date.now() - lastCommand > 600) setState(applyDps(state, dps));
  });
  lamp.on('offline', () => {
    setState({ ...state, ready: false, message: searching ? SEARCHING : NO_ANSWER });
    search();
  });
  lamp.setKeepOpen(!!win?.isVisible());
  refresh();
}
/** A lampada pode ter mudado de IP: procura na rede e guarda o novo. Devolve se achou. */
function search(force = false) {
  if (searching) return searching;
  if (!lamp || (!force && Date.now() - lastSearch < 30000)) return Promise.resolve(false);
  const target = lamp;
  searching = (async () => {
    setState({ ...state, ready: false, message: SEARCHING });
    const ip = await findLamp({ id: target.id, key: target.key.toString('latin1') }).catch(() => null);
    searching = null;
    lastSearch = Date.now();
    if (lamp !== target) return false; // os ajustes mudaram durante a busca
    if (!ip) {
      if (!state.ready) setState({ ...state, message: NO_ANSWER });
      return false;
    }
    if (ip !== config.ip) {
      config.ip = ip;
      saveConfig();
      target.setIp(ip);
      pushSettings();
    }
    return target.query().then(() => true, () => false);
  })();
  return searching;
}
const refresh = () => lamp?.query().catch(() => {});
function command(patch) {
  if (!lamp || !patch || typeof patch !== 'object') return;
  const r = change(state, patch);
  if (!Object.keys(r.dps).length) return;
  lastCommand = Date.now();
  lamp.set(r.dps);
  setState(r.state);
  clearTimeout(settle);
  settle = setTimeout(refresh, 900); // confere o estado real
}
async function runShortcut(action) {
  if (!lamp) return;
  if (action === 'toggle') {
    // segurar a tecla repete o atalho: conta so o primeiro toque
    const now = Date.now(), held = now - lastToggle < 600;
    lastToggle = now;
    if (held) return;
  }
  if (Date.now() - lastCommand > 1500) {
    if (checking) return; // toques repetidos durante a espera nao se acumulam
    checking = true;
    try { await lamp.query(); } catch { if (!(await search(true))) return; } finally { checking = false; }
  }
  if (action === 'toggle') command({ on: !state.on });
  else command({ brightness: brightnessOf(state) + (action === 'brighter' ? 10 : -10) });
}

// ---------- atalhos ----------
function registerShortcuts() {
  globalShortcut.unregisterAll();
  for (const a of ACTIONS) {
    delete errors[a];
    const acc = config.shortcuts[a]?.accelerator;
    if (!acc) continue;
    let ok = false;
    try { ok = globalShortcut.register(acc, () => runShortcut(a)); } catch { /* tecla invalida */ }
    if (!ok) errors[a] = IN_USE;
  }
}
function setShortcut(action, key) {
  if (!ACTIONS.includes(action)) return;
  const old = config.shortcuts[action];
  let error = '';
  if (key === null) config.shortcuts[action] = null;
  else {
    const next = fromKey(key);
    const taken = ACTIONS.some((a) => a !== action && config.shortcuts[a]?.accelerator === next.accelerator);
    error = next.error || (taken ? 'Já é usado em outro atalho do Luz.' : '');
    if (!error) config.shortcuts[action] = next;
  }
  capturing = false;
  registerShortcuts();
  if (!error && errors[action]) {
    error = IN_USE;
    config.shortcuts[action] = old;
    registerShortcuts();
  }
  if (error) errors[action] = error; else saveConfig();
  updateTray();
  pushSettings();
}

// ---------- janela e bandeja ----------
function showWindow() { win.show(); win.focus(); }
function createWindow() {
  win = new BrowserWindow({
    width: 940, height: 640, show: false, frame: false, transparent: true,
    resizable: false, maximizable: false, fullscreenable: false, title: 'Luz',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  win.once('ready-to-show', () => { if (!process.argv.includes('--escondido')) showWindow(); });
  win.on('show', () => {
    lamp?.setKeepOpen(true);
    refresh();
    clearInterval(poll);
    poll = setInterval(refresh, 10000);
  });
  win.on('hide', () => { clearInterval(poll); lamp?.setKeepOpen(false); });
  win.on('blur', () => { if (capturing) { capturing = false; registerShortcuts(); pushSettings(); } });
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); win.hide(); } });
}
let trayKey;
function updateTray() {
  if (!tray) return;
  const lit = state.on && state.ready;
  const keys = config.shortcuts.toggle?.keys.join(' + ');
  if (trayKey === `${lit}|${keys}`) return;
  trayKey = `${lit}|${keys}`;
  tray.setToolTip(lit ? 'Luz acesa' : 'Luz apagada');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir Luz', click: showWindow },
    { label: (lit ? 'Desligar' : 'Ligar') + (keys ? `  (${keys})` : ''), click: () => { lastToggle = 0; runShortcut('toggle'); } },
    { type: 'separator' },
    { label: 'Sair', click: () => { quitting = true; app.quit(); } },
  ]));
}

// ---------- pedidos da tela ----------
ipcMain.handle('get', () => ({ state, settings: settings() }));
ipcMain.on('change', (_e, patch) => command(patch));
ipcMain.on('capture', (_e, on) => {
  capturing = !!on;
  if (capturing) globalShortcut.unregisterAll(); else registerShortcuts();
});
ipcMain.handle('shortcut', (_e, action, key) => setShortcut(action, key));
ipcMain.handle('setting', (_e, name, value) => {
  let ok = true;
  if (name === 'ip') {
    ok = isIPv4(String(value).trim());
    if (ok && config.ip !== value.trim()) { config.ip = value.trim(); saveConfig(); connectLamp(); }
  } else if (name === 'name') {
    config.name = String(value).trim().slice(0, 24) || DEFAULTS.name;
    saveConfig();
  } else if (name === 'autostart') {
    app.setLoginItemSettings({ ...loginItem(), openAtLogin: !!value });
  }
  pushSettings();
  return ok;
});
ipcMain.handle('key-file', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Escolha o devices.json', filters: [{ name: 'devices.json', extensions: ['json'] }] });
  if (r.canceled) return true;
  if (!readDevice(r.filePaths[0])) return false;
  config.keyFile = r.filePaths[0];
  saveConfig();
  connectLamp();
  pushSettings();
  return true;
});
ipcMain.on('window', (_e, a) => {
  if (a === 'minimize') win.minimize();
  if (a === 'close') win.hide();
  if (a === 'quit') { quitting = true; app.quit(); }
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', showWindow);
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); lamp?.close(); });
  app.on('window-all-closed', () => {});
  app.whenReady().then(() => {
    loadConfig();
    createWindow();
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 32, height: 32 }));
    tray.on('click', showWindow);
    registerShortcuts();
    connectLamp();
    updateTray();
  });
}
