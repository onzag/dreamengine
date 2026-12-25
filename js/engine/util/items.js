import { DEngine } from "../index.js";

/** @typedef {Map<string, {containing: DEItem[], ontop: DEItem[], containingCharacters: DECharacterPosition[], ontopCharacters: DECharacterPosition[]}>} ItemChildren */

/**
 * Build a short-lived child index for a traversal. No rows are attached to a DEItem.
 * @param {DEDatabase} database
 * @param {DEItem[]} roots
 * @returns {Promise<ItemChildren>}
 */
export async function loadItemChildren(database, roots) {
    /** @type {ItemChildren} */
    const children = new Map();
    if (!roots.length) return children;
    /** @param {string} parentId */
    function listsFor(parentId) {
        let lists = children.get(parentId);
        if (!lists) {
            lists = { containing: [], ontop: [], containingCharacters: [], ontopCharacters: [] };
            children.set(parentId, lists);
        }
        return lists;
    }
    const ids = roots.map(item => item.id);
    for (const { parentId, relation, item } of await database.getItemDescendants(ids)) {
        listsFor(parentId)[relation].push(item);
        ids.push(item.id);
    }
    for (const { parentId, relation, ...position } of await database.getCharactersOnItems(ids)) {
        listsFor(parentId)[relation === "ontop" ? "ontopCharacters" : "containingCharacters"].push(position);
    }
    return children;
}

/**
 * Compare flat records and their ordered children, ignoring IDs.
 * @param {DEItem} a
 * @param {DEItem} b
 * @param {ItemChildren} [children]
 * @returns {boolean}
 */
export function itemsEqualIgnoringId(a, b, children) {
    if (!deepEqualIgnoringId(a, b)) return false;
    if (!children) return true;
    const left = children.get(a.id);
    const right = children.get(b.id);
    if (!left || !right) return left === right;
    // A character can only occupy one parent, so distinct occupied items cannot match.
    if (a.id !== b.id && (left.ontopCharacters.length || left.containingCharacters.length ||
        right.ontopCharacters.length || right.containingCharacters.length)) return false;
    for (const relation of /** @type {const} */ (["containing", "ontop"])) {
        if (left[relation].length !== right[relation].length ||
            !left[relation].every((item, i) => itemsEqualIgnoringId(item, right[relation][i], children))) return false;
    }
    return true;
}

/**
 * Recursively compares two values for deep equality, ignoring any property named
 * `id` found on objects.
 *
 * @param {any} a
 * @param {any} b
 * @returns {boolean}
 */
export function deepEqualIgnoringId(a, b) {
    if (a === b) {
        return true;
    }

    // Different types, or one is null and the other isn't.
    if (typeof a !== typeof b) {
        return false;
    }
    if (a === null || b === null) {
        return a === b;
    }

    if (Array.isArray(a) || Array.isArray(b)) {
        if (!Array.isArray(a) || !Array.isArray(b)) {
            return false;
        }
        if (a.length !== b.length) {
            return false;
        }
        for (let i = 0; i < a.length; i++) {
            if (!deepEqualIgnoringId(a[i], b[i])) {
                return false;
            }
        }
        return true;
    }

    if (typeof a === 'object') {
        const keysA = Object.keys(a).filter(k => k !== 'id');
        const keysB = Object.keys(b).filter(k => k !== 'id');
        if (keysA.length !== keysB.length) {
            return false;
        }
        for (const key of keysA) {
            if (!Object.prototype.hasOwnProperty.call(b, key)) {
                return false;
            }
            if (!deepEqualIgnoringId(a[key], b[key])) {
                return false;
            }
        }
        return true;
    }

    // Primitives that weren't strictly equal above.
    return false;
}

/**
 * 
 * @param {DEItem[]} items
 * @param {number} [minRangeCount=3]
 * @param {ItemChildren} [children]
 * @returns {Array<{
 *    representative: DEItem;
 *    amount: number;
 *    range: string;
 *    usesRangedMode: boolean;
 * }>}
 */
