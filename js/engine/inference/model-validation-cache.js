/**
 * Reads a successful probe from IndexedDB, or records it after validation.
 * Cache access is best effort, including when storage is disabled for the worker.
 * @param {string | null} baseUrl
 * @param {string} modelId
 * @param {string} fingerprint
 * @param {boolean} [write]
 * @param {string} [probe]
 * @returns {Promise<boolean>}
 */
export async function accessValidationCache(baseUrl, modelId, fingerprint, write = false, probe = undefined) {
    if (typeof self === 'undefined' || !baseUrl) return false;
    try {
        if (!self.indexedDB) return false;
        const endpoint = new URL(baseUrl, self.location.href);
        const key = [endpoint.origin + endpoint.pathname.replace(/\/+$/, ''), modelId];
        if (probe) key.push(probe);
        const database = await new Promise(/** @param {(db: IDBDatabase) => void} resolve */ (resolve, reject) => {
            const request = self.indexedDB.open('rstory-inference-cache', 1);
            request.onupgradeneeded = () => request.result.createObjectStore('validatedModels');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        try {
            return await new Promise((resolve, reject) => {
                const transaction = database.transaction('validatedModels', write ? 'readwrite' : 'readonly');
                const store = transaction.objectStore('validatedModels');
                const request = write ? store.put(fingerprint, key) : store.get(key);
                transaction.oncomplete = () => resolve(write || request.result === fingerprint);
                transaction.onabort = () => reject(transaction.error);
            });
        } finally {
            database.close();
        }
    } catch {
        return false;
    }
}
