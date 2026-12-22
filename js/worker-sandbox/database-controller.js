/** @typedef {import('../engine/data-management/base.js').BaseDatabaseController} BaseDatabaseController */

/**
 * App-specific adapter between SQLiteBridge and the main thread's database API.
 * Keep save-path conventions and custom database behavior outside the engine.
 *
 * @param {(method: keyof BaseDatabaseController, args: any[]) => Promise<any>} call
 * @returns {BaseDatabaseController}
 */
export function createDatabaseController(call) {
    return {
        newDatabase() {
            return call("newDatabase", []);
        },
        async loadSaveFile(namespace, scriptId, saveFile) {
            validateSaveReference(namespace, scriptId, saveFile);
            return call("loadSaveFile", [namespace, scriptId, saveFile]);
        },
        loadMemoryBlock(namespace, blockFile) {
            return call("loadMemoryBlock", [namespace, blockFile]);
        },
        importMemoryBlock(id, namespace, blockFile) {
            return call("importMemoryBlock", [id, namespace, blockFile]);
        },
        async saveDatabaseAsSaveFile(id, namespace, scriptId, saveFile, metadata) {
            validateSaveReference(namespace, scriptId, saveFile);
            // Use the save file as both the display name and filename.
            await call("saveDatabaseAsSaveFile", [id, namespace, scriptId, saveFile, saveFile, metadata]);
        },
        closeDatabase(id) {
            return call("closeDatabase", [id]);
        },
        runQuery(id, query, params) {
            return call("runQuery", [id, query, params ?? []]);
        },
        async getEmbeddingCacheDatabaseId() {
            const result = await call("getEmbeddingCacheDatabaseId", []);
            return typeof result === "string" ? result : "";
        },
    };
}

/** @returns {BaseDatabaseController} */
export function getRawDatabaseController() {
    const api = window.API;
    return {
        newDatabase() {
            return api.newDatabase();
        },
        loadSaveFile(namespace, scriptId, saveFile) {
            return api.loadSaveFile(namespace, scriptId, saveFile);
        },
        loadMemoryBlock(namespace, blockFile) {
            return api.loadMemoryBlock(namespace, blockFile);
        },
        importMemoryBlock(id, namespace, blockFile) {
            return api.importMemoryBlock(id, namespace, blockFile);
        },
        saveDatabaseAsSaveFile(id, namespace, scriptId, saveFile, metadata) {
            return api.saveDatabaseAsSaveFile(id, namespace, scriptId, saveFile, saveFile, metadata);
        },
        closeDatabase(id) {
            return api.closeDatabase(id);
        },
        async runQuery(id, query, params) {
            return api.runQuery(id, query, params ?? []);
        },
        getEmbeddingCacheDatabaseId() {
            return api.getEmbeddingCacheDatabaseId();
        },
    }
}

/**
 * Only namespaces may contain multiple path components.
 * @param {string} namespace
 * @param {string} scriptId
 * @param {string} saveFile
 */
function validateSaveReference(namespace, scriptId, saveFile) {
    const parts = [...namespace.split("/"), scriptId, saveFile];
    if (parts.some(part => !part || part === "." || part === ".." || /[\\/]/.test(part))) {
        throw new Error("Invalid save namespace, script ID or save file.");
    }
}
