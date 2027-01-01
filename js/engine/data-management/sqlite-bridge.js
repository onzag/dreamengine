import { extractTextFromNarration } from "../util/narration-and-dialogue.js";
import { BaseDataManager } from "./base.js";
import { buildMemorySearch, collectiveResult, embeddingRules, filterByNLI, individualResult, contactContent, isContactMemory } from "./sqlite-search-query-builder.js";

const embeddingQueryBatchSize = 128;

// Preserve BigInts nested in saves, messages and perspectives across JSON transports.
/** @param {unknown} value */
function stringifyDocument(value) {
    return JSON.stringify(value, (_, item) => {
        if (typeof item === "bigint") return { $bigint: item.toString() };
        // Escape a script's own single-key object if it uses our marker.
        if (item && typeof item === "object" && "$bigint" in item && Object.keys(item).length === 1) {
            return { $bigint: [item.$bigint] };
        }
        return item;
    });
}

/** @param {string} document */
function parseDocument(document) {
    return JSON.parse(document, (_, item) => {
        if (item && typeof item === "object" && "$bigint" in item && Object.keys(item).length === 1) {
            return Array.isArray(item.$bigint) ? { $bigint: item.$bigint[0] } : BigInt(item.$bigint);
        }
        return item;
    });
}

// Bind decimal text so SQLite's INTEGER affinity receives all 64 bits over the web API.
/** @param {bigint} seconds */
function sqlSeconds(seconds) {
    if (typeof seconds !== "bigint" || BigInt.asIntN(64, seconds) !== seconds) {
        throw new RangeError("Expected whole seconds in the signed 64-bit range.");
    }
    return seconds.toString();
}

/** @param {number[]} vector */
function encodeEmbedding(vector) {
    const bytes = new Uint8Array(vector.length * 4);
    const view = new DataView(bytes.buffer);
    for (const [index, value] of vector.entries()) {
        view.setFloat32(index * 4, value, true);
    }
    return bytes;
}

/** @param {Uint8Array} bytes */
function decodeEmbedding(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return Array.from({ length: bytes.byteLength / 4 }, (_, index) => view.getFloat32(index * 4, true));
}

/** @type {Record<string, "text" | "boolean" | "json">} */
const conversationFields = {
    participants: "json",
    previousConversationIdsPerParticipant: "json",
    nextConversationIdsPerParticipant: "json",
    locations: "json",
    communicators: "json",
    startTime: "json",
    endTime: "json",
    pseudoConversation: "boolean",
    bondsAtStart: "json",
    bondsAtEnd: "json",
    pseudoConversationSummary: "text",
    metadata: "json",
};

/** @type {Record<string, "text" | "boolean" | "json">} */
const messageFields = {
    characterId: "text",
    isCharacter: "boolean",
    isRejectedMessage: "boolean",
    isStoryMasterMessage: "boolean",
    content: "json",
    hiddenContent: "text",
    startTime: "json",
    duration: "json",
    endTime: "json",
    untimed: "boolean",
    isProcessingSideEffects: "boolean",
    canOnlyBeSeenByCharacters: "json",
    perspectiveMessageByCharacterId: "json",
    perspectiveByCharacterId: "json",
    emotion: "text",
    emotionalRange: "json",
    metadata: "json",
};

/** @param {string} name */
function normalizeSearchName(name) {
    return name.normalize("NFKD").toLowerCase().replace(/[\p{M}]/gu, "").replace(/[^\p{L}\p{N}]/gu, "");
}

/** @param {typeof messageFields} fields */
function columnDefinitions(fields) {
    return Object.entries(fields).map(([name, type]) => {
        if (type === "boolean") return `${name} INTEGER CHECK (${name} IN (0, 1))`;
        if (type === "json") return `${name} TEXT CHECK (${name} IS NULL OR json_valid(${name}))`;
        return `${name} TEXT`;
    }).join(",\n");
}

/** @param {typeof messageFields} fields @param {Record<string, any>} value */
function fieldValues(fields, value) {
    return Object.entries(fields).map(([name, type]) => {
        const item = value[name];
        if (item == null) return null;
        if (type === "json") return stringifyDocument(item);
        if (type === "boolean") return item ? 1 : 0;
        return item;
    });
}

/**
 * @param {typeof messageFields} fields
 * @param {Record<string, any>} row
 * @param {string} [prefix]
 * @returns {any}
 */
function readFields(fields, row, prefix) {
    /** @type {Record<string, any>} */
    const value = prefix ? { id: prefix + row.id } : {};
    for (const [name, type] of Object.entries(fields)) {
        const item = row[name];
        if (name === "hiddenContent" && item === null) continue;
        value[name] = item === null ? null : (
            type === "json" ? parseDocument(item) : type === "boolean" ? Boolean(item) : item
        );
    }
    return value;
}

/** @param {string} value @param {string} prefix @returns {number | null} */
function numericId(value, prefix) {
    if (typeof value !== "string" || !value.startsWith(prefix)) return null;
    const digits = value.slice(prefix.length);
    if (!/^[1-9][0-9]*$/.test(digits)) return null;
    const id = Number(digits);
    return Number.isSafeInteger(id) ? id : null;
}

// Walk only parent edges. An item and a character may share the same ID.
/** @param {string} seed */
function ancestry(seed) {
    return `WITH RECURSIVE path(origin, kind, id, relation, target, slot) AS (
        ${seed}
        UNION ALL
        SELECT path.origin, 'item', i.id, i.relation, i.target, i.slot
        FROM path JOIN engine_items i ON i.id = path.target WHERE path.relation IN ('containing','ontop')
        UNION ALL
        SELECT path.origin, 'character', c.id, c.relation, c.target, c.slot
        FROM path JOIN engine_character_placements c ON c.id = path.target WHERE path.relation IN ('carrying','wearing')
    )`;
}
const itemSeed = "SELECT id, 'item', id, relation, target, slot FROM engine_items";
const characterSeed = "SELECT id, 'character', id, relation, target, slot FROM engine_character_placements";

/** @param {"character" | "item"} kind */
function locationQuery(kind) {
    return ancestry((kind === "item" ? itemSeed : characterSeed) + " WHERE id = ?") +
        " SELECT target, slot FROM path WHERE relation IN ('slot','unplaced')";
}

// Only walk upward from characters. Looking up people should never traverse every item.
// Use an equality predicate for slot queries so SQLite can use the whole placement index.
/** @param {string} locationId @param {string|null} slotId */
function locationScope(locationId, slotId) {
    const where = "relation = 'slot' AND target = ?" + (slotId === null ? "" : " AND slot = ?");
    const params = slotId === null ? [locationId] : [locationId, slotId];
    const characters = ancestry(characterSeed) + `, present(id) AS (SELECT origin FROM path WHERE ${where})`;
    return { where, params, characters };
}

const itemPathQuery = `WITH RECURSIVE path(id, relation, target, slot, depth) AS (
    SELECT id, relation, target, slot, 0 FROM engine_items WHERE id = ?
    UNION ALL
    SELECT p.id, p.relation, p.target, p.slot, path.depth + 1
    FROM path JOIN engine_items p ON p.id = path.target
    WHERE path.relation IN ('containing','ontop')
)`;

/** @param {any} row @returns {DEItem} */
function readItem(row) {
    return { ...parseDocument(row.document), id: row.id };
}

/** @param {any} row @returns {DEItemPlacement} */
function readPlacement({ relation, target, slot }) {
    if (relation === "slot") return { relation, locationId: target, slotId: slot };
    if (relation === "carrying" || relation === "wearing") return { relation, charId: target };
    if (relation === "unplaced") return { relation };
    return { relation, parentId: target };
}

/** @param {Record<string, any>} item */
function itemDocument(item) {
    if (["containing", "ontop", "containingCharacters", "ontopCharacters"].some(key => key in item)) {
        throw new Error("Place items and characters with the database move functions.");
    }
    const { id, ...fields } = item;
    return stringifyDocument(fields);
}

// TODO what we are doing now is the background_story memoryblock of sorts, to store the background story of a character
// this needs to get displayed in a getStory as the top of the content when ALL is used