export function getItemsContiguousDescription(items, minRangeCount = 3, children) {
    // Group items that are identical except for their id.
    /** @type {DEItem[][]} */
    const groups = [];
    for (const item of items) {
        const existingGroup = groups.find(group => itemsEqualIgnoringId(group[0], item, children));
        if (existingGroup) {
            existingGroup.push(item);
        } else {
            groups.push([item]);
        }
    }

    // Matches an id that ends in a numeric suffix, capturing the prefix and number.
    const numericSuffixPattern = /^(.*?)(\d+)$/;

    /** @type {Array<{representative: DEItem; amount: number; range: string; usesRangedMode: boolean;}>} */
    const result = [];

    for (const group of groups) {
        const representative = group[0];
        const amount = group.length;
        const ids = group.map(item => item.id);

        // Try to split every id into a shared text prefix and a numeric suffix.
        const parsed = ids.map(id => {
            const match = id.match(numericSuffixPattern);
            return match ? { prefix: match[1], num: parseInt(match[2], 10) } : null;
        });

        const everyIdIsNumeric = parsed.every(p => p !== null);
        const sharedPrefix = everyIdIsNumeric && new Set(parsed.map(p => p.prefix)).size === 1;
        const worthRanging = amount >= minRangeCount;

        if (everyIdIsNumeric && sharedPrefix && worthRanging) {
            const prefix = parsed[0].prefix;
            const sortedNums = parsed.map(p => p.num).sort((a, b) => a - b);
            result.push({
                representative,
                amount,
                range: `${prefix}[${collapseNumbersToRanges(sortedNums).join(',')}]`,
                usesRangedMode: true,
            });
        } else {
            // Fall back to listing each id individually, sorted.
            const sortedIds = sortIds(ids, numericSuffixPattern);
            result.push({
                representative,
                amount,
                range: sortedIds.join(', '),
                usesRangedMode: false,
            });
        }
    }

    return result;
}

/**
 * Collapses a sorted ascending list of numbers into range notation parts.
 * For example [1,2,3,4,8,10,11,12] becomes ["1-4", "8", "10-12"].
 *
 * @param {number[]} sortedNums
 * @returns {string[]}
 */
function collapseNumbersToRanges(sortedNums) {
    /** @type {string[]} */
    const parts = [];
    let start = sortedNums[0];
    let end = sortedNums[0];
    for (let i = 1; i < sortedNums.length; i++) {
        if (sortedNums[i] === end + 1) {
            end = sortedNums[i];
        } else {
            parts.push(start === end ? `${start}` : `${start}-${end}`);
            start = sortedNums[i];
            end = sortedNums[i];
        }
    }
    parts.push(start === end ? `${start}` : `${start}-${end}`);
    return parts;
}

/**
 * Sorts ids so that ids sharing a text prefix are ordered by their numeric
 * suffix, and everything else falls back to plain string ordering.
 *
 * @param {string[]} ids
 * @param {RegExp} numericSuffixPattern
 * @returns {string[]}
 */
function sortIds(ids, numericSuffixPattern) {
    return [...ids].sort((a, b) => {
        const matchA = a.match(numericSuffixPattern);
        const matchB = b.match(numericSuffixPattern);
        if (matchA && matchB && matchA[1] === matchB[1]) {
            return parseInt(matchA[2], 10) - parseInt(matchB[2], 10);
        }
        return a.localeCompare(b);
    });
}

/**
 * @param {DEngine} engine
 * @param {string} characterId
 * @return {Promise<{complete: string, cheapList: string[], usedRangedMode: boolean}>}
 */
