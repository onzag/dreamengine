import { DEngine } from "../engine/index.js";

const AsyncFunction = Object.getPrototypeOf(async function () { }).constructor;

/**
 * Creates an async function with no sandboxing — runs in the current context.
 * Easy to debug since stack traces and breakpoints work normally.
 * 
 * @param {string} args - Comma-separated list of argument names
 * @param {string} body - The function body source code
 * @param {string} [sourceURL] - Optional sourceURL for DevTools debugging
 * @returns {Function} An async function
 */
function loadFunctionInsecure(args, body, sourceURL) {
    if (sourceURL) body += `\n//# sourceURL=${sourceURL}`;
    return new AsyncFunction(args, body);
}

export class DEJSEngine {
    /**
     * @type {DEngine}
     */
    engine;
    /**
     * Resolve an extensionless script path to its source and URL.
     * @type {(path: string) => Promise<{src: string, srcUrl: string}>}
     */
    resolver;
    /**
     * List the available extensionless script paths.
     * @type {() => Promise<string[]>}
     */
    listResolver;

    /**
     * A cache for resolved scripts to avoid resolving the same script multiple times
     * @type {Record<string, DEScript>}
     */
    scriptCache = Object.create(null);
    /**
     * @type {Record<string, Promise<DEScript> | undefined>} A cache for scripts that are currently being imported, to avoid importing the same script multiple times concurrently
     */
    scriptImportsInProgress = Object.create(null);
    /**
     * Previews of scripts, used for UI display and other purposes
     * @type {Record<string, { path: string, language: string, description: string, type: string, exposeProperties: DEScriptExposeProperties, exposeCharacters: DEScriptExposeCharacters, metadata?: Record<string, any>, imports: string[], memoryBlocks: string[] }>}
     */
    scriptPreviews = Object.create(null);
    /** @type {Map<string, Promise<DEScript>>} Only the latest read can publish a preview. */
    pendingPreviews = new Map();
    /**
     * @type {string[]} An array of script keys in the order they were added, used to maintain execution order when needed
     */
    scriptOrder = [];

    /**
     * A graph representing script dependencies, used to determine execution order and detect circular dependencies.
     * @type {Record<string, { dependencies: Set<string>, memoryBlocks: Set<string> }>}
     */
    dependencyGraph = Object.create(null);

    /**
     * @param {DEngine} engine
     * @param {{ resolver: (path: string) => Promise<{src: string, srcUrl: string}>, listResolver: () => Promise<string[]>, previewMode?: boolean }} options
     */
    constructor(engine, { resolver, listResolver, previewMode }) {
        this.engine = engine;
        this.resolver = resolver;
        this.listResolver = listResolver;

        this.importScript = this.importScript.bind(this);
        this.previewMode = previewMode ?? false;

        if (!this.previewMode) {
            engine.setJSEngine(this);
        }
    }

    /** @param {string} importer @param {string} key @returns {Promise<DEScript>} */
    async importScript(importer, key) {

        this.dependencyGraph[importer] = this.dependencyGraph[importer] || { dependencies: new Set(), memoryBlocks: new Set() };
        this.dependencyGraph[importer].dependencies.add(key);

        if (this.scriptCache[key]) {
            if (!this.scriptOrder.includes(key) && !this.previewMode) {
                console.log("Adding cached script to execution order:", key);
                this.scriptOrder.push(key);
            }
            return this.scriptCache[key];
        }

        const pending = this.scriptImportsInProgress[key];
        if (pending) return pending;
        try {
            const request = this._importScript(key);
            this.scriptImportsInProgress[key] = request;
            return await request;
        } finally {
            delete this.scriptImportsInProgress[key];
        }
    }

    /** @param {string} importer @param {string} key @param {{optional?: boolean}} [options] */
    async importMemoryBlock(importer, key, options) {

        this.dependencyGraph[importer] = this.dependencyGraph[importer] || { dependencies: new Set(), memoryBlocks: new Set() };
        this.dependencyGraph[importer].memoryBlocks.add(key);

        if (this.previewMode) {
            return {
                id: key,
            }
        } else {
            if (!this.engine?.dataManager) {
                throw new Error("Data manager is not initialized. Cannot import memory block.");
            }

            // data manager has its own way to prevent reimporting the same memory block multiple times, so we don't need to do that here
            // the memory blocks are persistant in the data manager, so it even checks when loading
            // save files and whatnot, so we don't need to worry about that here either
            try {
                const result = await this.engine.dataManager.importMemoryBlock(key);
                return result;
            } catch (error) {
                if (options?.optional) {
                    console.warn(`Optional memory block ${key} failed to import:`, error);
                    return null;
                } else {
                    throw error;
                }
            }
        }
    }

