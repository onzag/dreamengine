import { app, BrowserWindow, ipcMain, session } from 'electron';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { execFile, spawn } from 'child_process';
import { buildDreamEngineHomeSync } from './util/build-dreamengine-home.js';
import buildTypes from './util/build-types.js';
import { watchScripts } from './util/watch-scripts.js';
import { sourceFiles, SYSTEM_FOLDER } from './source-files.js';
import {
    newDatabase, closeDatabase, runQuery, getEmbeddingCacheDatabaseId,
    saveAsSaveFile, saveAsMemoryBlock, loadDatabase, loadMemoryBlock, importMemoryBlock,
    listSaveFiles, listMemoryBlocks, getSaveInfo, getMemoryBlockInfo, deleteDatabase,
} from './db.js';

// @ts-ignore
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DREAMENGINE_HOME = buildDreamEngineHomeSync();
(async () => {
    try {
        await buildTypes({
            doNotBuildLocals: true,
            doNotWriteHomeScript: false,
        });
    } catch (err) {
        console.error('Failed to build types:', err);
    }
})();

// @ts-ignore
const config = JSON.parse(fs.readFileSync(path.join(DREAMENGINE_HOME, 'config.json')));

async function saveConfig() {
    console.log("Saving config at", path.join(DREAMENGINE_HOME, 'config.json'));
    await fs.promises.writeFile(path.join(DREAMENGINE_HOME, 'config.json'), JSON.stringify(config));
}

const createWindow = () => {
    // Allow self-signed certificates for wss:// connections (including from Workers)
    const win = new BrowserWindow({
        width: 1200,
        height: 800,
        fullscreenable: true,
        fullscreen: config.fullscreen || false,
        icon: path.join(__dirname, 'app', 'images', process.platform === 'win32' ? 'icon-512x512.ico' : 'icon-512x512.png'),
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            additionalArguments: app.isPackaged ? [] : ['--dreamengine-development'],
            contextIsolation: true,
            sandbox: true,
            webSecurity: true,
        },
    })

    // Also handle at session level for WebSocket connections from Workers
    win.webContents.session.setCertificateVerifyProc((request, callback) => {
        if (config.allowSelfSigned) {
            const hosts = [...(config.host || '').split(','), config.embeddingHost, config.nliClassifierHost].filter(Boolean);
            for (const host of hosts) {
                if (!host) continue;
                try {
                    if (request.hostname === new URL(host.trim()).hostname) {
                        callback(0);
                        return;
                    }
                } catch {
                    // Check the remaining configured hosts.
                }
            }
        }
        if (config.allowDiffusionSelfSigned) {
            const diffusionHost = config.diffusionHost || '';
            try {
                const hostUrl = new URL(diffusionHost);
                if (request.hostname === hostUrl.hostname) {
                    callback(0); // trust self-signed cert for diffusion server
                    return;
                }
            } catch {
                // invalid or empty host config, fall through to default
            }
        }
        if (config.allowVoiceSelfSigned) {
            const voiceHost = config.voiceHost || '';
            try {
                const hostUrl = new URL(voiceHost);
                if (request.hostname === hostUrl.hostname) {
                    callback(0); // trust self-signed cert for voice server
                    return;
                }
            } catch {
                // invalid or empty host config, fall through to default
            }
        }
        callback(-3); // -3 = use default Chromium verification
    });

    win.setMenuBarVisibility(false)
    win.loadFile('./js/app/index.html')

    // Open dev tools with Ctrl+Shift+I (or Cmd+Option+I on macOS)
    // win.webContents.openDevTools();
}

const ALLOWED_LIBRARY_PATHS = [
    "de-aria",
];

const ALLOWED_BASE_PATHS = [
    "file://" + DREAMENGINE_HOME.replace(/\\/g, "/"),
    "file://" + __dirname.replace(/\\/g, "/"),
    "file:///" + DREAMENGINE_HOME.replace(/\\/g, "/"),
    "file:///" + __dirname.replace(/\\/g, "/"),
    "http://",
    "https://",
    "data:",
    "websocket://",
    "ws://",
    "wss://",
    "devtools://",
];