export async function describeItemsAvailableToCharacterForInference(engine, characterId) {
    /**
     * @type {string[]}
     */
    const cheapList = [];
    if (!engine.deObject) {
        throw new Error("DEngine not initialized");
    }
    const characterState = engine.deObject.stateFor[characterId];
    if (!characterState) {
        throw new Error(`Character state for ${characterId} not found.`);
    }
    const { location: locationId } = await engine.deObject.database.getCharacterLocationAndLocationSlot(characterId);
    if (!locationId) throw new Error("Cannot describe a location for an unplaced character.");

    const location = engine.deObject.world.locations[locationId];
    if (!location) {
        throw new Error(`Location ${locationId} not found.`);
    }
    const slotIds = Object.keys(location.slots);
    const db = engine.deObject.database;
    /** @type {Map<string, DEItem[]>} */
    const slotItems = new Map();
    for (const slotId of slotIds) {
        slotItems.set(slotId, await db.getItemsDirectlyAtLocationSlot(locationId, slotId));
    }
    const noItemsInAnySlot = [...slotItems.values()].every(items => !items.length);
    /** @type {Map<string, {wearing: DEItem[], carrying: DEItem[]}>} */
    const inventories = new Map();
    for (const id of await db.getAllCharactersAtLocation(locationId)) {
        const state = engine.deObject.stateFor[id];
        if (id === characterId || !state.deadEnded || state.dead) {
            inventories.set(id, { wearing: await db.getWearingItems(id), carrying: await db.getCarryingItems(id) });
        }
    }
    const children = await loadItemChildren(db, [
        ...[...slotItems.values()].flat(),
        ...[...inventories.values()].flatMap(inventory => [...inventory.wearing, ...inventory.carrying]),
    ]);

    let message = "# Items at the location:\n";

    let usedRangedMode = false;

    /**
     * @param {string} space 
     * @param {DEItem} representativeItem
     * @param {number} amount
     * @param {string} range
     */
    const listItems = (space, representativeItem, amount, range) => {
        message += `${space}- ${representativeItem.owner ? representativeItem.owner + "'s " : ""}${representativeItem.name}${amount >= 2 || amount === 0 ? " x" + amount : ""} -> ${range}\n`;

        if (representativeItem.relativePosition) {
            message += `${space}  Position: ${representativeItem.relativePosition}\n`;
        }

        const { containing = [], ontop = [] } = children.get(representativeItem.id) || {};
        if (containing.length !== 0) {
            if (amount === 1) {
                message += `${space}  Contains:\n`;
            } else {
                message += `${space}  Each ${representativeItem.name} Containing:\n`;
            }

            listGroup(containing, space + "  ");
        }

        if (ontop.length !== 0) {
            if (amount === 1) {
                message += `${space}  On Top:\n`;
            } else {
                message += `${space}  Each ${representativeItem.name} has on top:\n`;
            }

            listGroup(ontop, space + "  ");
        }
        cheapList.push(`${representativeItem.owner ? representativeItem.owner + "'s " : ""}${representativeItem.name}${amount >= 2 ? " x" + amount : ""}`);
    }

    /** @param {DEItem[]} items */
    function listGroup(items, space = "") {
        for (const group of getItemsContiguousDescription(items, 3, children)) {
            usedRangedMode ||= group.usesRangedMode;
            listItems(space, group.representative, group.amount, group.range);
        }
    }
    if (noItemsInAnySlot) {
        message += "No items available at the location.\n";
    } else {
        for (const [slotId, items] of slotItems) {
            const slotName = engine.deObject.utils.templates.formatLocationSlotName(location.slots[slotId], characterId, { type: "default" });
            message += '\n## Items at ' + slotName + ':\n';
            listGroup(items);
        }
    }

    // List the observer last.
    const ids = [...inventories.keys()].filter(id => id !== characterId);
    for (const id of [...ids, characterId]) {
        const inventory = inventories.get(id);
        if (!inventory) continue;
        const deceased = engine.deObject.stateFor[id].dead ? " (Deceased)" : "";
        const name = engine.deObject.utils.templates.formatCharacterName(id, characterId, { type: "definite" });
        message += '\n## Items worn by ' + name + deceased + ':\n';
        if (!inventory.wearing.length) message += name + ' is currently naked.\n';
        listGroup(inventory.wearing);
        message += '\n## Items carried by ' + name + deceased + ':\n';
        if (!inventory.carrying.length) message += 'No items carried by ' + name + deceased + '.\n';
        listGroup(inventory.carrying);
    }

    return { complete: message, cheapList, usedRangedMode };
}

