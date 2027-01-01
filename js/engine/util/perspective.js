import { indexPerspectiveItems, isPerspectiveMemoryRetained, findCharacterInPerspective, calculatePerspectiveMemory, calculateCharacterSightingHistory, calculateLocationVisitHistory, passPerspectiveThroughMemory } from './perspective-memory.js';
import {
    getItemContext, hidesContents, itemVisibility, whatCanTheyMakeOfAnItem,
    getExternalDescriptionOfCharacter,
    getExternalDescriptionOfCharacterPostureOnly,
    getPerceivedGenderOfCharacterFromPerspective,
    getInternalDescriptionOfCharacter,
} from './character-info.js';
import { createItemNameFormatter, loadItemChildren } from './items.js';
import {
    getNameIdentificationForOneCharacterTowardsAnother,
    getNameIdentificationForOneCharacterTowardsAnotherOnlyName,
    makeTimestamp,
} from './messages.js';
import { getPerceivedItemLabel } from './visibility.js';
import { nonNegativeSeconds } from './time.js';
import { buildPerspectiveRelationship } from './perspective-relationship.js';
import { deepEqual } from './deep-equal.js';

/**
 * Count explicit identifier mentions in message content, including nested dialogue.
 * Each identifier fragment counts once for an ID, even if it names several entities.
 * @param {Omit<DEConversationMessage, "id"> | undefined} message
 * @param {string} id
 * @returns {number}
 */
function countIdentifierMentions(message, id) {
    if (!message) return 0;
    /**
     * @param {DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination} fragment
     * @returns {number}
     */
    function count(fragment) {
        let count = 0;
        for (const child of fragment.displayFragments ?? fragment.perceivedFragments ?? fragment.objectiveFragments ?? []) {
            if (typeof child === "string") continue;
            if (child.type === "identifier" && child.identifiers.includes(id)) count++;
        }
        return count;
    }
    return message.content.reduce((total, fragment) => total + count(fragment), 0);
}

/**
 * Builds a snapshot of the world from a single character's point of view, mirroring
 * exactly what the UI surfaces (scene characters, carried/worn/slot items, and what the
 * observer can or cannot make out) through the same engine utilities the views consume.
 * 
 * It is possible to still generate a perspective of a deadEnded and dead characters
 *
 * @param {DEObject} DE
 * @param {DECompleteCharacterReference | string} character
 * @param {string[]} [destroyedItemsIds]
 * @param {Omit<DEConversationMessage, "id">} [relatedConversationMessage]
 * @param {DEPerspective | null} [knownPreviousPerspective]
 * @returns {Promise<DEPerspective>}
 */
export async function getPerspective(DE, character, destroyedItemsIds = [], relatedConversationMessage, knownPreviousPerspective = null) {
    const ownId = typeof character === 'string' ? character : character.id;
    const ownChar = DE.characters[ownId];
    if (!ownChar) {
        throw new Error(`Character ${ownId} not found.`);
    }
    const ownState = DE.stateFor[ownId];
    if (!ownState) {
        throw new Error(`Character state for ${ownId} not found.`);
    }

    const previousPerspective = knownPreviousPerspective ?? await DE.database.getLastPerspectiveOfCharacter(ownId);

    const { location: locationId, locationSlot: slotId } = await DE.database.getCharacterLocationAndLocationSlot(ownId);
    if (!locationId) throw new Error("Cannot build a perspective for an unplaced character.");
    const location = DE.world.locations[locationId];
    if (!location) {
        throw new Error(`Location ${locationId} not found.`);
    }
    const slot = location.slots[slotId] || null;

    const itemContacts = new Map();
    const self = await buildPerspectiveCharacter(DE, ownId, ownId, 'visible', false, previousPerspective, relatedConversationMessage, itemContacts);
    const ownLocation = await buildPerspectiveLocation(DE, locationId, ownId, previousPerspective, relatedConversationMessage, itemContacts);

    const allConversationsAtLocation = await DE.utils.conversations.getAllConversationsAtLocation(locationId);
    const ownConversationParticipants = new Set(allConversationsAtLocation.conversations
        .filter(conversation => conversation.participants.includes(ownId))
        .flatMap(conversation => conversation.participants));

    const locationPerception = DE.utils.world.whatCanTheyMakeOfALocation(locationId, ownId);

    const canSeeCharacters = !locationPerception.cantSee;
    const observerName = DE.utils.templates.formatCharacterName(ownChar, ownChar, { capitalize: true, justName: true, type: "definite" });

    /**
     * @type {DESocialGroupsInPerspective}
     */
    const socialGroups = {
        soloCharacters: [],
        canSeeCharacters,
        characterListsAreUnclear: unclearReason(locationPerception, observerName, 'characters'),
        otherGroups: [],
        ownGroup: [],
    };

    /**
     * @type {DEObjectiveSocialGroupsInPerspective}
     */
    const objectiveSocialGroups = {
        soloCharacters: [],
        otherGroups: [],
        ownGroup: [],
    };

    /**
     * @type {Array<DEPerspectiveCharacter>}
     */
    const perspectiveCharactersList = [];

    // add all the characters at the location having conversations
    for (const charId of allConversationsAtLocation.foundCharacters) {
        if (charId === ownId) continue;

        // remove dead ended, seems unecssary because they should be removed already by getAllConversationsAtLocation function
        // call
        if (DE.stateFor[charId].deadEnded && !DE.stateFor[charId].dead) {
            continue;
        }

        const canSeeThem = await DE.utils.characterInfo.canSeeCharacter(charId, ownId);

        const character = await buildPerspectiveCharacter(
            DE, charId, ownId, canSeeThem, ownConversationParticipants.has(charId), previousPerspective, relatedConversationMessage, itemContacts,
        );
        perspectiveCharactersList.push(character);

        const isSoloChar = allConversationsAtLocation.leftoverCharacters.includes(charId);
        if (isSoloChar) {
            objectiveSocialGroups.soloCharacters.push(charId);
            if (canSeeThem !== "invisible") {
                socialGroups.soloCharacters.push(charId);
            }
        } else {
            // we will add the rest below when we process the conversations, so we don't add them here
        }
    }

    for (const conversation of allConversationsAtLocation.conversations) {

        /**
         * @type {Array<{
         *    id: string;
         *    visibility: "visible" | "perceived";
         * }>}
         */
        const actualIdsOfVisibleParticipants = [];
        let isOwnGroup = conversation.participants.includes(ownId);
        for (const participantId of conversation.participants) {
            if (participantId === ownId) {
                continue;
            }
            const isDeadEnded = DE.stateFor[participantId].deadEnded && !DE.stateFor[participantId].dead;
            if (isDeadEnded) {
                continue;
            }
            const canSeeThem = isOwnGroup ? "visible" : await DE.utils.characterInfo.canSeeCharacter(participantId, ownId);
            if (canSeeThem !== "invisible") {
                actualIdsOfVisibleParticipants.push({
                    id: participantId,
                    visibility: canSeeThem,
                });
            }
        }

        if (actualIdsOfVisibleParticipants.length > 0) {
            if (isOwnGroup) {
                socialGroups.ownGroup.push(...actualIdsOfVisibleParticipants.map(p => p.id));
            } else if (actualIdsOfVisibleParticipants.length === 1) {
                socialGroups.soloCharacters.push(actualIdsOfVisibleParticipants[0].id);
            } else {
                socialGroups.otherGroups.push(actualIdsOfVisibleParticipants.map(p => p.id));
            }
        }

        /**
         * @param {string} charId
         */
        const filterOutDeadEnded = (charId) => {
            const charState = DE.stateFor[charId];
            const isDeadEnded = charState && charState.deadEnded && !charState.dead;
            return !isDeadEnded;
        };

        if (isOwnGroup) {
            objectiveSocialGroups.ownGroup.push(...conversation.participants.filter(id => id !== ownId).filter(filterOutDeadEnded));
        } else if (conversation.participants.length === 1) {
            const filteredOut = conversation.participants.filter(filterOutDeadEnded);
            if (filteredOut.length === 1) {
                objectiveSocialGroups.soloCharacters.push(filteredOut[0]);
            }
        } else {
            const filteredOut = conversation.participants.filter(filterOutDeadEnded);
            if (filteredOut.length > 1) {
                objectiveSocialGroups.otherGroups.push(filteredOut);
            } else if (filteredOut.length === 1) {
                // if after filtering out dead ended characters there is only one left, we treat it as a solo character
                objectiveSocialGroups.soloCharacters.push(filteredOut[0]);
            }
        }
    }

    const ownExternalDescriptionBase = (await getExternalDescriptionOfCharacter(DE, ownId, ownId, false, false));
    const ownExternalDescription = ownExternalDescriptionBase.description;
    const ownExternalDescriptionForUser = ownExternalDescriptionBase.descriptionForUser;

    const unknownSelfName = ownChar.unknownSelfName;
    
    let unknownSelfNameDefinite = unknownSelfName;
    let unknownSelfNameDefiniteCapitalized = unknownSelfName;
    if (!unknownSelfName.toLowerCase().startsWith("the ")) {
        unknownSelfNameDefinite = `the ${unknownSelfNameDefinite}`;
        unknownSelfNameDefiniteCapitalized = `The ${unknownSelfNameDefiniteCapitalized}`;
    }
    if (unknownSelfNameDefiniteCapitalized.startsWith("the ")) {
        unknownSelfNameDefiniteCapitalized = `The ${unknownSelfNameDefiniteCapitalized.slice(4)}`;
    }

    const believedOwnName = DE.stateFor[ownId].believedOwnName;

    /**
     * @type {DEPerspective}
     */
    const activePerspective = passPerspectiveThroughMemory(DE, {
        gameOver: DE.stateFor[ownId].deadEnded,
        worldMetadata: DE.world.metadata || {},
        self,
        ownId,
        ownName: believedOwnName || unknownSelfName,
        ownNameDefinite: believedOwnName || unknownSelfNameDefinite,
        ownNameDefiniteCapitalized: believedOwnName || unknownSelfNameDefiniteCapitalized,
        ownNameIsUnknown: !believedOwnName,
        ownLocationId: locationId,
        ownLocationName: location.name,
        ownLocationSlotId: slotId,
        ownLocationSlotName: slot ? slot.name : '',
        ownLocation,
        ownCharacterBlindness: ownChar.blindness || 'no',
        socialGroups,
        objectiveSocialGroups,
        perspectiveCharacters: perspectiveCharactersList,
        rememberedCharacters: [],
        rememberedLocations: [],
        timeOfPerspective: { ...DE.currentTime },
        formattedTimeOfPerspective: makeTimestamp(DE, location.clockSystem || DE.world.clockSystem, DE.currentTime, false, {
            calendarType: "no",
            clockType: "default",
        }),
        formattedDateOfPerspective: makeTimestamp(DE, location.clockSystem || DE.world.clockSystem, DE.currentTime, false, {
            calendarType: "default",
            clockType: "no",
        }),
        formattedDateTimeOfPerspective: makeTimestamp(DE, location.clockSystem || DE.world.clockSystem, DE.currentTime, false, {
            calendarType: "default",
            clockType: "default",
        }),
        formattedTimeOfTheDay: (location.clockSystem || DE.world.clockSystem)?.formatTimeOfTheDay(DE.currentTime.time) || "",
        changes: {
            timeForwards: { time: { inSeconds: 0n }, description: '0 seconds passed' },
            atNewLocation: { case: false, firstTime: false, description: '' },
            justStartedSpeakingWith: [], itemsMoved: [], itemsDroppedByCharacters: [],
            itemsPickedUpByCharacters: [], charactersArrived: [], charactersLeft: [], charactersMoved: [],
            ownNameChanged: null,
            charactersLearnedNames: [],
        },
        internalDescription: {
            activeStates: [],
            dislikes: [],
            likes: [],
            general: "",
            bio: "",
            relevantRelationshipsSummary: [],
            stateDominance: 0,
        },
        externalDescription: ownExternalDescription,
        externalDescriptionForUser: ownExternalDescriptionForUser,
    }, previousPerspective, DE.currentTime.time, destroyedItemsIds);

    const internalDescription = /** @type {Omit<DEInternalDescriptionOfCharacter, "actions">} */ (await getInternalDescriptionOfCharacter(DE, ownId, activePerspective.perspectiveCharacters, activePerspective.rememberedCharacters));
    // @ts-ignore
    delete internalDescription.actions; // we don't want to include actions in the perspective
    activePerspective.internalDescription = internalDescription;

    // Use the away template on departure. Older saved memories also need their relationship populated.
    const previouslySeen = new Set(previousPerspective?.perspectiveCharacters
        .filter(character => character.perceptionForm !== 'invisible')
        .map(character => character.characterId));
    const bonds = DE.bonds[ownId];
    for (const memory of activePerspective.rememberedCharacters) {
        const bond = DE.utils.bonds.getBondTowards(ownId, memory.characterId);
        memory.allNames = getPerspectiveNames(bond);
        if (memory.relationship && !previouslySeen.has(memory.characterId)) continue;
        const target = DE.characters[memory.characterId];
        if (!target) continue;
        memory.relationship = await buildPerspectiveRelationship(DE, ownChar, target, bond);
    }

    activePerspective.changes = await getPerspectiveChanges(DE, activePerspective, previousPerspective);
    return activePerspective;
}