const collectiveMemoryStatement = `CREATE TABLE IF NOT EXISTS collective_memory (
    memory_id INTEGER PRIMARY KEY,
    memory_type TEXT NOT NULL CHECK (memory_type IN ('belief', 'species-belief', 'event', 'biography', 'recap', 'species-contact', 'item-contact')),
    content_raw TEXT NOT NULL,
    embedding BLOB,
    embedding_model TEXT,
    concept_tags TEXT NOT NULL DEFAULT '[]' CHECK (json_type(concept_tags) = 'array'),
    involved_characters TEXT NOT NULL DEFAULT '[]' CHECK (json_type(involved_characters) = 'array'),
    location_id TEXT,
    location_slot_id TEXT,
    location_name TEXT,
    happened_time INTEGER CHECK (happened_time IS NULL OR typeof(happened_time) = 'integer'),
    relative_happened_time INTEGER CHECK (relative_happened_time IS NULL OR
        (typeof(relative_happened_time) = 'integer' AND relative_happened_time <= 0)),
    tags TEXT NOT NULL DEFAULT '[]' CHECK (json_type(tags) = 'array'),
    source_block_id TEXT,
    rareness REAL NOT NULL CHECK (rareness >= 0 AND rareness <= 1),
    intelligence REAL CHECK (intelligence BETWEEN 0 AND 1),
    CHECK ((memory_type IN ('species-contact', 'item-contact')) = (intelligence IS NULL)),
    CHECK (happened_time IS NULL OR relative_happened_time IS NULL),
    CHECK (CASE
        WHEN memory_type IN ('belief', 'species-belief') THEN 1
        WHEN memory_type IN ('species-contact', 'item-contact') THEN json_array_length(concept_tags) = 1
            AND json_type(concept_tags, '$[0]') = 'text' AND length(trim(json_extract(concept_tags, '$[0]'))) > 0
        ELSE json_array_length(concept_tags) = 0 END),
    CHECK (memory_type NOT IN ('biography', 'recap') OR
        (json_array_length(involved_characters) = 0 AND location_id IS NULL AND location_slot_id IS NULL AND location_name IS NULL)),
    CHECK (memory_type IN ('event', 'recap', 'species-contact', 'item-contact') OR (happened_time IS NULL AND relative_happened_time IS NULL)),
    CHECK (memory_type <> 'recap' OR happened_time IS NOT NULL OR relative_happened_time IS NOT NULL)
)`;

const memoryHoldersStatement = `CREATE TABLE IF NOT EXISTS collective_memory_holders (
    memory_id INTEGER NOT NULL REFERENCES collective_memory(memory_id) ON DELETE CASCADE,
    character_id TEXT NOT NULL,
    confidence REAL NOT NULL,
    acquired_from TEXT,
    learned_time INTEGER NOT NULL CHECK (typeof(learned_time) = 'integer'),
    learned_at TEXT NOT NULL,
    learned_at_location_id TEXT NOT NULL,
    level INTEGER NOT NULL CHECK (typeof(level) = 'integer' AND level BETWEEN 1 AND 5),
    PRIMARY KEY (memory_id, character_id)
)`;

export class SQLiteBridge extends BaseDataManager {
    // All engine reads and writes share the same ordered transaction queue.
    #operations = Promise.resolve();
    // Serialize cache access separately from the game database.
    #embeddingOperations = Promise.resolve();
    /** @type {string | null} */
    #embeddingCacheDatabaseId = null;
    /** @type {Map<string, any>} */
    #readCache = new Map();
    // A single user-facing transaction may be active at a time. Setters require it;
    // getters see its uncommitted changes because every query uses the same connection.
    #transactionActive = false;

    /**
     * @template T
     * @param {(id: string) => Promise<T>} operation
     * @returns {Promise<T>}
     */
    withDatabase(operation) {
        const id = this.currentDatabaseId;
        if (!id) {
            return Promise.reject(new Error("No database is currently loaded."));
        }
        const result = this.#operations.then(() => operation(id));
        // A failed operation must not prevent later operations from running.
        this.#operations = result.then(() => { }, () => { });
        return result;
    }