const irregularPlurals = {
    // Inanimate objects/items only
    "axis": "axes",
    "basis": "bases",
    "cactus": "cacti",
    "focus": "foci",
    "fungus": "fungi",
    "nucleus": "nuclei",
    "syllabus": "syllabi",
    "analysis": "analyses",
    "diagnosis": "diagnoses",
    "oasis": "oases",
    "thesis": "theses",
    "crisis": "crises",
    "phenomenon": "phenomena",
    "criterion": "criteria",
    "datum": "data",
    "index": "indices",
    "appendix": "appendices",
    "bacterium": "bacteria",
    "medium": "media",
    "radius": "radii",
    "formula": "formulae",
    "vertebra": "vertebrae",
    "curriculum": "curricula",
    "aircraft": "aircraft",
    "species": "species",
    "fish": "fish",
    "sheep": "sheep",
    "deer": "deer",
    "dice": "dice",
    "die": "dice",
    "leaf": "leaves",
    "loaf": "loaves",
    "knife": "knives",
    "life": "lives",
    "wife": "wives",
    "self": "selves",
    "wolf": "wolves",
    "calf": "calves",
    "elf": "elves",
    "scarf": "scarves",
    "hoof": "hooves",
    "tomato": "tomatoes",
    "potato": "potatoes",
    "torpedo": "torpedoes",
    "veto": "vetoes",
    "echo": "echoes",
    "hero": "heroes",
    "zero": "zeroes"
};

/**
 * Only fetch nearby names if an uncommon item needs a uniqueness check.
 * A traversal can share the lookup without caching across turns or writes.
 * @param {DEObject} DE
 * @param {string} locationId
 */
export function createItemNameFormatter(DE, locationId) {
    /** @type {Awaited<ReturnType<typeof locationItemNames>> | undefined} */
    let names;
    /** @param {DEItemInPerspective} item @param {number} amount @param {string} id */
    return async (item, amount, id) => {
        let unique = !!item.oneOfAKind && amount === 1;
        if (!unique && amount === 1 && !item.common && !item.owner) {
            names ??= await locationItemNames(DE, locationId);
            unique = isUniqueName(names, item.name, id);
        }
        return formatItemCount(unique, item.owner, amount, item.name, true, false, true);
    };
}

/**
 * @param {boolean} oneOfAKind
 * @param {string|null} owner
 * @param {number} amount
 * @param {string} itemName
 * @param {boolean} [capitalize]
 * @param {boolean} [forceThe]
 * @param {boolean} [forcePlain]
 */
