/**
 * @typedef {Object} BaseDatabaseController
 * @property {() => Promise<string>} newDatabase
 * @property {(id: string, namespace: string, blockFile: string) => Promise<DEMemoryBlock>} importMemoryBlock
 * @property {(namespace: string, blockFile: string) => Promise<string>} loadMemoryBlock
 * @property {(namespace: string, scriptId: string, saveFile: string) => Promise<string>} loadSaveFile
 * @property {(id: string, namespace: string, scriptId: string, saveFile: string, metadata?: any) => Promise<void>} saveDatabaseAsSaveFile
 * @property {(id: string) => Promise<void>} closeDatabase
 * @property {(id: string, query: string, params?: any[]) => Promise<any[]>} runQuery
 * @property {() => Promise<string>} getEmbeddingCacheDatabaseId
 */

/** @typedef {import('../index.js').DEngine} DEngine */

/** @typedef {import('../inference/base.js').BaseInferenceAdapter} BaseInferenceAdapter */

export class BaseDataManager {
    /**
     * @param {BaseDatabaseController} databaseController
     * @param {DEngine|null} engine
     */
    constructor(databaseController, engine) {
        /** @type {BaseDatabaseController} */
        this.databaseController = databaseController;
        /** @type {string | null} */
        this.currentDatabaseId = null;
        /** @type {DEngine | null} */
        this.engine = engine;
    }

    openingDatabase = false;

    /**
     * Return general conversational embeddings in input order.
     * @param {string[]} texts
     * @param {AbortSignal} [signal]
     * @returns {Promise<number[][]>}
     */
    async getEmbedding(texts, signal) {
        if (texts.length === 0) return [];
        const adapter = this.engine?.inferenceAdapter ?? null;
        if (!adapter) throw new Error("No inference adapter is currently configured.");
        return adapter.getEmbeddingFor(texts, signal);
    }

