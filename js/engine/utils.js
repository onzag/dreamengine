import { getSurroundingCharacters, getPowerLevelFromCharacter, getExternalDescriptionOfCharacter, whatCanTheyMakeOfALocation, whatCanTheyMakeOfAnotherCharacter, whatCanTheyMakeOfAnItem, getCharacterExactLocation, getExternalDescriptionOfCharacterPostureOnly, getInternalDescriptionOfCharacter } from "./util/character-info.js";
import { generateIntSeedFromString, weightedRandomByLikelihood } from "../util/random.js";
import { getCharacterVolume, getCharacterWeight } from "./util/weight-and-volume.js";
import { emotions } from "./util/emotions.js";
import { DEngine } from "./index.js";
import { convertContentToSimpleList, convertMessagesToSimpleList, getNameIdentificationForOneCharacterTowardsAnotherOnlyName, getStoryFragment } from "./util/messages.js";
import { itemsEqualIgnoringId, utilItemCount } from "./util/items.js";
import { getSizeVisibility, getPerceivedItemLabel } from "./util/visibility.js";
import { findBestIdentifier } from "./util/identifiers.js";
import { convertFragmentToAnalyzableClaims, isEquivalentNarration, parseNarration, parseDialogue, putNarrationInPerspective, putDialogueInPerspective, establishAndSimplifyStatment } from "./util/narration-and-dialogue.js";
import { isPerspectiveMemoryRetained } from "./util/perspective-memory.js";
import { getPerspective } from "./util/perspective.js";
import { createGrammarFromList, createGrammarListFromList, parseListFromGrammarResponse, yesNoGrammar, numberGrammar, isYes } from "./util/grammar.js";

// NOTE: DE.characters, DE.bonds, DE.stateFor are all keyed by character id (character.id), not character name.
// DEBond.towards is a character id.
// All string arguments that represent a character accept a character id string.

/**
 * @param {string[]} list
 * @returns {string}
 */
function formatAndHelper(list) {
    if (!list || !Array.isArray(list)) return "";
    if (list.length === 0) return "";
    if (list.length === 1) return list[0];
    if (list.length === 2) return `${list[0]} and ${list[1]}`;
    return `${list.slice(0, -1).join(', ')}, and ${list[list.length - 1]}`;
}

/**
 * @param {string[]} list
 * @returns {string}
 */
function formatOrHelper(list) {
    if (!list || !Array.isArray(list)) return "";
    if (list.length === 0) return "";
    if (list.length === 1) return list[0];
    if (list.length === 2) return `${list[0]} or ${list[1]}`;
    return `${list.slice(0, -1).join(', ')}, or ${list[list.length - 1]}`;
}

/**
 * Resolves a character id string or object to the full character reference.
 * @param {DEObject} DE
 * @param {string | DECompleteCharacterReference | null} c  character id string or reference
 * @returns {DECompleteCharacterReference | undefined}
 */
function resolveCharacter(DE, c) {
    if (!c) return undefined;
    const toReturn = typeof c === "string" ? DE.characters[c] : c;
    if (!toReturn && typeof c === "string") {
        console.error(`Character ${c} not found when resolving character reference`);
    }
    return toReturn;
}

/**
 * @param {string | null} reason
 * @param {number | null} rangeInMinutes
 * @param {number} now
 * @returns {(shift: DEBond["accumulatedShifts"][number]) => boolean}
 */
function matchesBondShift(reason, rangeInMinutes, now) {
    const normalized = reason === null ? null : reason.trim().toLowerCase();
    const cutoff = rangeInMinutes === null ? null : now - rangeInMinutes * 60_000;
    return shift =>
        (cutoff === null || (shift.time.time > cutoff && shift.time.time <= now)) &&
        (normalized === null || (typeof shift.reason === "string" && shift.reason.trim().toLowerCase() === normalized));
}

/**
 * @param {number} value
 * @param {DECharacterBondSystem["matrix"][string] | undefined} track
 */
function clampBondValue(value, track) {
    return Math.min(track?.max ?? Infinity, Math.max(track?.min ?? -Infinity, value));
}

/**
 * @param {DEObject} DE
 * @param {string} characterId
 * @param {DEConversation} conversation
 * @param {number} startIndex
 * @param {1 | -1} direction
 * @param {boolean} isOmnicientUser
 * @returns {Promise<{ conversation: DEConversation | null, message: DEConversationMessage | null }>}
 */
async function findVisibleConversationMessage(DE, characterId, conversation, startIndex, direction, isOmnicientUser) {
    while (true) {
        for (let index = startIndex; index >= 0 && index < conversation.messages.length; index += direction) {
            const message = conversation.messages[index];
            if ((!message.canOnlyBeSeenByCharacters || message.canOnlyBeSeenByCharacters.includes(characterId)) || isOmnicientUser) {
                return { conversation, message };
            }
        }

        const conversationId = direction === 1
            ? conversation.nextConversationIdsPerParticipant[characterId]
            : conversation.previousConversationIdsPerParticipant[characterId];
        if (!conversationId) {
            return { conversation: null, message: null };
        }
        const nextConversation = await DE.utils.conversations.getConversation(conversationId);
        if (!nextConversation) {
            throw new Error(`${direction === 1 ? "Next" : "Previous"} conversation ${conversationId} not found`);
        }
        conversation = nextConversation;
        startIndex = direction === 1 ? 0 : conversation.messages.length - 1;
    }
}

/**
 * @param {DEObject} DE
 * @param {DEItem | string} item
 * @returns {DEItem | undefined}
 */
function resolveItem(DE, item) {
    if (!item) return undefined;
    if (typeof item === "object") {
        return item;
    }

    /**
     * @param {DEItem[]} items
     * @returns {DEItem | null}
     */
    const findItemInArray = (items) => {
        for (const i of items) {
            if (i.id === item) {
                return i;
            }
            if (i.containing) {
                const foundInContaining = findItemInArray(i.containing);
                if (foundInContaining) {
                    return foundInContaining;
                }
            }
            if (i.ontop) {
                const foundInOntop = findItemInArray(i.ontop);
                if (foundInOntop) {
                    return foundInOntop;
                }
            }
        }
        return null;
    }

    // find it on a character
    for (const charId of Object.keys(DE.stateFor)) {
        const charState = DE.stateFor[charId];
        if (!charState) continue;
        const foundItem = findItemInArray(charState.carrying) || findItemInArray(charState.wearing);
        if (foundItem) {
            return foundItem;
        }
    }

    // find it everywhere
    for (const locationId of Object.keys(DE.world.locations)) {
        const location = DE.world.locations[locationId];
        for (const slotId of Object.keys(location.slots)) {
            const slot = location.slots[slotId];
            const foundItem = findItemInArray(slot.items);
            if (foundItem) {
                return foundItem;
            }
        }
    }
}

/**
 * @param {DEObject} DE
 * @param {DELocation | string} location
 * @returns {DELocation | undefined}
 */
function resolveLocation(DE, location) {
    return typeof location === "string" ? DE.world.locations[location] : location;
}

/**
 * @param {DEObject} DE
 * @param {DELocationSlot | string} slot
 * @returns {DELocationSlot | undefined}
 */
function resolveLocationSlot(DE, slot) {
    return typeof slot === "string" ? Object.values(DE.world.locations)
        .find(location => Object.prototype.hasOwnProperty.call(location.slots, slot))?.slots[slot] : slot;
}

/**
 * @param {DEObject} DE
 * @param {DECompleteCharacterReference | string} character
 * @returns {DECompleteCharacterReference}
 */
function requireCharacter(DE, character) {
    const resolved = resolveCharacter(DE, character);
    if (!resolved) throw new Error(`Character ${character} not found`);
    return resolved;
}

/**
 * @param {DEObject} DE
 * @param {DEItem | string} item
 * @returns {DEItem}
 */
function requireItem(DE, item) {
    const resolved = resolveItem(DE, item);
    if (!resolved) throw new Error(`Item ${item} not found`);
    return resolved;
}

/**
 * Contact identifies items throughout the observer's worn/carried inventory.
 * @param {DEObject} DE
 * @param {DEItem} item
 * @param {DECompleteCharacterReference | undefined} observer
 * @returns {boolean}
 */
function isItemCarriedOrWorn(DE, item, observer) {
    const state = observer && DE.stateFor[observer.id];
    if (!state) return false;
    const pending = [...state.carrying, ...state.wearing];
    const visited = new Set();
    while (pending.length) {
        const candidate = pending.pop();
        if (!candidate || visited.has(candidate)) continue;
        if (candidate.id === item.id) return true;
        visited.add(candidate);
        pending.push(...(candidate.containing || []), ...(candidate.ontop || []));
    }
    return false;
}

/**
 * @param {DEObject} DE
 * @param {DELocation | DELocationSlot} place
 * @param {DECompleteCharacterReference | string} inPerspectiveOf
 */
async function describePlace(DE, place, inPerspectiveOf) {
    const observer = requireCharacter(DE, inPerspectiveOf);
    const visibility = whatCanTheyMakeOfALocation(place, observer);
    if (observer.blindness === "full" || visibility.cantSee) {
        const observerName = DE.utils.templates.formatCharacterName(observer, observer, { capitalize: true });
        const placeName = "slots" in place
            ? DE.utils.templates.formatLocationName(place, observer)
            : DE.utils.templates.formatLocationSlotName(place, observer);
        if (observer.blindness === "full") {
            return `${observerName} ${DE.utils.templates.formatVerbToBe([observer])} completely blind and cannot see ${placeName} at all.`;
        }
        return `${observerName} cannot clearly see ${placeName}.`;
    }
    return typeof place.description === "string" ? place.description : await place.description({ char: observer });
}

/**
 * @param {{ id: string, name: string }} entity
 * @param {{ type?: "default" | "indefinite" | "definite", capitalize?: boolean, justName?: boolean }} [options]
 */
function formatPlaceName(entity, options) {
    let nameGiven = entity.name;
    if (options?.type === "indefinite") {
        nameGiven = (/^[aeiou]/i.test(nameGiven) ? "an " : "a ") + nameGiven;
    } else if (options?.type === "definite") {
        nameGiven = "the " + nameGiven;
    }
    if (options?.capitalize) {
        nameGiven = nameGiven.charAt(0).toUpperCase() + nameGiven.slice(1);
    }
    return options?.justName ? nameGiven : "<" + entity.id + ":" + nameGiven + ">";
}

/**
 * @param {DEObject} DE
 * @param {Array<DECompleteCharacterReference | string>} charsOrig  character id strings or references
 * @param {boolean} plain
 * @param {boolean} capitalize
 * @param {string} they
 * @param {string} he
 * @param {string} she
 * @param {string} theySingular
 * @returns {string}
 */
function getPronounHelperLocal(DE, charsOrig, plain, capitalize, they, he, she, theySingular) {
    // strings are character ids
    const chars = charsOrig.map(c => resolveCharacter(DE, c));

    const value = getPronounHelperLocalSimple(DE, charsOrig, they, he, she, theySingular);
    const formattedValue = capitalize ? value.charAt(0).toUpperCase() + value.slice(1) : value;
    if (plain) return formattedValue;

    return "<" + chars.map(c => c ? c.id : "unknown").join(",") + ":" + formattedValue + ">";
}

/**
 * @param {DEObject} DE
 * @param {Array<DECompleteCharacterReference | string>} charsOrig  character id strings or references
 * @param {string} they
 * @param {string} he
 * @param {string} she
 * @param {string} theySingular
 * @returns {string}
 */
function getPronounHelperLocalSimple(DE, charsOrig, they, he, she, theySingular) {
    // strings are character ids
    const chars = charsOrig.map(c => resolveCharacter(DE, c));

    if (!chars || chars.length === 0) return they;
    if (chars.length > 1) return they;
    const charRef = chars[0];
    if (!charRef) return theySingular;
    const pronouns = charRef.pronouns.toLowerCase();
    if (pronouns === "male") return he;
    if (pronouns === "female") return she;
    return theySingular;
}

/**
 * Groups structurally identical items, ignoring ids, in first-seen order.
 * @param {DEItem[]} items
 * @returns {Array<{ item: DEItem, amount: number }>}
 */
function getRepresentativeItems(items) {
    /** @type {Array<{ item: DEItem, amount: number }>} */
    const representatives = [];
    for (const item of items) {
        const existing = representatives.find(group => itemsEqualIgnoringId(group.item, item));
        if (existing) {
            existing.amount++;
        } else {
            representatives.push({ item, amount: 1 });
        }
    }
    return representatives;
}

/**
 * @type {Array<(destroyedItemsId: string[]) => Promise<void>>}
 */
let ACCUMULATED_SIDE_EFFECTS_READY_FUNCTIONS = [];

/**
 * @type {Map<string, { perspective: DEPerspective, perspectiveId: string }>}
 */
const CACHED_PERSPECTIVE = new Map();

/**
 * @param {DEObject} DE
 * @param {DEPerspective} perspective
 */
function storeCharacterPerspective(DE, perspective) {
    const keepPartyHistory = DE.userMode === "disembodied" || DE.userMode === "storymaster";
    const deleteAllPrevious = perspective.ownId !== DE.user &&
        !(keepPartyHistory && DE.party.includes(perspective.ownId));
    return DE.database.storePerspective(perspective, deleteAllPrevious);
}

/**
 * 
 * @param {DEObject} DE
 * @param {DECompleteCharacterReference} character
 * @param {string[]} [destroyedItemsIds]
 * @param {Omit<DEConversationMessage, "id">} [relatedConversationMessage]
 * @returns {Promise<[DEPerspective, string]>}
 */
async function cachedGetPerspective(DE, character, destroyedItemsIds, relatedConversationMessage) {
    if (CACHED_PERSPECTIVE.get(character.id)) {
        // @ts-expect-error
        return [CACHED_PERSPECTIVE.get(character.id).perspective, CACHED_PERSPECTIVE.get(character.id).perspectiveId];
    }
    const perspective = await getPerspective(DE, character, destroyedItemsIds, relatedConversationMessage);
    const beforePerspective = await storeCharacterPerspective(DE, perspective);
    CACHED_PERSPECTIVE.set(character.id, { perspective, perspectiveId: beforePerspective });
    return [perspective, beforePerspective];
}

/**
 * 
 * @param {string[]} destroyedItemsIds 
 */
export async function consumeAccumulatedSideEffectsReadyFunctions(destroyedItemsIds) {
    CACHED_PERSPECTIVE.clear();
    try {
        for (const fn of ACCUMULATED_SIDE_EFFECTS_READY_FUNCTIONS) {
            await fn(destroyedItemsIds);
        }
    } finally {
        ACCUMULATED_SIDE_EFFECTS_READY_FUNCTIONS = [];
        CACHED_PERSPECTIVE.clear();
    }
}

/** @param {number[]} a @param {number[]} b */
function normalizedCosine(a, b) {
    if (a.length !== b.length) throw new Error("Embedding dimensions differ.");
    let dot = 0, normA = 0, normB = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }
    if (!normA || !normB) return 0;
    const cosine = dot / Math.sqrt(normA * normB);
    return Math.max(0, Math.min(1, (cosine + 1) / 2));
}

/**
 * @template T
 * @param {string[]} candidates
 * @param {number} threshold
 * @param {(text: string) => Promise<number>} score
 * @param {(text: string, confidence: number) => T} match
 */
async function scoreFragmentCandidates(candidates, threshold, score, match) {
    const matches = [];
    let confidence = 0;
    for (const candidate of candidates) {
        const value = await score(candidate);
        matches.push(match(candidate, value));
        confidence = Math.max(confidence, value);
        if (value >= threshold) break;
    }
    return { matches, confidence };
}

/**
 * @param {DEngine} engine
 * @param {DEStoryFragment} fragment
 * @param {string[]} statements
 * @param {DEStoryFragmentMatchOptions} options
 * @param {"reverseEntailment" | "reverseContradiction"} field
 */
async function scoreFragmentStatements(engine, fragment, statements, options, field) {
    const [claims, nameMap] = convertFragmentToAnalyzableClaims(engine.getDEObject(), fragment, { for: "nli", analyzeDialogue: options.analyzeDialogue });
    return scoreFragmentCandidates(statements, options.stopAtFirstMatchWithConfidenceGreaterThanEq, async statement => {
        if (!claims.length) return 0;
        if (!engine.inferenceAdapter) throw new Error("No inference adapter configured.");
        // Batch all claims for this statement. Reverse scores use the claim as the premise.
        const results = await engine.inferenceAdapter.getNLIFor(await establishAndSimplifyStatment(engine.getDEObject(), statement, nameMap), claims, "only");
        let maximum = 0;
        for (const result of results) {
            const score = result[field];
            if (score === undefined) throw new Error(`Missing requested NLI score: ${field}`);
            maximum = Math.max(maximum, score);
        }
        return maximum;
    }, (statement, confidence) => ({ statement, confidence }));
}

/**
 * @param {DEObject} DE
 * @param {DEngine} engine
 * @returns {DEUtils}
 */