for (const library of ALLOWED_LIBRARY_PATHS) {
    ALLOWED_BASE_PATHS.push("file://" + __dirname.replace(/\\/g, "/").replace("/js", "/node_modules") + "/" + library.replace(/\\/g, "/"));
    ALLOWED_BASE_PATHS.push("file:///" + __dirname.replace(/\\/g, "/").replace("/js", "/node_modules") + "/" + library.replace(/\\/g, "/"));
}

/**
 * Simple JS syntax highlighter that returns HTML with span classes.
 * @param {string} code
 * @returns {string}
 */
function highlightJS(code) {
    const esc = (/** @type {string} */ s) => s
        .replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const tokens = [];
    const re = /(\/\/.*$|\/\*[\s\S]*?\*\/)|(`(?:[^`\\]|\\[\s\S])*`)|('(?:[^'\\]|\\[\s\S])*'|"(?:[^"\\]|\\[\s\S])*")|(\/(?![*\/])(?:[^\[\/\\]|\\.|\[(?:[^\]\\]|\\.)*\])+\/[gimsuy]*)|(\b(?:async|await|break|case|catch|class|const|continue|debugger|default|delete|do|else|export|extends|finally|for|from|function|if|import|in|instanceof|let|new|of|return|static|super|switch|this|throw|try|typeof|var|void|while|with|yield)\b)|(\b(?:true|false|null|undefined|NaN|Infinity)\b)|(\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|(\b[a-zA-Z_$][\w$]*(?=\s*\())|([\n])/gm;

    let lastIndex = 0;
    let match;
    while ((match = re.exec(code)) !== null) {
        if (match.index > lastIndex) {
            tokens.push(esc(code.slice(lastIndex, match.index)));
        }
        const [full, comment, template, str, regex, kw, cnst, num, fn, nl] = match;
        if (nl) {
            tokens.push(nl);
        } else if (comment) {
            tokens.push(`<span class="cmt">${esc(comment)}</span>`);
        } else if (template) {
            tokens.push(`<span class="tpl">${esc(template)}</span>`);
        } else if (str) {
            tokens.push(`<span class="str">${esc(str)}</span>`);
        } else if (regex) {
            tokens.push(`<span class="reg">${esc(regex)}</span>`);
        } else if (kw) {
            tokens.push(`<span class="kw">${esc(kw)}</span>`);
        } else if (cnst) {
            tokens.push(`<span class="cnst">${esc(cnst)}</span>`);
        } else if (num) {
            tokens.push(`<span class="num">${esc(num)}</span>`);
        } else if (fn) {
            tokens.push(`<span class="fn">${esc(fn)}</span>`);
        }
        lastIndex = re.lastIndex;
    }
    if (lastIndex < code.length) {
        tokens.push(esc(code.slice(lastIndex)));
    }

    // Add line numbers
    const highlighted = tokens.join('');
    const lines = highlighted.split('\n');
    return lines.map((line, i) => `<span class="ln">${i + 1}</span>${line}`).join('\n');
}

app.whenReady().then(() => {
    createWindow()

    session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
        const url = details.url;
        const isAllowed = ALLOWED_BASE_PATHS.some(basePath => url.startsWith(basePath));
        if (!isAllowed) {
            console.warn("Blocked URL:", url, "not in allowed paths.", ALLOWED_BASE_PATHS);
            return callback({ cancel: true });
        }
        return callback({});
    })

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
})

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
})

// Very buggy fullscreen toggle workaround due to electron issues
// Handle IPC messages from the renderer process
ipcMain.handle('toggleFullScreen', () => {
    const win = BrowserWindow.getFocusedWindow();
    if (win) {
        const target = !win.isFullScreen();
        if (win && target) {
            win.setFullScreen(target);
            config.fullscreen = true;
            saveConfig();
        } else if (win) {
            win.setFullScreen(target);
            config.fullscreen = false;
            saveConfig();
        }
    }
});

ipcMain.on('openDevTools', () => {
    const win = BrowserWindow.getFocusedWindow();
    if (win) {
        win.webContents.openDevTools();
    }
});

ipcMain.handle('viewSource', async (event, fileUrl) => {
    console.log("Request to view source of:", fileUrl);

    if (typeof fileUrl !== 'string' || !fileUrl.startsWith('file:///')) {
        throw new Error('Invalid URL');
    }
    const isAllowed = ALLOWED_BASE_PATHS.some(base => fileUrl.startsWith(base));
    if (!isAllowed) {
        throw new Error('URL not allowed');
    }

    // Convert file:// URL back to OS path
    const { fileURLToPath: toPath } = await import('url');
    const filePath = toPath(fileUrl);
    if (filePath.includes('..')) {
        throw new Error('Invalid path');
    }
    const source = await fs.promises.readFile(filePath, 'utf-8');
    const fileName = path.basename(filePath);

    const esc = (/** @type {string} */ s) => s
        .replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(fileName)}</title>
<style>
body { margin:0; background:#1e1e1e; color:#d4d4d4; font-family:Consolas,'Courier New',monospace; font-size:14px; }
pre { margin:0; padding:16px; line-height:1.5; white-space:pre-wrap; word-wrap:break-word; tab-size:4; }
.ln { color:#858585; user-select:none; display:inline-block; min-width:3em; text-align:right; padding-right:1.5em; }
.kw { color:#569cd6; } .str { color:#ce9178; } .num { color:#b5cea8; }
.cmt { color:#6a9955; } .fn { color:#dcdcaa; } .reg { color:#d16969; }
.cnst { color:#4fc1ff; } .op { color:#d4d4d4; } .tpl { color:#ce9178; }
</style></head><body><pre>${highlightJS(source)}</pre></body></html>`;

    const sourceWin = new BrowserWindow({
        width: 900,
        height: 700,
        title: fileName + ' — View Source',
        autoHideMenuBar: true,
        webPreferences: {
            contextIsolation: true,
            sandbox: true,
            webSecurity: true,
            javascript: false,
        },
    });

    // data: URLs have a hard size limit (~2MB on Chromium) and encodeURIComponent
    // explodes the byte count for non-ASCII source, so large files fail to load.
    // Write the rendered HTML to a temp file inside DREAMENGINE_HOME (which is
    // already in ALLOWED_BASE_PATHS) and load it from disk instead.
    const tmpDir = path.join(DREAMENGINE_HOME, '.viewsource-tmp');
    await fs.promises.mkdir(tmpDir, { recursive: true });
    const tmpFile = path.join(
        tmpDir,
        `${Date.now()}-${Math.random().toString(36).slice(2)}-${fileName}.html`
    );
    await fs.promises.writeFile(tmpFile, html, 'utf-8');

    const cleanup = () => {
        fs.promises.unlink(tmpFile).catch(() => { /* best effort */ });
    };
    sourceWin.once('closed', cleanup);

    try {
        await sourceWin.loadFile(tmpFile);
    } catch (err) {
        cleanup();
        throw err;
    }
});