/**
 * @param {DEBond | null} bond
 * @returns {DEPerspectiveCharacter['allNames']}
 */
function getPerspectiveNames(bond) {
    return (bond?.knowsAs ?? []).map(({ name, nickname, assignedNotTold }) => ({
        name, isNickname: !!nickname, assignedNotTold: !!assignedNotTold,
    }));
}

/** @param {bigint} elapsed */
function formatFallbackDuration(elapsed) {
    const seconds = Number(elapsed);
    const units = [[seconds / 86400, 'day'], [seconds / 3600, 'hour'], [seconds / 60, 'minute'], [seconds, 'second']];
    const [amount, unit] = units.find(([value]) => Number(value) >= 1) || units[3];
    const duration = Math.round(Number(amount) * 100) / 100;
    return `${duration} ${unit}${duration === 1 ? '' : 's'}`;
}

/**
 * Compare observations and names known for perceived and remembered characters.
 * With no previous snapshot there is no evidence of a change.
 * @param {DEObject} DE
 * @param {DEPerspective} perspective
 * @param {DEPerspective | null | undefined} previousPerspective
 * @returns {Promise<DEPerspective['changes']>}
 */
export async function getPerspectiveChanges(DE, perspective, previousPerspective) {
    const elapsed = previousPerspective
        ? nonNegativeSeconds(perspective.timeOfPerspective.time - previousPerspective.timeOfPerspective.time) : 0n;
    const time = { inSeconds: elapsed };
    const clockSystem = DE.world.locations[perspective.ownLocationId]?.clockSystem ?? DE.world.clockSystem;
    const duration = clockSystem?.formatDuration(elapsed) ?? formatFallbackDuration(elapsed);
    /** @type {DEPerspective['changes']} */
    const changes = {
        timeForwards: { time, description: `${duration} passed` },
        atNewLocation: { case: false, firstTime: false, description: '' },
        justStartedSpeakingWith: [], itemsMoved: [], itemsDroppedByCharacters: [],
        itemsPickedUpByCharacters: [], charactersArrived: [], charactersLeft: [], charactersMoved: [],
        ownNameChanged: null,
        charactersLearnedNames: [],
    };
    if (!previousPerspective) return changes;

    if (!perspective.ownNameIsUnknown && (previousPerspective.ownNameIsUnknown || previousPerspective.ownName !== perspective.ownName)) {
        changes.ownNameChanged = perspective.ownName;
    }

    /** @param {string} id @param {string} name */
    const ref = (id, name) => `<${id}:${name}>`;
    const selfRef = ref(perspective.ownId, perspective.ownNameDefinite);
    const locationRef = ref(perspective.ownLocationId, perspective.ownLocationName);
    const changedLocation = perspective.ownLocationId !== previousPerspective.ownLocationId;
    if (changedLocation) {
        const firstTime = perspective.ownLocation.hasBeenTimesExact === 1;
        changes.atNewLocation = {
            case: true, firstTime,
            description: `${selfRef} is ${firstTime ? 'for the first time ' : ''}at ${locationRef}`,
        };
    }
    const oldCharacters = new Map([previousPerspective.self, ...previousPerspective.perspectiveCharacters].map(c => [c.characterId, c]));
    const newCharacters = new Map([perspective.self, ...perspective.perspectiveCharacters].map(c => [c.characterId, c]));

    /** @param {DEPerspective} snapshot */
    const charactersKnownToObserver = snapshot => new Map([
        ...(snapshot.rememberedCharacters ?? []),
        ...snapshot.perspectiveCharacters.filter(character => character.perceptionForm !== 'invisible'),
    ].map(character => [character.characterId, character]));
    /** @param {string} name */
    const nameKey = name => name.trim().toLowerCase();
    const previouslyKnown = charactersKnownToObserver(previousPerspective);
    for (const [id, character] of charactersKnownToObserver(perspective)) {
        if (id === perspective.ownId || !character.allNames?.length) continue;
        const previous = previouslyKnown.get(id);
        /** @type {DEPerspectiveCharacter['allNames'] | string[] | undefined} */
        const previousNames = previous?.allNames;
        // Old saves used strings on sightings and stored only display names on memories.
        const names = previousNames ?? (previous && 'nameSimple' in previous
            ? [previous.nameSimple, previous.nameComplex] : []);
        const known = new Set(names.map(entry => nameKey(typeof entry === 'string' ? entry : entry.name)));
        for (const { name: learnedName, isNickname, assignedNotTold = false } of character.allNames) {
            const key = nameKey(learnedName);
            if (!key || known.has(key)) continue;
            known.add(key);
            changes.charactersLearnedNames.push({ id, learnedName, isNickname, assignedNotTold });
        }
    }

    for (const id of new Set(perspective.socialGroups.ownGroup)) {
        if (previousPerspective.socialGroups.ownGroup.includes(id)) continue;
        const character = newCharacters.get(id);
        if (!character) continue;
        const firstTimeMeeting = await DE.utils.bonds.justStartedTalkingToEachOther(perspective.ownId, id);
        changes.justStartedSpeakingWith.push({
            id, name: character.nameDefinite, firstTimeMeeting,
            description: `${selfRef} ${firstTimeMeeting ? 'just met' : 'started speaking with'} ${ref(id, character.nameDefinite)}${firstTimeMeeting ? ' for the first time' : ''}`,
        });
    }

    /** @param {DEPerspective} snapshot */
    const characterSlots = (snapshot) => {
        /** @type {Map<string, DEPerspectiveLocationSlot>} */
        const slots = new Map();
        for (const slot of snapshot.ownLocation.slots) {
            for (const id of slot.characters) slots.set(id, slot);
        }
        const ownSlot = snapshot.ownLocation.slots.find(slot => slot.slotId === snapshot.ownLocationSlotId);
        if (ownSlot) slots.set(snapshot.ownId, ownSlot);
        return slots;
    };
    const oldSlots = characterSlots(previousPerspective);
    const newSlots = characterSlots(perspective);
    // Changing the observer's location does not imply everyone else arrived or left.
    if (!changedLocation) {
        for (const [id, character] of newCharacters) {
            if (character.perceptionForm === 'invisible') continue;
            const characterName = character.nameDefinite;
            const characterRef = ref(id, characterName);
            if (!oldCharacters.has(id) && id !== perspective.ownId) {
                changes.charactersArrived.push({ characterId: id, characterName, description: `${characterRef} arrived at ${locationRef}` });
            }
            const before = oldSlots.get(id);
            const after = newSlots.get(id);
            if (before && after && before.slotId !== after.slotId) {
                changes.charactersMoved.push({
                    characterId: id, characterName, toSlotId: after.slotId, toSlotName: after.slotName,
                    description: `${characterRef} moved from ${ref(before.slotId, before.slotName)} to ${ref(after.slotId, after.slotName)}`,
                });
            }
        }
        for (const [id, character] of oldCharacters) {
            if (id === perspective.ownId || character.perceptionForm === 'invisible' || newCharacters.has(id)) continue;
            changes.charactersLeft.push({
                characterId: id, characterName: character.nameDefinite,
                description: `${ref(id, character.nameDefinite)} left ${locationRef}`
            });
        }
    }

    /**
     * @typedef {{ item: DEItemInPerspective, parent: string | null, relation: string,
     * locationId: string, slotId: string | null, place: string,
     * carrier: DEPerspectiveCharacter | null, wearing: boolean }} ItemPosition
     */
    /** @param {DEPerspective} snapshot */
    const indexItems = (snapshot) => {
        /** @type {Map<string, ItemPosition>} */
        const index = new Map();
        /** @param {DEItemInPerspective[]} items @param {Omit<ItemPosition, 'item' | 'parent'>} position */
        const visit = (items, position) => {
            for (const item of items) {
                for (const entry of item.ids) index.set(entry.id, { ...position, item, parent: entry.parent });
                visit(item.containing, { ...position, relation: 'inside' });
                visit(item.ontop, { ...position, relation: 'on top of' });
            }
        };
        for (const slot of snapshot.ownLocation.slots) {
            visit(slot.items, {
                locationId: snapshot.ownLocationId, slotId: slot.slotId,
                place: ref(slot.slotId, slot.slotName), carrier: null, wearing: false, relation: 'at'
            });
        }
        const slots = characterSlots(snapshot);
        for (const character of [snapshot.self, ...snapshot.perspectiveCharacters]) {
            if (character.perceptionForm === 'invisible') continue;
            const position = {
                locationId: snapshot.ownLocationId, slotId: slots.get(character.characterId)?.slotId ?? null,
                place: ref(character.characterId, character.nameDefinite), carrier: character, wearing: false, relation: 'carried by'
            };
            visit(character.carryingItems, position);
            visit(character.wearingItems, { ...position, wearing: true, relation: 'worn by' });
        }
        return index;
    };
    const oldItems = indexItems(previousPerspective);
    const newItems = indexItems(perspective);
    /** @param {ItemPosition} position @param {Map<string, ItemPosition>} index */
    const describePosition = (position, index) => {
        const parent = position.parent && index.get(position.parent);
        const place = parent && position.parent ? ref(position.parent, parent.item.name) : position.place;
        return `${position.relation} ${place}${position.item.relativePosition ? ` ${position.item.relativePosition}` : ''}`;
    };
    // Group only IDs that share both their source and destination, even when a stack splits.
    /** @type {Map<string, { ids: string[], before: ItemPosition, after: ItemPosition }>} */
    const movements = new Map();
    /** @param {ItemPosition} position */
    const positionKey = position => [position.locationId, position.slotId, position.carrier?.characterId,
    position.wearing, position.parent, position.relation, position.item.relativePosition || null];
    for (const [id, after] of newItems) {
        const before = oldItems.get(id);
        if (!before || JSON.stringify(positionKey(before)) === JSON.stringify(positionKey(after))) continue;
        const key = JSON.stringify([after.item.ids.map(entry => entry.id), positionKey(before), positionKey(after)]);
        const group = movements.get(key);
        if (group) group.ids.push(id);
        else movements.set(key, { ids: [id], before, after });
    }
    const formatName = createItemNameFormatter(DE, perspective.ownLocationId);
    for (const { ids, before, after } of movements.values()) {
        const item = after.item;
        const itemNames = await formatName(item, ids.length, ids[0]);
        const itemRef = ref(ids.join(','), itemNames);
        const base = { itemIds: ids, itemNames };
        const changedCarrier = before.carrier?.characterId !== after.carrier?.characterId;
        if (before.carrier && changedCarrier) {
            changes.itemsDroppedByCharacters.push({
                ...base, byCharacterId: before.carrier.characterId,
                byCharacterName: before.carrier.nameDefinite,
                description: `${ref(before.carrier.characterId, before.carrier.nameDefinite)} dropped ${itemRef} ${describePosition(after, newItems)}`
            });
        }
        if (after.carrier && (changedCarrier || before.wearing !== after.wearing)) {
            changes.itemsPickedUpByCharacters.push({
                ...base, byCharacterId: after.carrier.characterId,
                byCharacterName: after.carrier.nameDefinite, wearing: after.wearing,
                description: `${ref(after.carrier.characterId, after.carrier.nameDefinite)} ${after.wearing ? 'put on' : 'picked up'} ${itemRef}`
            });
        }
        if (!changedCarrier && before.wearing === after.wearing) {
            changes.itemsMoved.push({
                ...base,
                description: `${itemRef} moved from ${describePosition(before, oldItems)} to ${describePosition(after, newItems)}`
            });
        }
    }
    return changes;
}