    /** @param {string} key @returns {Promise<DEScript>} */
    async _importScript(key) {
        const file = await this.resolver(key);

        // this function should only be executed inside a secure context, if not it is insecure
        const insecureFn = loadFunctionInsecure("importScript, importMemoryBlock, engine", file.src, file.srcUrl);

        /**
         * @type {{
         *   exports: any,
         *   script: Readonly<string>,
         * }} The module object that the script will populate
         */
        const engine = {
            exports: undefined,
            script: key,
        };

        /** @param {string} path */
        const importScriptOverride = (path) => this.importScript(key, path);
        /** @param {string} path @param {{optional?: boolean}} [options] */
        const importMemoryBlockOverride = (path, options) => this.importMemoryBlock(key, path, options);

        await insecureFn(importScriptOverride, importMemoryBlockOverride, engine);

        if (typeof engine.exports === "undefined" || engine.exports === null) {
            console.warn(`Script ${key} did not set exports, defaulting to empty object`);
            engine.exports = {};
        }

        // @ts-ignore
        this.scriptCache[key] = engine.exports;

        if (!engine.exports.metadata) {
            engine.exports.metadata = {};
        }

        engine.exports.metadata.__placeholder = engine.exports.metadata.__placeholder || file.src.startsWith("//@placeholder");
        engine.exports.metadata.__in_progress = engine.exports.metadata.__in_progress || file.src.startsWith("//@in-progress");

        if (!this.previewMode) {
            console.log("Adding script to execution order:", key);
            this.scriptOrder.push(key);
        }

        // @ts-ignore
        return engine.exports;
    }

    async initialize() {
        for (const scriptKey of this.scriptOrder) {
            const script = this.scriptCache[scriptKey];
            if (script.initialize) {
                console.log(`Initializing script ${scriptKey}...`);
                // @ts-ignore
                await script.initialize(this.engine.deObject);
            }
        }
    }

    async unload() {
        this.scriptOrder = [];
        console.log("Unloaded all scripts from the script execution order. Script cache is unchanged.");
    }

    /**
     * @param {string} characterName 
     */
    async onInferenceExecuted(characterName) {
        for (const scriptKey of this.scriptOrder) {
            const script = this.scriptCache[scriptKey];
            if (script.onInferenceExecuted) {
                console.log(`Running onInferenceExecuted for script ${scriptKey}...`);
                // @ts-ignore
                await script.onInferenceExecuted(this.engine.deObject, characterName);
            }
        }
    }

    /**
     * @param {string[]} scripts
     */
    async importScripts(scripts) {
        for (const key of scripts) {
            await this.importScript("@ROOT", key);
        }
    }

    /**
     * 
     * @param {string} key
     * @returns {Promise<string>} The raw source code of the script
     */
    async getRawSource(key) {
        const resolved = await this.resolver(key);
        return resolved.src;
    }

    async recreate() {
        console.log("Recreating JS engine...");
        this.dependencyGraph = Object.create(null);
        this.scriptCache = Object.create(null);
        this.scriptOrder = [];
        this.scriptImportsInProgress = Object.create(null);
    }

    /**
     * @param {string} key
     * @param {{
     *  deleted?: boolean;
     *  moved?: { newPath: string };
     *  previewJSEngine: DEJSEngine | null;
     * }} options 
     */
    async updateScriptPreview(key, options) {
        // Re-import a moved file at its destination. Its exports may use engine.script.
        if (options.deleted || options.moved) {
            this.pendingPreviews.delete(key);
            delete this.scriptPreviews[key];
        }
        if (options.deleted) return;
        if (options.moved) key = options.moved.newPath;

        const previewEngine = options.previewJSEngine || new DEJSEngine(this.engine, {
            resolver: this.resolver, listResolver: this.listResolver, previewMode: true,
        });
        const request = previewEngine.importScript("@ROOT", key);
        this.pendingPreviews.set(key, request);
        let imported;
        try {
            imported = await request;
            if (this.pendingPreviews.get(key) !== request) return;
        } catch (error) {
            if (this.pendingPreviews.get(key) === request) delete this.scriptPreviews[key];
            throw error;
        } finally {
            if (this.pendingPreviews.get(key) === request) this.pendingPreviews.delete(key);
        }
        this.scriptPreviews[key] = {
            path: key,
            description: imported.description || "No description available.",
            type: imported.type || "No type specified.",
            exposeCharacters: imported.exposeCharacters || {},
            exposeProperties: imported.exposeProperties || {},
            language: imported.language || "en",
            metadata: imported.metadata || {},
            imports: Array.from(previewEngine.dependencyGraph[key]?.dependencies || []),
            memoryBlocks: Array.from(previewEngine.dependencyGraph[key]?.memoryBlocks || []),
        };
    }