ipcMain.on('closeApp', () => {
    app.quit();
});

const SOURCES_FOLDER = path.join(DREAMENGINE_HOME, 'sources');
const SAVES_FOLDER = path.join(DREAMENGINE_HOME, 'saves');
const sources = sourceFiles(SOURCES_FOLDER);
fs.mkdirSync(SAVES_FOLDER, { recursive: true });

/** @param {import('./util/watch-scripts.js').ScriptChange} change */
function notifyScriptChange({ path, options }) {
    for (const win of BrowserWindow.getAllWindows()) {
        win.webContents.send('scripts-changed', path, options);
    }
}
watchScripts(SOURCES_FOLDER, notifyScriptChange);
if (!app.isPackaged) watchScripts(SYSTEM_FOLDER, notifyScriptChange, { system: true });

ipcMain.handle('listScriptFiles', () => sources.listScriptFiles());
ipcMain.handle('newScriptFile', (_, path, header) => sources.newScriptFile(path, header));
ipcMain.handle('moveScriptFile', (_, oldPath, newPath) => sources.moveScriptFile(oldPath, newPath));
ipcMain.handle('deleteScriptFile', (_, path) => sources.deleteScriptFile(path));
ipcMain.handle('updateScriptFile', (_, path, content) => sources.updateScriptFile(path, content));