/**
 * @param {DEObject} DE
 * @param {string} locationId
 * @param {string} observerId
 * @param {DEPerspective | null | undefined} previousPerspective
 * @param {Omit<DEConversationMessage, "id">} [relatedConversationMessage]
 * @param {ItemContactCache} [itemContacts]
 * @returns {Promise<DEPerspectiveLocation>}
 */
async function buildPerspectiveLocation(DE, locationId, observerId, previousPerspective, relatedConversationMessage, itemContacts) {
    const location = DE.world.locations[locationId];
    if (!location) {
        throw new Error(`Location ${locationId} not found.`);
    }
    const observer = DE.characters[observerId];
    if (!observer) {
        throw new Error(`Character ${observerId} not found.`);
    }
    const lastPerspectiveOfObserver = previousPerspective === undefined
        ? await DE.database.getLastPerspectiveOfCharacter(observerId)
        : previousPerspective;
    const visitHistory = calculateLocationVisitHistory(lastPerspectiveOfObserver, locationId,
        DE.currentTime, observer.attention ?? 0, countIdentifierMentions(relatedConversationMessage, locationId));

    const slots = [];
    for (const slotId of Object.keys(location.slots)) {
        slots.push(await buildPerspectiveLocationSlot(DE, locationId, slotId, observerId, lastPerspectiveOfObserver, relatedConversationMessage, itemContacts));
    }

    const whatCanTheyMakeOfLocation = DE.utils.world.whatCanTheyMakeOfALocation(locationId, observerId);

    let description = '';
    if (whatCanTheyMakeOfLocation.cantSee) {
        description = `${DE.utils.templates.formatCharacterName(observerId, observerId, {
            justName: true,
            type: 'definite',
            capitalize: true,
        })} cannot see the ${location.name} clearly.`;
    } else {
        description = typeof location.description === 'string' ? location.description : await location.description({
            char: DE.characters[observerId],
        });
    }

    return {
        ...visitHistory,
        locationMetadata: location.metadata || {},
        locationId,
        locationName: location.name,
        weatherName: location.internalState?.currentWeather || '',
        slots,
        description: description,
    };
}

/**
 * @param {DEObject} DE
 * @param {string} locationId
 * @param {string} slotId
 * @param {string} observerId
 * @param {DEPerspective | null} previousPerspective
 * @param {Omit<DEConversationMessage, "id">} [relatedConversationMessage]
 * @param {ItemContactCache} [itemContacts]
 * @returns {Promise<DEPerspectiveLocationSlot>}
 */
async function buildPerspectiveLocationSlot(DE, locationId, slotId, observerId, previousPerspective, relatedConversationMessage, itemContacts) {
    const location = DE.world.locations[locationId];
    const slot = location.slots[slotId];
    if (!slot) {
        throw new Error(`Location slot ${slotId} not found in location ${locationId}.`);
    }

    const observerName = DE.utils.templates.formatCharacterName(observerId, observerId, {
        justName: true,
        type: 'definite',
        capitalize: true,
    });
    const locationPerception = DE.utils.world.whatCanTheyMakeOfALocation(slotId, observerId);

    const {
        items,
        missingItems,
    } = await buildPerspectiveItems(DE, null, await DE.database.getItemsDirectlyAtLocationSlot(locationId, slotId), observerId, locationId, slotId, previousPerspective, relatedConversationMessage, itemContacts);

    // Characters at this slot, excluding the observer, that the observer can at least perceive.
    /** @type {string[]} */
    const characters = [];
    /**
     * Missing characters at this slot, that the observer cannot perceive at all, but that are present in the slot.
     * @type {string[]}
     */
    const missingCharacters = [];
    const slotCharacterIds = await DE.database.getAllCharactersAtLocationSlot(locationId, slotId);
    for (const charId of slotCharacterIds) {
        if (charId === observerId || (DE.stateFor[charId].deadEnded && !DE.stateFor[charId].dead)) continue;
        const visibility = await DE.utils.characterInfo.canSeeCharacter(charId, observerId);
        if (visibility === 'invisible') {
            missingCharacters.push(charId);
        } else {
            characters.push(charId)
        }
    }

    const canSeeItems = !locationPerception.cantSee;
    const canSeeCharacters = !locationPerception.cantSee;

    let description = '';
    if (locationPerception.cantSee) {
        description = `${observerName} cannot see the ${slot.name} clearly.`;
    } else {
        description = typeof slot.description === 'string' ? slot.description : await slot.description({
            char: DE.characters[observerId],
        });
    }

    return {
        slotMetadata: slot.metadata || {},
        slotId,
        slotName: slot.name,
        items,
        missingItems,
        canSeeItems,
        itemListsAreUnclear: unclearReason(locationPerception, observerName, 'items'),
        characters,
        missingCharacters,
        canSeeCharacters,
        characterListsAreUnclear: unclearReason(locationPerception, observerName, 'characters'),
        description,
    };
}