export const deEngineUtilsFn = (DE, engine) => ({
    engine: {
        informUpdate: () => {
            engine.informDEObjectUpdated();
        }
    },
    ai: {
        runQuestioningAgentOnCharacter: async (system, character, options) => {
            if (!engine.inferenceAdapter) throw new Error("No AI adapter configured.");
            const resolvedCharacter = requireCharacter(DE, character);

            const externalDescription = options.includeExternalDescription ?
                await getExternalDescriptionOfCharacter(DE, typeof character === "string" ? character : character.id, typeof character === "string" ? character : character.id, true, true) : null;
            const internalDescription = options.includeInternalDescription || options.includeLikesAndDislikes ?
                await getInternalDescriptionOfCharacter(DE, typeof character === "string" ? character : character.id, [], []) : null;

            const messagesToAnalyze = options.addStory !== "none" ? await getStoryFragment(engine, resolvedCharacter, {
                msgLimit: "ALL",
                includeRejectedMessages: false,
                perspective: "character",
                useExponentialShrinkingSelectiveContextWindowStrategy: true,
            }) : null;

            const externalDescriptionText = externalDescription ?  "#" + DE.utils.templates.formatCharacterName(character, typeof character === "string" ? character : character.id, { capitalize: true }) + " external description:\n\n" + externalDescription.description : "";
            const internalDescriptionText = options.includeInternalDescription && internalDescription ?  "#" + DE.utils.templates.formatCharacterName(character, typeof character === "string" ? character : character.id, { capitalize: true }) + " internal description:\n\n" + internalDescription.general : "";
            const likesText = options.includeLikesAndDislikes && internalDescription ?  "#" + DE.utils.templates.formatCharacterName(character, typeof character === "string" ? character : character.id, { capitalize: true }) + " likes:\n\n" + internalDescription.likes.join(", ") : "";
            const dislikesText = options.includeLikesAndDislikes && internalDescription ?  "#" + DE.utils.templates.formatCharacterName(character, typeof character === "string" ? character : character.id, { capitalize: true }) + " dislikes:\n\n" + internalDescription.dislikes.join(", ") : "";

            let contextInfoBefore = externalDescriptionText;
            if (options.includeInternalDescription && internalDescription) {
                contextInfoBefore += "\n\n" + internalDescriptionText;
            }
            if (options.includeLikesAndDislikes && internalDescription) {
                contextInfoBefore += "\n\n" + likesText + "\n\n" + dislikesText;
            }

            if (options.includeMore) {
                contextInfoBefore += "\n\n" + options.includeMore.join("\n\n");
            }

            const customAgent = engine.inferenceAdapter.runQuestioningCustomAgentOn("questions-run", {
                system,
                contextInfoBefore,
                contextInfoAfter: null,
                remarkUnprocessedMessagesForAnalysis: false,
                messages: options.addStory !== "none" ? convertMessagesToSimpleList(
                    options.addStory,
                    messagesToAnalyze ? messagesToAnalyze.messages : [],
                    // if objective the perspective is null so it shows hallucinations as they are
                    // if not then we use the character's perspective so hallucinations appear as normal dialogue
                    options.addStory === "objective" ? null : resolvedCharacter.id,
                ) : [],
            });

            return customAgent;
        },
    },
    id: {
        async findBestIdentifier(id, name, characterEmitterId) {
            characterEmitterId = typeof characterEmitterId === "string" || !characterEmitterId ? characterEmitterId : characterEmitterId.id;
            return findBestIdentifier(DE, id, name, characterEmitterId);
        },
        characterIdGenerator(charName) {
            DE.counters.characters = (DE.counters.characters || 0) + 1;
            return "character-" + DE.counters.characters;
        },
        itemIdGenerator(itemName) {
            const normalizedItemName = itemName ? itemName.toLowerCase().replace(/\s+/g, "-") : "item";
            DE.counters.itemId[normalizedItemName] = (DE.counters.itemId[normalizedItemName] || 0) + 1;
            return "item-" + normalizedItemName + "-" + DE.counters.itemId[normalizedItemName];
        },
        locationIdGenerator(locationName) {
            const normalizedLocationName = locationName ? locationName.toLowerCase().replace(/\s+/g, "-") : "location";
            DE.counters.locationId[normalizedLocationName] = (DE.counters.locationId[normalizedLocationName] || 0) + 1;
            return "location-" + normalizedLocationName + "-" + DE.counters.locationId[normalizedLocationName];
        },
    },

    items: {
        whatCanTheyMakeOfAnItem(item, inPerspectiveOf) {
            return whatCanTheyMakeOfAnItem(DE, requireItem(DE, item), requireCharacter(DE, inPerspectiveOf));
        },
        getItemById(itemId) {
            return resolveItem(DE, itemId) || null;
        },
        getRepresentativeContents(item) {
            return getRepresentativeItems(requireItem(DE, item).containing || []);
        },
        getRepresentativeOntop(item) {
            return getRepresentativeItems(requireItem(DE, item).ontop || []);
        },
        getDescriptionOfItem(item, inPerspectiveOf) {
            const itemResolved = resolveItem(DE, item);
            if (!itemResolved) {
                throw new Error(`Item ${item} not found`);
            }
            const sizeVisibility = DE.utils.items.canSeeItem(itemResolved, inPerspectiveOf);
            const perspectiveCharacter = resolveCharacter(DE, inPerspectiveOf ?? null);
            if (!perspectiveCharacter) {
                throw new Error(`Character ${inPerspectiveOf} not found`);
            }
            if (isItemCarriedOrWorn(DE, itemResolved, perspectiveCharacter)) {
                return itemResolved.description;
            }
            const perspectiveCharacterName = DE.utils.templates.formatCharacterName(perspectiveCharacter, perspectiveCharacter, { capitalize: true });
            if (sizeVisibility === "invisible") {
                return perspectiveCharacterName + " cannot see " + DE.utils.templates.formatItemName(itemResolved, perspectiveCharacter, { capitalize: false });
            } else if (sizeVisibility === "perceived") {
                return perspectiveCharacterName + " knows but cannot see " + DE.utils.templates.formatItemName(itemResolved, perspectiveCharacter, { capitalize: false });
            } else {
                return itemResolved.description;
            }
        },
        canSeeItem(item, inPerspectiveOf) {
            const resolvedItem = requireItem(DE, item);
            const observer = resolveCharacter(DE, inPerspectiveOf ?? null);
            if (inPerspectiveOf && !observer) throw new Error(`Character ${inPerspectiveOf} not found`);

            const sizeVisibility = getSizeVisibility(resolvedItem.volumeLiters, observer || null);

            if (observer) {
                const observerLocation = DE.stateFor[observer.id].location;

                /**
                 * @param {DEItem[]} items
                 * @param {Array<string | DEItem>} accumulator
                 * @returns {Array<string | DEItem> | null}
                 */
                const findItemInList = (items, accumulator) => {
                    for (const i of items) {
                        if (i.id === resolvedItem.id) {
                            return accumulator;
                        }

                        if (i.containing) {
                            const currentPath = [...accumulator, i, "containing"];
                            const foundInContaining = findItemInList(i.containing, currentPath);
                            if (foundInContaining) {
                                return foundInContaining;
                            }
                        }

                        if (i.ontop) {
                            const currentPath = [...accumulator, i, "ontop"];
                            const foundInOntop = findItemInList(i.ontop, currentPath);
                            if (foundInOntop) {
                                return foundInOntop;
                            }
                        }
                    }
                    return null;
                };

                /**
                 * @type {Array<string | DEItem> | null}
                 */
                let foundAtLocation = null;
                for (const slot of Object.keys(DE.world.locations[observerLocation].slots)) {
                    foundAtLocation = findItemInList(DE.world.locations[observerLocation].slots[slot].items, ["slots", slot, "items"]);
                    if (foundAtLocation) {
                        break;
                    }
                }

                if (!foundAtLocation) {
                    const charactersAtLocation = DE.utils.world.allCharactersAtLocation(observerLocation);
                    for (const char of charactersAtLocation) {
                        foundAtLocation = findItemInList(DE.stateFor[char.id].carrying, ["characters", char.id, "carrying"]) || findItemInList(DE.stateFor[char.id].wearing, ["characters", char.id, "wearing"]);
                        if (foundAtLocation) {
                            break;
                        }
                    }
                }

                if (!foundAtLocation) {
                    return "invisible";
                }

                // secondly we must check if the observer is carrying that item or wearing it, that guarantees at least a perceived visibility
                const observerIsCarryingOrWearingIt = foundAtLocation[0] === "characters" && foundAtLocation[1] === observer.id;
                if (observerIsCarryingOrWearingIt) {
                    return sizeVisibility === "invisible" ? "perceived" : sizeVisibility;
                }

                // lastly we must check if the observer is insideOrAtop the item recursively
                const observerExactLocation = getCharacterExactLocation(DE, observer);
                if (observerExactLocation.accumulatedItems.some(itemInPath => itemInPath.id === resolvedItem.id)) {
                    return sizeVisibility === "invisible" ? "perceived" : sizeVisibility;
                }

                // now to force this invisible situation, if the item is inside a closed opaque container
                const closedOpaqueContainerInPath = foundAtLocation.some((pathElement, index) => {
                    if (typeof pathElement === "string") return false;

                    // not a container
                    if (!pathElement.containerProperties) return false;

                    // not a container that can be open and closed
                    if (!pathElement.containerProperties.openable) return false;

                    const nextPathElement = foundAtLocation[index + 1];
                    // not inside the container
                    if (nextPathElement !== "containing") return false;

                    // closed and opaque, so the observer cannot see inside it
                    return (!pathElement.state.opened && !pathElement.containerProperties.canSeeContentsFromOutside);
                });

                if (closedOpaqueContainerInPath) {
                    return "invisible";
                }
            }

            return sizeVisibility;
        },
        newItem(definition) {
            const id = DE.utils.id.itemIdGenerator(definition.name);
            return { ...definition, id };
        },
        newClonableItemFactory(definitionFn) {
            return (amount) => {
                if (amount <= 0) {
                    return [];
                }
                const clones = [];
                for (let i = 0; i < amount; i++) {
                    const definition = definitionFn();
                    const newId = DE.utils.id.itemIdGenerator(definition.name);
                    /** @type {DEItem} */
                    const newItem = { ...definition, id: newId, containingCharacters: [], ontopCharacters: [] };
                    clones.push(newItem);
                }
                return clones;
            };
        },
        cloneItem(item, amount) {
            if (amount <= 0) {
                return [];
            }
            item = requireItem(DE, item);
            const clones = [];
            for (let i = 0; i < amount; i++) {
                const newId = DE.utils.id.itemIdGenerator(item.name);
                /**
                 * @type {DEItem}
                 */
                const newItem = { ...item, id: newId, containing: [], ontop: [], containingCharacters: [], ontopCharacters: [] };
                if (item.containing) {
                    for (const containedItem of item.containing) {
                        const singleClone = DE.utils.items.cloneItem(containedItem, 1)[0];
                        if (singleClone) {
                            newItem.containing.push(singleClone);
                        }
                    }
                }
                if (item.ontop) {
                    for (const ontopItem of item.ontop) {
                        const singleClone = DE.utils.items.cloneItem(ontopItem, 1)[0];
                        if (singleClone) {
                            newItem.ontop.push(singleClone);
                        }
                    }
                }
                clones.push(newItem);
            }
            return clones;
        },
        shallowCloneItem(item, amount) {
            if (amount <= 0) {
                return [];
            }
            item = requireItem(DE, item);
            const clones = [];
            for (let i = 0; i < amount; i++) {
                const newId = DE.utils.id.itemIdGenerator(item.name);
                /**
                 * @type {DEItem}
                 */
                const newItem = { ...item, id: newId, containing: [], ontop: [], containingCharacters: [], ontopCharacters: [] };
                clones.push(newItem);
            }
            return clones;
        },
    },

    world: {
        whatCanTheyMakeOfALocation(locationOrSlot, inPerspectiveOf) {
            const place = typeof locationOrSlot === "string"
                ? resolveLocation(DE, locationOrSlot) || resolveLocationSlot(DE, locationOrSlot)
                : locationOrSlot;
            if (!place) throw new Error(`Location or slot ${locationOrSlot} not found`);
            return whatCanTheyMakeOfALocation(place, requireCharacter(DE, inPerspectiveOf));
        },
        getLocationSlotById(slotId) {
            return resolveLocationSlot(DE, slotId) || null;
        },
        getCharacterIdsAtLocationSlot(slot) {
            const resolvedSlot = resolveLocationSlot(DE, slot);
            if (!resolvedSlot) throw new Error(`Location slot ${slot} not found`);
            return Object.keys(DE.stateFor).filter(id => {
                const state = DE.stateFor[id];
                if ((state.deadEnded && !state.dead) || !DE.characters[id]) return false;
                const location = getCharacterExactLocation(DE, DE.characters[id]);
                const slotId = location.itemPath?.[0] === 'slots' ? location.itemPath[1]
                    : location.beingCarriedById ? DE.stateFor[location.beingCarriedById].locationSlot : state.locationSlot;
                return slotId === resolvedSlot.id;
            });
        },
        getRepresentativeItemsAtLocationSlot(slot) {
            const resolvedSlot = resolveLocationSlot(DE, slot);
            if (!resolvedSlot) throw new Error(`Location slot ${slot} not found`);
            return getRepresentativeItems(resolvedSlot.items);
        },
        async getDescriptionOfLocation(location, inPerspectiveOf) {
            const resolvedLocation = resolveLocation(DE, location);
            if (!resolvedLocation) throw new Error(`Location ${location} not found`);
            return describePlace(DE, resolvedLocation, inPerspectiveOf);
        },
        async getDescriptionOfLocationSlot(location, slot, inPerspectiveOf) {
            const resolvedLocation = resolveLocation(DE, location);
            if (!resolvedLocation) throw new Error(`Location ${location} not found`);
            if (typeof slot !== "string" && "gender" in slot) {
                throw new Error("Expected a location slot reference");
            }
            const slotId = typeof slot === "string" ? slot : slot.id;
            const resolvedSlot = typeof slot === "string" ? resolvedLocation.slots[slotId] : slot;
            if (!resolvedSlot || !Object.prototype.hasOwnProperty.call(resolvedLocation.slots, slotId)) {
                throw new Error(`Location slot ${slotId} not found in location ${resolvedLocation.id}`);
            }
            return describePlace(DE, resolvedSlot, inPerspectiveOf);
        },
        defineGlobalInterest(interest) {
            if (DE.interests[interest.id]) {
                console.warn(`Interest with id ${interest.id} already exists, mixing it.`);
                if (!Array.isArray(DE.interests[interest.id].template)) {
                    DE.interests[interest.id].template = [DE.interests[interest.id].template];
                }
                if (Array.isArray(interest.template)) {
                    DE.interests[interest.id].template.push(...interest.template);
                } else {
                    DE.interests[interest.id].template.push(interest.template);
                }
            } else {
                DE.interests[interest.id] = interest;
            }
        },
        newLocation(locationDef, slots, scriptGivenId) {
            const actualScriptGivenId = scriptGivenId || locationDef.script + ":" + locationDef.name;

            /**
             * @param {string | null} withId 
             * @returns 
             */
            const generateStatefulLocation = (withId) => {
                const id = withId || DE.utils.id.locationIdGenerator(locationDef.name);

                /**
                 * @type {Record<string, DELocationSlot>}
                 */
                const slotsObj = {};

                for (const slot of slots()) {
                    const slotId = DE.utils.id.locationIdGenerator(slot.name);
                    slotsObj[slotId] = {
                        ...slot,
                        id: slotId,
                    }
                }

                /**
                 * @type {DEStatefulLocation}
                 */
                const statefulLocation = {
                    ...locationDef,
                    slots: slotsObj,
                    id: id,
                    scriptGivenId: actualScriptGivenId,
                    internalState: {
                        // @ts-ignore
                        currentWeather: null,
                        // @ts-ignore
                        currentWeatherHasBeenOngoingFor: null,
                    }
                };

                return statefulLocation;
            }


            const alreadyExistingLocationId = Object.keys(DE.world.locations).find(key => DE.world.locations[key].scriptGivenId === actualScriptGivenId);
            if (alreadyExistingLocationId) {
                const alreadyExistingLocation = DE.world.locations[alreadyExistingLocationId];
                const statefulLocation = generateStatefulLocation(alreadyExistingLocationId);
                for (const property of Object.keys(statefulLocation)) {
                    if (!["id", "scriptGivenId", "slots", "state", "internalState"].includes(property)) {
                        // @ts-ignore
                        alreadyExistingLocation[property] = statefulLocation[property];
                    }
                }
                for (const slotId of Object.keys(statefulLocation.slots)) {
                    if (!alreadyExistingLocation.slots[slotId]) {
                        alreadyExistingLocation.slots[slotId] = statefulLocation.slots[slotId];
                    } else {
                        for (const property of Object.keys(statefulLocation.slots[slotId])) {
                            if (!["id", "state", "internalState", "items"].includes(property)) {
                                // @ts-ignore
                                alreadyExistingLocation.slots[slotId][property] = statefulLocation.slots[slotId][property];
                            }
                        }
                    }
                }
                return alreadyExistingLocation;
            } else {
                const statefulLocation = generateStatefulLocation(null);
                if (statefulLocation.parent) {
                    const parentLocation = DE.world.locations[statefulLocation.parent];
                    if (!parentLocation) {
                        console.warn(`Parent location ${statefulLocation.parent} not found for location ${statefulLocation.name}`);
                        DE.world.locations[statefulLocation.id] = statefulLocation;
                        return DE.world.locations[statefulLocation.id];
                    }

                    if (!locationDef.ownWeatherSystem) {
                        statefulLocation.internalState.currentWeather = parentLocation.internalState.currentWeather;
                        statefulLocation.internalState.currentWeatherHasBeenOngoingFor = parentLocation.internalState.currentWeatherHasBeenOngoingFor;
                    }
                }

                DE.world.locations[statefulLocation.id] = statefulLocation;
                return statefulLocation;
            }
        },
        newConnection(connectionDef) {
            const id = connectionDef.from + " to " + connectionDef.to;
            const existingConnection = DE.world.connections[id];
            DE.world.connections[id] = connectionDef;
            if (existingConnection && existingConnection.state) {
                DE.world.connections[id].state = existingConnection.state;
            }
            return DE.world.connections[id];
        },
        allWorldCharacters() {
            // Keys in stateFor are character ids
            return Object.keys(DE.stateFor).filter((charId) => !DE.stateFor[charId].deadEnded).map(id => DE.characters[id]);
        },
        allWorldCharactersButUser() {
            return Object.keys(DE.stateFor).filter(id => id !== DE.user && !DE.stateFor[id].deadEnded).map(id => DE.characters[id]);
        },
        currentLocation() {
            return DE.world.currentLocation;
        },
        currentLocationIsInVehicle() {
            return !!DE.world.locations[DE.world.currentLocation]?.vehicleType || false;
        },
        currentLocationIsSafe() {
            return DE.world.locations[DE.world.currentLocation]?.isSafe || false;
        },
        allCharactersAtLocation(locationId) {
            locationId = typeof locationId === "string" ? locationId : locationId.id;
            const result = [];
            for (const charId of Object.keys(DE.stateFor)) {
                if (DE.stateFor[charId].location === locationId) {
                    if (DE.stateFor[charId].deadEnded && !DE.stateFor[charId].dead) continue;
                    const charRef = DE.characters[charId];
                    if (charRef) result.push(charRef);
                }
            }
            return result;
        },
        locationIsVehicle(locationId) {
            return !!resolveLocation(DE, locationId)?.vehicleType || false;
        },
        locationIsSafe(locationId) {
            return resolveLocation(DE, locationId)?.isSafe || false;
        },
    },

    characters: {
        newCharacter(characterDef, scriptGivenId) {
            const actualScriptGivenId = scriptGivenId || characterDef.script + ":" + characterDef.name;
            // Search for an existing character that has the same id
            const existingChar = Object.values(DE.characters).find(c => c.scriptGivenId === actualScriptGivenId);
            if (!existingChar) {
                const id = DE.utils.id.characterIdGenerator(characterDef.name);
                const charWithId = { ...characterDef, id, scriptGivenId: actualScriptGivenId };
                DE.characters[id] = charWithId;
                return charWithId;
            }

            DE.characters[existingChar.id] = {
                ...characterDef,
                id: existingChar.id,
                state: existingChar.state,
                scriptGivenId: existingChar.scriptGivenId,
            };

            if (DE.internalState["CHARACTER_OVERRIDES_" + existingChar.scriptGivenId]) {
                Object.assign(DE.characters[existingChar.id], DE.internalState["CHARACTER_OVERRIDES_" + existingChar.scriptGivenId]);
            }
            return DE.characters[existingChar.id];
        },
        defineStateInAllCharacters(stateName, stateDefinition) {
            Object.values(DE.characters).forEach((character) => {
                defineStateInCharacter(DE, character, stateName, stateDefinition);
            });
            return stateDefinition;
        },
        defineStateInCharacter(character, stateName, stateDefinition) {
            const characterRef = resolveCharacter(DE, character);
            if (!characterRef) {
                if (typeof character === "string") {
                    console.warn(`Character with id ${character} not found`);
                } else {
                    console.warn(`Received null as character reference when trying to create state ${stateName}`);
                }
                return null;
            }
            return defineStateInCharacter(DE, characterRef, stateName, stateDefinition);
        },
        defineBond(char1, towards, bondDefinition, options = { forceOverride: false }) {
            const char1Ref = resolveCharacter(DE, char1);
            const towardsRef = resolveCharacter(DE, towards);

            if (!char1Ref) {
                if (typeof char1 === "string") {
                    console.warn(`Character with id ${char1} not found when trying to create bond towards ${towards}`);
                } else {
                    console.warn(`Received null as char1 reference when trying to create bond towards ${towards}`);
                }
                return null;
            }

            if (!towardsRef) {
                if (typeof towards === "string") {
                    console.warn(`Character with id ${towards} not found when trying to create bond from ${char1}`);
                } else {
                    console.warn(`Received null as towards reference when trying to create bond from ${char1}`);
                }
                return null;
            }

            if (!options.forceOverride) {
                // bonds are keyed by character id; DEBond.towards is also a character id
                const existingBond = DE.bonds[char1Ref.id].list.find(b => b.towards === towardsRef.id);
                if (existingBond) {
                    return existingBond;
                }
            }
            const newBond = {
                towards: towardsRef.id,
                ...bondDefinition,
            };
            DE.bonds[char1Ref.id].list.push(newBond);
            return newBond;
        },
        defineMutualBond(char1, char2, bondDefinition) {
            const bond1 = DE.utils.characters.defineBond(char1, char2, bondDefinition, { forceOverride: true });
            const bond2 = DE.utils.characters.defineBond(char2, char1, bondDefinition);
            return [bond1, bond2];
        },
        defineObjectiveFamilyRelation(char1, towards, relation) {
            const character1 = resolveCharacter(DE, char1);
            const towardsRef = resolveCharacter(DE, towards);

            if (!character1) {
                throw new Error(`Character with id ${char1} not found when trying to create family relation towards ${towards}`);
            }
            if (!towardsRef) {
                throw new Error(`Character with id ${towards} not found when trying to create family relation from ${char1}`);
            }

            const familyTie1 = { relation };
            const familyTie2 = { relation };

            if (!towardsRef) {
                console.warn(`Character with id ${towards} not found when trying to create family relation from ${char1}`);
            } else if (character1) {
                /** @type {DEFamilyRelation} */
                let inverseRelation;
                switch (relation) {
                    case "parent":
                        inverseRelation = "child";
                        break;
                    case "child":
                        inverseRelation = "parent";
                        break;
                    case "sibling":
                        inverseRelation = "sibling";
                        break;
                    case "spouse":
                        inverseRelation = "spouse";
                        break;
                    case "cousin":
                        inverseRelation = "cousin";
                        break;
                    case "uncle":
                    case "aunt":
                        inverseRelation = character1.genderAppearance <= 0.75 ? "nephew" : "niece";
                        break;
                    case "grandparent":
                        inverseRelation = "grandchild";
                        break;
                    case "grandchild":
                        inverseRelation = "grandparent";
                        break;
                    case "niece":
                    case "nephew":
                        inverseRelation = character1.genderAppearance <= 0.75 ? "uncle" : "aunt";
                        break;
                    case "half sibling":
                        inverseRelation = "half sibling";
                        break;
                    case "step parent":
                        inverseRelation = "step child";
                        break;
                    case "step child":
                        inverseRelation = "step parent";
                        break;
                    case "step sibling":
                        inverseRelation = "step sibling";
                        break;
                    case "step grandparent":
                        inverseRelation = "step grandchild";
                        break;
                    case "step grandchild":
                        inverseRelation = "step grandparent";
                        break;
                    default:
                        inverseRelation = "other";
                }

                familyTie2.relation = inverseRelation;
            } else {
                console.warn(`Received null as character reference when trying to create family relation towards ${towards}`);
            }

            character1.objectiveFamilyTies[towardsRef.id] = familyTie1;
            towardsRef.objectiveFamilyTies[character1.id] = familyTie2;

            return [familyTie1, familyTie2];
        },
        newTrigger(character, trigger) {
            const characterRef = resolveCharacter(DE, character);
            if (!characterRef) {
                if (typeof character === "string") {
                    console.warn(`Character with id ${character} not found when trying to create trigger`);
                } else {
                    console.warn(`Received null as character reference when trying to create trigger`);
                }
                return;
            }
            characterRef.triggers.push(trigger);
        },
        newTriggerInAllCharacters(trigger) {
            Object.values(DE.characters).forEach((character) => {
                DE.utils.characters.newTrigger(character, trigger);
            });
        },
        createVoiceFromPreset(presetName) {
            // TODO: Implement voice presets
            return {
                mute: false,
                description: "",
                sounds: [],
                modes: [],
            };
        },
        createVoice(description) {
            if (description.sounds) {
                description = { ...description, sounds: description.sounds.map(sound => ({
                    ...sound, label: sound.label.trim().toLowerCase(),
                })) };
            }
            const reservedNames = [...emotions, "normal", "none"];
            /** @type {Array<string>} */
            const usedInSounds = [];
            if (description.sounds) {
                for (const sound of description.sounds) {
                    if (!/^[a-z]+$/.test(sound.label)) {
                        throw new Error(`Sound label ${sound.label} is invalid. It must be lowercase letters only.`);
                    }
                    if (reservedNames.includes(sound.label)) {
                        throw new Error(`Sound label ${sound.label} is a reserved name.`);
                    }
                    if (usedInSounds.includes(sound.label)) {
                        throw new Error(`Sound label ${sound.label} is already used by another sound.`);
                    }
                    usedInSounds.push(sound.label);
                }
            }
            /** @type {Array<string>} */
            const usedInModes = [];
            if (description.modes) {
                for (const mode of description.modes) {
                    if (!/^[a-z]+$/.test(mode.label)) {
                        throw new Error(`Mode label ${mode.label} is invalid. It must be lowercase letters only.`);
                    }
                    if (reservedNames.includes(mode.label)) {
                        throw new Error(`Mode label ${mode.label} is a reserved name.`);
                    }
                    if (usedInSounds.includes(mode.label)) {
                        throw new Error(`Mode label ${mode.label} is already used by a sound.`);
                    }
                    if (usedInModes.includes(mode.label)) {
                        throw new Error(`Mode label ${mode.label} is already used by another mode.`);
                    }
                    usedInModes.push(mode.label);
                }
            }
            return description;
        },
    },

    conversations: {
        getFirstConversationAndMessageForCharacter: async (character) => {
            const resolvedCharacter = resolveCharacter(DE, character);
            if (!resolvedCharacter) {
                throw new Error(`Character ${character} not found`);
            }

            const charState = DE.stateFor[resolvedCharacter.id];
            if (!charState) {
                throw new Error(`Character ${resolvedCharacter.id} does not have a state in DE.stateFor`);
            }

            if (!charState.conversationId) {
                return {
                    conversation: null,
                    message: null,
                };
            }

            let currentlyConsideredConversation = await DE.database.getConversation(charState.conversationId);
            if (!currentlyConsideredConversation) {
                throw new Error(`Conversation ${charState.conversationId} not found`);
            }
            while (true) {
                const previousConversationId = currentlyConsideredConversation.previousConversationIdsPerParticipant[resolvedCharacter.id];
                if (!previousConversationId) {
                    break;
                }
                const previousConversation = await DE.database.getConversation(previousConversationId);
                if (!previousConversation) {
                    throw new Error(`Previous conversation ${previousConversationId} not found`);
                }
                currentlyConsideredConversation = previousConversation;
            }
            const isOmniscientUser = DE.user === resolvedCharacter.id && DE.userMode === "storymaster";
            return findVisibleConversationMessage(DE, resolvedCharacter.id, currentlyConsideredConversation, 0, 1, isOmniscientUser);
        },
        getLastConversationAndMessageForCharacter: async (character) => {
            const resolvedCharacter = resolveCharacter(DE, character);
            if (!resolvedCharacter) {
                throw new Error(`Character ${character} not found`);
            }

            const charState = DE.stateFor[resolvedCharacter.id];
            if (!charState) {
                throw new Error(`Character ${resolvedCharacter.id} does not have a state in DE.stateFor`);
            }

            if (!charState.conversationId) {
                return {
                    conversation: null,
                    message: null,
                };
            }

            const conversation = await DE.database.getConversation(charState.conversationId);
            if (!conversation) {
                throw new Error(`Conversation ${charState.conversationId} not found`);
            }

            const isOmniscientUser = DE.user === resolvedCharacter.id && DE.userMode === "storymaster";
            return findVisibleConversationMessage(DE, resolvedCharacter.id, conversation, conversation.messages.length - 1, -1, isOmniscientUser);
        },
        getPreviousConversationAndMessageForCharacter: async (character, conversation, message) => {
            const resolvedCharacter = resolveCharacter(DE, character);
            if (!resolvedCharacter) {
                throw new Error(`Character ${character} not found`);
            }
            const resolvedConversation = await DE.utils.conversations.getConversation(conversation);
            if (!resolvedConversation) {
                throw new Error(`Conversation ${conversation} not found`);
            }
            const resolvedMessage = typeof message === "string" ? resolvedConversation.messages.find(m => m.id === message) : message;
            if (!resolvedMessage) {
                throw new Error(`Message ${message} not found in conversation ${resolvedConversation.id}`);
            }
            const currentIndexInConversation = resolvedConversation.messages.findIndex(m => m.id === resolvedMessage.id);
            if (currentIndexInConversation === -1) {
                throw new Error(`Message ${resolvedMessage.id} not found in conversation ${resolvedConversation.id}`);
            }
            const isOmniscientUser = DE.user === resolvedCharacter.id && DE.userMode === "storymaster";
            return findVisibleConversationMessage(DE, resolvedCharacter.id, resolvedConversation, currentIndexInConversation - 1, -1, isOmniscientUser);
        },
        getNextConversationAndMessageForCharacter: async (character, conversation, message) => {
            const resolvedCharacter = resolveCharacter(DE, character);
            if (!resolvedCharacter) {
                throw new Error(`Character ${character} not found`);
            }
            const resolvedConversation = await DE.utils.conversations.getConversation(conversation);
            if (!resolvedConversation) {
                throw new Error(`Conversation ${conversation} not found`);
            }
            const resolvedMessage = typeof message === "string" ? resolvedConversation.messages.find(m => m.id === message) : message;
            if (!resolvedMessage) {
                throw new Error(`Message ${message} not found in conversation ${resolvedConversation.id}`);
            }
            const currentIndexInConversation = resolvedConversation.messages.findIndex(m => m.id === resolvedMessage.id);
            if (currentIndexInConversation === -1) {
                throw new Error(`Message ${resolvedMessage.id} not found in conversation ${resolvedConversation.id}`);
            }
            const isOmniscientUser = DE.user === resolvedCharacter.id && DE.userMode === "storymaster";
            return findVisibleConversationMessage(DE, resolvedCharacter.id, resolvedConversation, currentIndexInConversation + 1, 1, isOmniscientUser);
        },
        getConversation: async function (conversationId) {
            return typeof conversationId === "string" ? DE.database.getConversation(conversationId) : conversationId;
        },
        getAllConversationsAtLocation: async function (locationId) {
            // this already removes dead ended characters
            const allCharactersAtLocation = DE.utils.world.allCharactersAtLocation(locationId);
            const allConversationIds = new Set();
            for (const character of allCharactersAtLocation) {
                const charState = DE.stateFor[character.id];
                if (charState && charState.conversationId) {
                    allConversationIds.add(charState.conversationId);
                }
            }
            const conversations = (await Promise.all(Array.from(allConversationIds).map(id => DE.database.getConversation(id)))).filter(c => c !== null);

            /**
             * @param {string} charId 
             * @returns 
             */
            const filterByNotDeadEnded = (charId) => {
                const charState = DE.stateFor[charId];
                const isDeadEnded = charState && charState.deadEnded && !charState.dead;
                return !isDeadEnded;
            };
            const foundCharacters = allCharactersAtLocation.map(character => character.id).filter(filterByNotDeadEnded);
            const groupedCharacters = new Set(conversations.flatMap(c => c.participants).filter(filterByNotDeadEnded));
            return {
                conversations,
                foundCharacters,
                leftoverCharacters: foundCharacters.filter(id => !groupedCharacters.has(id)),
            };
        },
        async newConversation(conversation, options = {}) {
            const participants = conversation.participants;

            if ((!participants || participants.length === 0) && (!options.unsafeMode)) {
                throw new Error("Conversation must have at least one participant");
            }

            if (!options.unsafeMode) {
                // participants are character ids
                for (const participant of participants) {
                    if (!DE.characters[participant]) {
                        throw new Error(`Participant ${participant} does not exist in DE.characters`);
                    }
                }

                const hasUserInvolved = participants.includes(DE.user);
                if (hasUserInvolved && conversation.pseudoConversation) {
                    throw new Error("Cannot create a pseudo-conversation with the user involved");
                }
            }

            /**
             * @type {Record<string, { locationId: string; locationNameAtTheTime: string; locationSlotId: string; locationSlotNameAtTheTime: string;}>}
             */
            const locationsRecord =
                // @ts-ignore
                options.__newLocationsMemorySaveHack || {};

            // @ts-ignore
            if (!options.__newLocationsMemorySaveHack) {

                for (const participantId of participants) {
                    const charState = DE.stateFor[participantId];
                    if (!charState && !options.unsafeMode) {
                        throw new Error(`Participant ${participantId} does not have a state in DE.stateFor`);
                    }
                    if (charState) {
                        let expectedLocationId = charState.location;
                        let expectedLocationSlotId = charState.locationSlot;
                        let expectedLocationSlotIdIsRandomlyChosen = false;
                        if (options.teleportParticipantsTo) {
                            if (typeof options.teleportParticipantsTo === "string") {
                                expectedLocationId = options.teleportParticipantsTo;
                                // pick a random slot in the location
                                const location = DE.world.locations[expectedLocationId];
                                if (!location) {
                                    throw new Error(`Location ${expectedLocationId} does not exist in DE.world.locations`);
                                }
                                expectedLocationSlotId = Object.keys(location.slots)[Math.floor(Math.random() * Object.keys(location.slots).length)];
                                expectedLocationSlotIdIsRandomlyChosen = true;
                            } else if (Array.isArray(options.teleportParticipantsTo)) {
                                expectedLocationId = options.teleportParticipantsTo[0];
                                expectedLocationSlotId = options.teleportParticipantsTo[1];
                            } else if (typeof options.teleportParticipantsTo === "function") {
                                const value = options.teleportParticipantsTo(DE.characters[participantId]);
                                if (typeof value === "string") {
                                    expectedLocationId = value;
                                    const location = DE.world.locations[expectedLocationId];
                                    if (!location) {
                                        throw new Error(`Location ${expectedLocationId} does not exist in DE.world.locations`);
                                    }
                                    expectedLocationSlotId = Object.keys(location.slots)[Math.floor(Math.random() * Object.keys(location.slots).length)];
                                    expectedLocationSlotIdIsRandomlyChosen = true;
                                } else if (Array.isArray(value)) {
                                    expectedLocationId = value[0];
                                    expectedLocationSlotId = value[1];
                                } else if (value === null) {
                                    // do not teleport
                                } else {
                                    throw new Error(`Invalid teleportParticipantsTo value for participant ${participantId}`);
                                }
                            } else {
                                throw new Error(`Invalid teleportParticipantsTo value`);
                            }

                            if (expectedLocationSlotIdIsRandomlyChosen ? (charState.location !== expectedLocationId) : (charState.location !== expectedLocationId || charState.locationSlot !== expectedLocationSlotId)) {
                                // teleport them
                                charState.location = expectedLocationId;
                                charState.locationSlot = expectedLocationSlotId;
                            }
                        }
                        locationsRecord[participantId] = {
                            // A location-only teleport keeps the current slot when already
                            // there. Record the actual position, not the unused random slot.
                            locationId: charState.location,
                            locationNameAtTheTime: DE.world.locations[charState.location]?.name || "Unknown Location",
                            locationSlotId: charState.locationSlot,
                            locationSlotNameAtTheTime: DE.world.locations[charState.location]?.slots?.[charState.locationSlot]?.name || "Unknown Place",
                        };
                    }
                }
            }

            /** @type {Omit<DEConversation, "id">} */
            const newConversation = {
                bondsAtEnd: null,
                bondsAtStart: {},
                participants: participants,
                locations: locationsRecord,
                communicators: conversation.communicators || {},
                messages: [],
                pseudoConversation: conversation.pseudoConversation || false,
                previousConversationIdsPerParticipant: {},
                startTime: { ...DE.currentTime },
                endTime: null,
                pseudoConversationSummary: conversation.pseudoConversationSummary,
                metadata: {},
                nextConversationIdsPerParticipant: {},
            };

            /**
             * @type {Array<(id: string) => void>}
             */
            const fnsToRunOnceIdIsKnown = [];
            /**
             * @type {Array<DEConversation>}
             */
            const conversationsEnded = [];

            for (const participantId of participants) {
                // stateFor is keyed by character id
                const charState = DE.stateFor[participantId];
                if (!charState && options.unsafeMode) {
                    console.warn(`Participant ${participantId} does not have a state in DE.stateFor`);
                    continue;
                }
                if (charState.deadEnded) {
                    console.warn(`Participant ${participantId} is dead-ended`);
                }

                const oldConversation = charState.conversationId ? (
                    await DE.utils.conversations.getConversation(charState.conversationId)
                ) : null;

                fnsToRunOnceIdIsKnown.push((addedConversationId) => {
                    charState.conversationId = addedConversationId;
                });
                // bonds are keyed by character id
                newConversation.bondsAtStart[participantId] = {
                    list: DE.bonds[participantId].list.map(b => ({ ...b })),
                };
                if (oldConversation) {
                    let existingOldConversation = conversationsEnded.find(c => c.id === oldConversation.id);
                    if (!existingOldConversation) {
                        conversationsEnded.push(oldConversation);
                        existingOldConversation = oldConversation;
                    }
                    existingOldConversation.bondsAtEnd = oldConversation.bondsAtEnd || {};
                    existingOldConversation.bondsAtEnd[participantId] = newConversation.bondsAtStart[participantId];
                }
                newConversation.previousConversationIdsPerParticipant[participantId] = oldConversation ? oldConversation.id : null;
            }

            // The new ID must be known before persisting the previous conversations'
            // forward links. These objects are database snapshots, not live records.
            const addedConversation = await DE.database.newConversation(newConversation);
            if (!addedConversation) {
                throw new Error("Failed to add conversation to the database");
            }

            for (const endedConversation of conversationsEnded) {
                for (const participantId of endedConversation.participants) {
                    if (participants.includes(participantId)) {
                        endedConversation.nextConversationIdsPerParticipant[participantId] = addedConversation.id;
                    }
                }
                const participantsLeft = endedConversation.participants.filter(p => {
                    const isDeadEnded = DE.stateFor[p].deadEnded && !DE.stateFor[p].dead;
                    if (isDeadEnded) {
                        return false;
                    }
                    return !participants.includes(p);
                });

                if (participantsLeft.length !== 0) {
                    /** @type {Omit<DEConversation, "id">} */
                    const newConversationForRemainingParticipants = {
                        bondsAtEnd: null,
                        bondsAtStart: {},
                        endTime: null,
                        previousConversationIdsPerParticipant: {},
                        startTime: { ...DE.currentTime },
                        participants: participantsLeft,
                        communicators: endedConversation.communicators,
                        locations: endedConversation.locations,
                        messages: [],
                        pseudoConversation: participantsLeft.includes(DE.user) ? false : true,
                        metadata: {},
                        nextConversationIdsPerParticipant: {},
                    };

                    for (const allParticipantId of participantsLeft) {
                        newConversationForRemainingParticipants.bondsAtStart[allParticipantId] = {
                            list: DE.bonds[allParticipantId].list.map(b => ({ ...b })),
                        };
                        newConversationForRemainingParticipants.previousConversationIdsPerParticipant[allParticipantId] = endedConversation.id;
                    }

                    const actualNewConversationForRemainingParticipants = await DE.database.newConversation(newConversationForRemainingParticipants);
                    if (!actualNewConversationForRemainingParticipants) {
                        throw new Error("Failed to add new conversation for remaining participants to the database");
                    }

                    for (const allParticipantId of participantsLeft) {
                        DE.stateFor[allParticipantId].conversationId = actualNewConversationForRemainingParticipants.id;
                        endedConversation.nextConversationIdsPerParticipant[allParticipantId] = actualNewConversationForRemainingParticipants.id;
                    }
                }

                if (endedConversation && !endedConversation.endTime) {
                    endedConversation.endTime = { ...DE.currentTime };
                    await DE.database.updateConversation(endedConversation.id, {
                        endTime: endedConversation.endTime,
                        bondsAtEnd: endedConversation.bondsAtEnd,
                        nextConversationIdsPerParticipant: endedConversation.nextConversationIdsPerParticipant,
                    });
                } else {
                    await DE.database.updateConversation(endedConversation.id, {
                        nextConversationIdsPerParticipant: endedConversation.nextConversationIdsPerParticipant,
                    });
                }
            }

            for (const fn of fnsToRunOnceIdIsKnown) {
                fn(addedConversation.id);
            }

            return addedConversation;
        },
        async addMessageToConversation(conversationId, message, options = {}) {
            if (!engine.inferenceAdapter) {
                throw new Error("Cannot add message to conversation without an inference adapter");
            }
            const conversationObject = await DE.utils.conversations.getConversation(conversationId);
            if (!conversationObject) {
                throw new Error(`Conversation with ID ${conversationId} not found`);
            }
            conversationId = conversationObject.id;

            if (
                (

                    message.characterId &&
                    !conversationObject.participants.includes(message.characterId) &&
                    !options.unsafeMode &&
                    !message.isStoryMasterMessage

                )
            ) {
                throw new Error(`Sender ${message.characterId} is not a participant of conversation ${conversationId}`);
            }

            /** @type {Omit<DEConversationMessage, "id">} */
            const newMessage = {
                ...message,
                startTime: { ...DE.currentTime },
                duration: {
                    inDays: 0,
                    inHours: 0,
                    inMinutes: 0,
                    inSeconds: 0,
                },
                endTime: { ...DE.currentTime },
                untimed: true,
                isProcessingSideEffects: true,
                perspectiveByCharacterId: {},
                perspectiveMessageByCharacterId: {},
            };

            const emitterChar = message.characterId ? DE.characters[message.characterId] : null;

            /**
             * @type {Record<string, DEPerspective>}
             */
            const beforePerspectivePerCharacterId = {};

            const relevantParticipants = conversationObject.participants.map(participantId => {
                return DE.characters[participantId];
            }).filter(participantChar => !!participantChar);

            for (const participantId of conversationObject.participants) {
                const participantChar = DE.characters[participantId];
                if (!participantChar) {
                    // must be a ghost participant, skip perspective generation
                    continue;
                }

                // Yes we want to keep updating the perspective of deadEnded characters

                const isOminicientUser = participantId === DE.user && DE.userMode === "storymaster";
                const canReadThoughts = participantChar.canReadThoughts || false;

                if (newMessage.canOnlyBeSeenByCharacters && newMessage.canOnlyBeSeenByCharacters.includes(participantId) === false && !isOminicientUser) {
                    // do not generate anything for this participant, since they cannot see the message
                    continue;
                }

                const heardIdentifiers = DE.stateFor[participantId].heardIdentifiers;
                const [beforePerspective, beforePerspectiveId] = await cachedGetPerspective(DE, participantChar, [], newMessage);
                beforePerspectivePerCharacterId[participantId] = beforePerspective;
                newMessage.perspectiveByCharacterId[participantId] = {
                    before: beforePerspectiveId,
                    after: null,
                };

                // default is going to be none
                const lyricismToUse = options.lyricism || "none";
                const actualLyricism = lyricismToUse === "auto" ? DE.narrationStyle.lyricism || "none" : lyricismToUse;
                let actualLyricism2 = actualLyricism === "auto" ? "none" : actualLyricism;

                const isAlreadyLyrical = newMessage.content.some(fragment => !!fragment.displayFragments);
                if (isAlreadyLyrical && actualLyricism2 !== "none") {
                    actualLyricism2 = "none";
                    console.warn(`Message already has displayFragments, but lyricism is set to ${actualLyricism2}, lyricism and lyrical effects cannot be applied to this message.`);
                }

                const isInDelusionalCharacterList = (options.delusionalCharacters?.characters || []).find(c => typeof c === "string" ? c === participantId : c.id === participantId);
                let isDelusionalAndWillRequireAPerspectiveRewrite = options.delusionalCharacters?.effect === "manual" ? isInDelusionalCharacterList : (
                    isInDelusionalCharacterList || Math.random() < (participantChar.schizophrenia?.perceptionRewriteProbability || 0)
                );

                const alreadyHasACustomPerceivedMessageContent = newMessage.content.some(fragment => !!fragment.perceivedFragments);
                if (alreadyHasACustomPerceivedMessageContent && isDelusionalAndWillRequireAPerspectiveRewrite) {
                    isDelusionalAndWillRequireAPerspectiveRewrite = false;
                    console.warn(`Message already has perceivedFragments, delusion cannot be applied to this message.`);
                }

                const lyricalEffectsToUse = options.lyricalEffects ?? DE.narrationStyle.lyricalEffects ?? [];

                /**
                 * @type {Array<DEConversationMessageDialogue | DEConversationMessageNarration | DEConversationMessageThought | DEConversationMessageHallucination>}
                 */
                let perspectiveMessage = [];

                for (const dialogueOrNarration of message.content) {
                    if (dialogueOrNarration.type === "dialogue" || (dialogueOrNarration.type === "auditory-hallucination" && (isOminicientUser || canReadThoughts || (emitterChar && emitterChar.id === participantChar.id)))) {
                        const resultOfDialogueInPerspectiveDisplayFragments = dialogueOrNarration.displayFragments ?
                            await putDialogueInPerspective(DE, dialogueOrNarration.displayFragments, emitterChar, participantChar, heardIdentifiers) : null;
                        const resultOfDialogueInPerspectivePerceivedFragments = dialogueOrNarration.perceivedFragments ?
                            await putDialogueInPerspective(DE, dialogueOrNarration.perceivedFragments, emitterChar, participantChar, heardIdentifiers) : null;
                        const resultOfDialogueInPerspectiveFragments = await putDialogueInPerspective(DE, dialogueOrNarration.objectiveFragments, emitterChar, participantChar, heardIdentifiers);
                        for (const newIdentifier of (resultOfDialogueInPerspectiveDisplayFragments || resultOfDialogueInPerspectivePerceivedFragments || resultOfDialogueInPerspectiveFragments).heardIdentifiers) {
                            if (!heardIdentifiers.some(id => id.type === newIdentifier.type && id.text === newIdentifier.text && id.identifiers.every(id => newIdentifier.identifiers.includes(id)))) {
                                // this should also modify the DE.stateFor[participantId].heardIdentifiers array, since heardIdentifiers is a reference to that array
                                heardIdentifiers.push(newIdentifier);
                            }
                        }
                        perspectiveMessage.push({
                            ...dialogueOrNarration,
                            objectiveFragments: resultOfDialogueInPerspectiveFragments.fragments,
                            displayFragments: resultOfDialogueInPerspectiveDisplayFragments ? resultOfDialogueInPerspectiveDisplayFragments.fragments : undefined,
                            perceivedFragments: resultOfDialogueInPerspectivePerceivedFragments ? resultOfDialogueInPerspectivePerceivedFragments.fragments : undefined,
                        });
                    } else if (dialogueOrNarration.type === "narration" || (dialogueOrNarration.type === "thought" && (isOminicientUser || canReadThoughts || (emitterChar && emitterChar.id === participantChar.id)))) {
                        const resultOfNarrationInPerspectiveDisplayFragments = dialogueOrNarration.displayFragments ?
                            await putNarrationInPerspective(DE, dialogueOrNarration.displayFragments, emitterChar, participantChar, heardIdentifiers) : null;
                        const resultOfNarrationInPerspectivePerceivedFragments = dialogueOrNarration.perceivedFragments ?
                            await putNarrationInPerspective(DE, dialogueOrNarration.perceivedFragments, emitterChar, participantChar, heardIdentifiers) : null;
                        const resultOfNarrationInPerspectiveFragments = await putNarrationInPerspective(DE, dialogueOrNarration.objectiveFragments, emitterChar, participantChar, heardIdentifiers);
                        perspectiveMessage.push({
                            ...dialogueOrNarration,
                            objectiveFragments: resultOfNarrationInPerspectiveFragments.fragments,
                            perceivedFragments: resultOfNarrationInPerspectivePerceivedFragments ? resultOfNarrationInPerspectivePerceivedFragments.fragments : undefined,
                            displayFragments: resultOfNarrationInPerspectiveDisplayFragments ? resultOfNarrationInPerspectiveDisplayFragments.fragments : undefined,
                        });
                    }
                }

                // TODO the referAs pass, is it necessary even?...
                // putNarrationInPerspective is already putting good labels onto the stuff
                // that is already context aware

                // Now we must apply perception-altering conditions if they do matter
                if (isDelusionalAndWillRequireAPerspectiveRewrite) {
                    let perspectiveRewriteEffects = participantChar.schizophrenia?.perceptionRewrite && (typeof participantChar.schizophrenia?.perceptionRewrite === "string" ? participantChar.schizophrenia.perceptionRewrite : await participantChar.schizophrenia?.perceptionRewrite({
                        char: participantChar,
                    })).trim() || "";

                    if (!perspectiveRewriteEffects) {
                        console.warn(`Character ${participantChar.id} has a perception rewrite effect that returned an empty string, cannot apply perception rewrite to the message, skipping.`);
                    } else {
                        // Apply the perspective rewrite effects to the perspectiveMessage
                        // This is a placeholder for the actual implementation
                        const effectsMultiple = perspectiveRewriteEffects.split("\n").map(effect => effect.trim()).filter(effect => effect.length > 0);
                        if (!effectsMultiple.length) {
                            console.warn(`Character ${participantChar.id} has a perception rewrite effect that returned an empty string, cannot apply perception rewrite to the message, skipping.`);
                        } else {
                            perspectiveMessage = await engine.inferenceAdapter.applyPerceptionFilter(DE, participantChar, relevantParticipants, perspectiveMessage, {
                                affectDialogue: participantChar.schizophrenia?.perceptionRewriteAffectsDialogue || false,
                                perceptionEffects: effectsMultiple,
                            });
                        }
                    }
                }

                // Now apply the lyricism if it matters
                if ((DE.lyricismAppliesTo === "party" && DE.party.includes(participantId) || DE.lyricismAppliesTo === "user" && participantId === DE.user) && actualLyricism2 !== "none") {
                    // TODO avoid words and use words, we need to get them from old messages in the conversation
                    // from this character's own history
                    perspectiveMessage = await engine.inferenceAdapter.applyLyricism(DE, participantChar, relevantParticipants, perspectiveMessage, {
                        lyricism: actualLyricism2,
                        avoidWords: [],
                        useWords: [],
                        lyricalEffects: lyricalEffectsToUse,
                    });
                }

                newMessage.perspectiveMessageByCharacterId[participantId] = perspectiveMessage;
            }

            const addedMessage = await DE.database.newConversationMessage(conversationId, newMessage);

            if (!addedMessage) {
                throw new Error(`Failed to add message to conversation ${conversationId}`);
            }

            /**
             * @param {string[]} destroyedItemsId 
             */
            const sideEffectsReady = async (destroyedItemsId) => {
                for (const participantId of conversationObject.participants) {
                    const participantChar = DE.characters[participantId];
                    if (!participantChar) {
                        // must be a ghost participant, skip perspective generation
                        continue;
                    }

                    const isOminicientUser = participantId === DE.user && DE.userMode === "storymaster";
                    if (addedMessage.canOnlyBeSeenByCharacters && addedMessage.canOnlyBeSeenByCharacters.includes(participantId) === false && !isOminicientUser) {
                        // do not generate anything for this participant, since they cannot see the message
                        continue;
                    }

                    // Reload by ID: later messages and linked conversations may have been
                    // created since this callback was queued. Only the last visible message
                    // for this participant owns the completed chain's after perspective.
                    const nextVisible = await DE.utils.conversations.getNextConversationAndMessageForCharacter(
                        participantId, conversationId, addedMessage.id,
                    );
                    if (nextVisible.message) {
                        continue;
                    }

                    const perspective = await getPerspective(
                        DE,
                        participantChar,
                        destroyedItemsId,
                        addedMessage,
                        beforePerspectivePerCharacterId[participantId],
                    );

                    const afterPerspective = await storeCharacterPerspective(DE, perspective);

                    addedMessage.perspectiveByCharacterId[participantId].after = afterPerspective;
                }

                await DE.database.updateConversationMessage(addedMessage.id, {
                    perspectiveByCharacterId: addedMessage.perspectiveByCharacterId,
                    isProcessingSideEffects: false,
                });
            };
            const result = {
                message: addedMessage,
            };
            ACCUMULATED_SIDE_EFFECTS_READY_FUNCTIONS.push(sideEffectsReady);
            return result;
        },
        async addMessageIntoCharactersConversation(targetCharacterId, message, options = {}) {
            targetCharacterId = typeof targetCharacterId === "string" ? targetCharacterId : targetCharacterId.id;
            // target is a character id
            const targetChar = DE.stateFor[targetCharacterId];
            if (!targetChar) {
                throw new Error(`Target character state not found for target ${targetCharacterId}`);
            }

            // message.sender is a character id
            const senderChar = message.characterId ? DE.stateFor[message.characterId] : null;
            let senderIsGhost = !message.characterId || options.ghost || message.isStoryMasterMessage || false;
            if (!senderChar && !senderIsGhost) {
                if (!options.unsafeMode) {
                    throw new Error(`Sender character state not found for sender ${message.characterId}`);
                }
                senderIsGhost = true;
            }

            /**
             * @type {Record<string, DEConversation>}
             */
            const miniCache = {};

            /**
             * @param {string} conversationId 
             * @returns {Promise<DEConversation>}
             */
            const getConversation = async (conversationId) => {
                if (miniCache[conversationId]) {
                    return miniCache[conversationId];
                }
                const conversation = await DE.utils.conversations.getConversation(conversationId);
                if (!conversation) {
                    throw new Error(`Conversation with ID ${conversationId} not found`);
                }
                miniCache[conversationId] = conversation;
                return conversation;
            };

            const currentConversationIdOfTarget = targetChar.conversationId;

            /** @type {Array<string>} */
            let newParticipants = [];
            /**
             * @type {Record<string, { locationId: string; locationNameAtTheTime: string; locationSlotId: string; locationSlotNameAtTheTime: string;}>}
             */
            const newLocationsOfParticipants = {};
            /**
             * @type {Record<string, { communicatorName: string; communicatorItemId?: string; }>}
             */
            const newCommunicators = {};
            if (!senderIsGhost && message.characterId) {
                if (options.isolation === "isolate") {
                    newParticipants = Array.from(new Set([targetCharacterId, message.characterId].filter(Boolean)));
                } else {
                    const currentConversationIdOfSender = senderChar && options.isolation === "merge-groups" ? senderChar.conversationId : null;
                    const participantsOfCurrentConversationOfTarget = currentConversationIdOfTarget ? (await getConversation(currentConversationIdOfTarget)).participants : [];
                    const participantsOfCurrentConversationOfSender = currentConversationIdOfSender ? (await getConversation(currentConversationIdOfSender)).participants : [];
                    newParticipants = Array.from(new Set([targetCharacterId, message.characterId, ...participantsOfCurrentConversationOfTarget, ...participantsOfCurrentConversationOfSender]));
                }
            } else {
                if (options.isolation === "isolate") {
                    newParticipants = [targetCharacterId];
                } else {
                    const participantsOfCurrentConversationOfTarget = currentConversationIdOfTarget ? (await getConversation(currentConversationIdOfTarget)).participants : [];
                    newParticipants = participantsOfCurrentConversationOfTarget;
                }
            }

            // filter out any dead-ended or dead participants from the newParticipants array
            newParticipants = newParticipants.filter(p => {
                const participantChar = DE.stateFor[p];
                if (!participantChar) {
                    return false;
                }
                const isDeadEnded = (participantChar.deadEnded && !participantChar.dead);
                if (isDeadEnded) {
                    return false;
                }

                return true;
            });

            // now let's calculate the newLocationsOfParticipants based on the newParticipants and their current locations
            for (const participantId of newParticipants) {
                if (participantId === message.characterId && typeof options.messageCommunicator === "object" && options.messageCommunicator.type !== "inherit") {
                    if (options.messageCommunicator.type === "remove") {
                        // do nothing;
                    } else {
                        newCommunicators[participantId] = {
                            communicatorName: options.messageCommunicator.communicatorName || "Unknown Communicator",
                            communicatorItemId: options.messageCommunicator.communicatorItemId,
                        };
                    }
                } else {
                    // copy the same communicator from the current conversation of the participant, if any
                    const currentConversationIdOfParticipant = DE.stateFor[participantId].conversationId;
                    const conversationOfParticipant = currentConversationIdOfParticipant ? await getConversation(currentConversationIdOfParticipant) : null;
                    if (conversationOfParticipant?.communicators[participantId]) {
                        newCommunicators[participantId] = {
                            communicatorName: conversationOfParticipant.communicators[participantId].communicatorName,
                            communicatorItemId: conversationOfParticipant.communicators[participantId].communicatorItemId,
                        };
                    }
                }

                const participantChar = DE.stateFor[participantId];
                if (!participantChar) {
                    throw new Error(`Participant character state not found for participant ${participantId}`);
                }

                let expectedLocationId = participantChar.location;
                let expectedLocationSlotId = participantChar.locationSlot;
                let expectedLocationSlotIdIsRandomlyChosen = false;

                if (options.teleportParticipantsTo) {
                    if (typeof options.teleportParticipantsTo === "string") {
                        expectedLocationId = options.teleportParticipantsTo;
                        // pick a random slot in the location
                        const location = DE.world.locations[expectedLocationId];
                        if (!location) {
                            throw new Error(`Location ${expectedLocationId} does not exist in DE.world.locations`);
                        }
                        expectedLocationSlotId = Object.keys(location.slots)[Math.floor(Math.random() * Object.keys(location.slots).length)];
                        expectedLocationSlotIdIsRandomlyChosen = true;
                    } else if (Array.isArray(options.teleportParticipantsTo)) {
                        expectedLocationId = options.teleportParticipantsTo[0];
                        expectedLocationSlotId = options.teleportParticipantsTo[1];
                    } else if (typeof options.teleportParticipantsTo === "function") {
                        const value = options.teleportParticipantsTo(DE.characters[participantId]);
                        if (typeof value === "string") {
                            expectedLocationId = value;
                            const location = DE.world.locations[expectedLocationId];
                            if (!location) {
                                throw new Error(`Location ${expectedLocationId} does not exist in DE.world.locations`);
                            }
                            expectedLocationSlotId = Object.keys(location.slots)[Math.floor(Math.random() * Object.keys(location.slots).length)];
                            expectedLocationSlotIdIsRandomlyChosen = true;
                        } else if (Array.isArray(value)) {
                            expectedLocationId = value[0];
                            expectedLocationSlotId = value[1];
                        } else if (value === null) {
                            // do not teleport
                        } else {
                            throw new Error(`Invalid teleportParticipantsTo value for participant ${participantId}`);
                        }
                    } else {
                        throw new Error(`Invalid teleportParticipantsTo value`);
                    }
                }

                if (expectedLocationSlotIdIsRandomlyChosen ? (participantChar.location !== expectedLocationId) : (participantChar.location !== expectedLocationId || participantChar.locationSlot !== expectedLocationSlotId)) {
                    // teleport them
                    participantChar.location = expectedLocationId;
                    participantChar.locationSlot = expectedLocationSlotId;
                }

                newLocationsOfParticipants[participantId] = {
                    locationId: participantChar.location,
                    locationNameAtTheTime: DE.world.locations[participantChar.location]?.name || "Unknown Location",
                    locationSlotId: participantChar.locationSlot,
                    locationSlotNameAtTheTime: DE.world.locations[participantChar.location]?.slots?.[participantChar.locationSlot]?.name || "Unknown Place",
                };
            }

            const currentConversationOfTarget = currentConversationIdOfTarget ? await getConversation(currentConversationIdOfTarget) : null;
            const currentConversationHasAllParticipants = currentConversationOfTarget ?
                newParticipants.every(p => currentConversationOfTarget.participants.includes(p)) : false;

            const currentConversationHasAllTheLocationsEqual = currentConversationOfTarget ?
                currentConversationOfTarget.locations && Object.keys(currentConversationOfTarget.locations).every(p => {
                    const loc = currentConversationOfTarget.locations[p];
                    const newLoc = newLocationsOfParticipants[p];
                    return loc && newLoc && loc.locationId === newLoc.locationId && loc.locationSlotId === newLoc.locationSlotId;
                }) : false;

            const currentConversationHasAllTheCommunicatorsEqual = currentConversationOfTarget ?
                currentConversationOfTarget.communicators && Object.keys(currentConversationOfTarget.communicators).every(p => {
                    const comm = currentConversationOfTarget.communicators[p];
                    const newComm = newCommunicators[p];
                    return comm && newComm && comm.communicatorName === newComm.communicatorName && comm.communicatorItemId === newComm.communicatorItemId;
                }) : false;

            const targetConversation = currentConversationHasAllParticipants && currentConversationHasAllTheLocationsEqual && currentConversationHasAllTheCommunicatorsEqual && currentConversationOfTarget ? currentConversationOfTarget : await DE.utils.conversations.newConversation({
                participants: newParticipants,
                communicators: newCommunicators,
                pseudoConversation: newParticipants.includes(DE.user) ? false : true,
                // @ts-ignore
            }, { ...options, __newLocationsMemorySaveHack: newLocationsOfParticipants });

            return DE.utils.conversations.addMessageToConversation(targetConversation.id, message, {
                unsafeMode: options.unsafeMode || senderIsGhost || message.isStoryMasterMessage || false,
                lyricalEffects: options.lyricalEffects,
                lyricism: options.lyricism,
                delusionalCharacters: options.delusionalCharacters,
            });
        },
        async broadcastMessage(message, { location, travelDistance, travelDistanceType, lyricism, lyricalEffects, delusionalCharacters }) {
            location = typeof location === "string" ? location : location.id;
            const locationsToBroadcast = new Set([
                {
                    location: location,
                    distance: 0,
                },
            ]);

            if (travelDistanceType === "connections") {
                // TODO graph traversal by connection count
            } else if (travelDistanceType === "meters") {
                // TODO graph traversal by cumulative connection distance
            }

            const messagesToBroadcast = Array.from(locationsToBroadcast).map(loc => ({
                message: message(loc.distance),
                location: loc.location,
                distance: loc.distance,
            }));

            /** @type {Array<{ message: DEConversationMessage }>} */
            const finalConversationeMessages = [];

            messagesToBroadcast.forEach(async m => {
                // Keys in stateFor are character ids
                // this will also filter out dead-ended characters but not dead, we need to filter again
                const allCharactersInLocation = DE.utils.world.allCharactersAtLocation(m.location).filter(char => {
                    const charState = DE.stateFor[char.id];
                    return !charState.deadEnded && !charState.dead;
                }).map(char => char.id);

                const allRelevantConversationIds = new Set();
                const charactersWithoutConversation = new Set();
                for (const charId of allCharactersInLocation) {
                    const charState = DE.stateFor[charId];
                    if (charState.conversationId) {
                        allRelevantConversationIds.add(charState.conversationId);
                    } else {
                        charactersWithoutConversation.add(charId);
                    }
                }

                for (const conversationId of allRelevantConversationIds) {
                    finalConversationeMessages.push(await DE.utils.conversations.addMessageToConversation(conversationId, m.message, { unsafeMode: true, lyricism, lyricalEffects, delusionalCharacters }));
                }
                for (const charId of charactersWithoutConversation) {
                    finalConversationeMessages.push(await DE.utils.conversations.addMessageIntoCharactersConversation(charId, m.message, { unsafeMode: true, ghost: true, lyricism, lyricalEffects, delusionalCharacters }));
                }
            });

            return finalConversationeMessages;
        },
    },

    characterInfo: {
        getSurroundingCharacters(char, inPerspective) {
            const character = requireCharacter(DE, char);
            return getSurroundingCharacters(DE, character.id, inPerspective);
        },
        getPerspective(char, destroyedItemsIds = []) {
            const character = requireCharacter(DE, char);
            return getPerspective(DE, character, destroyedItemsIds);
        },
        getStoredPerspective(perspectiveId) {
            return DE.database.getPerspectiveById(perspectiveId);
        },
        getRepresentativeCarrying(char) {
            const character = requireCharacter(DE, char);
            return getRepresentativeItems(DE.stateFor[character.id].carrying);
        },
        getRepresentativeWearing(char) {
            const character = requireCharacter(DE, char);
            return getRepresentativeItems(DE.stateFor[character.id].wearing);
        },
        whatCanTheyMakeOfAnotherCharacter(char, inPerspectiveOf) {
            return whatCanTheyMakeOfAnotherCharacter(DE, requireCharacter(DE, char), requireCharacter(DE, inPerspectiveOf));
        },
        canSeeCharacter(char, inPerspectiveOf) {
            const target = resolveCharacter(DE, char);
            const observer = resolveCharacter(DE, inPerspectiveOf ?? null);
            if (!target) throw new Error(`Character ${char} not found`);
            if (inPerspectiveOf && !observer) throw new Error(`Character ${inPerspectiveOf} not found`);
            if (observer?.id === target.id) return "visible";

            const targetState = DE.stateFor[target.id];

            if (targetState.deadEnded && !targetState.dead) {
                return "invisible";
            }

            if (observer) {
                const observerState = DE.stateFor[observer.id];

                // if the target and observer are not in the same location, then the target is invisible to the observer
                if (targetState.location !== observerState.location) {
                    return "invisible";
                }
            }

            const sizeVisibility = getSizeVisibility(target.weightKg, observer || null);

            if (observer) {
                const characterLocation = getCharacterExactLocation(DE, target);
                const observerLocation = getCharacterExactLocation(DE, observer);

                // if our observer is carrying the target or vice-versa, then they can perceive them regardless of size visibility
                if (characterLocation.beingCarriedById === observer.id || observerLocation.beingCarriedById === target.id) {
                    return sizeVisibility === "invisible" ? "perceived" : sizeVisibility;
                }

                const targetState = DE.stateFor[target.id];
                const observerState = DE.stateFor[observer.id];

                // now we must check if they are conversing together and grab the current conversation of the perspective character if
                // they share a conversation then they can see each other regardless of size visibility, perceived is the worst visibility they can have
                if (observerState && targetState && observerState.conversationId && targetState.conversationId && observerState.conversationId === targetState.conversationId) {
                    return sizeVisibility === "invisible" ? "perceived" : sizeVisibility;
                }
            }

            return sizeVisibility;
        },
        async getExternalDescriptionOfCharacter(char, inPerspectiveOf, onlyBasics, hideCurrentPosture) {
            const target = requireCharacter(DE, char);
            const observer = requireCharacter(DE, inPerspectiveOf);
            return (await getExternalDescriptionOfCharacter(DE, target.id, observer.id, onlyBasics, hideCurrentPosture)).description;
        },
        getExternalDescriptionOfCharacterLocationSpecifics(char, inPerspectiveOf, hideCurrentPosture, noName) {
            const target = requireCharacter(DE, char);
            const observer = requireCharacter(DE, inPerspectiveOf);
            return getExternalDescriptionOfCharacterPostureOnly(
                DE,
                target.id,
                observer.id,
                hideCurrentPosture,
                noName,
            );
        },
        getInternalDescriptionOfCharacter(char, perspectiveCharacters, rememberedCharacters) {
            const target = requireCharacter(DE, char);
            return getInternalDescriptionOfCharacter(DE, target.id, perspectiveCharacters, rememberedCharacters);
        },
        isWithinAttractionGroupFor(opt, char1, char2) {
            const char1Ref = resolveCharacter(DE, char1);
            const char2Ref = resolveCharacter(DE, char2);

            if (!char1Ref || !char2Ref) {
                console.warn(`Character reference not found when checking if within attraction group for ${opt}`);
                return false;
            }

            let genderAppearanceToUse = char1Ref.genderAppearance ?? 0.5; // default to 0.5 if undefined
            const genderAppearanceToUseExternals = char2Ref.genderAppearanceByExternals ?? 0.5; // default to 0.5 if undefined

            if (char1Ref.speciesType === "humanoid" && char2Ref.speciesType === "humanoid") {
                // If both characters are humanoid, use the genderAppearance of char2 for the check
            } else {
                if (char1Ref.species !== char2Ref.species) {
                    // If the species are different, use the genderAppearanceByExternals of char2 for the check
                    genderAppearanceToUse = genderAppearanceToUseExternals;
                }
            }

            const considerMale = genderAppearanceToUse <= 0.25;
            const considerFemale = genderAppearanceToUse >= 0.75;
            const considerAmbiguous = genderAppearanceToUse > 0.25 && genderAppearanceToUse < 0.75;

            const textValue = considerMale ? "male" : considerFemale ? "female" : considerAmbiguous ? "ambiguous" : "unknown";

            if (textValue !== opt) {
                return false;
            }

            for (const attraction of char1Ref.attractions) {
                if (
                    attraction.towards &&
                    (attraction.towards.includes(opt) || attraction.towards === "any") &&
                    attraction.ageRange && attraction.ageRange[0] <= char2Ref.ageYears && char2Ref.ageYears <= attraction.ageRange[1] &&
                    (!attraction.speciesType || attraction.speciesType === char2Ref.speciesType) &&
                    (!attraction.species || attraction.species.includes(char2Ref.species)) &&
                    (!attraction.group || char2Ref.groupBelonging.includes(attraction.group)) &&
                    (!attraction.sex || attraction.sex.includes(char2Ref.sex))
                ) {
                    return true;
                }
            }
            return false;
        },
        isAloneWith(char1, char2) {
            if (char1 === null || char2 === null) {
                console.warn(`Cannot check if alone with because one of the characters is null`);
                return false;
            }

            const char1Ref = resolveCharacter(DE, char1);
            const char2Ref = resolveCharacter(DE, char2);
            if (!char1Ref || !char2Ref) {
                console.warn(`Character reference not found when checking if alone with`);
                return false;
            }

            // stateFor keyed by character id
            const char1Location = DE.stateFor[char1Ref.id].location;
            const char2Location = DE.stateFor[char2Ref.id].location;

            const char1DeadEnded = DE.stateFor[char1Ref.id].deadEnded && !DE.stateFor[char1Ref.id].dead;
            const char2DeadEnded = DE.stateFor[char2Ref.id].deadEnded && !DE.stateFor[char2Ref.id].dead;

            if (char1DeadEnded || char2DeadEnded) {
                console.warn(`Cannot check if alone with because one of the characters has deadEnded and is not dead`);
                return false;
            }

            if (char1Location !== char2Location) {
                return false;
            }

            for (const memberId of Object.keys(DE.stateFor)) {
                if (memberId !== char1Ref.id && memberId !== char2Ref.id) {
                    if (DE.stateFor[memberId].location === char1Location && !(DE.stateFor[memberId].deadEnded && !DE.stateFor[memberId].dead)) {
                        return false;
                    }
                }
            }

            return true;
        },
        isInPrivateLocation(char) {
            const charRef = resolveCharacter(DE, char);
            if (!charRef) {
                console.warn(`Character reference not found when checking if in private location`);
                return false;
            }

            const charLocation = DE.stateFor[charRef.id].location;
            const locationRef = DE.world.locations[charLocation];
            if (!locationRef) {
                console.warn(`Location reference for ${charLocation} not found when checking if in private location`);
                return false;
            }

            return locationRef.isPrivate || false;
        },
        isAroundFriendsOrBetter(char1, options) {
            const char1Ref = resolveCharacter(DE, char1);
            if (!char1Ref) {
                console.warn(`Character reference not found when checking if around friends or better`);
                return false;
            }

            if (!char1Ref.bondSystem) {
                console.warn(`Character ${char1Ref.name} does not have a bond system, cannot check if around friends or better`);
                return false;
            }

            const char1Location = DE.stateFor[char1Ref.id].location;
            // excludes may be character id strings or references
            const excludes = options?.exclude || [];
            const excludesAsAssuredArray = (Array.isArray(excludes) ? excludes : [excludes]).map(e => typeof e === "string" ? e : e.id);

            for (const memberId of Object.keys(DE.stateFor)) {
                const bondTowards = DE.bonds[char1Ref.id].list.find(b => b.towards === memberId);
                const isFamilyMember = !!bondTowards?.seesAsFamilyRelation;
                if (!bondTowards) {
                    continue;
                }
                if (memberId !== char1Ref.id && !excludesAsAssuredArray.includes(memberId) && (options.excludeFamily ? !isFamilyMember : true)) {
                    // here we will consider if they are alive as well
                    const isDeadEndedOrDead = DE.stateFor[memberId].deadEnded;
                    if (isDeadEndedOrDead) {
                        continue;
                    }
                    if (DE.stateFor[memberId].location === char1Location) {
                        const friendsThreshold = char1Ref.bondSystem.bondGraduation(bondTowards.bondValue);
                        if (["friend", "goodFriend", "closeFriend", "bestFriend"].includes(friendsThreshold)) {
                            return true;
                        }
                    }
                }
            }
            return false;
        },
        believesIsAroundFamily(char1, options) {
            const char1Ref = resolveCharacter(DE, char1);
            if (!char1Ref) {
                console.warn(`Character reference not found when checking if around family`);
                return false;
            }

            const char1Location = DE.stateFor[char1Ref.id].location;
            const excludes = options?.exclude || [];
            const excludesAsAssuredArray = (Array.isArray(excludes) ? excludes : [excludes]).map(e => typeof e === "string" ? e : e.id);

            for (const memberId of Object.keys(DE.stateFor)) {
                if (memberId === char1Ref.id || excludesAsAssuredArray.includes(memberId)) {
                    continue;
                }
                if (DE.stateFor[memberId].location === char1Location) {
                    const isDeadEndedOrDead = DE.stateFor[memberId].deadEnded;
                    if (isDeadEndedOrDead) {
                        continue;
                    }
                    const existingBond = DE.bonds[char1Ref.id].list.find(b => b.towards === memberId);
                    if (existingBond?.seesAsFamilyRelation) {
                        return true;
                    }
                }
            }
            return false;
        },
        isTopNaked(char) {
            if (!char) return false;

            const charRef = resolveCharacter(DE, char);
            if (!charRef) {
                console.warn(`Character reference not found when checking if top naked`);
                return false;
            }

            const charState = DE.stateFor[charRef.id];
            if (!charState) {
                console.warn(`Character state for ${charRef.name} not found when checking if top naked`);
                return false;
            }

            return !charState.wearing.find((i) => i.wearableProperties?.coversTopNakedness);
        },
        isBottomNaked(char) {
            if (!char) return false;

            const charRef = resolveCharacter(DE, char);
            if (!charRef) {
                console.warn(`Character reference not found when checking if bottom naked`);
                return false;
            }

            const charState = DE.stateFor[charRef.id];
            if (!charState) {
                console.warn(`Character state for ${charRef.name} not found when checking if bottom naked`);
                return false;
            }

            return !charState.wearing.find((i) => i.wearableProperties?.coversBottomNakedness);
        },
        getCarryWeight(char) {
            const charRef = resolveCharacter(DE, char);
            if (!charRef) {
                console.warn(`Character reference for ${char} not found when checking carry weight`);
                return 0;
            }
            return getCharacterWeight(DE, charRef.id).weight;
        },
        getCarryVolume(char) {
            const charRef = resolveCharacter(DE, char);
            if (!charRef) {
                console.warn(`Character reference for ${char} not found when checking carry volume`);
                return 0;
            }
            return getCharacterVolume(DE, charRef.id).volume;
        },
        getPowerLevel(char) {
            const charRef = resolveCharacter(DE, char);
            if (!charRef) {
                console.warn(`Character reference for ${char} not found when checking power level`);
                return 0;
            }
            return getPowerLevelFromCharacter(charRef);
        },
        getTier(char) {
            const charRef = resolveCharacter(DE, char);
            if (!charRef) {
                console.warn(`Character reference for ${char} not found when checking tier`);
                return "insect";
            }
            return charRef.tier;
        },
        getTierValue(char) {
            const charRef = resolveCharacter(DE, char);
            if (!charRef) {
                console.warn(`Character reference for ${char} not found when checking tier value`);
                return 0;
            }
            return charRef.tierValue;
        },
        isDead(char) {
            const charRef = resolveCharacter(DE, char);
            if (!charRef) {
                console.warn(`Character reference for ${char} not found when checking if dead`);
                return false;
            }
            return charRef ? DE.stateFor[charRef.id].dead : false;
        },
        isUser(char) {
            const charRef = resolveCharacter(DE, char);
            if (!charRef) {
                console.warn(`Character reference for ${char} not found when checking if user`);
                return false;
            }
            // DE.user is a character id
            return DE.user === charRef.id;
        },
        isGone(char) {
            const charRef = resolveCharacter(DE, char);
            if (!charRef) {
                console.warn(`Character reference for ${char} not found when checking if gone`);
                return false;
            }
            const charState = DE.stateFor[charRef.id];
            if (!charState) {
                console.warn(`Character state for ${charRef.name} not found when checking if gone`);
                return false;
            }
            return charState.deadEnded;
        },
        isIndoors(char) {
            const charRef = resolveCharacter(DE, char);
            if (!charRef) {
                console.warn(`Character reference for ${char} not found when checking if indoors`);
                return false;
            }
            const locationOfChar = DE.stateFor[charRef.id].location;
            const locationInfo = DE.world.locations[locationOfChar];
            return locationInfo ? locationInfo.isIndoors : false;
        },
        isOutdoors(char) {
            const charRef = resolveCharacter(DE, char);
            if (!charRef) {
                console.warn(`Character reference for ${char} not found when checking if outdoors`);
                return false;
            }
            const locationOfChar = DE.stateFor[charRef.id].location;
            const locationInfo = DE.world.locations[locationOfChar];
            return locationInfo ? !locationInfo.isIndoors : false;
        },
        hasItem(char, item) {
            const charRef = resolveCharacter(DE, char);
            if (!charRef) {
                console.warn(`Character reference for ${char} not found when checking if has item ${typeof item === "string" ? item : item.id}`);
                return false;
            }
            return DE.stateFor[charRef.id].carrying.some(carried => typeof item === "string"
                ? carried.name === item || carried.id === item
                : carried.id === item.id);
        },
        getPosture(char) {
            const charRef = resolveCharacter(DE, char);
            if (!charRef) {
                console.warn(`Character reference for ${char} not found when checking posture`);
                return "standing";
            }
            return DE.stateFor[charRef.id].posture;
        },
        async lastRemembersSeeing(povChar, char) {
            const povRef = resolveCharacter(DE, povChar);
            const charRef = resolveCharacter(DE, char);
            if (!povRef || !charRef) {
                console.warn(`Character reference for ${!povRef ? povChar : char} not found when checking a remembered sighting`);
                return "";
            }

            const perspective = await DE.database.getLastPerspectiveOfCharacter(povRef.id);
            if (!perspective) return "";
            if (perspective.ownId === charRef.id || perspective.perspectiveCharacters.some(
                character => character.characterId === charRef.id && character.perceptionForm !== "invisible"
            )) return perspective.ownLocationId;

            const memory = perspective.rememberedCharacters?.find(character => character.characterId === charRef.id);
            return memory && isPerspectiveMemoryRetained(memory.memory, DE.currentTime.time) ? memory.lastSeenLocationId : "";
        },
        async hasNoIdeaWhereIs(povChar, char) {
            return !(await DE.utils.characterInfo.lastRemembersSeeing(povChar, char));
        },
    },

    bonds: {
        isAttractedTo(char1, potentialAttractiveChar2) {
            return DE.utils.bonds.isAttractedToWithReasoning(char1, potentialAttractiveChar2).attracted;
        },
        isAttractedToWithLevel(char1, potentialAttractiveChar2) {
            return DE.utils.bonds.isAttractedToWithReasoning(char1, potentialAttractiveChar2).level;
        },
        isAttractedToWithLevelAsNumber(char1, potentialAttractiveChar2) {
            const attractionResult = DE.utils.bonds.isAttractedToWithReasoning(char1, potentialAttractiveChar2);
            switch (attractionResult.level) {
                case "slight": return 1;
                case "moderate": return 2;
                case "strong": return 3;
                default: return 0;
            }
        },

        isAttractedToWithReasoning(char1, potentialAttractiveChar2) {
            const char1Ref = resolveCharacter(DE, char1);
            const char2Ref = resolveCharacter(DE, potentialAttractiveChar2);
            if (!char1Ref || !char2Ref) {
                return { level: "none", attracted: false, reasoning: `Cannot check attraction from ${char1} towards ${potentialAttractiveChar2} because one of the characters was not found` };
            }

            const char1Name = DE.utils.templates.formatCharacterName(char1Ref, char1Ref);
            const char2Name = DE.utils.templates.formatCharacterName(char2Ref, char1Ref, {
                type: "definite",
            });

            if (char1Ref.attractions.length === 0) {
                return { level: "none", attracted: false, reasoning: `Character ${char1Name} is asexual and therefore not attracted to ${char2Name}` };
            }

            if (!char1Ref.bondSystem) {
                console.warn(`Character ${char1Name} does not have bondSystem property, cannot check attraction towards ${char2Name}`);
                return { level: "none", attracted: false, reasoning: `Character ${char1Name} has no bondSystem and therefore cannot feel attraction towards ${char2Name}` };
            }

            // First impressions can call attraction checks before a bond has been stored.
            const storedBond = DE.bonds[char1Ref.id]?.list.find(b => b.towards === char2Ref.id);
            const theyAreFamily = storedBond?.seesAsFamilyRelation;

            /** @type {"slight" | "moderate" | "strong" | "none"} */
            let attractionFromBondValue = "none";

            const romanceBondGraduationValue = !storedBond ? "noRomanticInterest" : char1Ref.bondSystem.romanceGraduation(storedBond.bondValue);

            if (romanceBondGraduationValue === "slightRomanticInterest") {
                attractionFromBondValue = "slight";
            } else if (romanceBondGraduationValue === "romanticInterest") {
                attractionFromBondValue = "moderate";
            } else if (romanceBondGraduationValue === "strongRomanticInterest" || romanceBondGraduationValue === "deeplyInLove") {
                attractionFromBondValue = "strong";
            }

            let char1Attractions = (char1Ref.attractions || []).slice();

            if (theyAreFamily) {
                char1Attractions = char1Attractions.filter(a => !a.includeFamily || (Array.isArray(a.includeFamily) && !a.includeFamily.includes(theyAreFamily)));

                if (char1Attractions.length === 0) {
                    if (attractionFromBondValue) {
                        return { level: attractionFromBondValue, attracted: true, reasoning: `Despite ${char1Name} not being attracted to their own ${theyAreFamily}, ${char1Name} still feels ${attractionFromBondValue} sexual/romantic attraction towards ${char2Name}` };
                    }
                    return { level: "none", attracted: false, reasoning: `${char1Name} is not romantically/sexually attracted to ${char2Name} because ${char1Name} is not attracted to their own ${theyAreFamily}` };
                }
            }

            char1Attractions = char1Attractions.filter(a => !a.speciesType || a.speciesType === char2Ref.speciesType);

            if (char1Attractions.length === 0) {
                const explanation = {
                    "humanoid": "humans or humanoid creatures",
                    "animal": "animals",
                    "feral": "feral animalistic creatures of any kind",
                };
                if (attractionFromBondValue) {
                    return { level: attractionFromBondValue, attracted: true, reasoning: `Despite ${char1Name} not being attracted to ${explanation[char2Ref.speciesType] || "unknown reason"}, ${char1Name} still feels ${attractionFromBondValue} sexual/romantic attraction towards ${char2Name}` };
                }
                return { level: "none", attracted: false, reasoning: `${char1Name} is not romantically/sexually attracted to ${char2Name} because ${char1Name} is not attracted to ${explanation[char2Ref.speciesType] || "unknown reason"}` };
            }

            char1Attractions = char1Attractions.filter(a => !a.species || a.species.includes(char2Ref.species));

            if (char1Attractions.length === 0) {
                if (attractionFromBondValue) {
                    return { level: attractionFromBondValue, attracted: true, reasoning: `Despite ${char1Name} not being attracted to ${char2Ref.species} species, ${char1Name} still feels ${attractionFromBondValue} sexual/romantic attraction towards ${char2Name}` };
                }
                return { level: "none", attracted: false, reasoning: `${char1Name} is not romantically/sexually attracted to ${char2Name} because ${char1Name} is not attracted to ${char2Ref.species} species` };
            }

            const oldChar1AttractionsBeforeAgeCheck = char1Attractions;
            char1Attractions = char1Attractions.filter(a => (char2Ref.ageYears >= a.ageRange[0] && char2Ref.ageYears <= a.ageRange[1]));

            if (char1Attractions.length === 0) {
                const isTooOld = char2Ref.ageYears > oldChar1AttractionsBeforeAgeCheck[0].ageRange[1];
                if (attractionFromBondValue) {
                    const ageReason = isTooOld ? `${char2Name} being too old` : `${char2Name} being too young`;
                    return { level: attractionFromBondValue, attracted: true, reasoning: `Despite ${ageReason}, ${char1Name} still feels ${attractionFromBondValue} sexual/romantic attraction towards ${char2Name}` };
                }
                if (isTooOld) {
                    return { level: "none", attracted: false, reasoning: `${char1Name} is not romantically/sexually attracted to ${char2Name} because ${char2Name} is too old for them` };
                } else {
                    return { level: "none", attracted: false, reasoning: `${char1Name} is not romantically/sexually attracted to ${char2Name} because ${char2Name} is too young for them` };
                }
            }

            let genderAppearanceToUse = char2Ref.genderAppearance ?? 0.5; // default to 0.5 if undefined
            const genderAppearanceToUseExternals = char2Ref.genderAppearanceByExternals ?? 0.5; // default to 0.5 if undefined

            if (char1Ref.speciesType === "humanoid" && char2Ref.speciesType === "humanoid") {
                // If both characters are humanoid, use the genderAppearance of char2 for the check
            } else {
                if (char1Ref.species !== char2Ref.species) {
                    // If the species are different, use the genderAppearanceByExternals of char2 for the check
                    genderAppearanceToUse = genderAppearanceToUseExternals;
                }
            }

            const char2Gender = genderAppearanceToUse <= 0.25 ? "male" : genderAppearanceToUse >= 0.75 ? "female" : "ambiguous";

            char1Attractions = char1Attractions.filter(a => !a.towards || (a.towards === "any" || a.towards === char2Gender));

            if (char1Attractions.length === 0) {
                if (attractionFromBondValue) {
                    return { level: attractionFromBondValue, attracted: true, reasoning: `Despite ${char1Name} not being attracted to ${char2Name}'s gender appearing to be ${char2Gender}, ${char1Name} still feels ${attractionFromBondValue} sexual/romantic attraction towards ${char2Name}` };
                }
                return { level: "none", attracted: false, reasoning: `${char1Name} is not romantically/sexually attracted to ${char2Name} because ${char1Name} is not attracted to ${char2Name} gender being ${char2Gender}` };
            }

            char1Attractions = char1Attractions.filter(a => !a.sex || a.sex.includes(char2Ref.sex));

            if (char1Attractions.length === 0) {
                if (attractionFromBondValue) {
                    return { level: attractionFromBondValue, attracted: true, reasoning: `Despite ${char1Name} not being attracted to ${char2Name}'s biological sex being ${char2Ref.sex}, ${char1Name} still feels ${attractionFromBondValue} sexual/romantic attraction towards ${char2Name}` };
                }
                return { level: "none", attracted: false, reasoning: `${char1Name} is not romantically/sexually attracted to ${char2Name} because ${char1Name} is not attracted to ${char2Name} biological sex being ${char2Ref.sex}` };
            }

            char1Attractions = char1Attractions.filter(a => !a.race || a.race === char2Ref.race);

            if (char1Attractions.length === 0) {
                if (attractionFromBondValue) {
                    const raceReason = char1Ref.race ? `not being attracted to ${char2Name}'s race being ${char2Ref.race}` : `${char2Name} having no racial identity`;
                    return { level: attractionFromBondValue, attracted: true, reasoning: `Despite ${raceReason}, ${char1Name} still feels ${attractionFromBondValue} sexual/romantic attraction towards ${char2Name}` };
                }
                if (char1Ref.race) {
                    return { level: "none", attracted: false, reasoning: `${char1Name} is not romantically/sexually attracted to ${char2Name} because ${char1Name} is not attracted to ${char2Name} race being ${char2Ref.race}` };
                } else {
                    return { level: "none", attracted: false, reasoning: `${char1Name} is not romantically/sexually attracted to ${char2Name} because ${char2Name} has no racial identity` };
                }
            }

            const beforeGroupBelongingFilterAttractions = char1Attractions;
            char1Attractions = char1Attractions.filter(a => !a.group || char2Ref.groupBelonging.includes(a.group));

            if (char1Attractions.length === 0) {
                const groupsThatMatter = [...new Set(beforeGroupBelongingFilterAttractions.map(a => a.group))].filter(g => g);
                if (attractionFromBondValue) {
                    // @ts-ignore
                    const groupReason = groupsThatMatter.length === 1 ? `not belonging to the group of ${groupsThatMatter[0]}` : `not belonging to any of the following required groups: ${formatOrHelper(groupsThatMatter)}`;
                    return { level: attractionFromBondValue, attracted: true, reasoning: `Despite ${groupReason}, ${char1Name} still feels ${attractionFromBondValue} sexual/romantic attraction towards ${char2Name}` };
                }
                if (groupsThatMatter.length === 1) {
                    return { level: "none", attracted: false, reasoning: `${char1Name} is not romantically/sexually attracted to ${char2Name} because ${char2Name} does not belong to the group of ${groupsThatMatter[0]}` };
                }
                // @ts-ignore
                return { level: "none", attracted: false, reasoning: `${char1Name} is not romantically/sexually attracted to ${char2Name} because ${char2Name} does not belong to any of the following required groups: ${formatOrHelper(groupsThatMatter)}` };
            }

            const minPickiness = Math.min(...char1Attractions.map(a => a.pickiness || 0));
            const tooUnattractive = char2Ref.attractiveness < minPickiness;

            if (tooUnattractive) {
                if (attractionFromBondValue) {
                    return { level: attractionFromBondValue, attracted: true, reasoning: `Despite ${char2Name} not being attractive enough, ${char1Name} still feels ${attractionFromBondValue} sexual/romantic attraction towards ${char2Name}` };
                }
                return { level: "none", attracted: false, reasoning: `${char1Name} is not romantically/sexually attracted to ${char2Name} because they are not attractive enough for them` };
            }

            if (minPickiness > 0.65) {
                const tooUncharismatic = char2Ref.charisma < (minPickiness * 0.75);
                if (tooUncharismatic) {
                    if (attractionFromBondValue) {
                        return { level: attractionFromBondValue, attracted: true, reasoning: `Despite ${char2Name} lacking charisma, ${char1Name} still feels ${attractionFromBondValue} sexual/romantic attraction towards ${char2Name}` };
                    }
                    return { level: "none", attracted: false, reasoning: `${char1Name} is not romantically/sexually attracted to ${char2Name} because ${char2Name} lacks charisma` };
                }
            }

            const specialReasons = char1Attractions.filter(a => a.specialReason);

            let level = attractionFromBondValue || "slight";

            const diffBetweenMinPickinessAndAttractiveness = minPickiness - char2Ref.attractiveness;
            if (diffBetweenMinPickinessAndAttractiveness > 0.35) {
                if (level === "slight") {
                    level = "moderate";
                } else if (level === "moderate") {
                    level = "strong";
                }
            }

            if (specialReasons.length > 0) {
                return { level, attracted: true, reasoning: `${char1Name} is romantically/sexually attracted to ${char2Name} because ${specialReasons.map(a => a.specialReason).join(", ")}` };
            }

            const levelWithLy = {
                "slight": "slightly",
                "moderate": "moderately",
                "strong": "strongly",
                "none": "not at all",
            }

            return { level, attracted: true, reasoning: `${char1Name} is ${levelWithLy[level]} romantically/sexually attracted to ${char2Name}` };
        },
        doesNotKnow(char, towardsChar) {
            const charRef = resolveCharacter(DE, char);
            const towardsRef = resolveCharacter(DE, towardsChar);
            if (!charRef || !towardsRef) return true;
            const bond = DE.bonds[charRef.id].list.find(b => b.towards === towardsRef.id);
            return !bond;
        },
        isStrangersWith(char, towardsChar) {
            const charRef = resolveCharacter(DE, char);
            const towardsRef = resolveCharacter(DE, towardsChar);
            if (!charRef || !towardsRef) return true;
            const bond = DE.utils.bonds.getBondTowards(charRef, towardsRef);
            const charRefBondSystem = charRef.bondSystem;
            const isStranger = charRefBondSystem.isStranger(bond.bondValue);
            return isStranger;
        },
        getBondTowards(char, towardsChar) {
            const charRef = resolveCharacter(DE, char);
            const towardsRef = resolveCharacter(DE, towardsChar);

            /**
             * @type {DEBond}
             */
            const defaultImpossibleBond = {
                seesAsFamilyRelation: null,
                believesDead: false,
                knowsAs: [],
                seesAsGender: null,
                towards: towardsRef?.id || "null",
                createdAt: DE.currentTime,
                accumulatedShifts: [],
                accumulatedLearnings: [],
                bondValue: {},
                believedTier: null,
            };

            if (!charRef || !towardsRef) return defaultImpossibleBond;

            const bondSystem = charRef.bondSystem;

            if (!bondSystem) {
                console.warn(`Character ${charRef.name} does not have bondSystem property, cannot get bond towards ${towardsRef.name}`);
                return defaultImpossibleBond;
            }

            const bond = DE.bonds[charRef.id].list.find(b => b.towards === towardsRef.id);

            if (bond) {
                return bond;
            }

            let baseline = bondSystem.firstImpressions.baseline;

            for (const modifier of bondSystem.firstImpressions.modifiers) {
                baseline = modifier.shift(baseline, charRef, towardsRef);
            }

            /**
             * @type {DEBond}
             */
            const bondToReturn = {
                bondValue: baseline,
                believesDead: false,
                knowsAs: [],
                towards: towardsRef.id,
                createdAt: DE.currentTime,
                seesAsFamilyRelation: null,
                seesAsGender: null,
                accumulatedShifts: [],
                accumulatedLearnings: [],
                believedTier: null,
            };

            return bondToReturn;
        },
        hasBondBeenShiftedThisCycle(char1, towards) {
            const char1Ref = resolveCharacter(DE, char1);
            const towardsRef = resolveCharacter(DE, towards);
            if (!char1Ref || !towardsRef) {
                console.warn(`Cannot check if bond has been shifted from ${char1} towards ${towards} because one of the characters was not found`);
                return false;
            }
            const alreadyShiftedPrimary = char1Ref.temp["alreadyShiftedBondPrimary_" + towardsRef.id] || 0;
            const alreadyShiftedSecondary = char1Ref.temp["alreadyShiftedBondSecondary_" + towardsRef.id] || 0;
            return alreadyShiftedPrimary !== 0 || alreadyShiftedSecondary !== 0;
        },
        shiftBond(char1, towards, deltas, reason, skipReshift = false) {
            const char1Ref = resolveCharacter(DE, char1);
            const towardsRef = resolveCharacter(DE, towards);
            if (!char1Ref || !towardsRef) {
                console.warn(`Cannot shift bond from ${char1} towards ${towards} because one of the characters was not found`);
                return;
            }
            if (!char1Ref.bondSystem) {
                console.warn(`Character ${char1Ref.name} does not have bondSystem property, cannot shift bond towards ${towardsRef.name}`);
                return;
            }

            const matrix = char1Ref.bondSystem.matrix;
            const matrixKeys = Object.keys(matrix);
            for (const key of Object.keys(deltas)) {
                if (!matrixKeys.includes(key)) {
                    console.warn(`Bond shift delta for ${key} is not a valid key in the bond system matrix`);
                    delete deltas[key];
                }
            }

            let bond = DE.bonds[char1Ref.id].list.find(b => b.towards === towardsRef.id);
            if (!bond) {
                bond = DE.utils.bonds.getBondTowards(char1Ref, towardsRef);
                DE.bonds[char1Ref.id].list.push(bond);
            }

            /**
             * @type {typeof deltas}
             */
            const reshiftedDeltas = {
                ...deltas,
            };

            if (!skipReshift) {
                for (const key of Object.keys(reshiftedDeltas)) {
                    const track = matrix[key];
                    if (typeof reshiftedDeltas[key] === "number") {
                        if (track.tracks === "positive") {
                            const multiplierToUse = reshiftedDeltas[key] > 0 ? char1Ref.bondSystem.positivityBiasMultiplier : char1Ref.bondSystem.negativityBiasMultiplier;
                            reshiftedDeltas[key] = reshiftedDeltas[key] * multiplierToUse;
                        } else if (track.tracks === "negative") {
                            const multiplierToUse = reshiftedDeltas[key] > 0 ? char1Ref.bondSystem.negativityBiasMultiplier : char1Ref.bondSystem.positivityBiasMultiplier;
                            reshiftedDeltas[key] = reshiftedDeltas[key] * multiplierToUse;
                        }

                        if (track.tunable) {
                            reshiftedDeltas[key] *= char1Ref.bondSystem.fineTune;
                        }
                    }
                }
            }

            for (const key of Object.keys(reshiftedDeltas)) {
                if (typeof reshiftedDeltas[key] === "number") {
                    bond.bondValue[key] = clampBondValue((bond.bondValue?.[key] ?? 0) + reshiftedDeltas[key], matrix?.[key]);
                }
            }
            bond.accumulatedShifts.push({
                deltas: reshiftedDeltas,
                reason,
                time: { ...DE.currentTime },
            });
        },
        recentlyShiftedBondFor(char1, towards, reason, rangeInMinutes) {
            const from = resolveCharacter(DE, char1);
            const to = resolveCharacter(DE, towards);
            if (!from || !to || rangeInMinutes <= 0) return false;

            const bond = DE.bonds[from.id]?.list.find(entry => entry.towards === to.id);
            return bond?.accumulatedShifts?.some(matchesBondShift(reason, rangeInMinutes, DE.currentTime.time)) ?? false;
        },
        revokeAccumulatedShifts(char1, towards, reason, rangeInMinutes) {
            const from = resolveCharacter(DE, char1);
            const to = resolveCharacter(DE, towards);
            if (!from || !to) return;
            const bond = DE.bonds[from.id]?.list.find(entry => entry.towards === to.id);
            if (!bond?.accumulatedShifts?.length) return;

            const history = bond.accumulatedShifts;
            const matches = matchesBondShift(reason, rangeInMinutes, DE.currentTime.time);
            const bondValue = { ...bond.bondValue };
            const matrix = from.bondSystem?.matrix;
            const kept = [];
            const revokedDeltas = new Map();
            for (const shift of history) {
                if (!matches(shift)) {
                    kept.push(shift);
                    continue;
                }

                for (const [key, delta] of Object.entries(shift.deltas)) {
                    if (typeof delta === "number" && typeof bondValue[key] === "number") {
                        revokedDeltas.set(key, (revokedDeltas.get(key) ?? 0) + delta);
                    }
                }
            }
            if (kept.length !== history.length) {
                for (const [key, delta] of revokedDeltas) {
                    bondValue[key] = clampBondValue(bondValue[key] - delta, matrix?.[key]);
                }
                bond.bondValue = bondValue;
                bond.accumulatedShifts = kept;
            }
        },
        async justStartedTalkingToEachOther(char1, char2) {
            if (!char1 || !char2) return false;

            const char1Ref = resolveCharacter(DE, char1);
            const char2Ref = resolveCharacter(DE, char2);
            if (!char1Ref || !char2Ref) return false;

            const char1Conversation = DE.stateFor[char1Ref.id].conversationId;
            const char2Conversation = DE.stateFor[char2Ref.id].conversationId;

            if (char1Conversation !== char2Conversation) return false;
            if (!char1Conversation) return false;

            const conversationToUse = await DE.database.getConversation(char1Conversation);

            if (!conversationToUse) return false;

            if (conversationToUse.previousConversationIdsPerParticipant[char1Ref.id] === conversationToUse.previousConversationIdsPerParticipant[char2Ref.id] &&
                conversationToUse.previousConversationIdsPerParticipant[char1Ref.id]) {
                return false;
            }

            // message.sender is a character id
            return conversationToUse.messages.filter((m) => m.characterId === char1Ref.id || m.characterId === char2Ref.id).length <= 1;
        },
    },

    states: {
        charHasState(character, stateName) {
            // accept character id string or reference
            const characterId = typeof character === "string" ? character : character.id;
            const characterState = DE.stateFor[characterId];
            if (!characterState) {
                console.warn(`Character state for ${characterId} not found when checking for state ${stateName}`);
                return false;
            }
            return characterState.states.some(s => s.state === stateName && s.intensity > 0);
        },
        charIsRelievingState(character, stateName) {
            const characterId = typeof character === "string" ? character : character.id;
            const characterState = DE.stateFor[characterId];
            if (!characterState) {
                console.warn(`Character state for ${characterId} not found when checking if relieving state ${stateName}`);
                return false;
            }
            const stateInfo = characterState.states.find(s => s.state === stateName);
            if (!stateInfo) return false;
            return stateInfo.relieving;
        },
        async shiftState(character, stateName, shiftAmount, cap, causes) {
            if (shiftAmount === 0) {
                console.warn(`Shift amount is 0 when trying to shift state ${stateName} on character ${character}, skipping.`);
                return;
            }

            const characterRef = resolveCharacter(DE, character);
            if (!characterRef) {
                if (typeof character === "string") {
                    console.warn(`Character with id ${character} not found when trying to shift state ${stateName}`);
                } else {
                    console.warn(`Received null as character reference when trying to shift state ${stateName}`);
                }
                return;
            } else if (!characterRef.stateDefinitions[stateName]) {
                console.warn(`Character ${characterRef.name} does not have state ${stateName} when trying to shift it by ${shiftAmount}`);
                return;
            }

            const alreadyShiftedInfo = characterRef.temp["alreadyShifted_" + stateName] || 0;
            if (alreadyShiftedInfo !== 0) {
                if ((alreadyShiftedInfo > 0 && shiftAmount > 0)) {
                    if (shiftAmount <= alreadyShiftedInfo) {
                        console.log(`Already shifted state ${stateName} on character ${characterRef.name} by ${alreadyShiftedInfo}, skipping shift by ${shiftAmount} because it's smaller or equal.`);
                        return;
                    }
                } else if (alreadyShiftedInfo < 0 && shiftAmount < 0) {
                    if (shiftAmount >= alreadyShiftedInfo) {
                        console.log(`Already shifted state ${stateName} on character ${characterRef.name} by ${alreadyShiftedInfo}, skipping shift by ${shiftAmount} because it's smaller or equal.`);
                        return;
                    }
                }
            }

            const stateRef = characterRef.stateDefinitions[stateName];
            if (!stateRef) {
                console.warn(`Character ${characterRef.name} does not have state ${stateName}`);
                return;
            }

            // stateFor keyed by character id
            let activeState = DE.stateFor[characterRef.id].states.find(s => s.state === stateName);

            const conflictingActiveStates = DE.stateFor[characterRef.id].states.filter(s => s.intensity > 0 && DE.characters[characterRef.id].stateDefinitions[s.state].conflictStates.includes(stateName));

            if (conflictingActiveStates.length > 0) {
                const defaultDominance = stateRef.dominance;
                const defaultDominanceAfterRelief = stateRef.dominanceAfterRelief || defaultDominance;

                const currentDominance = activeState ? (activeState.relieving ? defaultDominanceAfterRelief : defaultDominance) : -Infinity;
                const conflictingStateMaxDominance = Math.max(...conflictingActiveStates.map(s => {
                    const sRef = DE.characters[characterRef.id].stateDefinitions[s.state];
                    const sDominance = sRef.dominance;
                    const sDominanceAfterRelief = sRef.dominanceAfterRelief || sDominance;
                    return s.relieving ? sDominanceAfterRelief : sDominance;
                }));

                if (currentDominance < conflictingStateMaxDominance) {
                    console.warn(`Cannot shift state ${stateName} on character ${characterRef.name} by ${shiftAmount} because of conflicting active states with higher dominance: ${conflictingActiveStates.map(s => s.state).join(", ")}`);
                    return;
                }
            }

            let hasTriggeredIt = false;
            if (!activeState) {
                if (shiftAmount <= 0) {
                    console.warn(`Character ${characterRef.name} does not have active state ${stateName} to decrease by ${shiftAmount}`);
                    return;
                }

                activeState = {
                    state: stateName,
                    causes: null,
                    intensity: 0,
                    relieving: false,
                    contiguousStartActivationCyclesAgo: 0,
                    contiguousStartActivationTime: { ...DE.currentTime },
                };
                DE.stateFor[characterRef.id].states.push(activeState);
                hasTriggeredIt = true;
            }

            let hasRemovedIt = false;

            const newExpectedIntensity = activeState.intensity + shiftAmount - alreadyShiftedInfo;
            if (cap !== undefined && cap !== null) {
                if (newExpectedIntensity > cap) {
                    shiftAmount = cap - activeState.intensity + alreadyShiftedInfo;
                }
            }

            activeState.intensity += shiftAmount - alreadyShiftedInfo;
            characterRef.temp["alreadyShifted_" + stateName] = shiftAmount;

            if (shiftAmount > 0) {
                if (activeState.causes && causes) {
                    for (const causeToAdd of causes) {
                        const existingSameCause = activeState.causes.find(c => c.causant && c.causant.id === causeToAdd.causant?.id && c.causant?.type === causeToAdd.causant?.type && c.description === causeToAdd.description);
                        if (existingSameCause) {
                            if (existingSameCause.causant && existingSameCause.causant.type === "character") {
                                const apologizableRate = (causeToAdd.causant?.type === "character" && causeToAdd.causant?.apologizable) || 0;
                                if (existingSameCause.causant.apologizable > 0) {
                                    existingSameCause.causant.apologizable /= (4 / (apologizableRate + 1));
                                }
                            }
                        } else {
                            activeState.causes.push(causeToAdd);
                        }
                    }
                } else if (causes) {
                    activeState.causes = causes;
                }
            } else if (causes && activeState.causes) {
                for (const causeToRemove of causes) {
                    activeState.causes = activeState.causes.filter(c => !(c.causant && causeToRemove.causant && c.causant.id === causeToRemove.causant.id && c.causant.type === causeToRemove.causant.type && c.description === causeToRemove.description));
                }
            }

            if (activeState.intensity > 4) {
                activeState.intensity = 4;
            } else if (activeState.intensity <= 0) {
                DE.stateFor[characterRef.id].states = DE.stateFor[characterRef.id].states.filter(s => s.state !== stateName);
                hasRemovedIt = true;
            }

            if (hasTriggeredIt) {
                await onStateTriggeredOnCharacter(DE, characterRef, stateName);
            } else if (hasRemovedIt) {
                await onStateRemovedOnCharacter(DE, characterRef, stateName);
            } else {
                const hasRelievingDynamic = !!stateRef.usesReliefDynamic;
                if (hasRelievingDynamic && shiftAmount < 0 && !activeState.relieving) {
                    activeState.relieving = true;
                    await onStateRelievedOnCharacter(DE, characterRef, stateName);
                }
            }
        },
        addCauseToState(character, stateName, cause) {
            const characterRef = resolveCharacter(DE, character);
            if (!characterRef) {
                if (typeof character === "string") {
                    console.warn(`Character with id ${character} not found when trying to add cause to state ${stateName}`);
                } else {
                    console.warn(`Received null as character reference when trying to add cause to state ${stateName}`);
                }
                return;
            }

            const activeState = DE.stateFor[characterRef.id].states.find(s => s.state === stateName);
            if (!activeState) {
                console.warn(`Character ${characterRef.name} does not have active state ${stateName} when trying to add cause`);
                return;
            }

            if (activeState.causes) {
                const existingSameCause = activeState.causes.find(c => c.causant && c.causant.id === cause.causant?.id && c.causant?.type === cause.causant?.type && c.description === cause.description);
                if (existingSameCause) {
                    if (existingSameCause.causant && existingSameCause.causant.type === "character") {
                        const apologizableRate = (cause.causant?.type === "character" && cause.causant?.apologizable) || 0;
                        if (existingSameCause.causant.apologizable > 0) {
                            existingSameCause.causant.apologizable /= (4 / (apologizableRate + 1));
                        }
                    }
                } else {
                    activeState.causes.push(cause);
                }
            } else {
                activeState.causes = [cause];
            }
        },
        removeCauseFromState(character, stateName, cause) {
            const characterRef = resolveCharacter(DE, character);
            if (!characterRef) {
                if (typeof character === "string") {
                    console.warn(`Character with id ${character} not found when trying to remove cause from state ${stateName}`);
                } else {
                    console.warn(`Received null as character reference when trying to remove cause from state ${stateName}`);
                }
                return;
            }
            const activeState = DE.stateFor[characterRef.id].states.find(s => s.state === stateName);
            if (!activeState) {
                console.warn(`Character ${characterRef.name} does not have active state ${stateName} when trying to remove cause`);
                return;
            }
            if (activeState.causes) {
                activeState.causes = activeState.causes.filter(c => !(c.causant && cause && c.causant.id === cause.causant?.id && c.causant.type === cause.causant?.type && c.description === cause.description));
                if (activeState.causes.length === 0) {
                    activeState.causes = null;
                }
            }
        },
        removeCausantFromState(character, stateName, causant, causantType) {
            causant = typeof causant === "string" ? causant : causant.id;
            const characterRef = resolveCharacter(DE, character);
            if (!characterRef) {
                if (typeof character === "string") {
                    console.warn(`Character with id ${character} not found when trying to remove causant from state ${stateName}`);
                } else {
                    console.warn(`Received null as character reference when trying to remove causant from state ${stateName}`);
                }
                return;
            }
            const activeState = DE.stateFor[characterRef.id].states.find(s => s.state === stateName);
            if (!activeState) {
                console.warn(`Character ${characterRef.name} does not have active state ${stateName} when trying to remove causant`);
                return;
            }
            if (activeState.causes) {
                activeState.causes = activeState.causes.filter(c => !(c.causant && c.causant.id === causant && c.causant.type === causantType));
            }
        },
        getStates(char) {
            char = requireCharacter(DE, char);
            return DE.stateFor[char.id].states.map(s => s.state);
        },
        getStateIntensity(char, stateName) {
            char = requireCharacter(DE, char);
            const stateObject = DE.stateFor[char.id].states.find(s => s.state === stateName);
            return stateObject ? stateObject.intensity : 0;
        },
        hasState(char, stateName) {
            char = requireCharacter(DE, char);
            return DE.stateFor[char.id].states.some(s => s.state === stateName);
        },
        stateHasJustActivated(char, stateName) {
            char = requireCharacter(DE, char);
            const stateObject = DE.stateFor[char.id].states.find(s => s.state === stateName);
            if (!stateObject) return false;
            return stateObject.contiguousStartActivationCyclesAgo === 0;
        },
    },

    triggersAndAccumulators: {
        triggerActionNext(character, action) {
            const characterRef = resolveCharacter(DE, character);
            if (!characterRef) {
                if (typeof character === "string") {
                    console.warn(`Character with id ${character} not found when trying to trigger action next`);
                } else {
                    console.warn(`Received null as character reference when trying to trigger action next`);
                }
                return;
            }
            DE.internalState.NEXT_ACTIONS = DE.internalState.NEXT_ACTIONS || [];
            DE.internalState.NEXT_ACTIONS.push({ action, characterId: characterRef.id });
        },
        accumulateInCharacter(character, accumulatorName, amount) {
            const characterRef = resolveCharacter(DE, character);
            if (!characterRef) {
                if (typeof character === "string") {
                    console.warn(`Character with id ${character} not found when trying to accumulate ${accumulatorName}`);
                } else {
                    console.warn(`Received null as character reference when trying to accumulate ${accumulatorName}`);
                }
                return 0;
            }
            characterRef.state[accumulatorName] = (characterRef.state[accumulatorName] || 0) + amount;
            return characterRef.state[accumulatorName];
        },
        getAccumulatedValueInCharacter(character, accumulatorName) {
            const characterRef = resolveCharacter(DE, character);
            if (!characterRef) {
                if (typeof character === "string") {
                    console.warn(`Character with id ${character} not found when trying to get accumulated value of ${accumulatorName}`);
                } else {
                    console.warn(`Received null as character reference when trying to get accumulated value of ${accumulatorName}`);
                }
                return 0;
            }
            return characterRef.state[accumulatorName] || 0;
        },
        triggerObjective(character, objective) {
            const characterRef = resolveCharacter(DE, character);
            if (!characterRef) {
                if (typeof character === "string") {
                    console.warn(`Character with id ${character} not found when trying to trigger objective`);
                } else {
                    console.warn(`Received null as character reference when trying to trigger objective`);
                }
                return;
            }

            // TODO
        },
        triggerObjectiveTowardsOther(character, towards, objective) {
            const characterRef = resolveCharacter(DE, character);
            const towardsRef = resolveCharacter(DE, towards);
            if (!characterRef) {
                if (typeof character === "string") {
                    console.warn(`Character with id ${character} not found when trying to trigger objective towards other`);
                } else {
                    console.warn(`Received null as character reference when trying to trigger objective towards other`);
                }
                return;
            }
            if (!towardsRef) {
                if (typeof towards === "string") {
                    console.warn(`Character with id ${towards} not found when trying to trigger objective towards other`);
                } else {
                    console.warn(`Received null as character reference for 'towards' when trying to trigger objective towards other`);
                }
                return;
            }

            // TODO
        },
    },

    grammar: {
        createGrammarFromList: (list) => createGrammarFromList(list).grammar,
        createGrammarListFromList: (list, limit) => createGrammarListFromList(list, limit).grammar,
        parseListFromGrammarResponse,
        yesNoGrammar: () => yesNoGrammar().grammar,
        numberGrammar: () => numberGrammar().grammar,
        isYes,
    },

    narrationAndDialogue: {
        async storyFragmentMatchesTheme(fragment, themes, options) {
            const [claims, nameMap] = convertFragmentToAnalyzableClaims(DE, fragment, { for: "embedder", analyzeDialogue: options.analyzeDialogue });
            const processedThemes = await Promise.all(themes.map(theme => establishAndSimplifyStatment(DE, theme, nameMap)));
            /** @type {number[][] | undefined} */
            let claimVectors;
            return scoreFragmentCandidates(processedThemes, options.stopAtFirstMatchWithConfidenceGreaterThanEq, async theme => {
                if (!claims.length) return 0;
                if (!engine.dataManager) throw new Error("No data manager configured.");
                const [themeVector, ...remaining] = await engine.dataManager.getEmbedding(claimVectors ? [theme] : [theme, ...claims]);
                claimVectors ??= remaining;
                return claimVectors.reduce((max, vector) => Math.max(max, normalizedCosine(themeVector, vector)), 0);
            }, (theme, confidence) => ({ theme, confidence }));
        },
        storyFragmentEntailsStatement: (fragment, statements, options) =>
            scoreFragmentStatements(engine, fragment, statements, options, "reverseEntailment"),
        storyFragmentContradictsStatement: (fragment, statements, options) =>
            scoreFragmentStatements(engine, fragment, statements, options, "reverseContradiction"),
        isEquivalentNarration,
        parseNarration: async (message, emitterAndPerspectiveCharacter) => {
            const resolved = resolveCharacter(DE, emitterAndPerspectiveCharacter ?? null) || null;
            return parseNarration(DE, message, resolved);
        },
        renderNarration: (messages) => {
            const result = convertContentToSimpleList(
                "objective",
                [
                    {
                        objectiveFragments: messages,
                        type: "narration",
                    }
                ],
                "unknown",
                null,
                true,
                null,
                null,
            );
            return result[0];
        },
        parseDialogue: async (message, emitterAndPerspectiveCharacter) => {
            const resolved = resolveCharacter(DE, emitterAndPerspectiveCharacter ?? null) || null;
            return parseDialogue(DE, message, resolved);
        },
        renderDialogue: (messages) => {
            const result = convertContentToSimpleList(
                "objective",
                [
                    {
                        objectiveFragments: messages,
                        type: "dialogue",
                    }
                ],
                "unknown",
                null,
                true,
                null,
                null,
            );
            return result[0].replace("Story Master: ", "");
        },
        putNarrationInPerspective: async (message, emitterCharacter, perspectiveCharacter, previouslyHeardIdentifiers) => {
            const resolvedEmitter = resolveCharacter(DE, emitterCharacter ?? null) || null;
            const resolvedPerspective = resolveCharacter(DE, perspectiveCharacter ?? null) || null;
            return (await putNarrationInPerspective(DE, message, resolvedEmitter, resolvedPerspective, previouslyHeardIdentifiers ?? null)).fragments;
        },
        putDialogueInPerspective: async (message, emitterCharacter, perspectiveCharacter, previouslyHeardIdentifiers) => {
            const resolvedEmitter = resolveCharacter(DE, emitterCharacter ?? null) || null;
            const resolvedPerspective = resolveCharacter(DE, perspectiveCharacter ?? null) || null;
            return (await putDialogueInPerspective(DE, message, resolvedEmitter, resolvedPerspective, previouslyHeardIdentifiers ?? null)).fragments;
        },
    },

    templates: {
        formatAnd(list) {
            return formatAndHelper(list);
        },
        formatCommaList(list) {
            if (!list || !Array.isArray(list)) return "";
            return list.join(', ');
        },
        formatOr(list) {
            return formatOrHelper(list);
        },
        formatVerbToBe(chars) {
            return getPronounHelperLocal(DE, chars, true, false, "are", "is", "is", "is");
        },
        formatPluralOrSingular(chars, plural, singular) {
            if (chars.length === 1) return singular;
            return plural;
        },
        formatObjectPronoun(chars, options) {
            return getPronounHelperLocal(DE, chars, !!options?.justObjectPronoun, !!options?.capitalize, "them", "him", "her", "them");
        },
        formatPossessive(chars, options) {
            return getPronounHelperLocal(DE, chars, !!options?.justPossessive, !!options?.capitalize, "their", "his", "her", "their");
        },
        formatReflexive(chars, options) {
            return getPronounHelperLocal(DE, chars, !!options?.justReflexive, !!options?.capitalize, "themselves", "himself", "herself", "themself");
        },
        formatPronoun(chars, options) {
            return getPronounHelperLocal(DE, chars, !!options?.justPronoun, !!options?.capitalize, "they", "he", "she", "they");
        },
        formatOwnershipPronoun(chars, options) {
            return getPronounHelperLocal(DE, chars, !!options?.justPronoun, !!options?.capitalize, "theirs", "his", "hers", "theirs");
        },
        formatCharacterName(char, inPerspectiveOf, options) {
            const ourChar = resolveCharacter(DE, char);
            if (!ourChar) {
                console.warn(`Character reference for ${char} not found when formatting character name`);
                return "Unknown Character";
            }
            const perspectiveChar = (inPerspectiveOf ? resolveCharacter(DE, inPerspectiveOf) : ourChar) || ourChar;
            let nameGiven = getNameIdentificationForOneCharacterTowardsAnotherOnlyName(DE, perspectiveChar, ourChar);
            if (nameGiven === ourChar.unknownName) {
                if (options && options.type === "indefinite") {
                    if (nameGiven[0].toLowerCase() === "a" || nameGiven[0].toLowerCase() === "e" || nameGiven[0].toLowerCase() === "i" || nameGiven[0].toLowerCase() === "o" || nameGiven[0].toLowerCase() === "u") {
                        nameGiven = "an " + nameGiven;
                    } else {
                        nameGiven = "a " + nameGiven;
                    }
                } else if (options && options.type === "definite") {
                    nameGiven = "the " + nameGiven;
                }
            }
            if (options && options.capitalize) {
                nameGiven = nameGiven.charAt(0).toUpperCase() + nameGiven.slice(1);
            }
            if (options && options.justName) {
                return nameGiven;
            }
            return "<" + ourChar.id + ":" + nameGiven + ">";
        },
        formatItemName(item, inPerspectiveOf, options) {
            item = requireItem(DE, item);
            const visibility = options?.alwaysVisible ? "visible" : DE.utils.items.canSeeItem(item, inPerspectiveOf);
            const observer = resolveCharacter(DE, inPerspectiveOf ?? null);
            if (visibility !== "visible" && !isItemCarriedOrWorn(DE, item, observer)) {
                const label = visibility === "invisible" || !observer ? "invisible item" : getPerceivedItemLabel(item, observer);
                let nameGiven = options?.type === "definite" ? "the " + label : (/^[aeiou]/i.test(label) ? "an " : "a ") + label;
                if (options?.capitalize) nameGiven = nameGiven.charAt(0).toUpperCase() + nameGiven.slice(1);
                return options?.justName ? nameGiven : "<" + item.id + ":" + nameGiven + ">";
            }
            const nameGiven = utilItemCount(DE, null, item.oneOfAKind || false, item.common, item.owner, options?.amount || 1, item.name, item.id, options?.capitalize, options?.type === "definite", options?.type === "plain");
            return options?.justName ? nameGiven : "<" + item.id + ":" + nameGiven + ">";
        },
        formatLocationName(location, inPerspectiveOf, options) {
            const locationRef = resolveLocation(DE, location);
            if (!locationRef) {
                console.warn(`Location reference for ${location} not found when formatting location name`);
                return "Unknown Location";
            }
            return formatPlaceName(locationRef, options);
        },
        formatLocationSlotName(slot, inPerspectiveOf, options) {
            const slotRef = resolveLocationSlot(DE, slot);
            if (!slotRef) {
                console.warn(`Location slot reference for ${slot} not found when formatting location slot name`);
                return "Unknown Location Slot";
            }
            return formatPlaceName(slotRef, options);
        },
    },

    ramdom: {
        getRandomSeedFromString(optionsNumber, inputString) {
            return generateIntSeedFromString(optionsNumber, inputString);
        },
        getRandomSeedFromTime(optionsNumber) {
            const currentTimeString = DE.currentTime.time.toString();
            return generateIntSeedFromString(optionsNumber, currentTimeString);
        },
        getRandomOption(options) {
            const result = weightedRandomByLikelihood(options.map(option => ({ item: option, likelihood: 1 })), generateIntSeedFromString(1000000, DE.currentTime.time.toString()));
            return result ? result.item : options[0];
        },
        getRandomOptionFixedCharacter(char, options) {
            const charRef = requireCharacter(DE, char);
            // Use character id for consistent seeding per character
            const result = weightedRandomByLikelihood(options.map(option => ({ item: option, likelihood: 1 })), generateIntSeedFromString(1000000, charRef.id));
            return result ? result.item : options[0];
        },
    },
});

