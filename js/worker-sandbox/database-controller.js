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
        async loadSaveFile(saveName) {
            const { namespace, scriptId, fileName } = parseSavePath(saveName);
            return call("loadSaveFile", [namespace, scriptId, fileName]);
        },
        async saveDatabaseAsSaveFile(id, saveName, metadata) {
            const { namespace, scriptId, fileName } = parseSavePath(saveName);
            // The controller receives a path only, so use the filename as the display name.
            await call("saveDatabaseAsSaveFile", [id, namespace, scriptId, fileName, fileName, metadata]);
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
 * A save reference contains the namespace, script ID, and file ID.
 * @param {string} savePath
 */
function parseSavePath(savePath) {
    const parts = savePath.replace(/\\/g, "/").split("/");
    if (parts.length < 3 || parts.some(part => !part || part === "." || part === "..")) {
        throw new Error("Expected a save reference: namespace/scriptId/file");
    }
    // Only scriptId and fileName are single components; namespaces can nest.
    const namespace = parts.slice(0, -2).join("/");
    const scriptId = parts[parts.length - 2];
    const fileName = parts[parts.length - 1];
    return { namespace, scriptId, fileName };
}