/**
 * Describes whether a list obtained from a place is reliable, matching the vagueness the UI shows.
 * @param {{ cantSee: boolean, hasHighPerception: boolean }} perception
 * @param {string} observerName
 * @param {'items' | 'characters'} kind
 * @returns {false | string}
 */
function unclearReason(perception, observerName, kind) {
    if (perception.cantSee) {
        return `${observerName} cannot clearly perceive the ${kind} in here.`;
    }
    if (!perception.hasHighPerception) {
        return `${observerName}'s perception is not sharp enough, some ${kind} might be missing.`;
    }
    return false;
}

/**
 * @param {DEObject} DE
 * @param {string} targetId
 * @param {string} observerId
 * @param {DEVisibility} perceptionForm
 * @param {boolean} isConversing
 * @param {DEPerspective | null} previousPerspective
 * @param {Omit<DEConversationMessage, "id">} [relatedConversationMessage]
 * @param {ItemContactCache} [itemContacts]
 * @returns {Promise<DEPerspectiveCharacter>}
 */
async function buildPerspectiveCharacter(
    DE,
    targetId,
    observerId,
    perceptionForm,
    isConversing,
    previousPerspective,
    relatedConversationMessage,
    itemContacts,
) {
    const target = DE.characters[targetId];
    if (!target) {
        throw new Error(`Character ${targetId} not found.`);
    }
    const observer = DE.characters[observerId];
    if (!observer) {
        throw new Error(`Character ${observerId} not found.`);
    }
    const targetState = DE.stateFor[targetId];
    if (!targetState) {
        throw new Error(`Character state for ${targetId} not found.`);
    }
    const observerState = DE.stateFor[observerId];
    if (!observerState) {
        throw new Error(`Character state for ${observerId} not found.`);
    }

    /**
     * @type {string[] | null}
     */
    const outstandingInfo = [];

    const isSelf = targetId === observerId;

    const bond = DE.utils.bonds.getBondTowards(observerId, targetId);

    const perception = await DE.utils.characterInfo.whatCanTheyMakeOfAnotherCharacter(targetId, observerId);
    const genderStuffs = await getPerceivedGenderOfCharacterFromPerspective(DE, target, observer);

    const characterNameComplex = getNameIdentificationForOneCharacterTowardsAnotherOnlyName(DE, observer, target);
    const characterNameSimple = DE.utils.templates.formatCharacterName(target, observer, { justName: true, capitalize: true });
    const characterNameDefinite = DE.utils.templates.formatCharacterName(target, observer, { type: 'definite', capitalize: true, justName: true });
    const characterNameIndefinite = DE.utils.templates.formatCharacterName(target, observer, { type: 'indefinite', capitalize: true, justName: true });

    const characterAllNames = isSelf ? (DE.stateFor[targetId].believedOwnName ? [{ name: DE.stateFor[targetId].believedOwnName, isNickname: false, assignedNotTold: false }] : []) : getPerspectiveNames(bond);

    const familyRelation = isSelf ? null : bond.seesAsFamilyRelation;

    const characterExternalDescription = await getExternalDescriptionOfCharacter(DE, targetId, observerId, false, false);
    const characterPlaceAndPostureDescription = await getExternalDescriptionOfCharacterPostureOnly(DE, targetId, observerId);

    const targetLocation = await DE.database.getCharacterLocationAndLocationSlot(targetId);
    const observerLocation = await DE.database.getCharacterLocationAndLocationSlot(observerId);
    const characterCarryingItems = !targetLocation.location ? { items: [], missingItems: [] } : await buildPerspectiveItems(DE, null, await DE.database.getCarryingItems(targetId), observerId, targetLocation.location, targetLocation.locationSlot, previousPerspective, relatedConversationMessage, itemContacts);
    const characterWearingItems = !targetLocation.location ? { items: [], missingItems: [] } : await buildPerspectiveItems(DE, null, await DE.database.getWearingItems(targetId), observerId, targetLocation.location, targetLocation.locationSlot, previousPerspective, relatedConversationMessage, itemContacts);

    const carriedCharacters = [];
    const missingCarriedCharacters = [];
    for (const { id: carriedId } of await DE.database.getCharactersCarriedByCharacter(targetId)) {
        if (isSelf || await DE.utils.characterInfo.canSeeCharacter(carriedId, observerId) !== 'invisible') {
            carriedCharacters.push(carriedId);
        } else {
            missingCarriedCharacters.push(carriedId);
        }
    }

    /** @type {DECharacterStateInPerspective[]} */
    const states = [];

    if (perception.canTellStates) {
        // they can tell internal states too
        if (perception.hasHighPerception || perception.hasPerfectPerception) {
            if (target.blindness === "partial-bad" || target.blindness === "partial-good") {
                states.push({
                    type: "INTERNAL",
                    stateName: "Partially Blind",
                    dominant: true,
                });
            } else if (target.blindness === "full") {
                states.push({
                    type: "INTERNAL",
                    stateName: "Blind",
                    dominant: true,
                });
            }

            if (target.autism >= 0.75) {
                states.push({
                    type: "INTERNAL",
                    stateName: "Severely Autistic",
                    dominant: true,
                });
            } else if (target.autism >= 0.5) {
                states.push({
                    type: "INTERNAL",
                    stateName: "Moderately Autistic",
                    dominant: true,
                });
            } else if (target.autism >= 0.25) {
                states.push({
                    type: "INTERNAL",
                    stateName: "Mildly Autistic",
                    dominant: true,
                });
            }

            // an observer cannot tell their own schizophrenia level
            if (target.id !== observerId) {
                const objectiveEffectProbability = target.schizophrenia?.objectiveEffectProbability ?? 0;
                const perceptionRewrite = target.schizophrenia?.perceptionRewriteProbability ?? 0;
                const totalSchizophrenia = objectiveEffectProbability + perceptionRewrite;
                if (totalSchizophrenia >= 1.5) {
                    states.push({
                        type: "INTERNAL",
                        stateName: "Severely Schizophrenic",
                        dominant: true,
                    });
                } else if (totalSchizophrenia >= 0.5) {
                    states.push({
                        type: "INTERNAL",
                        stateName: "Moderately Schizophrenic",
                        dominant: true,
                    });
                } else if (objectiveEffectProbability >= 0.25) {
                    states.push({
                        type: "INTERNAL",
                        stateName: "Mildly Schizophrenic",
                        dominant: true,
                    });
                }
            }

            if (target.violence >= 0.75) {
                states.push({
                    type: "INTERNAL",
                    stateName: "Extremely Violent",
                    dominant: true,
                });
            } else if (target.violence >= 0.5) {
                states.push({
                    type: "INTERNAL",
                    stateName: "Moderately Violent",
                    dominant: true,
                });
            } else if (target.violence >= 0.25) {
                states.push({
                    type: "INTERNAL",
                    stateName: "Mildly Violent",
                    dominant: true,
                });
            }

            const targetPerceivedGender = target.genderAppearance <= 0.25 ? "male" : target.genderAppearance >= 0.75 ? "female" : "ambiguous";
            if (target.sex !== "none" && target.sex !== "intersex" && target.sex !== targetPerceivedGender) {
                if (targetPerceivedGender !== "ambiguous") {
                    // basically must be MtF or FtM
                    states.push({
                        type: "INTERNAL",
                        stateName: "Transgender",
                        dominant: true,
                    });
                } else {
                    // The sex could be either but the presentation is unclear, so we will just say non-binary
                    states.push({
                        type: "INTERNAL",
                        stateName: "Non-Binary",
                        dominant: true,
                    });
                }
            }

            if (target.perception >= 0.75) {
                states.push({
                    type: "INTERNAL",
                    stateName: "Extremely Perceptive",
                    dominant: true,
                });
            } else if (target.perception >= 0.1) {
                // nothing
            } else if (target.perception > 0) {
                states.push({
                    type: "INTERNAL",
                    stateName: "Unusually Unperceptive",
                    dominant: true,
                });
            }
        }

        /**
         * @type {DEApplyingState[]}
         */
        const actualApplyingStatesToConsider = [];
        /**
         * @type {number[]}
         */
        const dominances = [];
        let maxDominance = 0;
        for (const applyingState of targetState.states) {
            const stateDeclaration = target.stateDefinitions[applyingState.state];
            if (!stateDeclaration) {
                console.warn(`State ${applyingState.state} not found for character ${targetId}.`);
                continue;
            }

            if (stateDeclaration.behaviourType === "HIDDEN") {
                continue;
            }

            if (stateDeclaration.hiddenToOthers) {
                const isSelf = targetId === observerId;
                const shouldBeHidden = !isSelf && (
                    stateDeclaration.hiddenToOthers === "FULLY_HIDDEN" ? true :
                        (
                            stateDeclaration.hiddenToOthers === "HIDDEN_TO_LOW_PERCEPTION" ? !perception.hasMediumPerception && !perception.hasPerfectPerception && !perception.hasHighPerception :
                                (
                                    stateDeclaration.hiddenToOthers === "HIDDEN_TO_MEDIUM_PERCEPTION_AND_UNDER" ? !perception.hasHighPerception && !perception.hasPerfectPerception :
                                        stateDeclaration.hiddenToOthers === "HIDDEN_TO_HIGH_PERCEPTION_AND_UNDER" ? !perception.hasPerfectPerception :
                                            false
                                )
                        )
                );
                if (shouldBeHidden) {
                    continue;
                }
            }

            actualApplyingStatesToConsider.push(applyingState);

            const actualDominance = applyingState.relieving ? (typeof stateDeclaration.dominanceAfterRelief !== 'undefined' ? stateDeclaration.dominanceAfterRelief : stateDeclaration.dominance) : stateDeclaration.dominance;
            dominances.push(actualDominance);

            if (actualDominance > maxDominance) {
                maxDominance = actualDominance;
            }
        }

        for (let i = 0; i < actualApplyingStatesToConsider.length; i++) {
            const applyingState = actualApplyingStatesToConsider[i];
            const stateDeclaration = target.stateDefinitions[applyingState.state];
            const dominance = dominances[i];

            if (stateDeclaration.behaviourType === "HIDDEN") {
                continue;
            }

            /**
             * @type {*}
             */
            let roundedLevel = Math.round(applyingState.intensity);
            if (roundedLevel < 0) roundedLevel = 0;
            if (roundedLevel > 4) roundedLevel = 4;

            let actualStateName = applyingState.state;
            if (stateDeclaration.behaviourType === "INTENSITY_EXPRESSIVE") {
                if (roundedLevel === 0) {
                    actualStateName = `Mildly ${applyingState.state}`;
                } else if (roundedLevel === 2) {
                    actualStateName = `Very ${applyingState.state}`;
                } else if (roundedLevel === 3) {
                    actualStateName = `Extremely ${applyingState.state}`;
                } else if (roundedLevel === 4) {
                    actualStateName = `Overwhelmingly ${applyingState.state}`;
                }
            }

            /**
             * @type {DECharacterStateInPerspective}
             */
            const stateThusFar = {
                type: stateDeclaration.behaviourType,
                stateName: actualStateName,
                level: stateDeclaration.behaviourType === "INTENSITY_EXPRESSIVE" ? roundedLevel : undefined,
                dominant: dominance === maxDominance,
                relieving: applyingState.relieving,
            };

            // self can know their own causes
            if ((isSelf || perception.hasPerfectPerception) && applyingState.causes && applyingState.causes.length > 0) {
                const nameInPerspective = getNameIdentificationForOneCharacterTowardsAnother(DE, observer, target);
                stateThusFar.causes = applyingState.causes.map(cause => {
                    const causeCausant = cause.causant;
                    /**
                     * @type {string}
                     */
                    let result;
                    if (!causeCausant) {
                        result = `${nameInPerspective} ${cause.description}`;
                    } else if (causeCausant.type === "character") {
                        const otherCharacter = DE.characters[causeCausant.id];
                        if (!otherCharacter) {
                            console.warn(`Cause causant character ${causeCausant.id} not found for character ${targetId}.`);
                            result = `${nameInPerspective} ${cause.description}`;
                        } else {
                            const causantNameInPerspective = getNameIdentificationForOneCharacterTowardsAnother(DE, observer, otherCharacter);
                            result = `${nameInPerspective} ${cause.description}, done by ${causantNameInPerspective}`;
                        }
                    } else if (causeCausant.type === "object") {
                        let nameToUse = causeCausant.name;
                        if (!nameToUse.startsWith('the ')) {
                            nameToUse = `the ${nameToUse}`;
                        }
                        result = `${nameInPerspective} ${cause.description}, done by ${nameToUse}`;
                    } else {
                        // @ts-ignore
                        console.warn(`Cause causant type ${causeCausant.type} not recognized for character ${targetId}.`);
                        result = `${nameInPerspective} ${cause.description}`;
                    }

                    if (!result.endsWith('.')) {
                        result += '.';
                    }

                    return result;
                });
            }

            states.push(stateThusFar);
        }
    }

    if (perception.canTellSpecies) {
        const { count: speciesBeliefCount } = await DE.database.searchIndividualMemoryCountOnly(observerId, {
            type: "species-belief",
        });

        const knowsSpecies = await DE.database.searchIndividualMemory(observerId, {
            type: "species-contact",
            mustHaveAllConceptTags: [target.species],
            limit: observer.memorySystem.interactions.speciesBecomesCommonAfterNInteractions,
            offset: 0,
        });

        const { count: matchingBeliefCount } = await DE.database.searchIndividualMemoryCountOnly(observerId, {
            type: "species-belief",
            mustHaveAnyConceptTag: [target.species],
        });

        const knowsSpeciesName = matchingBeliefCount > 0;
        let contactCount = 0;
        for (const memory of knowsSpecies.results) {
            contactCount += Number(memory.content);
        }

        const keepInMindAboutSpeciesName = !knowsSpeciesName ? `. Keep in mind that ${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, observer)} doesn't know even the word: "${target.species}". ` :
        `. ${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, observer)} knows the species name "${target.species}". `;
        const otherRelationship = bond.relationshipNameOverride || (observer.bondSystem.relationshipName ? await observer.bondSystem.relationshipName(bond.bondValue, observer, target) : null);
        const isSameSpeciesAsTarget = observer.species === target.species;

        const curiosityTemplateToUse = !knowsSpeciesName ?
            (
                isSameSpeciesAsTarget ? (
                    target.id === observer.id ? observer.memorySystem.interactions.selfSpeciesUnknownNameCuriosityResponse : observer.memorySystem.interactions.sameSpeciesUnknownNameCuriosityResponse
                ) :
                observer.memorySystem.interactions.speciesUnknownNameCuriosityResponse
            ) :
            (
                isSameSpeciesAsTarget ? (
                    target.id === observer.id ? observer.memorySystem.interactions.selfSpeciesKnownNameCuriosityResponse : observer.memorySystem.interactions.sameSpeciesKnownNameCuriosityResponse
                ) :
                observer.memorySystem.interactions.speciesKnownNameCuriosityResponse
            );

        const curiosityBehaviourlike = typeof curiosityTemplateToUse === "string" ? curiosityTemplateToUse : (
            await curiosityTemplateToUse({
                char: observer,
                other: target,
                otherFamilyRelation: bond.seesAsFamilyRelation,
                otherRelationship,
            })
        );

        /**
         * Joins sentences by ensuring they are separated by ". " at the end
         * @param {string[]} sentences
         */
        const joinSentences = (sentences) => {
            let result = "";
            for (const sentence of sentences) {
                const trimmed = sentence.trim();
                if (!trimmed) continue;
                if (!result.endsWith('.')) {
                    result += '.';
                }
                result += ` ${trimmed}`;
            }
            if (!result.endsWith('.') && result.trim()) {
                result += '.';
            }
            return result.trim();
        }

        if (contactCount === 0 || contactCount === 1) {
            const templateToUse = speciesBeliefCount === 0 && target.id !== observer.id ?
                observer.memorySystem.interactions.anySpeciesFirstContact :
                (target.id === observer.id) ? observer.memorySystem.interactions.selfSpeciesFirstContact : observer.memorySystem.interactions.speciesFirstContact;
            const behaviourlike = typeof templateToUse === "string" ? templateToUse : (
                await templateToUse({
                    char: observer,
                    other: target,
                    otherFamilyRelation: bond.seesAsFamilyRelation,
                    otherRelationship,
                })
            );
            const keepInMindAboutSpeciesName2 = !knowsSpeciesName ? keepInMindAboutSpeciesName : `. Yet somehow ${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, observer)} knows the species name "${target.species}". `;
            if (target.id === observer.id) {
                outstandingInfo.push(`${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, target)} is a${target.species.startsWith('a') ? 'n' : ''} ${target.species}, but ${DE.utils.templates.formatPronoun([target], observer)} doesn't even know what that is${keepInMindAboutSpeciesName2}${joinSentences([behaviourlike, curiosityBehaviourlike])}`);
            } else if (isSameSpeciesAsTarget) {
                outstandingInfo.push(`${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, target)} is a${target.species.startsWith('a') ? 'n' : ''} ${target.species}, but ${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, observer)} has never seen such creature before despite them being the same exact species, ${keepInMindAboutSpeciesName2}${joinSentences([behaviourlike, curiosityBehaviourlike])}`);
            } else {
                outstandingInfo.push(`${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, target)} is a${target.species.startsWith('a') ? 'n' : ''} ${target.species}, but ${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, observer)} has never seen such creature before${keepInMindAboutSpeciesName2}${joinSentences([behaviourlike, curiosityBehaviourlike])}`);
            }
        } else if (contactCount <= observer.memorySystem.interactions.speciesBecomesCommonAfterNInteractions * 0.25) {
            const templateToUse = target.id === observer.id ? observer.memorySystem.interactions.selfSpeciesSubsequentEarlyContact : observer.memorySystem.interactions.speciesSubsequentEarlyContact;
            const behaviourlike = typeof templateToUse === "string" ? templateToUse : (
                await templateToUse({
                    char: observer,
                    other: target,
                    otherFamilyRelation: bond.seesAsFamilyRelation,
                    otherRelationship,
                })
            );
            if (target.id === observer.id) {
                outstandingInfo.push(`${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, target)} is a${target.species.startsWith('a') ? 'n' : ''} ${target.species}, but ${DE.utils.templates.formatPronoun([target], observer)} only has a faint idea what that is after seeing others like ${DE.utils.templates.formatObjectPronoun([target], observer)} ${contactCount} ${DE.utils.templates.formatPluralOrSingular(contactCount, "times", "time")}, as ${DE.utils.templates.formatPronoun([target], observer)} is also a ${target.species}${keepInMindAboutSpeciesName}${joinSentences([behaviourlike, curiosityBehaviourlike])}`);
            } else if (isSameSpeciesAsTarget) {
                outstandingInfo.push(`${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, target)} is a${target.species.startsWith('a') ? 'n' : ''} ${target.species}, but ${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, observer)} has seen such creatures around ${contactCount} ${DE.utils.templates.formatPluralOrSingular(contactCount, "times", "time")} before, despite them being the same exact species, ${keepInMindAboutSpeciesName}${joinSentences([behaviourlike, curiosityBehaviourlike])}`);
            } else {
                outstandingInfo.push(`${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, target)} is a${target.species.startsWith('a') ? 'n' : ''} ${target.species}, and ${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, observer)} has seen such creatures around ${contactCount} ${DE.utils.templates.formatPluralOrSingular(contactCount, "times", "time")} before, but not enough to be familiar with them${keepInMindAboutSpeciesName}${joinSentences([behaviourlike, curiosityBehaviourlike])}`);
            }
        } else if (contactCount < observer.memorySystem.interactions.speciesBecomesCommonAfterNInteractions) {
            const templateToUse = target.id === observer.id ? observer.memorySystem.interactions.selfSpeciesSubsequentLaterContact : observer.memorySystem.interactions.speciesSubsequentLaterContact;
            const behaviourlike = typeof templateToUse === "string" ? templateToUse : (
                await templateToUse({
                    char: observer,
                    other: target,
                    otherFamilyRelation: bond.seesAsFamilyRelation,
                    otherRelationship,
                })
            );
            if (target.id === observer.id) {
                outstandingInfo.push(`${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, target)} is a${target.species.startsWith('a') ? 'n' : ''} ${target.species}, but ${DE.utils.templates.formatPronoun([target], observer)} is only slowly getting accustomed to that reality after seeing others like ${DE.utils.templates.formatObjectPronoun([target], observer)} ${contactCount} ${DE.utils.templates.formatPluralOrSingular(contactCount, "times", "time")}, as ${DE.utils.templates.formatPronoun([target], observer)} is also a ${target.species}${keepInMindAboutSpeciesName}${joinSentences([behaviourlike, curiosityBehaviourlike])}`);
            } else if (isSameSpeciesAsTarget) {
                outstandingInfo.push(`${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, target)} is a${target.species.startsWith('a') ? 'n' : ''} ${target.species}, but ${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, observer)} has seen such creatures around ${contactCount} times before, despite them being the same exact species, ${keepInMindAboutSpeciesName}${joinSentences([behaviourlike, curiosityBehaviourlike])}`);
            } else {
                outstandingInfo.push(`${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, target)} is a${target.species.startsWith('a') ? 'n' : ''} ${target.species}, and ${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, observer)} has seen such creatures around ${contactCount} times before, but not enough to be familiar with them${keepInMindAboutSpeciesName}${joinSentences([behaviourlike, curiosityBehaviourlike])}`);
            }
        } else if (!knowsSpeciesName) {
            const curiosityAdded = curiosityBehaviourlike ? `. ${curiosityBehaviourlike}` : '.';
            if (target.id === observer.id) {
                outstandingInfo.push(`${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, target)} is a${target.species.startsWith('a') ? 'n' : ''} ${target.species}, yet somehow ${DE.utils.templates.formatPronoun([target], observer)} still doesn't know their species name: "${target.species}"${curiosityAdded}`);
            } else if (isSameSpeciesAsTarget) {
                outstandingInfo.push(`${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, target)} is a${target.species.startsWith('a') ? 'n' : ''} ${target.species}, yet somehow ${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, observer)} still doesn't know their species name: "${target.species}" despite them also being the same exact species${curiosityAdded}`);
            } else {
                outstandingInfo.push(`${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, target)} is a${target.species.startsWith('a') ? 'n' : ''} ${target.species}, and ${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, observer)} has seen such creatures around plenty of times before, but somehow they still don't know their species name: "${target.species}"${curiosityAdded}`);
            }
        }
    }

    if (target.id === observer.id) {
        // check if we know our own name
        if (!DE.stateFor[targetId].believedOwnName) {
            const curiosityTemplateValue = typeof observer.memorySystem.interactions.missingOwnNameCuriosityResponse === "string" ? observer.memorySystem.interactions.missingOwnNameCuriosityResponse : await observer.memorySystem.interactions.missingOwnNameCuriosityResponse({
                char: observer,
            });
            const valueToUse = curiosityTemplateValue.trim() ? `. ${curiosityTemplateValue.trim()}` : ".";
            outstandingInfo.push(`${getNameIdentificationForOneCharacterTowardsAnother(DE, observer, target)} doesn't know or has a name that they are aware of${valueToUse}`);
        }
    }

    const memorability = observer.bondSystem.establishMemorability(bond, {
        char: observer,
        mentionedNTimesInLastMessage: countIdentifierMentions(relatedConversationMessage, targetId),
        other: target,
        sameSlot: !!targetLocation.location && targetLocation.location === observerLocation.location && targetLocation.locationSlot === observerLocation.locationSlot,
        partOfTheSameConversation: !!(targetState.conversationId && observerState.conversationId && targetState.conversationId === observerState.conversationId),
    });

    const lastPerspectiveOfObserver = previousPerspective === undefined
        ? await DE.database.getLastPerspectiveOfCharacter(observerId)
        : previousPerspective;
    const previousCharacter = findCharacterInPerspective(lastPerspectiveOfObserver, targetId);
    const elapsed = lastPerspectiveOfObserver ? DE.currentTime.time - lastPerspectiveOfObserver.timeOfPerspective.time : 600n; // default to 10 minutes if no previous perspective

    // they are being mentioned or part of the same conversation
    const isActivelyObserved = relatedConversationMessage?.content.some((c) => {
        const fragments = c.displayFragments || c.perceivedFragments || c.objectiveFragments || [];
        return fragments.some((f) => {
            return typeof f !== "string" && f.type === "identifier" && f.identifiers.some((id) => id === targetId);
        });
    }) || (targetState.conversationId === observerState.conversationId && targetState.conversationId !== null);

    const memory = calculatePerspectiveMemory(memorability[0] + memorability[1], observer.attention ?? 0, previousPerspective,
        previousCharacter?.memory ?? null, elapsed, DE.currentTime.time, !isActivelyObserved);
    const sightingHistory = calculateCharacterSightingHistory(lastPerspectiveOfObserver, targetId, DE.currentTime);

    const canTellDetailsOfClothingOrCarriedItems = perception.canTellDetailsOfClothingOrCarriedItems === "YES";
    const canTellOtherCarriedCharacters = perception.canTellOtherCarriedCharacters === "YES";

    return {
        type: "character",
        script: target.script,
        metadata: target.metadata || {},
        memory,
        isDead: targetState.dead,
        ...sightingHistory,
        primaryEmotion: perception.canTellActiveEmotions ? targetState.primaryEmotion : null,
        characterId: targetId,
        nameComplex: characterNameComplex,
        nameSimple: characterNameSimple,
        nameDefinite: characterNameDefinite,
        nameIndefinite: characterNameIndefinite,
        allNames: characterAllNames,
        perceivedGender: perception.canTellGender ? (genderStuffs?.genderAppearance || "unknown") : 'unknown',
        perceivedSex: perception.canTellGender ? (genderStuffs?.sex || "unknown") : 'unknown',
        pronouns: perception.canTellGender ? (genderStuffs?.pronouns || "unknown") : 'unknown',
        familyRelation,
        canTellHeight: perception.canTellHeight,
        canTellWeight: perception.canTellWeight,
        heightCm: perception.canTellHeight ? target.heightCm : 0,
        weightKg: perception.canTellWeight ? target.weightKg : 0,
        externalDescription: characterExternalDescription.description,
        externalDescriptionForUser: characterExternalDescription.descriptionForUser,
        placeAndPostureDescription: characterPlaceAndPostureDescription,
        perceptionForm,
        canTellDetailsOfClothingOrCarriedItems,
        carriedItemsIsUnclear: characterUnclearReason(perception, "carrying"),
        clothingIsUnclear: characterUnclearReason(perception, "wearing"),
        otherCarriedCharactersIsUnclear: characterUnclearReason(perception, "carriedOtherCharacters"),
        canTellOtherCarriedCharacters,
        carryingItems: canTellDetailsOfClothingOrCarriedItems ? characterCarryingItems.items : [],
        missingCarryingItems: canTellDetailsOfClothingOrCarriedItems ? characterCarryingItems.missingItems : [...characterCarryingItems.items, ...characterCarryingItems.missingItems],
        missingWearingItems: canTellDetailsOfClothingOrCarriedItems ? characterWearingItems.missingItems : [...characterWearingItems.items, ...characterWearingItems.missingItems],
        wearingItems: canTellDetailsOfClothingOrCarriedItems ? characterWearingItems.items : [],
        carryingOtherCharacters: canTellOtherCarriedCharacters ? carriedCharacters : [],
        missingCarryingOtherCharacters: canTellOtherCarriedCharacters ? [...carriedCharacters, ...missingCarriedCharacters] : [],
        states: states,
        relationship: await buildPerspectiveRelationship(DE, observer, target, bond),
        outstandingInfo,
    };
}