/**
 * @param {DEObject} DE 
 * @param {DECompleteCharacterReference} character 
 * @param {string} stateName 
 * @param {DECharacterStateDefinition} stateDefinition
 * @return {DECharacterStateDefinition}
 */
function defineStateInCharacter(DE, character, stateName, stateDefinition) {
    if (character.stateDefinitions[stateName]) {
        console.warn(`Character ${character.name} already has a state named ${stateName}`);
    }
    character.stateDefinitions[stateName] = stateDefinition;
    return character.stateDefinitions[stateName];
}

/**
 * @param {DEObject} deObject 
 * @param {string} stateName 
 * @param {DECharacterStateDefinition} stateDescription 
 * @param {DECompleteCharacterReference} character 
 * @param {string} message
 */
async function makeCharacterConversationStoryMasterMessage(deObject, stateName, stateDescription, character, message) {
    if (stateDescription.behaviourType === "HIDDEN") {
        return;
    }

    const conversationId = deObject.stateFor[character.id].conversationId;
    if (!conversationId) {
        console.warn(`Character ${character.name} does not have an active conversation when making story master message for state ${stateName}`);
        return;
    }
    const conversation = await deObject.database.getConversation(conversationId);
    if (!conversation) {
        console.warn(`Conversation ${conversationId} not found when making story master message for state ${stateName} on character ${character.name}`);
        return;
    }

    let canBeSeenByAll = true;
    /**
     * @type {string[]}
     */
    const canOnlyBeSeenBy = [];

    if (stateDescription.hiddenToOthers) {
        canBeSeenByAll = false;
        canOnlyBeSeenBy.push(character.id);
    } else {
        const participantIds = conversation.participants;
        for (const participantId of participantIds) {
            const whatCanTheyMakeOf = whatCanTheyMakeOfAnotherCharacter(deObject, character, deObject.characters[participantId]);

            if (whatCanTheyMakeOf.canTellStates) {
                canOnlyBeSeenBy.push(participantId);
            } else {
                canBeSeenByAll = false;
            }
        }
    }

    const fragments = await deObject.utils.narrationAndDialogue.parseNarration(message, null);

    await deObject.utils.conversations.addMessageToConversation(conversationId, {
        characterId: null,
        canOnlyBeSeenByCharacters: canBeSeenByAll ? null : canOnlyBeSeenBy,
        content: [
            {
                type: "narration",
                objectiveFragments: fragments,
            },
        ],
        emotion: null,
        emotionalRange: [],
        isCharacter: false,
        isRejectedMessage: false,
        isStoryMasterMessage: true,
        metadata: {},
    });
}