    /**
     * @template T
     * @param {(id: string) => Promise<T>} operation
     * @returns {Promise<T>}
     */
    async withEmbeddingCacheDatabase(operation) {
        const result = this.#embeddingOperations.then(async () => {
            // Open on first use so constructing the worker requires no database calls.
            if (!this.#embeddingCacheDatabaseId) {
                const id = await this.databaseController.getEmbeddingCacheDatabaseId();
                if (!id) throw new Error("Embedding cache database is unavailable.");
                this.#embeddingCacheDatabaseId = id;
            }
            return operation(this.#embeddingCacheDatabaseId);
        });
        // A failed operation must not prevent later operations from running.
        this.#embeddingOperations = result.then(() => { }, () => { });
        return result;
    }

    /**
     * Cache up to 32 recent reads, including misses. Check inside the database queue
     * so reads cannot skip earlier writes. Never share cached objects with callers.
     * @template T
     * @param {any[]} key
     * @param {(id: string) => Promise<T>} operation
     * @param {boolean} [requireTransaction=false] Fail unless the engine's transaction is active.
     * @returns {Promise<T>}
     */
    withCachedRead(key, operation, requireTransaction = false) {
        return this.withDatabase(async (id) => {
            if (requireTransaction && !this.#transactionActive) {
                throw new Error("A transaction must be active before reading the database.");
            }
            const cacheKey = stringifyDocument([id, ...key]);
            if (this.#readCache.has(cacheKey)) {
                const value = this.#readCache.get(cacheKey);
                // Refresh insertion order to evict the least recently used entry.
                this.#readCache.delete(cacheKey);
                this.#readCache.set(cacheKey, value);
                return structuredClone(value);
            }
            const value = await operation(id);
            // Keep the query result private, including on the first read.
            const result = structuredClone(value);
            this.#readCache.set(cacheKey, value);
            if (this.#readCache.size > 32) {
                const oldest = this.#readCache.keys().next();
                if (!oldest.done) this.#readCache.delete(oldest.value);
            }
            return result;
        });
    }

    /**
     * A cached read that, for consistency with writes, requires the engine's single
     * transaction to be active even though it performs no modification. The requirement
     * is enforced inside the database queue, so reads always observe the in-progress
     * transaction and never the realtime database.
     * @template T
     * @param {any[]} key
     * @param {(id: string) => Promise<T>} operation
     * @returns {Promise<T>}
     */
    withTransactionalRead(key, operation) {
        return this.withCachedRead(key, operation, true);
    }

    /**
     * Invalidate even on failure, since a nontransactional write may have succeeded
     * before an error reached the client.
     * @template T
     * @param {(id: string) => Promise<T>} operation
     * @returns {Promise<T>}
     */
    withWrite(operation) {
        return this.withDatabase(async (id) => {
            try {
                return await operation(id);
            } finally {
                this.#readCache.clear();
            }
        });
    }

    /**
     * Run a modification inside the caller's open transaction, failing if none is active.
     * The change is not persisted until commitTransaction; rollbackTransaction discards it.
     * @template T
     * @param {(id: string) => Promise<T>} operation
     * @returns {Promise<T>}
     */
    withTransactionalWrite(operation) {
        return this.withDatabase(async (id) => {
            if (!this.#transactionActive) {
                throw new Error("A transaction must be active before modifying the database.");
            }
            try {
                return await operation(id);
            } finally {
                // Uncommitted reads may now be stale; drop them so later reads re-query.
                this.#readCache.clear();
            }
        });
    }

    /**
     * Begin the single user-facing transaction. Modifications are only allowed while it is open.
     * @returns {Promise<void>}
     */
    async newTransaction() {
        return this.withDatabase(async (id) => {
            if (this.#transactionActive) {
                throw new Error("A transaction is already active.");
            }
            await this.databaseController.runQuery(id, "BEGIN TRANSACTION");
            this.#transactionActive = true;
        });
    }

    /**
     * Commit the active transaction, persisting every modification made since it began.
     * @returns {Promise<void>}
     */
    async commitTransaction() {
        return this.withDatabase(async (id) => {
            if (!this.#transactionActive) {
                throw new Error("No transaction is active to commit.");
            }
            try {
                await this.databaseController.runQuery(id, "COMMIT");
            } finally {
                this.#transactionActive = false;
                this.#readCache.clear();
            }
        });
    }

    /**
     * Roll back the active transaction, discarding every modification made since it began.
     * @returns {Promise<void>}
     */
    async rollbackTransaction() {
        return this.withDatabase(async (id) => {
            if (!this.#transactionActive) {
                throw new Error("No transaction is active to roll back.");
            }
            try {
                await this.databaseController.runQuery(id, "ROLLBACK");
            } finally {
                this.#transactionActive = false;
                this.#readCache.clear();
            }
        });
    }

    /**
     * @returns {boolean}
     */
    hasActiveTransaction() {
        return this.#transactionActive;
    }

    async closeCurrentDatabase() {
        if (!this.currentDatabaseId) {
            this.#readCache.clear();
            this.#transactionActive = false;
            return;
        }
        return this.withWrite(async () => {
            // Closing abandons any open transaction; clear the flag for the next database.
            await super.closeCurrentDatabase();
            this.#transactionActive = false;
        });
    }

    /** @param {string} id @param {"item"|"character"} kind @param {string} movingId
     * @param {DEItemPlacement["relation"]} relation @param {string|null} target @param {string|null} slot */
    async validateDestination(id, kind, movingId, relation, target, slot) {
        const DE = this.engine?.getDEObject();
        if (!DE) throw new Error("The engine is not currently running.");
        if (!movingId || typeof movingId !== "string" || (kind === "character" && DE && !Object.prototype.hasOwnProperty.call(DE.characters, movingId))) {
            throw new Error("Unknown " + kind + " " + movingId);
        }
        if (relation === "unplaced") return;
        if (!target || typeof target !== "string") throw new Error("Missing placement destination.");
        if (relation === "slot") {
            const slots = DE?.world.locations[target]?.slots;
            if (!slot || typeof slot !== "string" || (DE && (!slots || !Object.prototype.hasOwnProperty.call(slots, slot)))) {
                throw new Error("A valid location and slot are required.");
            }
            return;
        }
        const seed = relation === "containing" || relation === "ontop" ? itemSeed : characterSeed;
        const [path] = await this.databaseController.runQuery(id, ancestry(seed + " WHERE id = ?") +
            " SELECT COUNT(*) AS count, MAX(kind = ? AND id = ?) AS cycle FROM path", [target, kind, movingId]);
        if (!path.count) throw new Error("Parent " + target + " not found.");
        if (path.cycle) throw new Error("Cannot move a node under itself or its descendants.");
    }

    /** @param {string} characterId @param {DECharacterPlacement["relation"]} relation
     * @param {string|null} target @param {string|null} [slot] @param {string|null} [relativePosition] */
    async moveCharacter(characterId, relation, target, slot = null, relativePosition = null) {
        return this.withTransactionalWrite(async id => {
            await this.validateDestination(id, "character", characterId, relation, target, slot);
            if (relativePosition !== null && typeof relativePosition !== "string") throw new Error("Invalid relative position.");
            await this.databaseController.runQuery(id, `
                INSERT INTO engine_character_placements(id, relation, target, slot, relativePosition) VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET relation = excluded.relation, target = excluded.target,
                    slot = excluded.slot, relativePosition = excluded.relativePosition
            `, [characterId, relation, target, slot, relativePosition]);
        });
    }

    /** @param {string} characterId @returns {Promise<DECharacterPlacement | null>} */
    async getCharacterPlacement(characterId) {
        return this.withTransactionalRead(["placement", characterId], async id => {
            const [row] = await this.databaseController.runQuery(id,
                "SELECT * FROM engine_character_placements WHERE id = ?", [characterId]);
            if (!row) return null;
            const placement = readPlacement(row);
            if (placement.relation === "unplaced" || placement.relation === "slot") return placement;
            if ("charId" in placement) {
                return { relation: "carrying", charId: placement.charId, relativePosition: row.relativePosition };
            }
            return { ...placement, relativePosition: row.relativePosition };
        });
    }

    /** @param {"item"|"character"} kind @param {string} nodeId @returns {Promise<DELocationAndLocationSlot>} */
    async effectiveLocation(kind, nodeId) {
        return this.withTransactionalRead(["location", kind, nodeId], async id => {
            const [row] = await this.databaseController.runQuery(id, locationQuery(kind), [nodeId]);
            if (!row) throw new Error("Unknown " + kind + " " + nodeId);
            return { location: row.target, locationSlot: row.slot };
        });
    }

    /** @param {string} characterId */
    async getCharacterLocationAndLocationSlot(characterId) {
        return this.effectiveLocation("character", characterId);
    }

    /** @param {string} itemId */
    async getItemLocationAndLocationSlot(itemId) {
        return this.effectiveLocation("item", itemId);
    }

    /** @param {string} locationId @param {string|null} slotId */
    async charactersAt(locationId, slotId) {
        return this.withTransactionalRead(["charactersAt", locationId, slotId], async id => {
            const { characters, params } = locationScope(locationId, slotId);
            const rows = await this.databaseController.runQuery(id, characters + " SELECT id FROM present", params);
            return rows.map(row => row.id);
        });
    }

    /** @param {string} locationId */
    async getAllCharactersAtLocation(locationId) {
        return this.charactersAt(locationId, null);
    }

    /** @param {string} locationId @param {string} slotId */
    async getAllCharactersAtLocationSlot(locationId, slotId) {
        if (!locationId || !slotId) throw new Error("A location and slot are required.");
        return this.charactersAt(locationId, slotId);
    }

    async getUnplacedCharacters() {
        return this.withTransactionalRead(["unplacedCharacters"], async id => {
            const rows = await this.databaseController.runQuery(id,
                "SELECT id FROM engine_character_placements WHERE relation = 'unplaced'");
            return rows.map(row => row.id);
        });
    }

    /** @param {string} target @param {string} relation @returns {Promise<DECharacterPosition[]>} */
    async occupants(target, relation) {
        return this.withTransactionalRead(["occupants", target, relation], id =>
            this.databaseController.runQuery(id, `
                SELECT id, relativePosition FROM engine_character_placements WHERE target = ? AND relation = ?
            `, [target, relation]));
    }

    /** @param {string[]} itemIds @returns {Promise<DEItemOccupant[]>} */
    async getCharactersOnItems(itemIds) {
        return this.withTransactionalRead(["itemOccupants", itemIds], id =>
            this.databaseController.runQuery(id, `
                SELECT c.id, c.relativePosition, c.target AS parentId, c.relation
                FROM json_each(?) roots CROSS JOIN engine_character_placements c ON c.target = roots.value
                WHERE c.relation IN ('ontop','containing')
            `, [JSON.stringify(itemIds)]));
    }

    /** @param {string} itemId */
    async getCharactersInside(itemId) {
        return this.occupants(itemId, "containing");
    }

    /** @param {string} itemId */
    async getCharactersOnTop(itemId) {
        return this.occupants(itemId, "ontop");
    }

    /** @param {string} characterId */
    async getCharactersCarriedByCharacter(characterId) {
        return this.occupants(characterId, "carrying");
    }

    /** @param {string} characterId @param {string} itemId @param {string|null} [relativePosition] */
    async moveCharacterInsideItem(characterId, itemId, relativePosition) {
        return this.moveCharacter(characterId, "containing", itemId, null, relativePosition);
    }

    /** @param {string} characterId @param {string} itemId @param {string|null} [relativePosition] */
    async moveCharacterOnTopOfItem(characterId, itemId, relativePosition) {
        return this.moveCharacter(characterId, "ontop", itemId, null, relativePosition);
    }

    /** @param {string} characterId @param {string} carrierId @param {string|null} [relativePosition] */
    async moveCharacterCarriedByCharacter(characterId, carrierId, relativePosition) {
        return this.moveCharacter(characterId, "carrying", carrierId, null, relativePosition);
    }

    /** @param {string} characterId @param {string} locationId @param {string} slotId */
    async moveCharacterToLocationSlot(characterId, locationId, slotId) {
        return this.moveCharacter(characterId, "slot", locationId, slotId);
    }

    /** @param {string} characterId */
    async moveCharacterToUnplaced(characterId) {
        return this.moveCharacter(characterId, "unplaced", null);
    }

    // Start from direct slot items and the inventories of everyone present.
    // The character query already resolves arbitrary chains of carriers and items,
    // so the remaining traversal only needs indexed item-to-item edges.
    /** @param {string} locationId @param {string|null} slotId */
    async itemsInArea(locationId, slotId) {
        return this.withTransactionalRead(["itemsInArea", locationId, slotId], async id => {
            const { where, params, characters } = locationScope(locationId, slotId);
            const rows = await this.databaseController.runQuery(id, characters + `,
                tree(id, depth) AS (
                    SELECT id, 0 FROM engine_items WHERE ${where}
                    UNION ALL
                    SELECT i.id, 1 FROM present CROSS JOIN engine_items i
                    WHERE i.target = present.id AND i.relation IN ('carrying','wearing')
                    UNION ALL
                    SELECT i.id, tree.depth + 1 FROM tree JOIN engine_items i ON i.target = tree.id
                    WHERE i.relation IN ('containing','ontop')
                )
                SELECT i.id, i.document FROM tree CROSS JOIN engine_items i USING(id)
                ORDER BY tree.depth, i.position, i.rowid
            `, [...params, ...params]);
            return rows.map(readItem);
        });
    }

    /** @param {DEItemPlacement["relation"]} relation @param {string | null} target @param {string | null} [slot] */
    async itemsAt(relation, target, slot = null) {
        return this.withTransactionalRead(["items", relation, target, slot], async id => {
            const rows = await this.databaseController.runQuery(id, `
                SELECT id, document FROM engine_items
                WHERE target IS ? AND relation = ? AND slot IS ? ORDER BY position, rowid
            `, [target, relation, slot]);
            return rows.map(readItem);
        });
    }

    /** @param {string} itemId @param {DEItemPlacement["relation"]} relation @param {string | null} target @param {string | null} [slot] */
    async moveItem(itemId, relation, target, slot = null) {
        return this.withTransactionalWrite(async id => {
            await this.validateDestination(id, "item", itemId, relation, target, slot);
            const rows = await this.databaseController.runQuery(id, `
                UPDATE engine_items SET relation = ?, target = ?, slot = ?,
                    position = (SELECT COALESCE(MAX(position), 0) + 1 FROM engine_items)
                WHERE id = ? RETURNING id
            `, [relation, target, slot, itemId]);
            if (!rows.length) throw new Error(`Item ${itemId} not found.`);
        });
    }

    /** @returns {Promise<DEItem[]>} */
    async getUnplacedItems() {
        return this.itemsAt("unplaced", null);
    }

    /** @param {string} itemId */
    async moveItemToUnplaced(itemId) {
        return this.moveItem(itemId, "unplaced", null);
    }

    /**
     * @param {Omit<DEItem, "id">} item
     * @returns {Promise<DEItem>}
     */
    async newItem(item) {
        const prefix = "item-" + (item.name || "item").toLowerCase().replace(/\s+/g, "-") + "-";
        const document = itemDocument(item);
        return this.withTransactionalWrite(async id => {
            const [counter] = await this.databaseController.runQuery(id, `
                INSERT INTO engine_item_counters VALUES (?, 1)
                ON CONFLICT(prefix) DO UPDATE SET last = last + 1 RETURNING last
            `, [prefix]);
            const [row] = await this.databaseController.runQuery(id,
                "INSERT INTO engine_items(id, document) VALUES (?, ?) RETURNING id, document",
                [prefix + counter.last, document]);
            return readItem(row);
        });
    }

    /**
     * @param {string} itemId
     * @returns {Promise<Array<{ item: DEItem, placement: DEItemPlacement }>>}
     */
    async getItemPath(itemId) {
        return this.withTransactionalRead(["itemPath", itemId], async id => {
            const rows = await this.databaseController.runQuery(id, itemPathQuery + `
                SELECT path.*, document FROM path JOIN engine_items USING(id) ORDER BY depth DESC
            `, [itemId]);
            return rows.map(row => ({ item: readItem(row), placement: readPlacement(row) }));
        });
    }

    /**
     * @param {string[]} itemIds
     * @returns {Promise<Array<{ item: DEItem, parentId: string, relation: "containing" | "ontop" }>>}
     */
    async getItemDescendants(itemIds) {
        return this.withTransactionalRead(["descendants", itemIds], async id => {
            if (!itemIds.length) return [];
            // Drive the join from the subtree. Otherwise SQLite may scan the entire
            // position index to satisfy ORDER BY even for a single leaf.
            const rows = await this.databaseController.runQuery(id, `
                WITH RECURSIVE roots(id) AS (SELECT value FROM json_each(?)), tree(id) AS (
                    SELECT id FROM roots
                    UNION
                    SELECT i.id FROM tree JOIN engine_items i ON i.target = tree.id
                    WHERE i.relation IN ('containing','ontop')
                )
                SELECT i.id, i.document, i.target, i.relation FROM tree CROSS JOIN engine_items i USING(id)
                WHERE i.id NOT IN (SELECT id FROM roots) ORDER BY i.position
            `, [JSON.stringify(itemIds)]);
            return rows.map(row => ({ item: readItem(row), parentId: row.target, relation: row.relation }));
        });
    }

    /**
     * @param {string} itemId
     * @returns {Promise<DEItem | null>}
     */
    async getItem(itemId) {
        return this.withTransactionalRead(["item", itemId], async id => {
            const [row] = await this.databaseController.runQuery(id,
                "SELECT id, document FROM engine_items WHERE id = ?", [itemId]);
            return row ? readItem(row) : null;
        });
    }

    /**
     * @param {string} charId
     * @returns {Promise<DEItem[]>}
     */
    async getWearingItems(charId) {
        return this.itemsAt("wearing", charId);
    }

    /**
     * @param {string} charId
     * @returns {Promise<DEItem[]>}
     */
    async getCarryingItems(charId) {
        return this.itemsAt("carrying", charId);
    }

    /**
     * @param {string} itemId
     * @returns {Promise<DEItem[]>}
     */
    async getItemsInsideOfItem(itemId) {
        return this.itemsAt("containing", itemId);
    }

    /**
     * @param {string} itemId
     * @returns {Promise<DEItem[]>}
     */
    async getItemsOnTopOfItem(itemId) {
        return this.itemsAt("ontop", itemId);
    }

    /**
     * @param {string} locationId
     * @param {string} slotId
     * @returns {Promise<DEItem[]>}
     */
    async getItemsDirectlyAtLocationSlot(locationId, slotId) {
        if (!locationId || !slotId) throw new Error("A location and slot are required.");
        return this.itemsAt("slot", locationId, slotId);
    }

    /** @param {string} locationId */
    async getItemsAtLocation(locationId) {
        return this.itemsInArea(locationId, null);
    }

    /** @param {string} locationId @param {string} slotId */
    async getItemsAtLocationSlot(locationId, slotId) {
        if (!locationId || !slotId) throw new Error("A location and slot are required.");
        return this.itemsInArea(locationId, slotId);
    }

    /**
     * @param {string} itemId
     * @param {string} charId
     * @returns {Promise<void>}
     */
    async moveItemToBeCarriedByCharacter(itemId, charId) {
        return this.moveItem(itemId, "carrying", charId);
    }

    /**
     * @param {string} itemId
     * @param {string} charId
     * @returns {Promise<void>}
     */
    async moveItemToBeWornByCharacter(itemId, charId) {
        return this.moveItem(itemId, "wearing", charId);
    }

    /**
     * @param {string} itemId
     * @param {string} locationId
     * @param {string} slotId
     * @returns {Promise<void>}
     */
    async moveItemToLocationSlot(itemId, locationId, slotId) {
        return this.moveItem(itemId, "slot", locationId, slotId);
    }

    /**
     * @param {string} itemId
     * @param {string} topOfItemId
     * @returns {Promise<void>}
     */
    async moveItemToBeOnTopOfItem(itemId, topOfItemId) {
        return this.moveItem(itemId, "ontop", topOfItemId);
    }

    /**
     * @param {string} itemId
     * @param {string} insideOfItemId
     * @returns {Promise<void>}
     */
    async moveItemToBeInsideOfItem(itemId, insideOfItemId) {
        return this.moveItem(itemId, "containing", insideOfItemId);
    }

    /**
     * @param {string} itemId
     * @param {Partial<Omit<DEItem, "id">>} item
     * @returns {Promise<DEItem | null>}
     */
    async updateItem(itemId, item) {
        const patch = parseDocument(itemDocument(item));
        return this.withTransactionalWrite(async id => {
            const [current] = await this.databaseController.runQuery(id,
                "SELECT document FROM engine_items WHERE id = ?", [itemId]);
            if (!current) return null;
            const document = stringifyDocument({ ...parseDocument(current.document), ...patch });
            await this.databaseController.runQuery(id, "UPDATE engine_items SET document = ? WHERE id = ?", [document, itemId]);
            return readItem({ document, id: itemId });
        });
    }

    /**
     * @param {string} itemId
     * @returns {Promise<void>}
     */
    async destroyItem(itemId) {
        return this.removeItem(itemId, false);
    }

    /** @param {string} itemId */
    async destroyRecursive(itemId) {
        return this.removeItem(itemId, true);
    }

    /** @param {string} itemId @param {boolean} recursive */
    async removeItem(itemId, recursive) {
        return this.withTransactionalWrite(async id => {
            const query = this.databaseController.runQuery.bind(this.databaseController, id);
            const [row] = await query("SELECT relation, target, slot FROM engine_items WHERE id = ?", [itemId]);
            if (!row) return;
            let { relation, target, slot } = row;
            if (relation === "carrying" || relation === "wearing") {
                const [location] = await query(locationQuery("character"), [target]);
                relation = location.target === null ? "unplaced" : "slot";
                target = location.target;
                slot = location.slot;
            }
            const removed = recursive ? `WITH RECURSIVE tree(id) AS (
                SELECT id FROM engine_items WHERE id = ?
                UNION ALL
                SELECT i.id FROM tree JOIN engine_items i ON i.target = tree.id
                WHERE i.relation IN ('containing','ontop')
            ) SELECT id FROM tree` : "SELECT ?";
            // Keep surviving occupants attached to the nearest surviving parent.
            await query("SAVEPOINT destroy_item");
            try {
                await query(`UPDATE engine_character_placements SET relation = ?, target = ?, slot = ?, relativePosition = NULL
                    WHERE target IN (${removed}) AND relation IN ('containing','ontop')`, [relation, target, slot, itemId]);
                if (!recursive) {
                    await query(`UPDATE engine_items SET relation = ?, target = ?, slot = ?
                        WHERE target = ? AND relation IN ('containing','ontop')`, [relation, target, slot, itemId]);
                }
                await query(`DELETE FROM engine_items WHERE id IN (${removed})`, [itemId]);
                await query("RELEASE destroy_item");
            } catch (error) {
                await query("ROLLBACK TO destroy_item");
                await query("RELEASE destroy_item");
                throw error;
            }
        });
    }

    /** Create every table and index before engine operations begin. */
    async newDatabase() {
        // TODO a cleanup old memories based on the level of the memory for characters and the new time in time-forwards
        await super.newDatabase();
        this.#readCache.clear();
        try {
            await this.withInitializationTransaction(async (id) => {
                const statements = [
                    `CREATE TABLE IF NOT EXISTS engine_data (
                        key TEXT PRIMARY KEY NOT NULL,
                        value TEXT NOT NULL
                    )`,
                    collectiveMemoryStatement,
                    `CREATE INDEX IF NOT EXISTS collective_memory_by_source
                        ON collective_memory(source_block_id) WHERE source_block_id IS NOT NULL`,
                    memoryHoldersStatement,
                    `CREATE TABLE IF NOT EXISTS engine_item_counters (
                        prefix TEXT PRIMARY KEY NOT NULL, last INTEGER NOT NULL
                    )`,
                    `CREATE TABLE IF NOT EXISTS engine_items (
                        id TEXT PRIMARY KEY NOT NULL,
                        document TEXT NOT NULL CHECK (json_valid(document)
                            AND json_type(document, '$.id') IS NULL
                            AND json_type(document, '$.containing') IS NULL
                            AND json_type(document, '$.ontop') IS NULL
                            AND json_type(document, '$.containingCharacters') IS NULL
                            AND json_type(document, '$.ontopCharacters') IS NULL),
                        relation TEXT NOT NULL DEFAULT 'unplaced',
                        target TEXT, slot TEXT, position INTEGER NOT NULL DEFAULT 0,
                        CHECK (
                            (relation = 'unplaced' AND target IS NULL AND slot IS NULL)
                            OR (relation = 'slot' AND target IS NOT NULL AND slot IS NOT NULL)
                            OR (relation IN ('carrying','wearing','containing','ontop') AND target IS NOT NULL AND slot IS NULL)
                        )
                    )`,
                    `CREATE INDEX IF NOT EXISTS engine_items_by_placement ON engine_items(target, relation, slot, position)`,
                    `CREATE INDEX IF NOT EXISTS engine_items_by_position ON engine_items(position)`,
                    `CREATE TABLE IF NOT EXISTS engine_character_placements (
                        id TEXT PRIMARY KEY NOT NULL,
                        relation TEXT NOT NULL, target TEXT, slot TEXT, relativePosition TEXT,
                        CHECK (
                            (relation = 'unplaced' AND target IS NULL AND slot IS NULL AND relativePosition IS NULL)
                            OR (relation = 'slot' AND target IS NOT NULL AND slot IS NOT NULL AND relativePosition IS NULL)
                            OR (relation IN ('carrying','containing','ontop') AND target IS NOT NULL AND slot IS NULL)
                        )
                    )`,
                    `CREATE INDEX IF NOT EXISTS engine_characters_by_placement ON engine_character_placements(target, relation, slot)`,
                    `CREATE TABLE IF NOT EXISTS engine_conversations (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        ${columnDefinitions(conversationFields)}
                    )`,
                    `CREATE TABLE IF NOT EXISTS engine_conversation_messages (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        conversation_id INTEGER NOT NULL REFERENCES engine_conversations(id),
                        ${columnDefinitions(messageFields)}
                    )`,
                    `CREATE INDEX IF NOT EXISTS engine_messages_by_conversation
                        ON engine_conversation_messages (conversation_id, id)`,
                    `CREATE TABLE IF NOT EXISTS engine_conversation_participants (
                        conversation_id INTEGER NOT NULL REFERENCES engine_conversations(id),
                        participant_id TEXT NOT NULL,
                        locationId TEXT,
                        locationNameAtTheTime TEXT,
                        locationSlotId TEXT,
                        locationSlotNameAtTheTime TEXT,
                        search_location_name TEXT,
                        search_slot_name TEXT,
                        PRIMARY KEY (conversation_id, participant_id)
                    )`,
                    `CREATE INDEX IF NOT EXISTS engine_conversations_by_participant
                        ON engine_conversation_participants (participant_id, conversation_id)`,
                    `CREATE TABLE IF NOT EXISTS engine_perspectives (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        document TEXT NOT NULL CHECK (json_valid(document)),
                        ownId TEXT,
                        locationId TEXT,
                        locationSlotId TEXT,
                        snapshotTime INTEGER,
                        timeOfPerspective TEXT CHECK (timeOfPerspective IS NULL OR json_valid(timeOfPerspective)),
                        perspectiveTime INTEGER NOT NULL CHECK (typeof(perspectiveTime) = 'integer')
                    )`,
                    ...["ownId", "locationId", "locationSlotId", "snapshotTime", "perspectiveTime"].map(column =>
                        `CREATE INDEX IF NOT EXISTS engine_perspectives_by_${column} ON engine_perspectives (${column}, id)`),
                    `CREATE INDEX IF NOT EXISTS engine_perspectives_by_observer_time
                        ON engine_perspectives (ownId, perspectiveTime DESC, id DESC)`,
                ];
                for (const sql of statements) {
                    await this.databaseController.runQuery(id, sql);
                }
            });
        } catch (error) {
            await this.closeCurrentDatabase();
            throw error;
        }
    }

    /**
     * @param {string} namespace
     * @param {string} scriptId
     * @param {string} saveFile
     */
    async loadSaveFile(namespace, scriptId, saveFile) {
        await super.loadSaveFile(namespace, scriptId, saveFile);
        this.#readCache.clear();
    }

    /** @param {string} namespace @param {string} blockFile */
    async loadMemoryBlock(namespace, blockFile) {
        await super.loadMemoryBlock(namespace, blockFile);
        this.#readCache.clear();

        // let's check that the tables are there and create them if not
        if (!this.currentDatabaseId) throw new Error("No database is currently open.");
        await this.databaseController.runQuery(this.currentDatabaseId, collectiveMemoryStatement);
        await this.databaseController.runQuery(this.currentDatabaseId, memoryHoldersStatement);
    }

    /**
     * @param {string} content
     * @param {{ noEmbedding?: boolean }} [options]
     * */
    async #memoryEmbedding(content, options) {
        if (options?.noEmbedding) return { embedding: null, embedding_model: null };
        if (!this.engine) throw new Error("The engine is not currently running.");
        const adapter = this.engine.inferenceAdapter;
        const model = adapter?.getEmbeddingModelName();
        if (!adapter || !model) {
            throw new Error("No embedding model is available.");
        }
        const textSimple = extractTextFromNarration(content, null);
        const [vector] = await this.getEmbedding([textSimple]);
        if (adapter !== this.engine?.inferenceAdapter || model !== adapter.getEmbeddingModelName()) {
            throw new Error("Embedding model changed during memory write.");
        }
        return { embedding: encodeEmbedding(vector), embedding_model: model };
    }

    /**
     * @param {DECollectiveMemoryInput} memory
     * @param {{ noEmbedding?: boolean }} [options]
     * @returns {Promise<string>}
     */
    async createCollectiveMemory(memory, options) {
        return this.withTransactionalWrite(async id => {
            const contact = isContactMemory(memory.memoryType);
            const content = contact ? contactContent(memory.content) : memory.content;
            const { embedding, embedding_model } = contact
                ? { embedding: null, embedding_model: null } : await this.#memoryEmbedding(content, options);
            const [row] = await this.databaseController.runQuery(id, `
                INSERT INTO collective_memory (
                    memory_type, content_raw, concept_tags, involved_characters, tags,
                    location_id, location_slot_id, location_name, embedding, embedding_model,
                    rareness, intelligence, happened_time, relative_happened_time
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING CAST(memory_id AS TEXT) AS memoryId
            `, [
                memory.memoryType, content, JSON.stringify(memory.conceptTags),
                JSON.stringify(memory.involvedCharacters), JSON.stringify(memory.tags),
                memory.locationId ?? null, memory.locationSlotId ?? null, memory.locationName ?? null,
                embedding, embedding_model,
                memory.rareness,
                contact ? null : memory.intelligence,
                memory.happenedTime ? sqlSeconds(memory.happenedTime.time) : null,
                memory.relativeHappenedTime == null ? null : sqlSeconds(memory.relativeHappenedTime),
            ]);
            return row.memoryId;
        });
    }

    /**
     * @param {string} memoryId
     * @param {Partial<Omit<DECollectiveMemory, "memoryId">>} memory
     * @param {{ noEmbedding?: boolean }} [options]
     */
    async updateCollectiveMemory(memoryId, memory, options) {
        await this.withTransactionalWrite(async id => {
            const { happenedTime, relativeHappenedTime } = memory;
            const fields = {
                memory_type: memory.memoryType,
                concept_tags: JSON.stringify(memory.conceptTags),
                involved_characters: JSON.stringify(memory.involvedCharacters),
                tags: JSON.stringify(memory.tags),
                location_id: "locationId" in memory ? memory.locationId ?? null : undefined,
                location_slot_id: "locationSlotId" in memory ? memory.locationSlotId ?? null : undefined,
                location_name: "locationName" in memory ? memory.locationName ?? null : undefined,
                rareness: memory.rareness,
                intelligence: isContactMemory(memory.memoryType) ? null : memory.intelligence,
                // Switching time modes clears the other column in the same update.
                happened_time: "happenedTime" in memory || relativeHappenedTime != null
                    ? (happenedTime ? sqlSeconds(happenedTime.time) : null) : undefined,
                relative_happened_time: "relativeHappenedTime" in memory || happenedTime != null
                    ? (relativeHappenedTime == null ? null : sqlSeconds(relativeHappenedTime)) : undefined,
            };
            if (memory.content !== undefined || memory.memoryType !== undefined) {
                const [stored] = await this.databaseController.runQuery(id,
                    "SELECT memory_type, content_raw FROM collective_memory WHERE memory_id = ?", [memoryId]);
                if (!stored) throw new Error("Memory not found.");
                const content = memory.content ?? stored.content_raw;
                if (isContactMemory(memory.memoryType ?? stored.memory_type)) {
                    Object.assign(fields, { content_raw: contactContent(content), embedding: null, embedding_model: null });
                } else if (stored.content_raw !== content || isContactMemory(stored.memory_type)) {
                    Object.assign(fields, { content_raw: content }, await this.#memoryEmbedding(content, options));
                }
            }
            await this.#updateMemoryFields(id, "collective_memory", fields, { memory_id: memoryId });
        });
    }

    /**
     * Only internal column names enter the SQL. Undefined skips a column, null clears it.
     * @param {string} id
     * @param {"collective_memory" | "collective_memory_holders"} table
     * @param {Record<string, unknown>} fields
     * @param {Record<string, string>} keys
     */
    async #updateMemoryFields(id, table, fields, keys) {
        const changes = Object.entries(fields).filter(([, value]) => value !== undefined);
        if (!changes.length) return;
        const assignments = changes.map(([column]) => column + " = ?").join(", ");
        const where = Object.keys(keys).map(column => column + " = ?").join(" AND ");
        const rows = await this.databaseController.runQuery(id,
            `UPDATE ${table} SET ${assignments} WHERE ${where} RETURNING 1`,
            [...changes.map(([, value]) => value), ...Object.values(keys)]);
        if (!rows.length) throw new Error(table === "collective_memory" ? "Memory not found." : "Memory assignment not found.");
    }

    /**
     * @param {string} memoryId
     * @param {DEIndividualMemoryBase} personalization
     * @returns {Promise<void>}
     */
    async assignMemoryToCharacter(memoryId, personalization) {
        await this.withTransactionalWrite(id => this.databaseController.runQuery(id, `
            INSERT INTO collective_memory_holders (
                memory_id, character_id, confidence, acquired_from, learned_time, learned_at, learned_at_location_id, level
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(memory_id, character_id) DO UPDATE SET
                confidence = excluded.confidence,
                acquired_from = excluded.acquired_from,
                learned_time = excluded.learned_time,
                learned_at = excluded.learned_at,
                learned_at_location_id = excluded.learned_at_location_id,
                level = excluded.level
        `, [
            memoryId, personalization.characterId, personalization.confidence, personalization.adquiredFrom,
            sqlSeconds(personalization.learnedTime.time), personalization.learnedAt, personalization.learnedAtLocationId,
            personalization.level,
        ]));
    }

    /** @param {string} memoryId @param {DEIndividualMemoryUpdate} personalization */
    async updateAssignedMemoryToCharacter(memoryId, personalization) {
        await this.withTransactionalWrite(id => this.#updateMemoryFields(id, "collective_memory_holders", {
            confidence: personalization.confidence,
            acquired_from: personalization.adquiredFrom,
            learned_time: personalization.learnedTime && sqlSeconds(personalization.learnedTime.time),
            learned_at: personalization.learnedAt,
            learned_at_location_id: personalization.learnedAtLocationId,
            level: personalization.level,
        }, { memory_id: memoryId, character_id: personalization.characterId }));
    }

    /** @param {DEDatabaseSearchOptions} options */
    async searchCollectiveMemory(options) {
        return this.#searchMemory(options, undefined, row => collectiveResult(null, row, null));
    }

    /** @param {string} charId @param {DEDatabaseIndividualSearchOptions} options */
    async searchIndividualMemory(charId, options) {
        if (!this.engine) throw new Error("Engine is not available.");
        if (typeof charId !== "string") throw new TypeError("Individual memory search requires a character ID.");
        return this.#searchMemory(options, charId, (row) => {
            // typescript shenanigans
            if (!this.engine) throw new Error("Engine is not available.");
            const characterForId = this.engine.getDEObject().characters[charId];
            return individualResult(this.engine.getDEObject(), row, characterForId ?? null);
        });
    }

    /** @param {string} charId @param {DEDatabaseIndividualCountOptions} options */
    async searchIndividualMemoryCountOnly(charId, options) {
        if (!this.engine) throw new Error("Engine is not available.");
        if (typeof charId !== "string") throw new TypeError("Individual memory search requires a character ID.");
        const [{ count }] = await this.#queryMemory(options, charId, true);
        return { count: Number(count) };
    }

    /**
     * @param {DEDatabaseIndividualSearchOptions | DEDatabaseIndividualCountOptions} options
     * @param {string | undefined} charId
     * @param {boolean} countOnly
     */
    async #queryMemory(options, charId, countOnly) {
        const adapter = this.engine?.inferenceAdapter;
        const rules = embeddingRules(options);
        return this.withDatabase(async id => {
            let embedding;
            if (rules.length) {
                const model = adapter?.getEmbeddingModelName();
                if (!adapter || !model) throw new Error("Embedding model is not available.");
                const threshold = adapter.getEmbeddingRanges()[options.embeddingMatchThreshold ?? "strong"];
                const vectors = await this.getEmbedding(rules.flatMap(rule => rule.texts));
                if (adapter !== this.engine?.inferenceAdapter || model !== adapter.getEmbeddingModelName()) {
                    throw new Error("Embedding model changed during memory search.");
                }
                embedding = { rules, model, threshold, vectors: vectors.map(encodeEmbedding) };
            }
            const { sql, params } = buildMemorySearch(options, charId, embedding, countOnly);
            return this.databaseController.runQuery(id, sql, params);
        });
    }

    /**
     * @template {DEDatabaseCollectiveMemorySearchResult} T
     * @param {DEDatabaseIndividualSearchOptions} options
     * @param {string | undefined} charId
     * @param {(row: any) => Promise<T>} toResult
     * @returns {Promise<DEDatabaseSearchResult<T>>}
     */
    async #searchMemory(options, charId, toResult) {
        for (const value of [options.limit, options.offset, options.limitNLI ?? 0]) {
            if (!Number.isSafeInteger(value) || value < 0) {
                throw new RangeError("Memory search limits and offset must be nonnegative integers.");
            }
        }
        if (charId !== undefined && options.lastLearned && options.limit > 1) {
            options = { ...options, limit: 1 };
        }
        const adapter = this.engine?.inferenceAdapter;
        const rows = await this.#queryMemory(options, charId, false);

        // The extra row indicates another page and must never reach the classifier.
        const potentiallyMoreResultsAvailable = rows.length > options.limit;
        if (potentiallyMoreResultsAvailable) rows.pop();
        const page = await Promise.all(rows.map(toResult));
        let results = page;
        if (page.length && (options.mustConflict !== undefined || options.mustComplement !== undefined)) {
            results = await filterByNLI(page, options, adapter);
        }
        return {
            results,
            potentiallyMoreResultsAvailable,
            preNLIResultsCount: page.length,
            postNLIResultsCount: results.length,
        };
    }

    /** @param {AbortSignal} [signal] */
    async *rebuildMemoryEmbeddings(signal) {
        const databaseId = this.currentDatabaseId;
        if (!databaseId) throw new Error("No database is currently open.");
        if (!this.engine) {
            throw new Error("Engine is not available.");
        }
        const model = this.engine.inferenceAdapter?.getEmbeddingModelName();
        if (!model) return;

        const pending = "memory_type NOT IN ('species-contact', 'item-contact') AND (embedding_model IS NOT ? OR embedding IS NULL)";
        const [{ total }] = await this.databaseController.runQuery(databaseId,
            `SELECT COUNT(*) AS total FROM collective_memory WHERE ${pending}`, [model]);
        const outOf = Math.ceil(total / embeddingQueryBatchSize);
        if (!outOf) return;

        let current = 0;
        /** @type {number | null} */
        let lastId = null;
        while (true) {
            signal?.throwIfAborted();
            const rows = await this.databaseController.runQuery(databaseId, `
                SELECT memory_id, content_raw FROM collective_memory
                WHERE ${pending}
                    ${lastId === null ? "" : "AND memory_id > ?"}
                ORDER BY memory_id LIMIT ?
            `, lastId === null ? [model, embeddingQueryBatchSize] : [model, lastId, embeddingQueryBatchSize]);
            if (!rows.length) return;

            signal?.throwIfAborted();
            const vectors = await this.getEmbedding(await Promise.all(rows.map(async row => {
                if (!this.engine) {
                    throw new Error("Engine is not available.");
                }
                const textSimple = extractTextFromNarration(row.content_raw, null);
                return textSimple;
            })), signal);
            signal?.throwIfAborted();
            if (this.engine?.inferenceAdapter?.getEmbeddingModelName() !== model) {
                throw new Error("Embedding model changed during memory rebuild.");
            }
            await this.databaseController.runQuery(databaseId, `
                WITH batch(memory_id, content, vector) AS (VALUES ${rows.map(() => "(?, ?, ?)").join(", ")})
                UPDATE collective_memory SET embedding = batch.vector, embedding_model = ?
                FROM batch WHERE collective_memory.memory_id = batch.memory_id
                    AND collective_memory.content_raw = batch.content
            `, [...rows.flatMap((row, index) => [row.memory_id, row.content_raw, encodeEmbedding(vectors[index])]), model]);
            current++;
            yield { current, outOf, targetEmbedding: model };
            if (rows.length < embeddingQueryBatchSize) return;
            lastId = rows[rows.length - 1].memory_id;
        }
    }

    /**
     * Self-contained BEGIN/COMMIT used only for schema setup during initialization,
     * before the engine opens its single runtime transaction. Not for runtime writes.
     * @template T
     * @param {(id: string) => Promise<T>} operation
     * @returns {Promise<T>}
     */
    withInitializationTransaction(operation) {
        return this.withWrite(async (id) => {
            await this.databaseController.runQuery(id, "BEGIN TRANSACTION");
            try {
                const result = await operation(id);
                await this.databaseController.runQuery(id, "COMMIT");
                return result;
            } catch (error) {
                await this.databaseController.runQuery(id, "ROLLBACK");
                throw error;
            }
        });
    }

    /**
     * Cache one Float32 vector per text hash and return vectors in input order.
     * @param {string[]} texts
     * @param {AbortSignal} [signal]
     * @returns {Promise<number[][]>}
     */
    async getEmbedding(texts, signal) {
        if (texts.length === 0) return [];
        if (!this.engine?.inferenceAdapter) {
            throw new Error("Inference adapter is not available.");
        }

        const embeddingModel = this.engine.inferenceAdapter.getEmbeddingModelName();
        if (!embeddingModel) {
            throw new Error("Embedding model is not available.");
        }

        const inputs = texts.slice();
        // Keep lookup through insert in the database queue so overlapping calls reuse the first result.
        return await this.withEmbeddingCacheDatabase(async (id) => {
            const encoder = new TextEncoder();
            const entries = await Promise.all(Array.from(new Set(inputs), async (text) => {
                // JSON encoding preserves lone surrogates instead of replacing them during UTF-8 encoding.
                const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(JSON.stringify(text))));
                const key = Array.from(hash, byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
                return { text, hash, key };
            }));
            /** @type {Map<string, number[]>} */
            const vectors = new Map();
            for (let start = 0; start < entries.length; start += embeddingQueryBatchSize) {
                const hashes = entries.slice(start, start + embeddingQueryBatchSize).map(entry => entry.hash);
                const placeholders = hashes.map(() => "?").join(", ");
                const rows = await this.databaseController.runQuery(id, `
                    SELECT hex(hash) AS hash,
                    embedding FROM embeddings
                    WHERE hash IN (${placeholders}) AND model = ?
                `, [...hashes, embeddingModel]);
                for (const row of rows) {
                    vectors.set(row.hash, decodeEmbedding(row.embedding));
                }
            }

            const missing = entries.filter(entry => !vectors.has(entry.key));
            if (missing.length > 0) {
                signal?.throwIfAborted();
                const fetched = await super.getEmbedding(missing.map(entry => entry.text), signal);
                signal?.throwIfAborted();
                if (fetched.length !== missing.length || fetched.some(vector => !vector.length ||
                    !vector.every(value => Number.isFinite(Math.fround(value))))) {
                    throw new Error("Expected a finite Float32 embedding vector for each cache miss.");
                }
                for (let start = 0; start < missing.length; start += embeddingQueryBatchSize) {
                    const batch = missing.slice(start, start + embeddingQueryBatchSize);
                    const params = batch.flatMap((entry, index) => {
                        const bytes = encodeEmbedding(fetched[start + index]);
                        vectors.set(entry.key, decodeEmbedding(bytes));
                        return [entry.hash, bytes, embeddingModel];
                    });
                    await this.databaseController.runQuery(id, `
                        INSERT INTO embeddings (hash, embedding, model)
                        VALUES ${batch.map(() => "(?, ?, ?)").join(", ")}
                        ON CONFLICT(hash, model) DO NOTHING
                    `, params);
                }
            }
            const keysByText = new Map(entries.map(({ text, key }) => [text, key]));
            return inputs.map(text => {
                const key = /** @type {string} */ (keysByText.get(text));
                const vector = /** @type {number[]} */ (vectors.get(key));
                return vector.slice();
            });
        });
    }

    /**
     * Return location snapshots from any participant in this character's conversations.
     * Search names recorded at the time, including locations visited only by other participants.
     * @param {string} charId
     * @param {string} locationOrSlotName
     * @returns {Promise<DEConversationLocationMatch[]>}
     */
    async getPossibleLocationsCharKnowsAlikeTo(charId, locationOrSlotName) {
        const search = normalizeSearchName(locationOrSlotName);
        return this.withTransactionalRead(["knownLocations", charId, search], async (id) => {
            if (!search) return [];
            return this.databaseController.runQuery(id, `
                SELECT 'C' || place.conversation_id AS conversationId,
                    place.participant_id AS participantId,
                    place.locationId, place.locationNameAtTheTime,
                    place.locationSlotId, place.locationSlotNameAtTheTime
                FROM engine_conversation_participants AS known
                JOIN engine_conversation_participants AS place
                    ON place.conversation_id = known.conversation_id
                WHERE known.participant_id = ? AND place.locationId IS NOT NULL
                    AND (instr(place.search_location_name, ?) > 0
                        OR instr(place.search_slot_name, ?) > 0)
                ORDER BY place.conversation_id DESC, place.participant_id
            `, [charId, search, search]);
        });
    }

    /**
     * Refresh participant membership and searchable location snapshots inside the caller's transaction.
     * Locations keyed by characters outside the participant list are not evidence of an encounter.
     * @param {string} databaseId
     * @param {number} conversationId
     * @param {Pick<DEConversation, "participants" | "locations">} conversation
     * @returns {Promise<void>}
     */
    async indexConversationParticipants(databaseId, conversationId, conversation) {
        const entries = [...new Set(conversation.participants)].map(participantId => {
            const location = conversation.locations?.[participantId];
            return [
                participantId,
                location?.locationId ?? null,
                location?.locationNameAtTheTime ?? null,
                location?.locationSlotId ?? null,
                location?.locationSlotNameAtTheTime ?? null,
                location ? normalizeSearchName(location.locationNameAtTheTime) : null,
                location ? normalizeSearchName(location.locationSlotNameAtTheTime) : null,
            ];
        });
        await this.databaseController.runQuery(databaseId,
            "DELETE FROM engine_conversation_participants WHERE conversation_id = ?", [conversationId]);
        await this.databaseController.runQuery(databaseId, `
            INSERT INTO engine_conversation_participants (
                conversation_id, participant_id, locationId, locationNameAtTheTime,
                locationSlotId, locationSlotNameAtTheTime, search_location_name, search_slot_name
            )
            SELECT ?, json_extract(value, '$[0]'), json_extract(value, '$[1]'),
                json_extract(value, '$[2]'), json_extract(value, '$[3]'),
                json_extract(value, '$[4]'), json_extract(value, '$[5]'), json_extract(value, '$[6]')
            FROM json_each(?)
        `, [conversationId, JSON.stringify(entries)]);
    }

    /** @param {string} conversationId @returns {Promise<DEConversation | null>} */
    async getConversation(conversationId) {
        return this.withTransactionalRead(["conversation", conversationId], async (id) => {
            const rows = await this.databaseController.runQuery(id,
                "SELECT * FROM engine_conversations WHERE id = ?", [numericId(conversationId, "C")]);
            if (!rows.length) return null;
            const messages = await this.databaseController.runQuery(id, `
                SELECT * FROM engine_conversation_messages
                WHERE conversation_id = ? ORDER BY id
            `, [rows[0].id]);
            return {
                ...readFields(conversationFields, rows[0], "C"),
                messages: messages.map(row => readFields(messageFields, row, "M")),
            };
        });
    }

    /** @param {string} messageId @returns {Promise<DEConversationMessage | null>} */
    async getConversationMessage(messageId) {
        return this.withTransactionalRead(["message", messageId], async (id) => {
            const rows = await this.databaseController.runQuery(id,
                "SELECT * FROM engine_conversation_messages WHERE id = ?", [numericId(messageId, "M")]);
            return rows.length ? readFields(messageFields, rows[0], "M") : null;
        });
    }

    /**
     * Generate new IDs for the conversation and any initial messages, in array order.
     * @param {Omit<DEConversation, "id">} conversation
     * @returns {Promise<DEConversation>}
     */
    async newConversation(conversation) {
        const values = fieldValues(conversationFields, conversation);
        const initialMessages = conversation.messages.map(message => fieldValues(messageFields, message));
        return this.withTransactionalWrite(async (id) => {
            const rows = await this.databaseController.runQuery(id, `
                INSERT INTO engine_conversations (${Object.keys(conversationFields).join(", ")})
                VALUES (${values.map(() => "?").join(", ")}) RETURNING *
            `, values);
            await this.indexConversationParticipants(id, rows[0].id, readFields(conversationFields, rows[0]));
            const messages = [];
            for (const messageValues of initialMessages) {
                messages.push(await this.insertMessage(id, rows[0].id, messageValues));
            }
            return { ...readFields(conversationFields, rows[0], "C"), messages };
        });
    }

    /**
     * Append a message with a monotonically increasing ID, independent of timestamps.
     * New messages process side effects until explicitly completed by an update.
     * @param {string} conversationId
     * @param {Omit<DEConversationMessage, "id" | "isProcessingSideEffects">} message
     * @returns {Promise<DEConversationMessage | null>}
     */
    async newConversationMessage(conversationId, message) {
        const values = fieldValues(messageFields, { ...message, isProcessingSideEffects: true });
        return this.withTransactionalWrite(id =>
            this.insertMessage(id, numericId(conversationId, "C"), values));
    }

    /**
     * @param {string} databaseId
     * @param {number | null} conversationId
     * @param {any[]} values
     * @returns {Promise<DEConversationMessage | null>}
     */
    async insertMessage(databaseId, conversationId, values) {
        const rows = await this.databaseController.runQuery(databaseId, `
            INSERT INTO engine_conversation_messages (conversation_id, ${Object.keys(messageFields).join(", ")})
            SELECT id, ${values.map(() => "?").join(", ")}
            FROM engine_conversations WHERE id = ? RETURNING *
        `, [...values, conversationId]);
        return rows.length ? readFields(messageFields, rows[0], "M") : null;
    }

    /**
     * Update supplied fields without changing the conversation's ID or messages.
     * @param {string} conversationId
     * @param {Partial<Omit<DEConversation, "id" | "messages">>} conversation
     * @returns {Promise<DEConversation | null>}
     */
    async updateConversation(conversationId, conversation) {
        const fields = Object.fromEntries(Object.entries(conversation)
            .filter(([name, value]) => Object.prototype.hasOwnProperty.call(conversationFields, name) && value !== undefined)
            .map(([name]) => [name, conversationFields[name]]));
        const values = fieldValues(fields, conversation);
        return this.withTransactionalWrite(async (id) => {
            const query = values.length ? `
                UPDATE engine_conversations
                SET ${Object.keys(fields).map(name => `${name} = ?`).join(", ")}
                WHERE id = ? RETURNING *
            ` : "SELECT * FROM engine_conversations WHERE id = ?";
            const rows = await this.databaseController.runQuery(id, query,
                [...values, numericId(conversationId, "C")]);
            if (!rows.length) return null;
            if (Object.prototype.hasOwnProperty.call(fields, "participants") ||
                Object.prototype.hasOwnProperty.call(fields, "locations")) {
                await this.indexConversationParticipants(id, rows[0].id, readFields(conversationFields, rows[0]));
            }
            const messages = await this.databaseController.runQuery(id, `
                SELECT * FROM engine_conversation_messages
                WHERE conversation_id = ? ORDER BY id
            `, [rows[0].id]);
            return {
                ...readFields(conversationFields, rows[0], "C"),
                messages: messages.map(row => readFields(messageFields, row, "M")),
            };
        });
    }

    /**
     * Update supplied fields without changing the message's ID or insertion order.
     * Completed messages cannot be modified; return null if an update is refused.
     * @param {string} messageId
     * @param {Partial<Omit<DEConversationMessage, "id">>} message
     * @returns {Promise<DEConversationMessage | null>}
     */
    async updateConversationMessage(messageId, message) {
        const fields = Object.fromEntries(Object.entries(message)
            .filter(([name, value]) => Object.prototype.hasOwnProperty.call(messageFields, name) && value !== undefined)
            .map(([name]) => [name, messageFields[name]]));
        const values = fieldValues(fields, message);
        return this.withTransactionalWrite(async (id) => {
            const query = values.length ? `
                UPDATE engine_conversation_messages
                SET ${Object.keys(fields).map(name => `${name} = ?`).join(", ")}
                WHERE id = ? AND isProcessingSideEffects = 1 RETURNING *
            ` : "SELECT * FROM engine_conversation_messages WHERE id = ?";
            const rows = await this.databaseController.runQuery(id, query,
                [...values, numericId(messageId, "M")]);
            return rows.length ? readFields(messageFields, rows[0], "M") : null;
        });
    }

    /**
     * Finalize outstanding timing even when message side effects have already completed.
     * @param {DETimeDescription} time
     * @returns {Promise<void>}
     */
    async timeUntimedConversationMessages(time) {
        await this.withTransactionalWrite(async id => {
            // Subtract in JS because the difference of two signed 64-bit times can exceed SQLite INTEGER.
            const starts = await this.databaseController.runQuery(id,
                "SELECT DISTINCT startTime FROM engine_conversation_messages WHERE untimed = 1");
            const endTime = stringifyDocument(time);
            for (const { startTime } of starts) {
                const duration = { inSeconds: time.time - parseDocument(startTime).time };
                await this.databaseController.runQuery(id, `
                    UPDATE engine_conversation_messages
                    SET duration = ?, endTime = ?, untimed = 0
                    WHERE untimed = 1 AND startTime = ?
                `, [stringifyDocument(duration), endTime, startTime]);
            }
        });
    }

    /**
     * Store a snapshot with queryable location and times.
     * snapshotTime is real-world Unix milliseconds at capture; perspectiveTime is story Unix seconds.
     * @param {DEPerspective} perspective
     * @param {boolean} deleteAllPrevious Remove earlier snapshots for this observer.
     * @returns {Promise<string>}
     */
    async storePerspective(perspective, deleteAllPrevious) {
        const snapshotTime = Date.now();
        const document = stringifyDocument(perspective);
        const values = [document, perspective.ownId, perspective.ownLocationId, perspective.ownLocationSlotId,
            snapshotTime, stringifyDocument(perspective.timeOfPerspective), sqlSeconds(perspective.timeOfPerspective.time)];
        return this.withTransactionalWrite(async (id) => {
            const rows = await this.databaseController.runQuery(id, `
                INSERT INTO engine_perspectives
                    (document, ownId, locationId, locationSlotId, snapshotTime, timeOfPerspective, perspectiveTime)
                VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id
            `, values);
            const perspectiveId = rows[0].id;
            if (deleteAllPrevious) {
                await this.databaseController.runQuery(id,
                    "DELETE FROM engine_perspectives WHERE ownId = ? AND id < ?",
                    [perspective.ownId, perspectiveId]);
            }
            return "P" + perspectiveId;
        });
    }

    /**
     * Return this observer's most recently stored snapshot, regardless of memory retention.
     * @param {string} charId
     * @returns {Promise<DEPerspective | null>}
     */
    async getLastPerspectiveOfCharacter(charId) {
        return this.withTransactionalRead(["lastPerspective", charId], async (id) => {
            const rows = await this.databaseController.runQuery(id, `
                SELECT document FROM engine_perspectives
                WHERE ownId = ? ORDER BY id DESC LIMIT 1
            `, [charId]);
            return rows.length ? parseDocument(rows[0].document) : null;
        });
    }

    /**
     * Retrieve a stored character perspective snapshot by its ID, deserialized from JSON.
     * @param {string} perspectiveId
     * @returns {Promise<DEPerspective | null>}
     */
    async getPerspectiveById(perspectiveId) {
        return this.withTransactionalRead(["perspective", perspectiveId], async (id) => {
            const rows = await this.databaseController.runQuery(id,
                "SELECT document FROM engine_perspectives WHERE id = ?", [numericId(perspectiveId, "P")]);
            return rows.length ? parseDocument(rows[0].document) : null;
        });
    }

    /**
     * @param {string} key
     * @param {any} value
     * @returns {Promise<void>}
     */
    async setJSONValue(key, value) {
        const json = stringifyDocument(value);
        await this.withWrite(id => this.databaseController.runQuery(id, `
            INSERT INTO engine_data (key, value) VALUES (?, ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
        `, [key, json]));
    }

    /**
     * @param {string} key
     * @returns {Promise<any>}
     */
    async getJSONValue(key) {
        return this.withCachedRead(["json", key], async (id) => {
            const rows = await this.databaseController.runQuery(id,
                "SELECT value FROM engine_data WHERE key = ?", [key]);
            return rows.length ? parseDocument(rows[0].value) : null;
        });
    }

    /** @param {DEObject} deObject @returns {Promise<void>} */
    async setDEObject(deObject) {
        await this.setJSONValue("deObject", deObject);
    }

    /** @param {string[]} scriptOrder @returns {Promise<void>} */
    async setScriptOrder(scriptOrder) {
        await this.setJSONValue("scriptOrder", scriptOrder);
    }

    /** @returns {Promise<DEObject | null>} */
    async getDEObject() {
        return this.getJSONValue("deObject");
    }

    /** @returns {Promise<string[] | null>} */
    async getScriptOrder() {
        return this.getJSONValue("scriptOrder");
    }
}