/**
 * Compares two lists of nested items (contents or items on top) in an order-independent way. Each
 * item in one list must have a unique identical counterpart in the other, where "identical" always
 * takes the amount into account because these are already-merged representatives at a deeper level.
 * @param {DEItemInPerspective[]} listA
 * @param {DEItemInPerspective[]} listB
 * @returns {boolean}
 */
function checkNestedItemListsAreIdenticalInPerspective(listA, listB) {
    if (listA.length !== listB.length) return false;
    const usedB = new Array(listB.length).fill(false);
    for (const a of listA) {
        let matched = false;
        for (let i = 0; i < listB.length; i++) {
            if (usedB[i]) continue;
            if (checkItemsAreIdenticalInPerspective(a, listB[i], false)) {
                usedB[i] = true;
                matched = true;
                break;
            }
        }
        if (!matched) return false;
    }
    return true;
}

/**
 * Recursively checks whether two items are indistinguishable from the observer's point of view,
 * comparing every property except the ones that merely identify the concrete instances (`ids`) and
 * the derived display string (`nameInAmount`). At the top level the amount may be ignored (two
 * singletons can merge into a stack), but once we descend into contents/items on top the amount is
 * always compared, so a container with three apples is not identical to one with two.
 * @param {DEItemInPerspective} itemA 
 * @param {DEItemInPerspective} itemB
 * @param {boolean} ignoreAmount
 * @returns {boolean}
 */