/**
 * @param {DEObject} deObject
 * @param {DECompleteCharacterReference} character 
 * @param {string} stateName 
 */
async function onStateTriggeredOnCharacter(deObject, character, stateName) {
    // stateFor keyed by character id
    const characterState = deObject.stateFor[character.id];
    if (!characterState) {
        throw new Error(`Character state for ${character.name} (id: ${character.id}) not found.`);
    }
    const characterStateInfo = characterState.states.find(s => s.state === stateName);
    if (!characterStateInfo) {
        throw new Error(`Character ${character.name} does not have state ${stateName} active.`);
    }

    const characterStateDescription = character.stateDefinitions[stateName];
    if (!characterStateDescription) {
        throw new Error(`Character ${character.name} does not have state description for ${stateName}.`);
    }

    let stateDescriptionText = typeof characterStateDescription.general === "string" ? characterStateDescription.general : await characterStateDescription.general({
        char: character,
        causes: characterStateInfo.causes,
    });
    if (!stateDescriptionText.endsWith(".")) {
        stateDescriptionText += ".";
    }

    const characterName = deObject.utils.templates.formatCharacterName(character, character, { capitalize: true });

    await makeCharacterConversationStoryMasterMessage(
        deObject,
        stateName,
        characterStateDescription,
        character,
        `${characterName} is now ${stateName}.\n\n${stateDescriptionText}`,
    );

    if (characterStateDescription.triggersStates) {
        for (const triggeredState of Object.keys(characterStateDescription.triggersStates)) {
            const withIntensity = characterStateDescription.triggersStates[triggeredState].intensity || 1.0;
            console.log(`State ${stateName} triggered on character ${character.name}, triggering state ${triggeredState} with intensity ${withIntensity}.`);

            const alreadyActivatedInfo = deObject.stateFor[character.id].states.find(s => s.state === triggeredState);
            if (alreadyActivatedInfo) {
                console.log(`State ${triggeredState} already active on character ${character.name}, cannot trigger.`);
            } else {
                /** @type {DEApplyingState} */
                const state = {
                    causes: characterStateInfo.causes,
                    state: triggeredState,
                    intensity: withIntensity,
                    relieving: false,
                    contiguousStartActivationCyclesAgo: 0,
                    contiguousStartActivationTime: { ...deObject.currentTime },
                };
                deObject.stateFor[character.id].states.push(state);

                console.log(`State ${triggeredState} activated on character ${character.name} with intensity ${withIntensity}.`);

                await onStateTriggeredOnCharacter(deObject, character, triggeredState);
            }
        }
    }

    if (characterStateDescription.modifiesStatesIntensitiesOnTrigger) {
        for (const toModifyState of Object.keys(characterStateDescription.modifiesStatesIntensitiesOnTrigger)) {
            const withIntensity = characterStateDescription.modifiesStatesIntensitiesOnTrigger[toModifyState].intensity || -1.0;
            console.log(`State ${stateName} triggered on character ${character.name}, modifying state ${toModifyState} with intensity ${withIntensity}.`);

            const alreadyActivatedInfo = deObject.stateFor[character.id].states.find(s => s.state === toModifyState);
            if (!alreadyActivatedInfo) {
                console.log(`State ${toModifyState} not active on character ${character.name}, cannot modify.`);
            } else {
                const stateDescriptionSpecific = character.stateDefinitions[toModifyState];

                alreadyActivatedInfo.intensity += withIntensity;
                if (alreadyActivatedInfo.intensity > 4) {
                    alreadyActivatedInfo.intensity = 4;
                }

                if (stateDescriptionSpecific && stateDescriptionSpecific.usesReliefDynamic && withIntensity < 0) {
                    alreadyActivatedInfo.relieving = true;

                    if (alreadyActivatedInfo.intensity > 0) {
                        console.log(`State ${toModifyState} intensity modified on character ${character.name} by ${withIntensity}, now relieving.`);
                        await onStateRelievedOnCharacter(deObject, character, toModifyState);
                    }
                }

                if (alreadyActivatedInfo.intensity <= 0) {
                    deObject.stateFor[character.id].states = deObject.stateFor[character.id].states.filter(s => s.state !== toModifyState);
                    console.log(`State ${toModifyState} intensity modified on character ${character.name} by ${withIntensity}, now removed.`);
                    await onStateRemovedOnCharacter(deObject, character, toModifyState);
                }
            }
        }
    }

    const deadEndPotential = !characterStateDescription.triggersDeadEnd ? "" : (typeof characterStateDescription.triggersDeadEnd === "string" ? characterStateDescription.triggersDeadEnd :
        (await characterStateDescription.triggersDeadEnd({
            char: character,
            causes: characterStateInfo.causes,
        })).trim());
    if (deadEndPotential) {
        console.log(`State ${stateName} on character ${character.name} triggers dead-end, the character will now be removed from the story.`);

        if (characterStateDescription.deadEndIsDeath) {
            await makeCharacterConversationStoryMasterMessage(deObject, stateName, characterStateDescription, character, `${characterName} has died.\n\n${deadEndPotential}.`);
        } else {
            await makeCharacterConversationStoryMasterMessage(deObject, stateName, characterStateDescription, character, `${characterName} is forever gone.\n\n${deadEndPotential}.`);
        }

        markCharacterAsDeadEnded(deObject, character, deadEndPotential, characterStateDescription.deadEndIsDeath || false);
    }
}