export function formatItemCount(oneOfAKind, owner, amount, itemName, capitalize = false, forceThe = false, forcePlain = false) {
    const itemTrimmedLower = itemName.trim().toLowerCase();
    const itemIsAlreadyPlural = isAlreadyPlural(itemTrimmedLower);
    const itemIsSingularOfPlural = isSingularOfPlural(itemTrimmedLower);

    let toReturn = "";
    if (amount === 1 && itemTrimmedLower.startsWith("the ") && !owner) {
        toReturn = itemName;
    } else if (amount === 1 && owner) {
        if (forceThe) {
            toReturn = `the ${itemName} of ${owner}`;
        } else {
            toReturn = `${owner}'s ${itemName}`;
        }
    } else if (amount === 1) {
        if (itemIsSingularOfPlural) {
            // "pair of glasses" -> "the pair of glasses" or "a pair of glasses"
            if (forceThe || oneOfAKind) {
                toReturn = `the ${itemName}`;
            } else if (forcePlain) {
                toReturn = `${itemName}`;
            } else if (itemTrimmedLower.startsWith("a")) {
                toReturn = `an ${itemName}`;
            } else {
                toReturn = `a ${itemName}`;
            }
        } else if (itemIsAlreadyPlural) {
            // "glasses" -> "the glasses" (can't say "a glasses")
            toReturn = `the ${itemName}`;
        } else {
            if (forceThe || oneOfAKind) {
                toReturn = `the ${itemName}`;
            } else if (forcePlain) {
                toReturn = `${itemName}`;
            } else if (itemTrimmedLower.startsWith("a")) {
                toReturn = `an ${itemName}`;
            } else {
                toReturn = `a ${itemName}`;
            }
        }
    } else {
        if (itemIsAlreadyPlural) {
            // Already plural, don't add suffix: "2 glasses" not "2 glasseses"
            if (!owner) {
                toReturn = `${forceThe ? "the " : ""}${amount} ${itemName}`;
            } else if (forceThe) {
                toReturn = `the ${amount} ${itemName} of ${owner}`;
            } else {
                toReturn = `${owner}'s ${amount} ${itemName}`;
            }
        } else if (itemIsSingularOfPlural) {
            // "pair of glasses" -> "2 pairs of glasses"
            const spaceIdx = itemName.indexOf(' ');
            const unitWord = spaceIdx !== -1 ? itemName.slice(0, spaceIdx) : itemName;
            const rest = spaceIdx !== -1 ? itemName.slice(spaceIdx) : '';
            const unitWordLower = unitWord.toLowerCase();
            let pluralUnit;
            if (unitWordLower.endsWith("ch") || unitWordLower.endsWith("sh") || unitWordLower.endsWith("x") || unitWordLower.endsWith("z") || unitWordLower.endsWith("s")) {
                pluralUnit = unitWord + "es";
            } else if (unitWordLower.endsWith("y") && !["a", "e", "i", "o", "u"].includes(unitWordLower.slice(-2, -1))) {
                pluralUnit = unitWord.slice(0, -1) + "ies";
            } else {
                pluralUnit = unitWord + "s";
            }
            const pluralized = pluralUnit + rest;
            if (!owner) {
                toReturn = `${forceThe ? "the " : ""}${amount} ${pluralized}`;
            } else if (forceThe) {
                toReturn = `the ${amount} ${pluralized} of ${owner}`;
            } else {
                toReturn = `${owner}'s ${amount} ${pluralized}`;
            }
        } else {
            // Try to pluralize using irregulars first
            const lastWord = itemTrimmedLower.split(" ").slice(-1)[0];
            if (!owner) {
                // @ts-ignore
                if (irregularPlurals[lastWord]) {
                    // Replace only the last word with its irregular plural
                    const words = itemName.split(" ");
                    // @ts-ignore
                    words[words.length - 1] = irregularPlurals[lastWord];
                    toReturn = `${forceThe ? "the " : ""}${amount} ${words.join(" ")}`;
                } else if (lastWord.endsWith("s") || lastWord.endsWith("x") || lastWord.endsWith("z") || lastWord.endsWith("ch") || lastWord.endsWith("sh")) {
                    toReturn = `${forceThe ? "the " : ""}${amount} ${itemName}es`;
                } else if (lastWord.endsWith("y") && !["a", "e", "i", "o", "u"].includes(lastWord.slice(-2, -1))) {
                    toReturn = `${forceThe ? "the " : ""}${amount} ${itemName.slice(0, -1)}ies`;
                } else {
                    toReturn = `${forceThe ? "the " : ""}${amount} ${itemName}s`;
                }
            } else {
                if (forceThe) {
                    // @ts-ignore
                    if (irregularPlurals[lastWord]) {
                        // Replace only the last word with its irregular plural
                        const words = itemName.split(" ");
                        // @ts-ignore
                        words[words.length - 1] = irregularPlurals[lastWord];
                        toReturn = `the ${amount} ${words.join(" ")} of ${owner}`;
                    } else if (lastWord.endsWith("s") || lastWord.endsWith("x") || lastWord.endsWith("z") || lastWord.endsWith("ch") || lastWord.endsWith("sh")) {
                        toReturn = `the ${amount} ${itemName}es of ${owner}`;
                    } else if (lastWord.endsWith("y") && !["a", "e", "i", "o", "u"].includes(lastWord.slice(-2, -1))) {
                        toReturn = `the ${amount} ${itemName.slice(0, -1)}ies of ${owner}`;
                    } else {
                        toReturn = `the ${amount} ${itemName}s of ${owner}`;
                    }
                } else {
                    // @ts-ignore
                    if (irregularPlurals[lastWord]) {
                        // Replace only the last word with its irregular plural
                        const words = itemName.split(" ");
                        // @ts-ignore
                        words[words.length - 1] = irregularPlurals[lastWord];
                        toReturn = `${owner}'s ${amount} ${words.join(" ")}`;
                    } else if (lastWord.endsWith("s") || lastWord.endsWith("x") || lastWord.endsWith("z") || lastWord.endsWith("ch") || lastWord.endsWith("sh")) {
                        toReturn = `${owner}'s ${amount} ${itemName}es`;
                    } else if (lastWord.endsWith("y") && !["a", "e", "i", "o", "u"].includes(lastWord.slice(-2, -1))) {
                        toReturn = `${owner}'s ${amount} ${itemName.slice(0, -1)}ies`;
                    } else {
                        toReturn = `${owner}'s ${amount} ${itemName}s`;
                    }
                }
            }
        }
    }
    if (capitalize) {
        toReturn = toReturn.charAt(0).toUpperCase() + toReturn.slice(1);
    }
    return toReturn;
}

