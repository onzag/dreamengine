const { contextBridge, ipcRenderer } = require('electron');

// create methods to communicate with the renderer process
// using ipcMain and ipcRenderer if needed
/** @satisfies {Window['API']} */
const api = {
    mode: 'electron',
    isDevelopment: process.argv.includes('--dreamengine-development'),
    toggleFullScreen: () => {
        console.log("Toggling full screen");
        ipcRenderer.invoke('toggleFullScreen');
    },
    openDevTools: () => {
        ipcRenderer.send('openDevTools');
    },
    /**
     * @param {string} fileUrl - A file:// URL to view source of
     * @returns {Promise<void>}
     */
    viewSource: (fileUrl) => {
        return ipcRenderer.invoke('viewSource', fileUrl);
    },
    /**
     * Detect available code editors on the system.
     * @returns {Promise<Array<{id: string, name: string, cmd: string}>>}
     */
    detectEditors: () => {
        return ipcRenderer.invoke('detectEditors');
    },
    /**
     * Open a file in an external editor.
     * @param {string} filePath - Absolute OS path to the file
     * @param {string} [editorCmd] - Editor command to use, or '__system__' for OS default
     * @returns {Promise<void>}
     */
    openInEditor: (filePath, editorCmd) => {
        return ipcRenderer.invoke('openInEditor', filePath, editorCmd);
    },
    closeApp: () => {
        ipcRenderer.send('closeApp');
    },
    /**
     * @returns {Promise<string[]>}
     */
    listScriptFiles: async () => {
        const result = await ipcRenderer.invoke('listScriptFiles');
        return result;
    },
    /** @param {string} path @param {string} [header] */
    newScriptFile: (path, header) => ipcRenderer.invoke('newScriptFile', path, header),
    /** @param {string} oldPath @param {string} newPath */
    moveScriptFile: (oldPath, newPath) => ipcRenderer.invoke('moveScriptFile', oldPath, newPath),
    /** @param {string} path */
    deleteScriptFile: (path) => ipcRenderer.invoke('deleteScriptFile', path),
    /**
     * 
     * @param {string} key 
     * @returns {Promise<any>}
     */
    getConfigValue: (key) => {
        return ipcRenderer.invoke('getConfigValue', key);
    },
    /**
     * 
     * @param {string} key 
     * @param {any} value 
     * @returns {Promise<void>}
     */
    setConfigValue: (key, value) => {
        return ipcRenderer.invoke('setConfigValue', key, value);
    },
    getDreamEnginePaths: () => {
        return ipcRenderer.invoke('getDreamEnginePaths');
    },
    saveConfig: () => {
        return ipcRenderer.invoke('saveConfig');
    },
    /**
     * 
     * @param {string} dePath 
     * @param {File | Blob} file
     * @returns 
     */
    uploadFileToDEPath: async (dePath, file) => {
        const arrayBuffer = await file.arrayBuffer();
        const uint8Array = new Uint8Array(arrayBuffer);
        return ipcRenderer.invoke('uploadBytesToDEPath', dePath, uint8Array);
    },

    /**
     * @param {string} dePath 
     * @returns 
     */
    deleteFileFromDEPath: (dePath) => {
        return ipcRenderer.invoke('deleteFileFromDEPath', dePath);
    },
    /**
     * Register a callback for when script files change on disk.
     * @param {(path: string, options?: { deleted?: boolean, moved?: { newPath: string } }) => void} callback
     */
    onScriptsChanged: (callback) => {
        ipcRenderer.on('scripts-changed', (_event, path, options) => callback(path, options));
    },

    /** @param {string} path @param {string} content */
    updateScriptFile: (path, content) => ipcRenderer.invoke('updateScriptFile', path, content),

    /**
     * @param {string} language
     */
    listNarrators: (language) => {
        return ipcRenderer.invoke('listNarrators', language);
    },

    /**
     * Create a brand new, empty SQLite database (with sqlite-vec) in the OS
     * temporary directory. Read/write it via runQuery, then persist it with
     * saveDatabaseAsSaveFile.
     * @returns {Promise<string>} UUID that identifies this connection.
     */
    newDatabase: () => {
        return ipcRenderer.invoke('db:new');
    },

    /**
     * Close the database connection identified by the given UUID and delete its
     * temporary backing file.
     * @param {string} id - UUID returned by newDatabase/loadSaveFile.
     * @returns {Promise<void>}
     */
    closeDatabase: (id) => {
        return ipcRenderer.invoke('db:close', id);
    },

    /**
     * Run a SQL statement on the database identified by the given UUID.
     *
     * Binary values (e.g. vector embeddings) should be passed as Uint8Array or
     * Float32Array — they are preserved as BLOBs. BLOB columns in returned rows
     * are delivered as Uint8Array.
     *
     * @param {string} id - UUID returned by newDatabase/loadSaveFile.
     * @param {string} sql - SQL statement to execute.
     * @param {Array<string | number | bigint | Uint8Array | null>} [params] - Bound parameters.
     * @returns {Promise<any[]>}
     */
    runQuery: (id, sql, params) => {
        return ipcRenderer.invoke('db:query', id, sql, params ?? []);
    },

    saveDatabaseAsSaveFile: (id, scriptPath, saveName, metadata) =>
        ipcRenderer.invoke('db:saveAsSaveFile', id, scriptPath, saveName, metadata),
    saveDatabaseAsMemoryBlock: (id, blockPath, blockName, metadata, createOnly) =>
        ipcRenderer.invoke('db:saveAsMemoryBlock', id, blockPath, blockName, metadata, createOnly),
    loadSaveFile: (savePath) =>
        ipcRenderer.invoke('db:loadSaveFile', savePath),
    loadMemoryBlock: (blockPath) =>
        ipcRenderer.invoke('db:loadMemoryBlock', blockPath),
    importMemoryBlock: (id, blockPath) =>
        ipcRenderer.invoke('db:importMemoryBlock', id, blockPath),
    listSaveFiles: (scriptPath) =>
        ipcRenderer.invoke('db:listSaveFiles', scriptPath),
    listMemoryBlocks: () =>
        ipcRenderer.invoke('db:listMemoryBlocks'),
    getSaveInfo: (savePath) =>
        ipcRenderer.invoke('db:getSaveInfo', savePath),
    getMemoryBlockInfo: (blockPath) =>
        ipcRenderer.invoke('db:getMemoryBlockInfo', blockPath),
    deleteSaveFile: (savePath) =>
        ipcRenderer.invoke('db:deleteSaveFile', savePath),
    deleteMemoryBlock: (blockPath) =>
        ipcRenderer.invoke('db:deleteMemoryBlock', blockPath),

    getEmbeddingCacheDatabaseId: () => {
        return ipcRenderer.invoke('db:getEmbeddingCacheDatabaseId');
    }
};

contextBridge.exposeInMainWorld('eAPI', api);
