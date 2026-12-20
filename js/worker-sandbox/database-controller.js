/**
 * App-specific adapter between SQLiteBridge and the main thread's database API.
 * Keep save-path conventions and custom database behavior outside the engine.
 *
 * @param {(method: string, args: any[]) => Promise<any>} call
 * @returns {import('../engine/data-management/base.js').BaseDatabaseController}
 */
export function createDatabaseController(call) {
    return {
        newDatabase() {
            return call("newDatabase", []);
        },
        async loadSaveFile(namespace, scriptId, saveId) {
            validateSaveReference(namespace, scriptId, saveId);
            return call("loadSaveFile", [namespace, scriptId, saveId]);
        },
        loadMemoryBlock(namespace, blockId) {
            return call("loadMemoryBlock", [namespace, blockId]);
        },
        importMemoryBlock(id, namespace, blockId) {
            return call("importMemoryBlock", [id, namespace, blockId]);
        },
        async saveDatabaseAsSaveFile(id, namespace, scriptId, saveId, metadata) {
            validateSaveReference(namespace, scriptId, saveId);
            // Use the save ID as both the display name and filename.
            await call("saveDatabaseAsSaveFile", [id, namespace, scriptId, saveId, saveId, metadata]);
        },
        closeDatabase(id) {
            return call("closeDatabase", [id]);
        },
        runQuery(id, query, params) {
            return call("runQuery", [id, query, params ?? []]);
        },
    };
}

/**
 * Only namespaces may contain multiple path components.
 * @param {string} namespace
 * @param {string} scriptId
 * @param {string} saveId
 */
function validateSaveReference(namespace, scriptId, saveId) {
    const parts = [...namespace.split("/"), scriptId, saveId];
    if (parts.some(part => !part || part === "." || part === ".." || /[\\/]/.test(part))) {
        throw new Error("Invalid save namespace, script ID or save ID.");
    }
}