// Words that are inherently plural (pluralia tantum) - they don't change form for plural
const alreadyPluralNouns = new Set([
    "glasses", "sunglasses", "eyeglasses", "scissors", "pants", "trousers", "shorts",
    "jeans", "pliers", "tongs", "tweezers", "binoculars", "goggles", "shears",
    "leggings", "stockings", "tights", "clippers", "forceps", "bellows",
    "remains", "ruins", "ashes", "embers", "debris", "dregs", "suds",
    "clothes", "riches", "goods", "belongings", "surroundings", "stairs",
    "handcuffs", "shackles", "knickers", "briefs", "boxers", "pajamas",
    "overalls", "dungarees", "chaps", "suspenders", "braces", "fragments",
]);

// Patterns that indicate the name is a singular expression wrapping a plural noun
// e.g. "a pair of glasses", "a dozen eggs", "a set of keys"
const singularOfPluralPrefixes = [
    "pair of ", "set of ", "bunch of ", "pack of ", "bundle of ",
    "dozen ", "dozen of ", "handful of ", "stack of ", "pile of ",
    "box of ", "bag of ", "crate of ", "barrel of ", "basket of ",
    "collection of ", "group of ", "batch of ", "cluster of ",
    "roll of ", "spool of ", "jar of ", "can of ", "bottle of ",
    "tube of ", "piece of ", "slab of ", "chunk of ", "strip of ",
    "sheet of ", "bolt of ", "length of ", "string of ", "strand of ",
];

/**
 * Checks if the last word of an item name is already a plural noun (pluralia tantum).
 * e.g. "reading glasses" -> true, "red scissors" -> true, "sword" -> false
 * @param {string} itemNameLower - lowercased item name
 * @returns {boolean}
 */
export function isAlreadyPlural(itemNameLower) {
    const lastWord = itemNameLower.split(" ").slice(-1)[0];
    return alreadyPluralNouns.has(lastWord);
}

/**
 * Checks if an item name is a singular expression wrapping a plural noun.
 * e.g. "a pair of glasses" -> true, "a dozen eggs" -> true, "sword" -> false
 * @param {string} itemNameLower - lowercased item name
 * @returns {boolean}
 */
export function isSingularOfPlural(itemNameLower) {
    return singularOfPluralPrefixes.some(prefix => itemNameLower.startsWith(prefix));
}

/**
 * 
 * @param {DEObject} deObject
 * @param {string} locationId
 * @param {string} itemName
 * @param {string} itemId
 * @returns {Promise<boolean>} true if the item is one of a kind at the location, false otherwise
 */
export async function checkItemIsOneOfAKindAtLocation(deObject, locationId, itemName, itemId) {
    return isUniqueName(await locationItemNames(deObject, locationId), itemName, itemId);
}

/** @param {{id: string, name: string}[]} names @param {string} itemName @param {string} itemId */
function isUniqueName(names, itemName, itemId) {
    const name = itemName.trim().toLowerCase();
    return !names.some(other => other.id !== itemId && other.name.includes(name));
}

/** @param {DEObject} deObject @param {string} locationId */
async function locationItemNames(deObject, locationId) {
    const items = await deObject.database.getItemsAtLocation(locationId);
    return items.map(({ id, name }) => ({
        id, name: name.trim().toLowerCase(),
    }));
}

/**
 * @param {DEObject} deObject
 * @param {string} itemName
 * @param {string} itemId
 * @returns {Promise<boolean>}
 */
export async function checkItemIsOneOfAKindAtWorld(deObject, itemName, itemId) {
    for (const locationId in deObject.world.locations) {
        if (await checkItemIsOneOfAKindAtLocation(deObject, locationId, itemName, itemId) === false) {
            return false;
        }
    }
    return true;
}