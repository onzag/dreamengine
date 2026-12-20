/**
 * @typedef {Object} BaseDatabaseController
 * @property {() => Promise<string>} newDatabase
 * @property {(id: string, namespace: string, blockId: string) => Promise<DEMemoryBlock>} importMemoryBlock
 * @property {(namespace: string, blockId: string) => Promise<string>} loadMemoryBlock
 * @property {(namespace: string, scriptId: string, saveId: string) => Promise<string>} loadSaveFile
 * @property {(id: string, namespace: string, scriptId: string, saveId: string, metadata?: any) => Promise<void>} saveDatabaseAsSaveFile
 * @property {(id: string) => Promise<void>} closeDatabase
 * @property {(id: string, query: string, params?: any[]) => Promise<any[]>} runQuery
 */

/** @typedef {import('../inference/base.js').BaseInferenceAdapter} BaseInferenceAdapter */

export class BaseDataManager {
    /**
     * @param {BaseDatabaseController} databaseController
     * @param {() => BaseInferenceAdapter | null} getInferenceAdapter
     */
    constructor(databaseController, getInferenceAdapter) {
        /** @type {BaseDatabaseController} */
        this.databaseController = databaseController;
        /** @type {string | null} */
        this.currentDatabaseId = null;
        /** @type {() => BaseInferenceAdapter | null} */
        this.getInferenceAdapter = getInferenceAdapter;
        /** @type {() => DEObject | null} */
        this.getLiveDE = () => null;
    }

    /**
     * Return general conversational embeddings in input order.
     * @param {string[]} texts
     * @returns {Promise<number[][]>}
     */
    async getEmbedding(texts) {
        if (texts.length === 0) return [];
        const adapter = this.getInferenceAdapter();
        if (!adapter) throw new Error("No inference adapter is currently configured.");
        return adapter.getEmbeddingFor(texts);
    }

    #openingDatabase = false;