function checkItemsAreIdenticalInPerspective(itemA, itemB, ignoreAmount = true) {
    const propertiesToIgnore = ["ids", "nameInAmount", "memory", "missingContaining", "missingOntop", "missingContainingCharacters", "missingOntopCharacters"];
    const nestedItemKeys = ["ontop", "containing"];

    const a = /** @type {Record<string, any>} */ (itemA);
    const b = /** @type {Record<string, any>} */ (itemB);
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);

    for (const key of keys) {
        if (propertiesToIgnore.includes(key)) continue;
        if (ignoreAmount && key === 'amount') continue;

        if (nestedItemKeys.includes(key)) {
            if (!checkNestedItemListsAreIdenticalInPerspective(a[key] || [], b[key] || [])) {
                return false;
            }
            continue;
        }

        if (!deepEqual(a[key], b[key])) {
            return false;
        }
    }

    return true;
}

/**
 * A stack describes one representative container, but every child must remain
 * addressable by its actual ID and parent in later snapshots.
 * @param {DEItemInPerspective} representative
 * @param {DEItemInPerspective} item
 */
function mergeItemIdentities(representative, item) {
    representative.ids.push(...item.ids);
    representative.missingContaining.push(...item.missingContaining);
    representative.missingOntop.push(...item.missingOntop);
    representative.missingContainingCharacters.push(...item.missingContainingCharacters);
    representative.missingOntopCharacters.push(...item.missingOntopCharacters);
    if (representative.memory.softLevel < item.memory.softLevel) representative.memory = item.memory;
    for (const relation of /** @type {const} */ (["containing", "ontop"])) {
        for (const child of item[relation]) {
            const match = representative[relation].find(other => checkItemsAreIdenticalInPerspective(other, child, false));
            if (match) mergeItemIdentities(match, child);
        }
    }
}

