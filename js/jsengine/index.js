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
     * A resolver function that resolves a script to its contents
     * the resolver function takes a namespace and an id and returns a promise that resolves to the script contents
     * @type {(namespace: string, id: string) => Promise<{src: string, srcUrl: string}>}
     */
    resolver;
    /**
     * A resolver function that lists all available scripts
     * the listResolver function returns a promise that resolves to an array of objects with namespace and id properties
     * @type {() => Promise<Array<{namespace: string, id: string}>>}
     */
    listResolver;

    /**
     * A cache for resolved scripts to avoid resolving the same script multiple times
     * @type {Record<string, DEScript>}
     */
    scriptCache = {};
    /**
     * @type {Record<string, Promise<DEScript | null>>} A cache for scripts that are currently being imported, to avoid importing the same script multiple times concurrently
     */
    scriptImportsInProgress = {};
    /**
     * Previews of scripts, used for UI display and other purposes
     * @type {Record<string, { id: string, namespace: string, language: string, description: string, type: string, exposeProperties: DEScriptExposeProperties, exposeCharacters: DEScriptExposeCharacters, metadata?: Record<string, any>, imports: string[], memoryBlocks: string[] }>}
     */
    scriptPreviews = {};
    /**
     * @type {string[]} An array of script keys in the order they were added, used to maintain execution order when needed
     */
    scriptOrder = [];

    /**
     * A graph representing script dependencies, used to determine execution order and detect circular dependencies.
     * @type {Record<string, { dependencies: Set<string>, memoryBlocks: Set<string> }>}
     */
    dependencyGraph = {};

    /**
     * @param {DEngine} engine
     * @param {{ resolver: (namespace: string, id: string) => Promise<{src: string, srcUrl: string}>, listResolver: () => Promise<Array<{namespace: string, id: string}>>, previewMode?: boolean }} options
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

    /**
     * @overload
     * @param {string} importer - The namespace of the script that is importing this script, used for dependency tracking
     * @param {string} namespace
     * @param {string} id
     * @param {{ optional: true }} options
     * @returns {Promise<DEScript | null>}
     */
    /**
     * @overload
     * @param {string} importer - The namespace of the script that is importing this script, used for dependency tracking
     * @param {string} namespace
     * @param {string} id
     * @param {{ optional?: false }} [options]
     * @returns {Promise<DEScript>}
     */
    /**
     * @param {string} importer - The namespace of the script that is importing this script, used for dependency tracking
     * @param {string} namespace 
     * @param {string} id
     * @param {{ optional?: boolean }} [options]
     * @returns {Promise<DEScript | null>}
     */
    async importScript(importer, namespace, id, options) {
        const key = `${namespace}/${id}`;

        this.dependencyGraph[importer] = this.dependencyGraph[importer] || { dependencies: new Set(), memoryBlocks: new Set() };
        this.dependencyGraph[importer].dependencies.add(key);

        if (this.scriptCache[key]) {
            if (!this.scriptOrder.includes(key) && !this.previewMode) {
                console.log("Adding cached script to execution order:", key);
                this.scriptOrder.push(key);
            }
            return this.scriptCache[key];
        }

        // @ts-ignore typescript is wrong
        if (this.scriptImportsInProgress[key]) {
            console.log(`Waiting for script import to finish: ${key}, by importer: ${importer}`);
            const result = await this.scriptImportsInProgress[key];
            if (result === null && !options?.optional) {
                throw new Error(`Script ${key} failed to import, but was not marked as optional.`);
            }
            return result;
        }

        // @ts-ignore typescript is wrong
        this.scriptImportsInProgress[key] = this._importScript(importer, namespace, id, options);
        const result = await this.scriptImportsInProgress[key];
        delete this.scriptImportsInProgress[key];
        return result;
    }

    /**
     * @overload
     * @param {string} importer - The namespace of the script that is importing this script, used for dependency tracking
     * @param {string} namespace
     * @param {string} blockFile
     * @param {{ optional: true }} options
     * @returns {Promise<DEMemoryBlock | null>}
     */
    /**
     * @overload
     * @param {string} importer - The namespace of the script that is importing this script, used for dependency tracking
     * @param {string} namespace
     * @param {string} blockFile
     * @param {{ optional?: false }} [options]
     * @returns {Promise<DEMemoryBlock>}
     */
    /**
     * @param {string} importer - The namespace of the script that is importing this script, used for dependency tracking
     * @param {string} namespace 
     * @param {string} blockFile
     * @param {{ optional?: boolean }} [options]
     * @returns {Promise<DEMemoryBlock | null>}
     */
    async importMemoryBlock(importer, namespace, blockFile, options) {
        const key = `${namespace}/${blockFile}`;

        this.dependencyGraph[importer] = this.dependencyGraph[importer] || { dependencies: new Set(), memoryBlocks: new Set() };
        this.dependencyGraph[importer].memoryBlocks.add(key);

        if (this.previewMode) {
            return {
                id: namespace + "/" + blockFile,
            }
        } else {
            if (!this.engine?.dataManager) {
                throw new Error("Data manager is not initialized. Cannot import memory block.");
            }

            // data manager has its own way to prevent reimporting the same memory block multiple times, so we don't need to do that here
            // the memory blocks are persistant in the data manager, so it even checks when loading
            // save files and whatnot, so we don't need to worry about that here either
            try {
                const result = await this.engine.dataManager.importMemoryBlock(namespace, blockFile);
                return result;
            } catch (error) {
                if (options?.optional) {
                    console.warn(`Optional memory block ${namespace}/${blockFile} failed to import:`, error);
                    return null;
                } else {
                    throw error;
                }
            }
        }
    }

    /**
     * @overload
     * @param {string} importer - The namespace of the script that is importing this script, used for dependency tracking
     * @param {string} namespace
     * @param {string} id
     * @param {{ optional: true }} options
     * @returns {Promise<DEScript | null>}
     */
    /**
     * @overload
     * @param {string} importer - The namespace of the script that is importing this script, used for dependency tracking
     * @param {string} namespace
     * @param {string} id
     * @param {{ optional?: false }} [options]
     * @returns {Promise<DEScript>}
     */
    /**
     * @param {string} importer - The namespace of the script that is importing this script, used for dependency tracking
     * @param {string} namespace 
     * @param {string} id
     * @param {{ optional?: boolean }} [options]
     * @returns {Promise<DEScript | null>}
     */
    async _importScript(importer, namespace, id, options) {
        const key = `${namespace}/${id}`;
        console.log(`Importing script: ${key}, by importer: ${importer}, previewMode: ${this.previewMode}`);

        /**
         * @type {{src: string, srcUrl: string}}
         */
        let file;
        try {
            file = await this.resolver(namespace, id);
        } catch (error) {
            if (options?.optional) {
                console.warn(`Optional script ${namespace}/${id} failed to resolve:`, error);
                return null;
            } else {
                throw error;
            }
        }

        // this function should only be executed inside a secure context, if not it is insecure
        const insecureFn = loadFunctionInsecure("importScript, importMemoryBlock, engine", file.src, file.srcUrl);

        /**
         * @type {{
         *   exports: any,
         *   scriptNamespace: Readonly<string>,
         *   scriptId: Readonly<string>,
         *   script: Readonly<string>,
         * }} The module object that the script will populate
         */
        const engine = {
            exports: undefined,
            scriptNamespace: namespace,
            scriptId: id,
            script: key,
        };

        /**
         * @param {string} ns - The namespace of the script being imported
         * @param {string} scriptId - The ID of the script being imported
         * @param {*} [opts] - Import options
         */
        const importScriptOverride = async (ns, scriptId, opts) => {
            const result = await this.importScript(key, ns, scriptId, opts);
            return result;
        };

        /**
         * @param {string} ns - The namespace of the memory block being imported
         * @param {string} blockFile - The ID of the memory block being imported
         * @param {*} [opts] - Import options
         */
        const importMemoryBlockOverride = async (ns, blockFile, opts) => {
            const result = await this.importMemoryBlock(key, ns, blockFile, opts);
            return result;
        };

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
     * @param {Array<{namespace: string, id: string}>} scripts 
     */
    async importScripts(scripts) {
        for (const { namespace, id } of scripts) {
            await this.importScript("@ROOT", namespace, id);
        }
    }

    /**
     * 
     * @param {string} namespace 
     * @param {string} id 
     * @returns {Promise<string>} The raw source code of the script
     */
    async getRawSource(namespace, id) {
        const resolved = await this.resolver(namespace, id);
        return resolved.src;
    }

    async recreate() {
        console.log("Recreating JS engine...");
        this.scriptCache = {};
        this.scriptOrder = [];
        this.scriptImportsInProgress = {};
    }

    /**
     * @param {string} namespace 
     * @param {string} id 
     * @param {{
     *  deleted?: boolean;
     *  moved?: { newNamespace: string, newId: string };
     *  previewJSEngine: DEJSEngine | null;
     * }} options 
     */
    async updateScriptPreview(namespace, id, options) {
        console.log(`Updating script ${namespace}/${id}...`, options);
        const key = `${namespace}/${id}`;

        if (options?.deleted) {
            if (!this.scriptPreviews[key]) {
                return;
            }
            console.log(`Script ${key} was deleted. Removing from preview`);
            delete this.scriptPreviews[key];
            return;
        } else if (options?.moved) {
            if (!this.scriptPreviews[key]) {
                return;
            }
            const newKey = `${options.moved.newNamespace}/${options.moved.newId}`;
            console.log(`Script ${key} was moved to ${newKey}. Updating cache and execution order.`);
            if (this.scriptPreviews[key]) {
                this.scriptPreviews[newKey] = this.scriptPreviews[key];
                delete this.scriptPreviews[key];
            }
            if (this.scriptPreviews[key]) {
                this.scriptPreviews[newKey] = this.scriptPreviews[key];
                delete this.scriptPreviews[key];
            }
            this.scriptOrder = this.scriptOrder.map(k => (k === key ? newKey : k));
        } else {
            // new or updated script, it must be re-imported
        }

        if (options?.deleted || options?.moved) {
            if (options?.deleted) {
                console.log(`Script ${key} was deleted. Removing from preview.`);
                delete this.scriptPreviews[key];
            }
        } else {
            // Re-import scripts that depend on this script, since they may have changed
            const previewEngine = options.previewJSEngine || new DEJSEngine(this.engine, { resolver: this.resolver, listResolver: this.listResolver, previewMode: true });
            const imported = await previewEngine.importScript("@ROOT", namespace, id);
            this.scriptPreviews[key] = {
                id,
                namespace,
                description: imported.description || "No description available.",
                type: imported.type || "No type specified.",
                exposeCharacters: imported.exposeCharacters || {},
                exposeProperties: imported.exposeProperties || {},
                language: imported.language || "en",
                metadata: imported.metadata || {},
                imports: Array.from(previewEngine.dependencyGraph[key]?.dependencies || []),
                memoryBlocks: Array.from(previewEngine.dependencyGraph[key]?.memoryBlocks || []),
            }
        }
    }

    async loadScriptPreviews() {
        console.log("Loading script previews...");
        const scripts = await this.listResolver();
        const previewEngine = new DEJSEngine(this.engine, { resolver: this.resolver, listResolver: this.listResolver, previewMode: true });
        for (const { namespace, id } of scripts) {
            try {
                await this.updateScriptPreview(namespace, id, { previewJSEngine: previewEngine });
            } catch (error) {
                console.warn(`Failed to generate preview for script ${namespace}/${id}:`, error);
            }
        }

        // should be automatically garbage collected, but just in case
        previewEngine.scriptCache = {};
        previewEngine.scriptImportsInProgress = {};
        previewEngine.scriptOrder = [];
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
        const dependencies = this.scriptPreviews[importer]?.imports ?? Array.from(this.dependencyGraph[importer].dependencies || []);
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
     * @param {Array<{namespace: string, id: string}>} scripts 
     * @returns {Record<string, { id: string, namespace: string, language: string, description: string, type: string, exposeProperties: DEScriptExposeProperties, exposeCharacters: DEScriptExposeCharacters, metadata?: Record<string, boolean | string | number> }>}
     */
    getInfoMapForScripts(scripts) {
        /**
         * @type {Set<string>}
         */
        const keys = new Set();

        /**
         * 
         * @param {string} key 
         * @returns 
         */
        const collect = (key) => {
            if (keys.has(key)) return;
            keys.add(key);
        };

        for (const { namespace, id } of scripts) {
            collect(`${namespace}/${id}`);
        }

        /** @type {Record<string, { id: string, namespace: string, language: string, description: string, type: string, exposeProperties: DEScriptExposeProperties, exposeCharacters: DEScriptExposeCharacters, metadata?: Record<string, any> }>} */
        const infoMap = {};
        for (const key of keys) {
            const script = this.scriptPreviews[key];
            if (!script) continue;
            infoMap[key] = script;
        }
        return infoMap;
    }
}
