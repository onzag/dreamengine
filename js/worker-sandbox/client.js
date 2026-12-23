/**
 * Client wrapper for the DEngine + DEJSEngine worker.
 * Use from app/index.js (or similar) to communicate with the worker.
 *
 * @example
 * ```js
 * import { EngineWorkerClient } from "../worker-sandbox/client.js";
 *
 * const client = new EngineWorkerClient(
 *   new Worker(new URL("../worker-sandbox/index.js", import.meta.url), { type: "module" })
 * );
 * await client.ready;
 *
 * await client.initialize({ user: myUser });
 * ```
 */

import { VOICE_ADAPTERS } from '../engine/voice/all.js';

export class EngineWorkerClient extends EventTarget {
    /** @type {Worker} */
    #worker;
    /** @type {Map<string, {resolve: Function, reject: Function}>} */
    #pending = new Map();
    /** @type {number} */
    #nextId = 0;
    /** @type {Set<() => void>} */
    #deObjectUpdatedListeners = new Set();
    /** @type {Set<(level: "info" | "warning" | "error", message: string) => void>} */
    #informListeners = new Set();
    /** @type {Set<(processing: boolean) => void>} */
    #turnProcessingListeners = new Set();
    // The game view can mount after the worker has already started a turn.
    turnProcessing = false;

    // ── Event callbacks (set by consumer) ───────────────────────────
    /** @type {((data: {qid: number, questionType: string, question: string, options?: string[], defaultValue?: any}) => void) | null} */
    onScriptTypeGuiderQuestion = null;
    /** @type {((data: {currentCard: any}) => void) | null} */
    onCardTypeWizardComplete = null;

    /** @type {Promise<void>} resolves when the worker signals ready */
    ready;

    /**
     * @param {Worker} worker
     */
    constructor(worker) {
        super();
        this.#worker = worker;

        /** @type {() => void} */
        let readyResolve;
        /** @type {(err: Error) => void} */
        let readyReject;
        this.ready = new Promise((resolve, reject) => {
            readyResolve = resolve;
            readyReject = reject;
        });

        this.#worker.onerror = (e) => {
            e.preventDefault();
            const msg = e.message
                || (e.error && (e.error.message || String(e.error)))
                || `Unidentified worker error (type=${e.type}, event keys: ${Object.keys(e).join(", ") || "none"})`;
            const info = e.filename ? ` (${e.filename}:${e.lineno}:${e.colno})` : "";
            console.error(`[EngineWorker] Worker error: ${msg}${info}`, e);
            const error = new Error(`Worker error: ${msg}${info}`);
            readyReject(error);
            this.dispatchEvent(new CustomEvent('engine-error', { detail: error }));
        };