/**
 * 
 * @param {DEObject} deObject 
 * @param {DECompleteCharacterReference} character 
 * @param {string} reason 
 * @param {boolean} isDeath 
 */
export function markCharacterAsDeadEnded(deObject, character, reason, isDeath) {
    deObject.stateFor[character.id].deadEnded = true;
    deObject.stateFor[character.id].dead = isDeath;
    deObject.stateFor[character.id].deadEndReason = reason;

    if (deObject.user && deObject.user === character.id) {
        console.log(`The user character ${character.name} has reached a dead-end: ${reason}, game over.`);
    }

    if (!isDeath && deObject.stateFor[character.id].location) {
        console.log(`Character ${character.name} has reached a dead-end: ${reason}`);
        /**
         * Removes the character from any item list.
         * @param {DEItem[]} items 
         */
        const removeCharFromAnyItemList = (items) => {
            for (const item of items) {
                if (item.containingCharacters.some(c => c.id === character.id)) {
                    item.containingCharacters = item.containingCharacters.filter((char) => char.id !== character.id);
                }
                if (item.ontopCharacters.some(c => c.id === character.id)) {
                    item.ontopCharacters = item.ontopCharacters.filter((char) => char.id !== character.id);
                }
                removeCharFromAnyItemList(item.containing);
                removeCharFromAnyItemList(item.ontop);
            }
        };

        // yes the removal only happens at the current slot because that is exactly where the character should be
        // if it is somewhere else that is up to some state corruption more than anything else
        removeCharFromAnyItemList(deObject.world.locations[deObject.stateFor[character.id].location].slots[deObject.stateFor[character.id].locationSlot].items);

        for (const charId in deObject.characters) {
            const otherCharacterState = deObject.stateFor[charId];
            if (otherCharacterState.location === deObject.stateFor[character.id].location && otherCharacterState.locationSlot === deObject.stateFor[character.id].locationSlot) {
                removeCharFromAnyItemList(otherCharacterState.carrying);
                removeCharFromAnyItemList(otherCharacterState.wearing);
                if (otherCharacterState.carryingCharactersDirectly.some(c => c.id === character.id)) {
                    otherCharacterState.carryingCharactersDirectly = otherCharacterState.carryingCharactersDirectly.filter((c) => c.id !== character.id);
                }
            }
        }
    } else {

    }

    deObject.party = deObject.party.filter((charId) => charId !== character.id);
    // the dead ended characters will actually remain in the conversation that still occurs
}

