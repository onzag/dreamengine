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
        async loadSaveFile(savePath) {
            return call("loadSaveFile", [savePath]);
        },
        loadMemoryBlock(blockPath) {
            return call("loadMemoryBlock", [blockPath]);
        },
        importMemoryBlock(id, blockPath) {
            return call("importMemoryBlock", [id, blockPath]);
        },
        async saveDatabaseAsSaveFile(id, scriptPath, saveName, metadata) {
            await call("saveDatabaseAsSaveFile", [id, scriptPath, saveName, metadata]);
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
        loadSaveFile(savePath) {
            return api.loadSaveFile(savePath);
        },
        loadMemoryBlock(blockPath) {
            return api.loadMemoryBlock(blockPath);
        },
        importMemoryBlock(id, blockPath) {
            return api.importMemoryBlock(id, blockPath);
        },
        saveDatabaseAsSaveFile(id, scriptPath, saveName, metadata) {
            return api.saveDatabaseAsSaveFile(id, scriptPath, saveName, metadata);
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