    /**
     * // OVERRIDE TO PROVIDE ADDITIONAL INITIALIZATION IN SUBCLASSES
     * @returns {Promise<void>}
     */
    async newDatabase() {
        if (this.currentDatabaseId || this.openingDatabase) {
            throw new Error(`A database is already loaded. Close it before creating a new one.`);
        }
        this.openingDatabase = true;
        try {
            this.currentDatabaseId = await this.databaseController.newDatabase();
        } finally {
            this.openingDatabase = false;
        }
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ADDITIONAL INITIALIZATION
     * @param {string} namespace
     * @param {string} scriptId
     * @param {string} saveFile
     */
    async loadSaveFile(namespace, scriptId, saveFile) {
        if (this.currentDatabaseId || this.openingDatabase) {
            throw new Error(`A database is already loaded. Close it before loading another one.`);
        }
        this.openingDatabase = true;
        try {
            this.currentDatabaseId = await this.databaseController.loadSaveFile(namespace, scriptId, saveFile);
        } finally {
            this.openingDatabase = false;
        }
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ADDITIONAL INITIALIZATION
     * @param {string} namespace
     * @param {string} blockFile
     */
    async loadMemoryBlock(namespace, blockFile) {
        if (this.currentDatabaseId || this.openingDatabase) {
            throw new Error(`A database is already loaded. Close it before loading another one.`);
        }
        this.openingDatabase = true;
        try {
            this.currentDatabaseId = await this.databaseController.loadMemoryBlock(namespace, blockFile);
        } finally {
            this.openingDatabase = false;
        }
    }

    /** @type {Map<string, Promise<DEMemoryBlock>>} */
    pendingMemoryImports = new Map();

    /**
     * @param {string} namespace
     * @param {string} blockFile
     * @returns {Promise<DEMemoryBlock>}
     */
    importMemoryBlock(namespace, blockFile) {
        const id = this.currentDatabaseId;
        if (!id) return Promise.reject(new Error("No database is currently loaded."));
        const key = JSON.stringify([id, namespace, blockFile]);
        const pending = this.pendingMemoryImports.get(key);
        if (pending) return pending;

        const request = this.databaseController.importMemoryBlock(id, namespace, blockFile)
            .finally(() => this.pendingMemoryImports.delete(key));
        this.pendingMemoryImports.set(key, request);
        return request;
    }

    async closeCurrentDatabase() {
        if (this.currentDatabaseId) {
            await this.databaseController.closeDatabase(this.currentDatabaseId);
            this.currentDatabaseId = null;
        }
    }

    /**
     * 
     * @param {string} namespace
     * @param {string} scriptId
     * @param {string} saveFile
     * @param {any} [metadata] Arbitrary JSON metadata to store with the save.
     */
    async saveCurrentDatabase(namespace, scriptId, saveFile, metadata) {
        if (!this.currentDatabaseId) {
            throw new Error("No database is currently loaded. Cannot save.");
        }
        await this.databaseController.saveDatabaseAsSaveFile(this.currentDatabaseId, namespace, scriptId, saveFile, metadata);
    }

    /**
     * Iterate to rebuild missing or outdated memory embeddings. Each completed chunk
     * reports its one-based index and the initial number of chunks for the target model.
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {AbortSignal} [signal]
     * @returns {AsyncGenerator<{current: number, outOf: number, targetEmbedding: string}, void>}
     */
    async *rebuildMemoryEmbeddings(signal) {

    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {DEObject} deObject
     * @returns {Promise<void>}
     */
    async setDEObject(deObject) {

    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string[]} scriptOrder 
     * @returns {Promise<void>}
     */
    async setScriptOrder(scriptOrder) {

    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @return {Promise<DEObject | null>}
     */
    async getDEObject() {
        return null; // Placeholder: Implement logic to retrieve the DEObject from the database.
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @returns {Promise<string[] | null>}
     */
    async getScriptOrder() {
        return null; // Placeholder: Implement logic to retrieve the script order from the database.
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} conversationId 
     * @returns {Promise<DEConversation|null>}
     */
    async getConversation(conversationId) {
        return null; // Placeholder: Implement logic to retrieve a conversation from the database.
    }

    /**
     * @param {DECollectiveMemoryInput} memory
     * @param {{ noEmbedding?: boolean }} [options]
     * @returns {Promise<string>}
     */
    async createCollectiveMemory(memory, options) {
        throw new Error("Collective memory creation is not implemented.");
    }

    /**
     * @param {string} memoryId
     * @param {Partial<Omit<DECollectiveMemory, "memoryId">>} memory
     * @param {{ noEmbedding?: boolean }} [options]
     * @returns {Promise<void>}
     */
    async updateCollectiveMemory(memoryId, memory, options) {
        throw new Error("Collective memory updates are not implemented.");
    }

    /**
     * @param {string} memoryId
     * @param {DEIndividualMemoryBase} personalization
     * @returns {Promise<void>}
     */
    async assignMemoryToCharacter(memoryId, personalization) {
        throw new Error("Memory assignment is not implemented.");
    }

    /**
     * @param {string} memoryId
     * @param {DEIndividualMemoryUpdate} personalization
     * @returns {Promise<void>}
     */
    async updateAssignedMemoryToCharacter(memoryId, personalization) {
        throw new Error("Memory assignment updates are not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} charId
     * @param {DEDatabaseIndividualSearchOptions} options
     * @returns {Promise<DEDatabaseSearchResult<DEDatabaseIndividualMemorySearchResult>>}
     */
    async searchIndividualMemory(charId, options) {
        throw new Error("Individual memory search is not implemented.");
    }

    /**
     * @param {string} charId
     * @param {DEDatabaseIndividualCountOptions} options
     * @returns {Promise<{ count: number }>}
     */
    async searchIndividualMemoryCountOnly(charId, options) {
        throw new Error("Individual memory counting is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {DEDatabaseSearchOptions} options
     * @returns {Promise<DEDatabaseSearchResult<DEDatabaseCollectiveMemorySearchResult>>}
     */
    async searchCollectiveMemory(options) {
        throw new Error("Collective memory search is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * Return matching location snapshots from conversations charId participated in,
     * including the locations of other participants. Match the recorded location or slot
     * name, ignoring case, accents, punctuation and spacing. Empty normalized searches
     * return no matches. Results are newest first, one row per conversation and participant;
     * repeated locations are retained with their source conversation and participant IDs.
     * @param {string} charId
     * @param {string} locationOrSlotName
     * @returns {Promise<DEConversationLocationMatch[]>}
     */
    async getPossibleLocationsCharKnowsAlikeTo(charId, locationOrSlotName) {
        return [];
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} messageId 
     * @returns {Promise<DEConversationMessage|null>}
     */
    async getConversationMessage(messageId) {
        return null; // Placeholder: Implement logic to retrieve a conversation message from the database.
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {Omit<DEConversation, "id">} conversation 
     * @returns {Promise<DEConversation>}
     */
    async newConversation(conversation) {
        // Placeholder: Implement logic to create a new conversation in the database.
        // @ts-ignore
        return null;
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * Append a new message with isProcessingSideEffects set to true.
     * @param {string} conversationId
     * @param {Omit<DEConversationMessage, "id" | "isProcessingSideEffects">} message
     * @returns {Promise<DEConversationMessage|null>}
     */
    async newConversationMessage(conversationId, message) {
        // Placeholder: Implement logic to create a new conversation message in the database.
        // @ts-ignore
        return null;
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * Update supplied conversation fields while preserving its ID and messages.
     * @param {string} conversationId
     * @param {Partial<Omit<DEConversation, "id" | "messages">>} conversation
     * @returns {Promise<DEConversation|null>}
     */
    async updateConversation(conversationId, conversation) {
        return null;
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * Update supplied fields while preserving the message's ID and insertion order.
     * Completed messages cannot be modified; return null if an update is refused.
     * @param {string} messageId
     * @param {Partial<Omit<DEConversationMessage, "id">>} message
     * @returns {Promise<DEConversationMessage|null>}
     */
    async updateConversationMessage(messageId, message) {
        return null;
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * Finalize timing for all untimed messages, including those with completed side effects.
     * Only duration, endTime and untimed are changed. Requires an active transaction.
     * @param {DETimeDescription} time
     * @returns {Promise<void>}
     */
    async timeUntimedConversationMessages(time) {

    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * Begin a new transaction. Only one transaction may be active at a time.
     * Throws if a transaction is already active.
     * @returns {Promise<void>}
     */
    async newTransaction() {

    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * Commit the active transaction. Throws if no transaction is active.
     * @returns {Promise<void>}
     */
    async commitTransaction() {

    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * Roll back the active transaction. Throws if no transaction is active.
     * @returns {Promise<void>}
     */
    async rollbackTransaction() {

    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @returns {boolean}
     */
    hasActiveTransaction() {
        return false;
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * Serialize a character perspective snapshot and return its new storage ID.
     * @param {DEPerspective} perspective
     * @param {boolean} deleteAllPrevious Remove earlier snapshots for this observer.
     * @returns {Promise<string>}
     */
    async storePerspective(perspective, deleteAllPrevious) {
        // Placeholder: Implement logic to store a character perspective snapshot.
        // @ts-ignore
        return null;
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * Retrieve a stored character perspective snapshot by its ID.
     * @param {string} perspectiveId
     * @returns {Promise<DEPerspective | null>}
     */
    async getPerspectiveById(perspectiveId) {
        return null; // Placeholder: Implement logic to retrieve a character perspective snapshot.
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * Return this observer's most recently stored snapshot, or null if absent.
     * @param {string} charId
     * @returns {Promise<DEPerspective | null>}
     */
    async getLastPerspectiveOfCharacter(charId) {
        return null;
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} characterId
     * @returns {Promise<DECharacterPlacement | null>}
     */
    async getCharacterPlacement(characterId) {
        throw new Error("Character placement is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} characterId
     * @returns {Promise<DELocationAndLocationSlot>}
     */
    async getCharacterLocationAndLocationSlot(characterId) {
        throw new Error("Character placement is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} locationId
     * @returns {Promise<string[]>}
     */
    async getAllCharactersAtLocation(locationId) {
        throw new Error("Character placement is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} locationId
     * @param {string} slotId
     * @returns {Promise<string[]>}
     */
    async getAllCharactersAtLocationSlot(locationId, slotId) {
        throw new Error("Character placement is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @returns {Promise<string[]>}
     */
    async getUnplacedCharacters() {
        throw new Error("Character placement is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} itemId
     * @returns {Promise<DECharacterPosition[]>}
     */
    async getCharactersInside(itemId) {
        throw new Error("Character placement is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} itemId
     * @returns {Promise<DECharacterPosition[]>}
     */
    async getCharactersOnTop(itemId) {
        throw new Error("Character placement is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} characterId
     * @returns {Promise<DECharacterPosition[]>}
     */
    async getCharactersCarriedByCharacter(characterId) {
        throw new Error("Character placement is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string[]} itemIds
     * @returns {Promise<DEItemOccupant[]>}
     */
    async getCharactersOnItems(itemIds) {
        throw new Error("Character placement is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} characterId
     * @param {string} itemId
     * @param {string | null} [relativePosition]
     * @returns {Promise<void>}
     */
    async moveCharacterInsideItem(characterId, itemId, relativePosition) {
        throw new Error("Character placement is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} characterId
     * @param {string} itemId
     * @param {string | null} [relativePosition]
     * @returns {Promise<void>}
     */
    async moveCharacterOnTopOfItem(characterId, itemId, relativePosition) {
        throw new Error("Character placement is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} characterId
     * @param {string} carrierId
     * @param {string | null} [relativePosition]
     * @returns {Promise<void>}
     */
    async moveCharacterCarriedByCharacter(characterId, carrierId, relativePosition) {
        throw new Error("Character placement is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} characterId
     * @param {string} locationId
     * @param {string} slotId
     * @returns {Promise<void>}
     */
    async moveCharacterToLocationSlot(characterId, locationId, slotId) {
        throw new Error("Character placement is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} characterId
     * @returns {Promise<void>}
     */
    async moveCharacterToUnplaced(characterId) {
        throw new Error("Character placement is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {Omit<DEItem, "id">} item
     * @returns {Promise<DEItem>}
     */
    async newItem(item) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} itemId
     * @returns {Promise<Array<{ item: DEItem, placement: DEItemPlacement }>>}
     */
    async getItemPath(itemId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string[]} itemIds
     * @returns {Promise<Array<{ item: DEItem, parentId: string, relation: "containing" | "ontop" }>>}
     */
    async getItemDescendants(itemIds) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} itemId
     * @returns {Promise<DEItem | null>}
     */
    async getItem(itemId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} itemId
     * @returns {Promise<DELocationAndLocationSlot>}
     */
    async getItemLocationAndLocationSlot(itemId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} charId
     * @returns {Promise<DEItem[]>}
     */
    async getWearingItems(charId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} charId
     * @returns {Promise<DEItem[]>}
     */
    async getCarryingItems(charId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} itemId
     * @returns {Promise<DEItem[]>}
     */
    async getItemsInsideOfItem(itemId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} itemId
     * @returns {Promise<DEItem[]>}
     */
    async getItemsOnTopOfItem(itemId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} locationId
     * @returns {Promise<DEItem[]>}
     */
    async getItemsAtLocation(locationId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} locationId
     * @param {string} slotId
     * @returns {Promise<DEItem[]>}
     */
    async getItemsDirectlyAtLocationSlot(locationId, slotId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} locationId
     * @param {string} slotId
     * @returns {Promise<DEItem[]>}
     */
    async getItemsAtLocationSlot(locationId, slotId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} itemId
     * @param {string} charId
     * @returns {Promise<void>}
     */
    async moveItemToBeCarriedByCharacter(itemId, charId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} itemId
     * @param {string} charId
     * @returns {Promise<void>}
     */
    async moveItemToBeWornByCharacter(itemId, charId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} itemId
     * @param {string} locationId
     * @param {string} slotId
     * @returns {Promise<void>}
     */
    async moveItemToLocationSlot(itemId, locationId, slotId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} itemId
     * @param {string} topOfItemId
     * @returns {Promise<void>}
     */
    async moveItemToBeOnTopOfItem(itemId, topOfItemId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} itemId
     * @param {string} insideOfItemId
     * @returns {Promise<void>}
     */
    async moveItemToBeInsideOfItem(itemId, insideOfItemId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} itemId
     * @param {Partial<Omit<DEItem, "id">>} item
     * @returns {Promise<DEItem | null>}
     */
    async updateItem(itemId, item) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} itemId
     * @returns {Promise<void>}
     */
    async destroyItem(itemId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @returns {Promise<DEItem[]>}
     */
    async getUnplacedItems() {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} itemId
     * @returns {Promise<void>}
     */
    async moveItemToUnplaced(itemId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * // OVERRIDE THIS FUNCTION IN SUBCLASSES TO PROVIDE ACTUAL FUNCTIONALITY
     * @param {string} itemId
     * @returns {Promise<void>}
     */
    async destroyRecursive(itemId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * @returns {DEDatabase}
     */
    getDatabaseForDEObject() {
        return {
            getCharacterPlacement: this.getCharacterPlacement.bind(this),
            getCharacterLocationAndLocationSlot: this.getCharacterLocationAndLocationSlot.bind(this),
            getAllCharactersAtLocation: this.getAllCharactersAtLocation.bind(this),
            getAllCharactersAtLocationSlot: this.getAllCharactersAtLocationSlot.bind(this),
            getUnplacedCharacters: this.getUnplacedCharacters.bind(this),
            getCharactersInside: this.getCharactersInside.bind(this),
            getCharactersOnTop: this.getCharactersOnTop.bind(this),
            getCharactersCarriedByCharacter: this.getCharactersCarriedByCharacter.bind(this),
            getCharactersOnItems: this.getCharactersOnItems.bind(this),
            moveCharacterInsideItem: this.moveCharacterInsideItem.bind(this),
            moveCharacterOnTopOfItem: this.moveCharacterOnTopOfItem.bind(this),
            moveCharacterCarriedByCharacter: this.moveCharacterCarriedByCharacter.bind(this),
            moveCharacterToLocationSlot: this.moveCharacterToLocationSlot.bind(this),
            moveCharacterToUnplaced: this.moveCharacterToUnplaced.bind(this),
            newItem: this.newItem.bind(this),
            getItemPath: this.getItemPath.bind(this),
            getItemDescendants: this.getItemDescendants.bind(this),
            getItem: this.getItem.bind(this),
            getItemLocationAndLocationSlot: this.getItemLocationAndLocationSlot.bind(this),
            getUnplacedItems: this.getUnplacedItems.bind(this),
            moveItemToUnplaced: this.moveItemToUnplaced.bind(this),
            getWearingItems: this.getWearingItems.bind(this),
            getCarryingItems: this.getCarryingItems.bind(this),
            getItemsInsideOfItem: this.getItemsInsideOfItem.bind(this),
            getItemsOnTopOfItem: this.getItemsOnTopOfItem.bind(this),
            getItemsAtLocation: this.getItemsAtLocation.bind(this),
            getItemsAtLocationSlot: this.getItemsAtLocationSlot.bind(this),
            getItemsDirectlyAtLocationSlot: this.getItemsDirectlyAtLocationSlot.bind(this),
            moveItemToBeCarriedByCharacter: this.moveItemToBeCarriedByCharacter.bind(this),
            moveItemToBeWornByCharacter: this.moveItemToBeWornByCharacter.bind(this),
            moveItemToLocationSlot: this.moveItemToLocationSlot.bind(this),
            moveItemToBeOnTopOfItem: this.moveItemToBeOnTopOfItem.bind(this),
            moveItemToBeInsideOfItem: this.moveItemToBeInsideOfItem.bind(this),
            updateItem: this.updateItem.bind(this),
            destroyRecursive: this.destroyRecursive.bind(this),
            destroyItem: this.destroyItem.bind(this),
            createCollectiveMemory: this.createCollectiveMemory.bind(this),
            updateCollectiveMemory: this.updateCollectiveMemory.bind(this),
            assignMemoryToCharacter: this.assignMemoryToCharacter.bind(this),
            updateAssignedMemoryToCharacter: this.updateAssignedMemoryToCharacter.bind(this),
            searchIndividualMemory: this.searchIndividualMemory.bind(this),
            searchIndividualMemoryCountOnly: this.searchIndividualMemoryCountOnly.bind(this),
            searchCollectiveMemory: this.searchCollectiveMemory.bind(this),
            getConversation: this.getConversation.bind(this),
            getPossibleLocationsCharKnowsAlikeTo: this.getPossibleLocationsCharKnowsAlikeTo.bind(this),
            getConversationMessage: this.getConversationMessage.bind(this),
            newConversation: this.newConversation.bind(this),
            newConversationMessage: this.newConversationMessage.bind(this),
            updateConversation: this.updateConversation.bind(this),
            updateConversationMessage: this.updateConversationMessage.bind(this),
            timeUntimedConversationMessages: this.timeUntimedConversationMessages.bind(this),
            storePerspective: this.storePerspective.bind(this),
            getPerspectiveById: this.getPerspectiveById.bind(this),
            getLastPerspectiveOfCharacter: this.getLastPerspectiveOfCharacter.bind(this),
            newTransaction: this.newTransaction.bind(this),
            commitTransaction: this.commitTransaction.bind(this),
            rollbackTransaction: this.rollbackTransaction.bind(this),
            hasActiveTransaction: this.hasActiveTransaction.bind(this),
        }
    }
}