        this.#worker.onmessageerror = (e) => {
            console.error("[EngineWorker] Message deserialization error:", e);
        };

        this.#worker.onmessage = (e) => {
            const msg = e.data;

            // RPC response
            if (msg.type === "rpcResponse") {
                const p = this.#pending.get(msg.id);
                if (p) {
                    this.#pending.delete(msg.id);
                    if (msg.error) {
                        console.error(`[EngineWorker] RPC #${msg.id} rejected:`, msg.error);
                        // Reconstruct an Error that preserves the worker-side
                        // name, message, and stack trace so callers (and the
                        // UI) see where the error actually originated rather
                        // than just the onmessage line in this file.
                        const info = msg.error;
                        let rejectionError;
                        if (info && typeof info === "object") {
                            rejectionError = new Error(info.message || "Worker RPC error");
                            if (info.name) rejectionError.name = info.name;
                            if (info.stack) rejectionError.stack = info.stack;
                        } else {
                            rejectionError = new Error(String(info));
                        }
                        p.reject(rejectionError);
                    } else {
                        p.resolve(msg.result);
                    }
                }
                return;
            }

            // Event forwarding
            if (msg.type === "event") {
                switch (msg.event) {
                    case "workerReady":
                        // @ts-ignore
                        readyResolve();
                        break;
                    case "workerLoadError":
                        console.error("[EngineWorker] Worker failed to load modules:\n" + msg.data.error);
                        readyReject(new Error(`Worker module load failed: ${msg.data.error}`));
                        this.dispatchEvent(new CustomEvent('engine-error', { detail: msg.data.error }));
                        break;
                    case "deObjectUpdated":
                        for (const listener of this.#deObjectUpdatedListeners) listener();
                        break;
                    case "inform":
                        if (msg.data.level === 'error') {
                            this.dispatchEvent(new CustomEvent('engine-error', { detail: msg.data.message }));
                        }
                        for (const listener of this.#informListeners) listener(msg.data.level, msg.data.message);
                        break;
                    case "thinkingInform": {
                        const { thinking, characterName, noMoreCharactersToTalk } = msg.data;
                        const processing = !(thinking === false && characterName === null && noMoreCharactersToTalk === true);
                        if (processing !== this.turnProcessing) {
                            this.turnProcessing = processing;
                            for (const listener of this.#turnProcessingListeners) listener(processing);
                        }
                        break;
                    }
                    case "ScriptTypeGuiderQuestion":
                        this.onScriptTypeGuiderQuestion?.(msg.data);
                        break;
                    case "cardTypeWizardComplete":
                        this.onCardTypeWizardComplete?.(msg.data);
                        break;
                    case "databaseCall": {
                        void this.#handleDatabaseCall(msg.data);
                        break;
                    }
                }
                return;
            }
        };
    }

    // ── Internal helpers ────────────────────────────────────────────

    /**
     * Only expose the database operations needed by the worker's controller.
     * @param {{ callId: number, method: string, args: any[] }} data
     */
    async #handleDatabaseCall({ callId, method, args }) {
        try {
            let result;
            switch (method) {
                case "getEmbeddingCacheDatabaseId":
                    result = await window.API.getEmbeddingCacheDatabaseId();
                    break;
                case "newDatabase":
                    result = await window.API.newDatabase();
                    break;
                case "loadSaveFile":
                    result = await window.API.loadSaveFile(args[0], args[1], args[2]);
                    break;
                case "loadMemoryBlock":
                    result = await window.API.loadMemoryBlock(args[0], args[1]);
                    break;
                case "importMemoryBlock":
                    result = await window.API.importMemoryBlock(args[0], args[1], args[2]);
                    break;
                case "saveDatabaseAsSaveFile":
                    result = await window.API.saveDatabaseAsSaveFile(args[0], args[1], args[2], args[3], args[4], args[5]);
                    break;
                case "closeDatabase":
                    result = await window.API.closeDatabase(args[0]);
                    break;
                case "runQuery":
                    result = await window.API.runQuery(args[0], args[1], args[2]);
                    break;
                default:
                    throw new Error(`Unknown database method: ${method}`);
            }
            this.#worker.postMessage({ type: "mainThreadCallResponse", callId, result });
        } catch (err) {
            this.#worker.postMessage({
                type: "mainThreadCallResponse", callId,
                error: err instanceof Error ? err.message : String(err),
            });
        }
    }

    /**
     * @param {string} method
     * @param {any} [args]
     * @param {Transferable[]} [transfer]
     * @returns {Promise<any>}
     */
    #call(method, args, transfer = []) {
        const id = String(this.#nextId++);
        return new Promise((resolve, reject) => {
            this.#pending.set(id, { resolve, reject });
            this.#worker.postMessage({ type: "rpc", id, method, args }, transfer);
        });
    }

    // ── DEngine methods ─────────────────────────────────────────────

    /**
     * Tell the worker where scripts live on disk so it can fetch them via file://.
     * @param {{ userScriptsPath: string, defaultScriptsPath: string }} args
     */
    setScriptPaths(args) { return this.#call("setScriptPaths", args); }

    /**
     * Provide the full list of available scripts (file:// can't list directories).
     * @param {{ scripts: Array<{namespace: string, id: string}> }} args
     */
    setScriptList(args) { return this.#call("setScriptList", args); }

    /** @param {{ namespace: string, scriptId: string, saveFile: string, metadata?: any }} args */
    saveCurrentState(args) { return this.#call("saveCurrentState", args); }

    /** @param {{ disabled: boolean }} args */
    setWorldRulesDisabled(args) { return this.#call("setWorldRulesDisabled", args); }

    /** @param {{ user: Omit<DEMinimalCharacterReference, "id" | "scriptGivenId" | "script"> | null } & import('../engine/index.js').EngineInitializeOptions} args */
    initialize(args) { return this.#call("initialize", args); }
    endSimulation() { return this.#call("endSimulation"); }
    /** @param {{ charId: string }} args */
    assumeCharacterIdentity(args) { return this.#call("assumeCharacterIdentity", args); }
    /**
     * @param {{ charScriptGivenId: string }} args
     */
    assumeCharacterIdentityByScriptGivenId(args) { return this.#call("assumeCharacterIdentityByScriptGivenId", args); }
    /** @param {{ charId: string }} args */
    addCharacterToParty(args) { return this.#call("addCharacterToParty", args); }
    /**
     * @param {{ charScriptGivenId: string }} args
     */
    addCharacterToPartyByScriptGivenId(args) { return this.#call("addCharacterToPartyByScriptGivenId", args); }
    /** @param {{ namespace: string, scriptId: string, saveFile: string }} args */
    initializeFromStoredState(args) { return this.#call("initializeFromStoredState", args); }
    /** @param {{ commandText: string }} args */
    executeCommand(args) { return this.#call("executeCommand", args); }
    /** @param {string} text */
    submitTurn(text) { return this.#call("submitTurn", { text }); }
    requestTurn() { return this.#call("requestTurn"); }

    // ── DEJSEngine methods ──────────────────────────────────────────

    /** @param {{ namespace: string, id: string, options?: any }} args */
    jsEngineImportScript(args) { return this.#call("jsEngineImportScript", args); }
    /** @param {{ scripts: Array<{namespace: string, id: string}> }} args */
    jsEngineImportScripts(args) { return this.#call("jsEngineImportScripts", args); }
    jsEngineLoadScriptPreviews() { return this.#call("jsEngineLoadScriptPreviews"); }
    jsEngineRecreate() { return this.#call("jsEngineRecreate"); }
    /**
     * @param {string} namespace 
     * @param {string} id 
     * @param {{ deleted?: boolean, moved?: { newNamespace: string, newId: string } }} options 
     * @returns {Promise<{ok: true}>}
     */
    jsEngineUpdateScriptPreview(namespace, id, options = {}) { return this.#call("jsEngineUpdateScriptPreview", { namespace, id, options }); }
    jsEngineInitialize() { return this.#call("jsEngineInitialize"); }
    jsEngineUnload() { return this.#call("jsEngineUnload"); }
    /** @param {{ characterName: string }} args */
    jsEngineOnInferenceExecuted(args) { return this.#call("jsEngineOnInferenceExecuted", args); }
    /**
     * @param {{ namespace: string, id: string }} args
     * @returns {Promise<{ srcUrl: string }>} The script source URL
     */
    getScriptSourceURL(args) { return this.#call("getScriptSourceURL", args); }
    /**
     * @param {{ namespace: string, id: string }} args
     * @returns {Promise<{ src: string }>} The raw script source
     */
    getRawScriptSource(args) { return this.#call("getRawScriptSource", args); }
    /**
     * @returns {Promise<Record<string, {
     *   id: string,
     *   namespace: string,
     *   description: string,
     *   type: string,
     *   exposeProperties: DEScriptExposeProperties,
     *   exposeCharacters: DEScriptExposeCharacters,
     *   metadata?: Record<string, boolean | string | number | null>
     * }>>} An object mapping script keys to their description, type, and exposeProperties/Characters, used for UI display and other purposes
     */
    jsEngineGetInfoMap() {
        return this.#call("jsEngineGetInfoMap");
    }
    /**
     * @param {{expectedToImport: string[]}} args
     * @returns {Promise<ReturnType<import('../jsengine/index.js').DEJSEngine['getRealExposeCharacters']>>}
     */
    jsEngineGetRealExposeCharacters(args) {
        return this.#call("jsEngineGetRealExposeCharacters", args);
    }
    /** @param {{expectedToImport: string[]}} args
     * @returns {Promise<ReturnType<import('../jsengine/index.js').DEJSEngine['getRealExposeProperties']>>} */
    jsEngineGetRealExposeProperties(args) {
        return this.#call("jsEngineGetRealExposeProperties", args);
    }
    /** @param {DEScriptExposedStateInjection} values */
    applyExposedProperties(values) {
        return this.#call("applyExposedProperties", values);
    }
    /**
     * @param {{ scripts: Array<{namespace: string, id: string}> }} args
     * @returns {Promise<Record<string, { id: string, namespace: string, description: string, type: string, exposeProperties: DEScriptExposeProperties, exposeCharacters: DEScriptExposeCharacters, metadata?: Record<string, any> }>>} An object mapping script keys to their description, type, and exposeProperties/Characters, used for UI display and other purposes
     */
    jsEngineGetInfoMapForScripts(args) {
        return this.#call("jsEngineGetInfoMapForScripts", args);
    }
    /**
     * @param {{config: any, adapterName: string }} args
     */
    setupInferenceAdapter(args) { return this.#call("setupInferenceAdapter", args); }

    /** @returns {Promise<DEInferenceSummary>} */
    getInferenceSummary() { return this.#call("getInferenceSummary"); }

    /**
     * @param {string} databaseId
     * @param {AbortSignal} signal
     * @param {(progress: {current: number, outOf: number, targetEmbedding: string}) => void} onProgress
     */
    async rebuildMemoryEmbeddings(databaseId, signal, onProgress) {
        signal.throwIfAborted();
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = event => onProgress(event.data);
        const cancel = () => port1.postMessage("cancel");
        signal.addEventListener("abort", cancel);
        try {
            const result = await this.#call("rebuildMemoryEmbeddings", { databaseId, port: port2 }, [port2]);
            signal.throwIfAborted();
            return result;
        } finally {
            signal.removeEventListener("abort", cancel);
            port1.close();
        }
    }

    /**
     * @param {string} lang 
     * @returns {Promise<{ warning?: string, ok: boolean }>} Resolves when the inference adapter is initialized, or rejects if it fails. If the inference adapter is not available, resolves with a warning message.
     */
    initializeInferenceAdapter(lang) { return this.#call("initializeInferenceAdapter", { lang }); }

    // ── deObject partial query ──────────────────────────────────

    /**
     * Query a portion of the deObject without transferring the whole thing.
     *
     * @param {object}            args
     * @param {string | string[]} [args.path]  - dot path or array of segments into deObject
     * @param {string[]}          [args.pick]  - only return these keys at the target
     * @param {string[]}          [args.skip]  - exclude these keys at the target (ignored when pick is set)
     * @param {number}            [args.depth] - max depth to recurse (0 = keys only)
     * @param {boolean|Array<string|number|boolean|{__type: "char", value: string}|{__type: "object", value: any}>} [args.call] - whether to call functions at the target, either a blanket boolean or an array of arguments (default: false)
     * @param {boolean}           [args.returnExistingFunctionsAsBoolean] - if true, functions are returned as `true` instead of being filtered out
     * @returns {Promise<any>}
     */
    queryDEObject(args) { return this.#call("queryDEObject", args); }

    /**
     * @param {() => void} listener
     * @returns {() => void} Unsubscribe when the consumer disconnects.
     */
    addDEObjectUpdatedListener(listener) {
        this.#deObjectUpdatedListeners.add(listener);
        return () => { this.#deObjectUpdatedListeners.delete(listener); };
    }

    /** @param {(level: "info" | "warning" | "error", message: string) => void} listener */
    addInformListener(listener) {
        this.#informListeners.add(listener);
        return () => { this.#informListeners.delete(listener); };
    }

    /** @param {(processing: boolean) => void} listener */
    addTurnProcessingListener(listener) {
        this.#turnProcessingListeners.add(listener);
        return () => { this.#turnProcessingListeners.delete(listener); };
    }

    /**
     * Forcefully set a value of a portion of the deObject
     * @param {object} args
     * @param {string | string[]} args.path - dot path or array of segments into deObject to set
     * @param {any} args.value - value to set at the target path
     * @returns 
     */
    forceSetDEObject(args) { return this.#call("forceSetDEObject", args); }

    /**
     * 
     * @param {object} args
     * @param {string|string[]} args.path - path of template to call on the worker
     * @param {string} args.characterId - id of character to call template on
     * @param {boolean} [args.stripIdentifierIds] - whether to strip identifier IDs from the resulting string (default: false)
     * @returns {Promise<string>} The resulting string from the template
     */
    callCharOnlyTemplate(args) {
        let result = this.#call("callCharOnlyTemplate", args);
        if (args.stripIdentifierIds) {
            // strip all the <id:label> identifiers and replace them with just the label
            result = result.then((str) => str.replace(/<[^:>]+:([^>]+)>/g, "$1"));
        }
        return result;
    }

    /**
     * 
     * @param {object} args
     * @param {string|string[]} args.path - path of template to call on the worker
     * @param {string} args.characterId - id of character to call template on
     * @param {string} args.otherId - id of other character to call template on
     * @returns {Promise<string>} The resulting string from the template
     */
    callCharAndOtherTemplate(args) { return this.#call("callCharAndOtherTemplate", args); }

    /**
     * 
     * @param {object} args
     * @param {string|string[]} args.path - path of template to call on the worker
     * @param {string} args.characterId - id of character to call template on
     * @param {DEStateCause[]} args.causes - array of causes to format for the character
     * @returns {Promise<string>} The resulting string from the template
     */
    callCharAndCausesTemplate(args) { return this.#call("callCharAndCausesTemplate", args); }

    /**
     * 
     * @param {object} args
     * @param {string} args.sceneName scene name to start
     * @returns {Promise<void>}
     */
    startScene(args) { return this.#call("startScene", args); }

    /**
     * 
     * @param {{stability: number}} args 
     * @returns {Promise<void>}
     */
    setDreamStability(args) { return this.#call("setDreamStability", args); }

    // ── CardType Wizard ─────────────────────────────────────────────

    /**
     * Start or continue cardtype generation on the worker.
     * @param {{ currentCard: import('../script-generation/base.js').ScriptTypeGenerator, guided: boolean, language: string }} args
     */
    continueCardTypeWizard(args) { return this.#call("continueCardTypeWizard", args); }

    /**
     * Cancel any in-progress cardtype wizard generation.
     */
    cancelCardTypeGeneration() { return this.#call("cancelCardTypeGeneration"); }

    /**
     * Provides the current state of the cardtype wizard on the worker.
     * @returns {Promise<{state: any}>} The current state of the cardtype wizard
     */
    getCardTypeWizardState() { return this.#call("getCardTypeWizardState"); }

    /**
     * 
     * @param {{ namespace: string, id: string }} args
     * @returns {Promise<* | null>}
     */
    getWizardStateFromScript(args) { return this.#call("getWizardStateFromScript", args); }

    /**
     * Send an answer to a guider question on the worker.
     * @param {{ qid: number, value: any }} args
     */
    sendGuiderAnswer({ qid, value }) {
        this.#worker.postMessage({ type: "ScriptTypeGuiderAnswer", qid, value });
    }

    goBackInCardTypeWizard() {
        this.#worker.postMessage({ type: "ScriptTypeGuiderGoBack" });
    }

    // ── Lifecycle ───────────────────────────────────────────────────

    terminate() {
        this.#worker.terminate();
    }
}