    /** @param {() => Promise<string>} open @param {"creating" | "loading"} action */
    async #openDatabase(open, action) {
        if (this.currentDatabaseId || this.#openingDatabase) {
            throw new Error(`A database is already loaded. Close it before ${action} a new one.`);
        }
        this.#openingDatabase = true;
        try {
            this.currentDatabaseId = await open();
        } finally {
            this.#openingDatabase = false;
        }
    }

    async newDatabase() {
        await this.#openDatabase(() => this.databaseController.newDatabase(), "creating");
    }

    /**
     * @param {string} namespace
     * @param {string} scriptId
     * @param {string} saveId
     */
    async loadSaveFile(namespace, scriptId, saveId) {
        await this.#openDatabase(() => this.databaseController.loadSaveFile(namespace, scriptId, saveId), "loading");
    }

    /** @param {string} namespace @param {string} blockId */
    async loadMemoryBlock(namespace, blockId) {
        await this.#openDatabase(() => this.databaseController.loadMemoryBlock(namespace, blockId), "loading");
    }

    /** @type {Map<string, Promise<DEMemoryBlock>>} */
    #pendingMemoryImports = new Map();

    /**
     * @param {string} namespace
     * @param {string} blockId
     * @returns {Promise<DEMemoryBlock>}
     */
    importMemoryBlock(namespace, blockId) {
        const id = this.currentDatabaseId;
        if (!id) return Promise.reject(new Error("No database is currently loaded."));
        const key = JSON.stringify([id, namespace, blockId]);
        const pending = this.#pendingMemoryImports.get(key);
        if (pending) return pending;

        const request = this.performMemoryBlockImport(id, namespace, blockId)
            .finally(() => this.#pendingMemoryImports.delete(key));
        this.#pendingMemoryImports.set(key, request);
        return request;
    }

    /** @protected @param {string} id @param {string} namespace @param {string} blockId */
    async performMemoryBlockImport(id, namespace, blockId) {
        return this.databaseController.importMemoryBlock(id, namespace, blockId);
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
     * @param {string} saveId
     * @param {any} [metadata] Arbitrary JSON metadata to store with the save.
     */
    async saveCurrentDatabase(namespace, scriptId, saveId, metadata) {
        if (!this.currentDatabaseId) {
            throw new Error("No database is currently loaded. Cannot save.");
        }
        await this.databaseController.saveDatabaseAsSaveFile(this.currentDatabaseId, namespace, scriptId, saveId, metadata);
    }

    /**
     * @param {DEObject} deObject
     * @returns {Promise<void>}
     */
    async setDEObject(deObject) {

    }

    /**
     * @param {string[]} scriptOrder 
     * @returns {Promise<void>}
     */
    async setScriptOrder(scriptOrder) {

    }

    /**
     * @return {Promise<DEObject | null>}
     */
    async getDEObject() {
        return null; // Placeholder: Implement logic to retrieve the DEObject from the database.
    }

    /**
     * 
     * @returns {Promise<string[] | null>}
     */
    async getScriptOrder() {
        return null; // Placeholder: Implement logic to retrieve the script order from the database.
    }

    /**
     * 
     * @param {string} conversationId 
     * @returns {Promise<DEConversation|null>}
     */
    async getConversation(conversationId) {
        return null; // Placeholder: Implement logic to retrieve a conversation from the database.
    }

    /**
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
     * @param {string} messageId 
     * @returns {Promise<DEConversationMessage|null>}
     */
    async getConversationMessage(messageId) {
        return null; // Placeholder: Implement logic to retrieve a conversation message from the database.
    }

    /**
     * @param {Omit<DEConversation, "id">} conversation 
     * @returns {Promise<DEConversation>}
     */
    async newConversation(conversation) {
        // Placeholder: Implement logic to create a new conversation in the database.
        // @ts-ignore
        return null;
    }

    /**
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
     * Update supplied conversation fields while preserving its ID and messages.
     * @param {string} conversationId
     * @param {Partial<Omit<DEConversation, "id" | "messages">>} conversation
     * @returns {Promise<DEConversation|null>}
     */
    async updateConversation(conversationId, conversation) {
        return null;
    }

    /**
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
     * Finalize timing for all untimed messages, including those with completed side effects.
     * Only duration, endTime and untimed are changed. Requires an active transaction.
     * @param {DETimeDescription} time
     * @returns {Promise<void>}
     */
    async timeUntimedConversationMessages(time) {

    }

    /**
     * Begin a new transaction. Only one transaction may be active at a time.
     * Throws if a transaction is already active.
     * @returns {Promise<void>}
     */
    async newTransaction() {

    }

    /**
     * Commit the active transaction. Throws if no transaction is active.
     * @returns {Promise<void>}
     */
    async commitTransaction() {

    }

    /**
     * Roll back the active transaction. Throws if no transaction is active.
     * @returns {Promise<void>}
     */
    async rollbackTransaction() {

    }

    /**
     * @returns {boolean}
     */
    hasActiveTransaction() {
        return false;
    }

    /**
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
     * Retrieve a stored character perspective snapshot by its ID.
     * @param {string} perspectiveId
     * @returns {Promise<DEPerspective | null>}
     */
    async getPerspectiveById(perspectiveId) {
        return null; // Placeholder: Implement logic to retrieve a character perspective snapshot.
    }

    /**
     * Return this observer's most recently stored snapshot, or null if absent.
     * @param {string} charId
     * @returns {Promise<DEPerspective | null>}
     */
    async getLastPerspectiveOfCharacter(charId) {
        return null;
    }

    /** @param {string} characterId @returns {Promise<DECharacterPlacement | null>} */
    async getCharacterPlacement(characterId) {
        throw new Error("Character placement is not implemented.");
    }

    /** @param {string} characterId @returns {Promise<DELocationAndLocationSlot>} */
    async getCharacterLocationAndLocationSlot(characterId) {
        throw new Error("Character placement is not implemented.");
    }

    /** @param {string} locationId @returns {Promise<string[]>} */
    async getAllCharactersAtLocation(locationId) {
        throw new Error("Character placement is not implemented.");
    }

    /** @param {string} locationId @param {string} slotId @returns {Promise<string[]>} */
    async getAllCharactersAtLocationSlot(locationId, slotId) {
        throw new Error("Character placement is not implemented.");
    }

    /**  @returns {Promise<string[]>} */
    async getUnplacedCharacters() {
        throw new Error("Character placement is not implemented.");
    }

    /** @param {string} itemId @returns {Promise<DECharacterPosition[]>} */
    async getCharactersInside(itemId) {
        throw new Error("Character placement is not implemented.");
    }

    /** @param {string} itemId @returns {Promise<DECharacterPosition[]>} */
    async getCharactersOnTop(itemId) {
        throw new Error("Character placement is not implemented.");
    }

    /** @param {string} characterId @returns {Promise<DECharacterPosition[]>} */
    async getCharactersCarriedByCharacter(characterId) {
        throw new Error("Character placement is not implemented.");
    }

    /** @param {string[]} itemIds @returns {Promise<DEItemOccupant[]>} */
    async getCharactersOnItems(itemIds) {
        throw new Error("Character placement is not implemented.");
    }

    /** @param {string} characterId @param {string} itemId @param {string | null} [relativePosition] @returns {Promise<void>} */
    async moveCharacterInsideItem(characterId, itemId, relativePosition) {
        throw new Error("Character placement is not implemented.");
    }

    /** @param {string} characterId @param {string} itemId @param {string | null} [relativePosition] @returns {Promise<void>} */
    async moveCharacterOnTopOfItem(characterId, itemId, relativePosition) {
        throw new Error("Character placement is not implemented.");
    }

    /** @param {string} characterId @param {string} carrierId @param {string | null} [relativePosition] @returns {Promise<void>} */
    async moveCharacterCarriedByCharacter(characterId, carrierId, relativePosition) {
        throw new Error("Character placement is not implemented.");
    }

    /** @param {string} characterId @param {string} locationId @param {string} slotId @returns {Promise<void>} */
    async moveCharacterToLocationSlot(characterId, locationId, slotId) {
        throw new Error("Character placement is not implemented.");
    }

    /** @param {string} characterId @returns {Promise<void>} */
    async moveCharacterToUnplaced(characterId) {
        throw new Error("Character placement is not implemented.");
    }

    /**
     * @param {Omit<DEItem, "id">} item
     * @returns {Promise<DEItem>}
     */
    async newItem(item) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * @param {string} itemId
     * @returns {Promise<Array<{ item: DEItem, placement: DEItemPlacement }>>}
     */
    async getItemPath(itemId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * @param {string[]} itemIds
     * @returns {Promise<Array<{ item: DEItem, parentId: string, relation: "containing" | "ontop" }>>}
     */
    async getItemDescendants(itemIds) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * @param {string} itemId
     * @returns {Promise<DEItem | null>}
     */
    async getItem(itemId) {
        throw new Error("Item storage is not implemented.");
    }

    /** @param {string} itemId @returns {Promise<DELocationAndLocationSlot>} */
    async getItemLocationAndLocationSlot(itemId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * @param {string} charId
     * @returns {Promise<DEItem[]>}
     */
    async getWearingItems(charId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * @param {string} charId
     * @returns {Promise<DEItem[]>}
     */
    async getCarryingItems(charId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * @param {string} itemId
     * @returns {Promise<DEItem[]>}
     */
    async getItemsInsideOfItem(itemId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * @param {string} itemId
     * @returns {Promise<DEItem[]>}
     */
    async getItemsOnTopOfItem(itemId) {
        throw new Error("Item storage is not implemented.");
    }

    /** @param {string} locationId @returns {Promise<DEItem[]>} */
    async getItemsAtLocation(locationId) {
        throw new Error("Item storage is not implemented.");
    }

    /** @param {string} locationId @param {string} slotId @returns {Promise<DEItem[]>} */
    async getItemsDirectlyAtLocationSlot(locationId, slotId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * @param {string} locationId
     * @param {string} slotId
     * @returns {Promise<DEItem[]>}
     */
    async getItemsAtLocationSlot(locationId, slotId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * @param {string} itemId
     * @param {string} charId
     * @returns {Promise<void>}
     */
    async moveItemToBeCarriedByCharacter(itemId, charId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * @param {string} itemId
     * @param {string} charId
     * @returns {Promise<void>}
     */
    async moveItemToBeWornByCharacter(itemId, charId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * @param {string} itemId
     * @param {string} locationId
     * @param {string} slotId
     * @returns {Promise<void>}
     */
    async moveItemToLocationSlot(itemId, locationId, slotId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * @param {string} itemId
     * @param {string} topOfItemId
     * @returns {Promise<void>}
     */
    async moveItemToBeOnTopOfItem(itemId, topOfItemId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * @param {string} itemId
     * @param {string} insideOfItemId
     * @returns {Promise<void>}
     */
    async moveItemToBeInsideOfItem(itemId, insideOfItemId) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * @param {string} itemId
     * @param {Partial<Omit<DEItem, "id">>} item
     * @returns {Promise<DEItem | null>}
     */
    async updateItem(itemId, item) {
        throw new Error("Item storage is not implemented.");
    }

    /**
     * @param {string} itemId
     * @returns {Promise<void>}
     */
    async destroyItem(itemId) {
        throw new Error("Item storage is not implemented.");
    }

    /** @returns {Promise<DEItem[]>} */
    async getUnplacedItems() {
        throw new Error("Item storage is not implemented.");
    }

    /** @param {string} itemId @returns {Promise<void>} */
    async moveItemToUnplaced(itemId) {
        throw new Error("Item storage is not implemented.");
    }

    /** @param {string} itemId @returns {Promise<void>} */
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