/**
 * @param {DEObject} deObject
 * @param {DECompleteCharacterReference} character 
 * @param {string} stateName 
 */
export async function onStateRemovedOnCharacter(deObject, character, stateName) {
    // stateFor keyed by character id
    const characterState = deObject.stateFor[character.id];
    if (!characterState) {
        throw new Error(`Character state for ${character.name} (id: ${character.id}) not found.`);
    }
    const characterStateInfo = characterState.states.find(s => s.state === stateName);
    if (!characterStateInfo) {
        throw new Error(`Character ${character.name} does not have state ${stateName} active.`);
    }
    const characterStateDescription = character.stateDefinitions[stateName];
    if (!characterStateDescription) {
        throw new Error(`Character ${character.name} does not have state description for ${stateName}.`);
    }

    await makeCharacterConversationStoryMasterMessage(deObject, stateName, characterStateDescription, character, `${character.name} is no longer ${stateName}.`);

    if (characterStateDescription.triggersStatesOnRemove) {
        for (const triggeredState of Object.keys(characterStateDescription.triggersStatesOnRemove)) {
            const withIntensity = characterStateDescription.triggersStatesOnRemove[triggeredState].intensity || 1.0;
            console.log(`State ${stateName} removed from character ${character.name}, triggering state ${triggeredState} with intensity ${withIntensity}.`);

            const alreadyActivatedInfo = deObject.stateFor[character.id].states.find(s => s.state === triggeredState);
            if (alreadyActivatedInfo) {
                console.log(`State ${triggeredState} already active on character ${character.name}, cannot trigger.`);
            } else {
                /** @type {DEApplyingState} */
                const state = {
                    causes: characterStateInfo.causes,
                    state: triggeredState,
                    intensity: withIntensity,
                    relieving: false,
                    contiguousStartActivationCyclesAgo: 0,
                    contiguousStartActivationTime: { ...deObject.currentTime },
                };
                deObject.stateFor[character.id].states.push(state);

                console.log(`State ${triggeredState} activated on character ${character.name} with intensity ${withIntensity}.`);

                await onStateTriggeredOnCharacter(deObject, character, triggeredState);
            }
        }
    }

    if (characterStateDescription.modifiesStatesIntensitiesOnRemove) {
        for (const toModifyState of Object.keys(characterStateDescription.modifiesStatesIntensitiesOnRemove)) {
            const withIntensity = characterStateDescription.modifiesStatesIntensitiesOnRemove[toModifyState].intensity || -1.0;
            console.log(`State ${stateName} removed from character ${character.name}, modifying state ${toModifyState} with intensity ${withIntensity}.`);

            const alreadyActivatedInfo = deObject.stateFor[character.id].states.find(s => s.state === toModifyState);
            if (!alreadyActivatedInfo) {
                console.log(`State ${toModifyState} not active on character ${character.name}, cannot modify.`);
            } else {
                const stateDescriptionSpecific = character.stateDefinitions[toModifyState];

                alreadyActivatedInfo.intensity += withIntensity;
                if (alreadyActivatedInfo.intensity > 4) {
                    alreadyActivatedInfo.intensity = 4;
                }

                if (stateDescriptionSpecific && stateDescriptionSpecific.usesReliefDynamic && withIntensity < 0) {
                    alreadyActivatedInfo.relieving = true;

                    if (alreadyActivatedInfo.intensity > 0) {
                        console.log(`State ${toModifyState} intensity modified on character ${character.name} by ${withIntensity}, now relieving.`);
                        await onStateRelievedOnCharacter(deObject, character, toModifyState);
                    }
                }

                if (alreadyActivatedInfo.intensity <= 0) {
                    deObject.stateFor[character.id].states = deObject.stateFor[character.id].states.filter(s => s.state !== toModifyState);
                    console.log(`State ${toModifyState} intensity modified on character ${character.name} by ${withIntensity}, now removed.`);
                    await onStateRemovedOnCharacter(deObject, character, toModifyState);
                }
            }
        }
    }
}

