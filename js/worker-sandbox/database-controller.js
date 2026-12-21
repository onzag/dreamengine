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
        async runQuery(id, query, params) {
            const result = await call("runQuery", [id, query, params ?? []]);
            return Array.isArray(result) ? result : [];
        },
    };
}

/** @returns {BaseDatabaseController} */
export function getRawDatabaseController() {
    const api = window.API;
    return createDatabaseController(async (method, args) => Reflect.apply(api[method], api, args));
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