/**
 * Groups items that are indistinguishable from the observer's perspective into single
 * representatives, collecting every underlying id and tallying how many there are, so the UI can
 * render a single stack with a count. Nested contents and items on top must match exactly
 * (including their own amounts) for two items to be considered identical.
 * @param {DEItemInPerspective[]} items
 * @returns {DEItemInPerspective[]}
 */
function mergeIdenticalItemsInPerspective(items) {
    /** @type {DEItemInPerspective[]} */
    const merged = [];
    /** @type {Map<string, DEItemInPerspective[]>} */
    const byName = new Map();
    for (const item of items) {
        const candidates = byName.get(item.name) || [];
        const representative = candidates.find(existing => checkItemsAreIdenticalInPerspective(existing, item, true));
        if (representative) {
            mergeItemIdentities(representative, item);
            representative.amount = representative.ids.length;
        } else {
            merged.push(item);
            candidates.push(item);
            byName.set(item.name, candidates);
        }
    }
    return merged;
}

/** @typedef {Map<string, {count: number, knowsName: boolean}>} ItemContactCache */

/**
 * Copies share encounter history, but a reaction template can refer to a specific item.
 * @param {DEObject} DE
 * @param {DECompleteCharacterReference} observer
 * @param {DEItem} item
 * @param {ItemContactCache} cache
 * @returns {Promise<string[]>}
 */
async function itemContactInfo(DE, observer, item, cache) {
    const interactions = observer.memorySystem.interactions;
    const threshold = interactions.itemBecomesCommonAfterNInteractions;
    let contact = cache.get(item.name);
    if (!contact) {
        const encounters = await DE.database.searchIndividualMemory(observer.id, {
            type: "item-contact",
            mustHaveAllConceptTags: [item.name],
            limit: threshold,
            offset: 0,
        });
        const beliefs = await DE.database.searchIndividualMemoryCountOnly(observer.id, {
            type: "belief",
            mustHaveAnyConceptTag: [`item:${item.name}`, item.name],
        });
        contact = {
            count: encounters.results.reduce((sum, memory) => sum + Number(memory.content), 0),
            knowsName: beliefs.count > 0,
        };
        cache.set(item.name, contact);
    }

    const { count, knowsName } = contact;
    if (count >= threshold && knowsName) return [];

    const who = getNameIdentificationForOneCharacterTowardsAnother(DE, observer, observer);
    const info = [];
    if (count < threshold) {
        const template = count <= 1 ? interactions.itemFirstContact
            : count <= threshold * 0.25 ? interactions.itemSubsequentEarlyContact
            : interactions.itemSubsequentLaterContact;
        const reaction = typeof template === "function" ? await template({ char: observer, item: item.id }) : template;
        info.push(count <= 1
            ? `${who} has never seen an item like this (${item.name}) before.`
            : `${who} has seen items like this (${item.name}) about ${count} times but is still unfamiliar with them.`);
        if (reaction) info.push(reaction);
    }
    if (!knowsName) info.push(`${who} does not know the name "${item.name}" and shall refer to the item by its description or another general term.`);
    return [info.join(" ")];
}

/**
 * Recursively builds the items an observer can make out from a raw item list, dropping anything
 * invisible to them and honouring whether they can peer inside or on top of each container.
 * @param {DEObject} DE
 * @param {string | null} parentItemId
 * @param {DEItem[]} items
 * @param {string} observerId
 * @param {string} locationId
 * @param {string} locationSlotId
 * @param {DEPerspective | null} previousPerspective
 * @param {Omit<DEConversationMessage, "id">} [relatedConversationMessage]
 * @param {ItemContactCache} [itemContacts]
 * @param {{children: import("./items.js").ItemChildren, previous: Map<string, DEItemInPerspective>, formatName: ReturnType<typeof createItemNameFormatter>}} [traversal]
 * @param {Awaited<ReturnType<typeof getItemContext>>} [context]
 * @returns {Promise<{items: DEItemInPerspective[], missingItems: DEItemInPerspective[]}>}
 */