/**
 * @param {DEObject} deObject
 * @param {DECompleteCharacterReference} character 
 * @param {string} stateName 
 */
export async function onStateRelievedOnCharacter(deObject, character, stateName) {
    // stateFor keyed by character id
    const characterState = deObject.stateFor[character.id];
    if (!characterState) {
        throw new Error(`Character state for ${character.name} (id: ${character.id}) not found.`);
    }
    const characterStateInfo = characterState.states.find(s => s.state === stateName);
    if (!characterStateInfo) {
        throw new Error(`Character ${character.name} does not have state ${stateName} active.`);
    }
    const characterStateDescription = character.stateDefinitions[stateName];
    if (!characterStateDescription) {
        throw new Error(`Character ${character.name} does not have state description for ${stateName}.`);
    }

    // DE.user is a character id
    if (deObject.user && deObject.user === character.id) {
        let stateDescriptionText = ".\n";

        if (characterStateDescription.relieving && stateDescriptionText) {
            stateDescriptionText += typeof characterStateDescription.relieving === "string" ? characterStateDescription.relieving : (await characterStateDescription.relieving({
                char: character,
                causes: characterStateInfo.causes,
            })).trim();
            if (!stateDescriptionText.endsWith(".")) {
                stateDescriptionText += ".";
            }
        } else {
            stateDescriptionText = "";
        }

        // makeUserStoryMasterMessage(deObject, `${character.name} is has begun to relieve: ${stateName.split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ")}${stateDescriptionText}`);
    }

    if (characterStateDescription.triggersStatesOnRelieve) {
        for (const triggeredState of Object.keys(characterStateDescription.triggersStatesOnRelieve)) {
            const withIntensity = characterStateDescription.triggersStatesOnRelieve[triggeredState].intensity || 1.0;
            console.log(`State ${stateName} relieved on character ${character.name}, triggering state ${triggeredState} with intensity ${withIntensity}.`);

            const alreadyActivatedInfo = deObject.stateFor[character.id].states.find(s => s.state === triggeredState);
            if (alreadyActivatedInfo) {
                console.log(`State ${triggeredState} already active on character ${character.name}, cannot trigger.`);
            } else {
                /** @type {DEApplyingState} */
                const state = {
                    causes: characterStateInfo.causes,
                    state: triggeredState,
                    intensity: withIntensity,
                    relieving: false,
                    contiguousStartActivationCyclesAgo: 0,
                    contiguousStartActivationTime: { ...deObject.currentTime },
                };
                deObject.stateFor[character.id].states.push(state);

                console.log(`State ${triggeredState} activated on character ${character.name} with intensity ${withIntensity}.`);

                await onStateTriggeredOnCharacter(deObject, character, triggeredState);
            }
        }
    }
    if (characterStateDescription.modifiesStatesIntensitiesOnRelieve) {
        for (const toModifyState of Object.keys(characterStateDescription.modifiesStatesIntensitiesOnRelieve)) {
            const withIntensity = characterStateDescription.modifiesStatesIntensitiesOnRelieve[toModifyState].intensity || -1.0;
            console.log(`State ${stateName} relieved on character ${character.name}, modifying state ${toModifyState} with intensity ${withIntensity}.`);

            const alreadyActivatedInfo = deObject.stateFor[character.id].states.find(s => s.state === toModifyState);
            if (!alreadyActivatedInfo) {
                console.log(`State ${toModifyState} not active on character ${character.name}, cannot modify.`);
            } else {
                const stateDescriptionSpecific = character.stateDefinitions[toModifyState];

                alreadyActivatedInfo.intensity += withIntensity;
                if (alreadyActivatedInfo.intensity > 4) {
                    alreadyActivatedInfo.intensity = 4;
                }

                if (stateDescriptionSpecific && stateDescriptionSpecific.usesReliefDynamic && withIntensity < 0) {
                    alreadyActivatedInfo.relieving = true;

                    if (alreadyActivatedInfo.intensity > 0) {
                        console.log(`State ${toModifyState} intensity modified on character ${character.name} by ${withIntensity}, now relieving.`);
                        await onStateRelievedOnCharacter(deObject, character, toModifyState);
                    }
                }

                if (alreadyActivatedInfo.intensity <= 0) {
                    deObject.stateFor[character.id].states = deObject.stateFor[character.id].states.filter(s => s.state !== toModifyState);
                    console.log(`State ${toModifyState} intensity modified on character ${character.name} by ${withIntensity}, now removed.`);
                    await onStateRemovedOnCharacter(deObject, character, toModifyState);
                }
            }
        }
    }
}