ipcMain.handle('getConfigValue', async (event, key) => {
    const keys = key.split('.');
    let current = config;
    for (const k of keys) {
        if (current == null || typeof current !== 'object') return null;
        current = current[k];
    }
    return current ?? null;
});

ipcMain.handle('setConfigValue', async (event, key, value) => {
    const keys = key.split('.');
    let current = config;
    for (let i = 0; i < keys.length - 1; i++) {
        if (current[keys[i]] == null || typeof current[keys[i]] !== 'object') {
            current[keys[i]] = {};
        }
        current = current[keys[i]];
    }
    current[keys[keys.length - 1]] = value;
});

ipcMain.handle('saveConfig', async () => {
    await saveConfig();
});

ipcMain.handle('getDreamEnginePaths', () => {
    return [
        DREAMENGINE_HOME,
        SYSTEM_FOLDER,
    ];
});

ipcMain.handle('uploadFileToDEPath', async (_, dePath, file) =>
    sources.uploadBytesToDEPath(dePath, await file.arrayBuffer()));
ipcMain.handle('uploadBytesToDEPath', (_, dePath, bytes) => sources.uploadBytesToDEPath(dePath, bytes));
ipcMain.handle('deleteFileFromDEPath', (_, dePath) => sources.deleteFileFromDEPath(dePath));

ipcMain.handle('detectEditors', async () => {
    const { shell } = await import('electron');
    const isWin = process.platform === 'win32';
    const isMac = process.platform === 'darwin';

    const editors = [
        { id: 'code', name: 'Visual Studio Code', cmd: 'code' },
        { id: 'codium', name: 'VSCodium', cmd: 'codium' },
        { id: 'cursor', name: 'Cursor', cmd: 'cursor' },
        { id: 'subl', name: 'Sublime Text', cmd: 'subl' },
        { id: 'atom', name: 'Atom', cmd: 'atom' },
        { id: 'notepad++', name: 'Notepad++', cmd: isWin ? 'notepad++' : null },
        { id: 'nano', name: 'Nano', cmd: !isWin ? 'nano' : null },
        { id: 'vim', name: 'Vim', cmd: !isWin ? 'vim' : null },
    ];

    const available = [];
    for (const editor of editors) {
        if (!editor.cmd) continue;
        try {
            const which = isWin ? 'where' : 'which';
            await new Promise((resolve, reject) => {
                // @ts-ignore
                execFile(which, [editor.cmd], (err) => err ? reject(err) : resolve(true));
            });
            available.push({ id: editor.id, name: editor.name, cmd: editor.cmd });
        } catch {
            // not found
        }
    }

    // Always add system default as last option
    available.push({ id: 'system', name: 'System Default', cmd: '__system__' });

    return available;
});

ipcMain.handle('openInEditor', async (event, filePath, editorCmd) => {
    if (typeof filePath !== 'string' || filePath.includes('..')) {
        throw new Error('Invalid file path');
    }
    if (!fs.existsSync(filePath)) {
        throw new Error('File does not exist');
    }

    // Validate the file is within allowed directories
    const normalizedPath = path.resolve(filePath);
    const inSources = normalizedPath.startsWith(path.resolve(SOURCES_FOLDER) + path.sep);
    const inSystemFolder = normalizedPath.startsWith(SYSTEM_FOLDER + path.sep);
    if (!inSources && !inSystemFolder) {
        throw new Error('File is outside allowed directories');
    }

    if (!editorCmd || editorCmd === '__system__') {
        const { shell } = await import('electron');
        await shell.openPath(normalizedPath);
    } else {
        execFile(editorCmd, [normalizedPath], (err) => {
            if (err) console.error('Failed to open editor:', err);
        });
    }
});