export async function buildPerspectiveItems(DE, parentItemId, items, observerId, locationId, locationSlotId, previousPerspective, relatedConversationMessage, itemContacts = new Map(), traversal, context) {
    const observer = DE.characters[observerId];
    if (!observer) {
        throw new Error(`Character ${observerId} not found.`);
    }

    const observerState = DE.stateFor[observerId];
    if (!observerState) {
        throw new Error(`Character state for ${observerId} not found.`);
    }
    if (!items.length) return { items: [], missingItems: [] };
    context ??= await getItemContext(DE, items[0], observer);

    /** @type {DEItemInPerspective[]} */
    const canSeeItems = [];
    /** @type {DEItemInPerspective[]} */
    const missingItems = [];

    const lastPerspectiveOfObserver = previousPerspective === undefined
        ? await DE.database.getLastPerspectiveOfCharacter(observerId)
        : previousPerspective;

    traversal ??= {
        children: await loadItemChildren(DE.database, items),
        previous: indexPerspectiveItems(lastPerspectiveOfObserver),
        formatName: createItemNameFormatter(DE, locationId),
    };
    for (const item of items) {
        const visibility = itemVisibility(item, observer, context);

        const perception = await whatCanTheyMakeOfAnItem(DE, item, observer, context);

        const canSeeContents = perception.canSeeContents === 'YES';
        const canSeeOntop = perception.canSeeOntop === 'YES';

        // factors that affect memory scoring

        // A unique item contributes two points.
        let max = 0;
        const isItemNonCommon = item.oneOfAKind ? 2 : 0;
        max += 2;
        // Owning the item contributes two points.
        const ownItem = item.owner === observerId ? 2 : 0;
        max += 2;
        // being in the same exact slot gives a point too
        const sameSlot = (locationId === context.observerLocation && context.observerSlot === locationSlotId) ? 1 : 0;
        max += 1;

        // these half points added by the message count do not count towards the max, they are just a bonus for being mentioned in the conversation
        const memorability = Math.min((isItemNonCommon + ownItem + sameSlot + (countIdentifierMentions(relatedConversationMessage, item.id) * 0.5)) / max, 2);

        // memorability then goes from 0 to 2

        const previousItem = traversal.previous.get(item.id);
        const retainedMemory = previousItem ? previousItem.memory : null;
        // Only time since a direct observation counts as continued exposure.
        const elapsed = lastPerspectiveOfObserver ? DE.currentTime.time - lastPerspectiveOfObserver.timeOfPerspective.time : 600n; // default to 10 minutes if no previous perspective
        const isActivelyObserved = relatedConversationMessage?.content.some((c) => {
            const fragments = c.displayFragments || c.perceivedFragments || c.objectiveFragments || [];
            return fragments.some((f) => {
                return typeof f !== "string" && f.type === "identifier" && f.identifiers.some((id) => id === item.id);
            });
        }) || false;
        const memory = calculatePerspectiveMemory(memorability, observer.attention ?? 0, previousPerspective,
            retainedMemory, elapsed, DE.currentTime.time, !isActivelyObserved);

        /** @type {DEItemInPerspective} */
        const node = {
            memory,
            description: item.description,
            maxVolumeOnTopLiters: item.maxVolumeOnTopLiters,
            volumeLiters: item.volumeLiters,
            weightKg: item.weightKg,
            owner: item.owner,
            maxWeightOnTopKg: item.maxWeightOnTopKg,
            oneOfAKind: item.oneOfAKind,
            common: item.common,
            metadata: item.metadata || {},
            name: item.name,
            state: item.state,
            carriableProperties: item.carriableProperties || {},
            classes: item.classes || [],
            communicator: item.communicator || null,
            otherProperties: item.otherProperties,
            consumableProperties: item.consumableProperties || null,
            containerProperties: item.containerProperties || null,
            relativePosition: item.relativePosition || null,
            wearableProperties: item.wearableProperties || null,
            ids: [
                {
                    id: item.id,
                    parent: parentItemId,
                },
            ],
            amount: 1,
            // will make these at the very end
            nameInAmount: "",
            ontop: [],
            containing: [],
            containingCharacters: [],
            ontopCharacters: [],
            missingContaining: [],
            missingOntop: [],
            canSeeContents,
            contentsIsUnclear: containerUnclearReason(item.containerProperties, item.state, perception, 'contents'),
            canSeeOntop,
            ontopIsUnclear: containerUnclearReason(item.containerProperties, item.state, perception, 'ontop'),
            canTellTheirVolume: perception.canTellTheirVolume,
            canTellTheirWeight: perception.canTellTheirWeight,
            missingContainingCharacters: [],
            missingOntopCharacters: [],
            outstandingInfo: visibility !== "invisible" && perception.canTellTheirExactDescription
                ? await itemContactInfo(DE, observer, item, itemContacts) : [],
        };

        // When the observer cannot discern the exact item, obscure identifying detail the same way
        // the engine's item name/description formatters do for perceived-only items.
        if (!perception.canTellTheirExactDescription && observer) {
            const label = getPerceivedItemLabel(item, observer);
            node.name = label;
            node.description = `An indistinct ${label} whose details cannot be made out.`;
        }

        const lists = traversal.children.get(item.id);
        const insideContext = hidesContents(item) ? { ...context, blocked: true } : context;
        const contents = await buildPerspectiveItems(DE, item.id, lists?.containing || [], observerId, locationId, locationSlotId,
            lastPerspectiveOfObserver, relatedConversationMessage, itemContacts, traversal, insideContext);
        const ontop = await buildPerspectiveItems(DE, item.id, lists?.ontop || [], observerId, locationId, locationSlotId,
            lastPerspectiveOfObserver, relatedConversationMessage, itemContacts, traversal, context);
        const containingCharacters = await partitionOccupants(DE, lists?.containingCharacters, observerId);
        const ontopCharacters = await partitionOccupants(DE, lists?.ontopCharacters, observerId);

        if (canSeeContents) {
            node.containing = contents.items;
            node.missingContaining = contents.missingItems.map(missingItem => {
                return {
                    parent: item.id,
                    item: missingItem,
                }
            });
            node.containingCharacters = containingCharacters.visibleCharacters;
            node.missingContainingCharacters = containingCharacters.invisibleCharacters.map(missingCharacter => {
                return {
                    parent: item.id,
                    character: missingCharacter,
                }
            });
        } else {
            node.missingContaining = [...contents.items, ...contents.missingItems].map(missingItem => {
                return {
                    parent: item.id,
                    item: missingItem,
                }
            });
            node.missingContainingCharacters = [...containingCharacters.visibleCharacters, ...containingCharacters.invisibleCharacters].map(missingCharacter => {
                return {
                    parent: item.id,
                    character: missingCharacter,
                }
            });
        }
        if (canSeeOntop) {
            node.ontop = ontop.items;
            node.missingOntop = ontop.missingItems.map(missingItem => {
                return {
                    parent: item.id,
                    item: missingItem,
                }
            });
            node.ontopCharacters = ontopCharacters.visibleCharacters;
            node.missingOntopCharacters = ontopCharacters.invisibleCharacters.map(missingCharacter => {
                return {
                    parent: item.id,
                    character: missingCharacter,
                }
            });
        } else {
            node.missingOntop = [...ontop.items, ...ontop.missingItems].map(missingItem => {
                return {
                    parent: item.id,
                    item: missingItem,
                }
            });
            node.missingOntopCharacters = [...ontopCharacters.visibleCharacters, ...ontopCharacters.invisibleCharacters].map(missingCharacter => {
                return {
                    parent: item.id,
                    character: missingCharacter,
                }
            });
        }

        if (visibility === 'invisible') {
            missingItems.push(node);
        } else {
            canSeeItems.push(node);
        }
    }

    const mergedMissingItems = mergeIdenticalItemsInPerspective(missingItems);
    const mergedCanSeeItems = mergeIdenticalItemsInPerspective(canSeeItems);

    for (const node of [...mergedCanSeeItems, ...mergedMissingItems]) {
        node.nameInAmount = await traversal.formatName(node, node.amount, node.ids[0].id);
    }

    return {
        items: mergedCanSeeItems,
        missingItems: mergedMissingItems,
    };
}

/**
 * @param {DEObject} DE
 * @param {DECharacterPosition[] | undefined} entries
 * @param {string} observerId
 * @returns {Promise<{visibleCharacters: DECharacterPosition[], invisibleCharacters: DECharacterPosition[]}>}
 */
async function partitionOccupants(DE, entries, observerId) {
    if (!entries) return { visibleCharacters: [], invisibleCharacters: [] };
    const visibleCharacters = [];
    const invisibleCharacters = [];
    for (const entry of entries) {
        const canSee = await DE.utils.characterInfo.canSeeCharacter(entry.id, observerId);
        // should not happen but just in case
        const deadEnded = DE.stateFor[entry.id].deadEnded && !DE.stateFor[entry.id].dead;
        if (deadEnded) {
            continue;
        }
        if (canSee !== 'invisible') {
            visibleCharacters.push(entry);
        } else {
            invisibleCharacters.push(entry);
        }
    }
    return { visibleCharacters, invisibleCharacters };
}

/**
 * @param {DEItem["containerProperties"]} containerProperties
 * @param {*} itemState
 * @param {DEItemPerception} perception
 * @param {'contents' | 'ontop'} kind
 * @returns {false | string}
 */
function containerUnclearReason(containerProperties, itemState, perception, kind) {
    const permission = kind === 'contents' ? perception.canSeeContents : perception.canSeeOntop;
    const where = kind === 'contents' ? 'inside' : 'what is on top';
    if (permission === 'YES') {
        return perception.hasHighPerception
            ? false
            : `Perception is not sharp enough; some ${kind === 'contents' ? 'contents' : 'items on top'} might be missing.`;
    }

    if (permission === 'NO_BECAUSE_CLOSED') return `It is ${containerProperties?.usesLock && itemState.locked ? 'locked' : 'closed'}, so ${where === "inside" ? "the inside" : where} cannot be seen.`;
    if (permission === 'NO_BECAUSE_BAD_VISION') return `Vision is not clear enough to see ${where}.`;
    if (permission === 'NO') return `Cannot see ${where}.`;
    // NOT_A_CONTAINER
    return false;
}

/**
 * @param {DECharacterPerception} perception
 * @param {'carrying' | 'wearing' | 'carriedOtherCharacters'} kind
 * @returns {false | string}
 */
function characterUnclearReason(perception, kind) {
    let permission;
    let where;
    if (kind === 'carrying') {
        permission = perception.canTellDetailsOfClothingOrCarriedItems;
        where = 'carried items';
    } else if (kind === 'wearing') {
        permission = perception.canTellDetailsOfClothingOrCarriedItems;
        where = 'worn items';
    } else if (kind === 'carriedOtherCharacters') {
        permission = perception.canTellOtherCarriedCharacters;
        where = 'other characters they might be carrying';
    }
    if (permission === 'YES') {
        return perception.hasHighPerception || perception.hasPerfectPerception
            ? false
            : `Perception is not sharp enough; some ${where} might be missing.`;
    }

    if (permission === 'NO_BECAUSE_BAD_VISION') return `Vision is not clear enough to see ${where}.`;
    if (permission === 'NO') return `Cannot see ${where}.`;
    return false;
}

/**
 * @param {DEObject} DE
 * @param {DECompleteCharacterReference} character
 */
async function getInformationAboutEnvironmentDeepPerspectiveWithMemories(DE, character) {
    const charState = DE.stateFor[character.id];
    if (!charState) {
        throw new Error(`Character state for ${character.id} not found.`);
    }


}