    async loadScriptPreviews() {
        console.log("Loading script previews...");
        const scripts = await this.listResolver();
        const previewEngine = new DEJSEngine(this.engine, { resolver: this.resolver, listResolver: this.listResolver, previewMode: true });
        for (const key of scripts) {
            try {
                await this.updateScriptPreview(key, { previewJSEngine: previewEngine });
            } catch (error) {
                console.warn(`Failed to generate preview for script ${key}:`, error);
            }
        }
    }

    /**
     * @param {string} importer
     * @param {string} imported
     * @param {Set<string>} [visited]
     * @returns {boolean}
     */
    isImportedBy(importer, imported, visited = new Set()) {
        if (importer === imported) {
            return true;
        }
        if (visited.has(importer)) return false;
        visited.add(importer);
        const dependencies = this.scriptPreviews[importer]?.imports ?? Array.from(this.dependencyGraph[importer]?.dependencies || []);
        return dependencies.some(dep => this.isImportedBy(dep, imported, visited));
    }

    /**
     * @param {string[]} expectedToImport - An array of script keys that are expected to be imported
     */
    getRealExposeCharacters(expectedToImport) {
        /**
         * @type {Array<{scriptKey: string, type: string, language: string, metadata?: Record<string, any>, exposeCharacters: DEScriptExposeCharacters}>}
         */
        const exposeCharacters = [];

        /**
         * @type {typeof exposeCharacters}
         */
        const exposedCharactersAlready = [];

        for (const [previewImportKey, script] of Object.entries(this.scriptPreviews)) {
            if (!Object.keys(script.exposeCharacters).length) continue;
            const list = expectedToImport.some(k => this.isImportedBy(k, previewImportKey))
                ? exposedCharactersAlready : exposeCharacters;
            list.push({
                scriptKey: previewImportKey,
                type: script.type,
                language: script.language,
                metadata: script.metadata,
                exposeCharacters: script.exposeCharacters,
            });
        }

        return { exposeCharacters, exposedCharactersAlready };
    }

    /**
     * @param {string[]} expectedToImport - An array of script keys that are expected to be imported
     */
    getRealExposeProperties(expectedToImport) {
        /**
         * @type {Array<{scriptKey: string, exposeProperties: DEScriptExposeProperties}>}
         */
        const exposeProperties = [];

        const alreadyGathered = new Set();

        /**
         * @param {string[]} fromTheseScripts 
         */
        const gatherExposeProperties = (fromTheseScripts) => {
            // check if already gathered, if so skip
            for (const expectedToImportKey of fromTheseScripts) {
                
                if (alreadyGathered.has(expectedToImportKey)) {
                    continue;
                }
                alreadyGathered.add(expectedToImportKey);

                const script = this.scriptPreviews[expectedToImportKey];
                if (script && script.exposeProperties) {
                    exposeProperties.push({ scriptKey: expectedToImportKey, exposeProperties: script.exposeProperties });
                }

                if (script && script.imports) {
                    gatherExposeProperties(script.imports);
                }
            }
        };
        gatherExposeProperties(expectedToImport);
        return exposeProperties;
    }

    /**
     * @param {string[]} scripts
     * @returns {DEJSEngine['scriptPreviews']}
     */
    getInfoMapForScripts(scripts) {
        const keys = new Set(scripts);
        /** @type {DEJSEngine['scriptPreviews']} */
        const infoMap = Object.create(null);
        for (const key of keys) {
            const script = this.scriptPreviews[key];
            if (!script) continue;
            infoMap[key] = script;
        }
        return infoMap;
    }
}