ipcMain.handle('listNarrators', (_, language) => sources.listNarrators(language));

/**
 * Convert any Uint8Array / typed-array elements in a params list to Buffer so
 * better-sqlite3 stores them as BLOBs, and leaves all other values untouched.
 * @param {any[]} params
 * @returns {any[]}
 */
function prepareParams(params) {
    return params.map(p => {
        if (p instanceof Uint8Array) return Buffer.from(p.buffer, p.byteOffset, p.byteLength);
        return p;
    });
}

/**
 * Convert Buffer values in a result row to plain Uint8Array so they survive
 * the structured-clone crossing back to the renderer.
 * @param {Record<string, any>} row
 * @returns {Record<string, any>}
 */
function normaliseRow(row) {
    if (!row || typeof row !== 'object') return row;
    const out = /** @type {Record<string, any>} */ ({});
    for (const [k, v] of Object.entries(row)) {
        out[k] = Buffer.isBuffer(v) ? new Uint8Array(v) : v;
    }
    return out;
}

ipcMain.handle('db:new', () => {
    const { id } = newDatabase();
    return id;
});

ipcMain.handle('db:close', (_event, id) => {
    if (typeof id !== 'string' || id.length === 0) {
        throw new Error('Invalid connection id');
    }
    closeDatabase(id);
});

ipcMain.handle('db:query', (_event, id, sql, params) => {
    if (typeof id !== 'string' || id.length === 0) {
        throw new Error('Invalid connection id');
    }
    if (typeof sql !== 'string' || sql.length === 0) {
        throw new Error('Invalid SQL');
    }
    const safeParams = Array.isArray(params) ? prepareParams(params) : [];
    return runQuery(id, sql, safeParams).map(normaliseRow);
});

ipcMain.handle('db:saveAsSaveFile', (_, id, scriptPath, saveName, metadata) =>
    saveAsSaveFile(SAVES_FOLDER, id, scriptPath, saveName, metadata));
ipcMain.handle('db:saveAsMemoryBlock', (_, id, blockPath, blockName, metadata, createOnly) =>
    saveAsMemoryBlock(SOURCES_FOLDER, id, blockPath, blockName, metadata, createOnly, !app.isPackaged));

ipcMain.handle('db:loadSaveFile', async (_, savePath) => (await loadDatabase(SAVES_FOLDER, savePath)).id);
ipcMain.handle('db:loadMemoryBlock', async (_, blockPath) => (await loadMemoryBlock(SOURCES_FOLDER, blockPath)).id);
ipcMain.handle('db:importMemoryBlock', (_, id, blockPath) => importMemoryBlock(id, SOURCES_FOLDER, blockPath));

ipcMain.handle('db:listSaveFiles', (_, scriptPath) => listSaveFiles(SAVES_FOLDER, scriptPath));
ipcMain.handle('db:listMemoryBlocks', () => listMemoryBlocks(SOURCES_FOLDER));
ipcMain.handle('db:getSaveInfo', (_, savePath) => getSaveInfo(SAVES_FOLDER, savePath));
ipcMain.handle('db:getMemoryBlockInfo', (_, blockPath) => getMemoryBlockInfo(SOURCES_FOLDER, blockPath));
ipcMain.handle('db:deleteSaveFile', (_, savePath) => deleteDatabase(SAVES_FOLDER, savePath, 'save'));
ipcMain.handle('db:deleteMemoryBlock', (_, blockPath) => deleteDatabase(SOURCES_FOLDER, blockPath, 'memoryblock'));

ipcMain.handle('db:getEmbeddingCacheDatabaseId', async () => {
    const id = await getEmbeddingCacheDatabaseId(DREAMENGINE_HOME);
    return id;
});
