import { dateFromSeconds, formatCosmicTime } from './time.js';
import { deepEqual } from "./deep-equal.js";

/**
 * @param {DEObject} deObject
 * @param {DEClockSystem | null} clockSystem
 * @param {DETimeDescription | null} time
 * @param {boolean} includeNowLabel
 * Rough clocks show only the hour; default and precise clocks include minutes.
 * Calendar types ending in "-only" include only that date component.
 * "no" omits the corresponding portion; omitting both returns an empty string.
 * @param {{
 *    clockType?: "default" | "rough" | "precise" | "no",
 *    calendarType?: "default" | "full" | "year-only" | "day-only" | "no",
 * }} options
 */
export function makeTimestamp(deObject, clockSystem, time, includeNowLabel = true, options = {}) {
    if (!time) {
        return "Now";
    }
    if (includeNowLabel && deObject?.currentTime.time === time.time) {
        return "Now";
    }
    if (options.clockType === "no" && options.calendarType === "no") {
        return "";
    }

    if (!clockSystem) {
        // We want something like; Monday, June 5th, 2023 at 3:45 PM
        // this is the legacy behavior that is left oif no clock system is defined
        const date = dateFromSeconds(time.time);
        if (!Number.isFinite(date.getTime())) return formatCosmicTime(time.time);
        const fullCalendar = !options.calendarType || options.calendarType === "default" || options.calendarType === "full";
        return date.toLocaleString('en-US', {
            weekday: fullCalendar ? 'long' : undefined,
            year: fullCalendar || options.calendarType === "year-only" ? 'numeric' : undefined,
            month: fullCalendar ? 'long' : undefined,
            day: fullCalendar || options.calendarType === "day-only" ? 'numeric' : undefined,
            hour: options.clockType === "no" ? undefined : 'numeric',
            minute: options.clockType === "rough" || options.clockType === "no" ? undefined : 'numeric',
            hour12: true,
            timeZone: 'UTC',
        });
    }

    if (options.clockType !== "no" && options.calendarType !== "no") {
        // @ts-expect-error this is correct, but typescript complains
        return clockSystem.formatDateTime(time.time, options);
    } else if (options.clockType !== "no") {
        // @ts-expect-error this is correct, but typescript complains
        return clockSystem.formatTime(time.time, options);
    } else if (options.calendarType !== "no") {
        // @ts-expect-error this is correct, but typescript complains
        return clockSystem.formatDate(time.time, options);
    } else {
        return "";
    }
}

/**
 * Provides the name that one character knows another character as, based on their bond and knowledge of each other.
 * @param {DEObject} deObject
 * @param {DECompleteCharacterReference} character
 * @param {DECompleteCharacterReference} otherCharacter
 */
export function getNameIdentificationForOneCharacterTowardsAnother(deObject, character, otherCharacter) {
    const knowsThemAs = getNameIdentificationForOneCharacterTowardsAnotherOnlyName(deObject, character, otherCharacter);
    return "<" + otherCharacter.id + ":" + knowsThemAs + ">";
}

/**
 * Provides the name that one character knows another character as, based on their bond and knowledge of each other.
 * @param {DEObject} deObject
 * @param {DECompleteCharacterReference} character our character
 * @param {DECompleteCharacterReference} otherCharacter the character to get the name for, as known by our character
 */
export function getNameIdentificationForOneCharacterTowardsAnotherOnlyName(deObject, character, otherCharacter) {
    if (character.id === otherCharacter.id) {
        const stateForCharacter = deObject.stateFor[character.id];
        if (stateForCharacter.believedOwnName) {
            return stateForCharacter.believedOwnName;
        }
        return character.unknownSelfName;
    }

    const defaultName = otherCharacter.unknownName;
    const characterBond = deObject.bonds[character.id]?.list.find(b => b.towards === otherCharacter.id) || null;

    const knowsThemAs = (characterBond ? characterBond.knowsAs.find(k => k.primary) || characterBond.knowsAs[0] : null) || null;
    const actualNameKnowsThemAs = knowsThemAs?.nickname ?
        ((characterBond ? characterBond.knowsAs.find(k => k.name === otherCharacter.name || k.name === deObject.stateFor[otherCharacter.id].believedOwnName) || characterBond.knowsAs.find((k) => !k.nickname) : null) || null) : null;

    /**
     * @type {string}
     */
    let finalone;
    if (knowsThemAs) {
        if (actualNameKnowsThemAs) {
            finalone = actualNameKnowsThemAs.name + (actualNameKnowsThemAs.nickname ? `, ${actualNameKnowsThemAs.nickname}` : "");
        } else {
            finalone = knowsThemAs.name;
        }
    } else {
        finalone = defaultName;
    }

    return finalone;
}

/**
 * Builds narration fragments for a list of characters, joining them with commas and "and"
 * in the same style as formatAnd, where each character becomes an identifier fragment that
 * carries the name the given character knows them as.
 * @param {import("../index.js").DEngine} engine
 * @param {DECompleteCharacterReference} character the character whose perspective is used for naming
 * @param {string[]} participantIds the ids of the characters to list
 * @returns {Array<DEConversationMessageNarrationFragment>}
 */
export function buildCharacterListNarrationFragments(engine, character, participantIds) {
    /**
     * @type {Array<DEConversationMessageNarrationFragment>}
     */
    const fragments = [];
    participantIds.forEach((participantId, index) => {
        if (index > 0) {
            fragments.push(index === participantIds.length - 1
                ? (participantIds.length === 2 ? " and " : ", and ")
                : ", ");
        }
        const participantChar = engine.getDEObject().characters[participantId];
        fragments.push({
            type: "identifier",
            text: getNameIdentificationForOneCharacterTowardsAnotherOnlyName(engine.getDEObject(), character, participantChar),
            identifiers: [participantId],
            foundAs: "single-character",
        });
    });
    return fragments;
}

/**
 * Renders an array of narration-style fragments (plain strings or identifier fragments)
 * into a single plain-text string, using the known name carried by identifier fragments.
 * @param {Array<string | DEConversationMessageFragmentIdentifier>} fragments
 * @returns {string}
 */
export function renderNarrationFragmentsToText(fragments) {
    let text = "";
    for (const fragment of fragments) {
        if (typeof fragment === "string") {
            text += fragment;
        } else {
            text += fragment.text;
        }
    }
    return text;
}

/**
 * @typedef {Object} DEObjectMessageGeneratorResult
 * @property {string} name the name of the character or entity that generated the message as known by the character that was passed in
 * @property {string | null} characterId the id of the character that actually generated the message, if this message belongs to an actual character, otherwise null
 * @property {Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination>} content the message content, can be a narrative or a dialogue
 * @property {Record<string, {name: string; content: Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination>}>} perspectiveContent the message content as perceived by each character, can be a narrative or a dialogue
 * @property {string | null} conversationId the id of the conversation this message belongs to, if any, otherwise null
 * @property {string[]} conversationParticipants the ids of the characters that participated in this conversation, if any, otherwise an empty array
 * @property {string | null} id the id of the message, if this is a conversation message, otherwise null
 * @property {boolean} rejected whether this message was rejected by the story master or not
 * @property {boolean} storyMaster whether this message is from the story master or not
 * @property {string} gid a global id, always available, always unique, can be used to identify a message uniquely
 * @property {DEEmotionNames|null} emotion the primary emotion of the message, provided there is a sender
 * @property {DEEmotionNames[]|null} emotionalRange the emotional range of the message
 * @property {boolean} untimed whether this message is untimed or not
 * @property {boolean} processed whether this message has been processed or not
 * @property {string[] | null} onlySeenByCharacterIdNames the <id:name> identifiers of characters that can see this message, or null for everyone
 * @property {string | null} perspectiveId the id of the last perspective of the fed character, if any, otherwise null
 */

/**
 * Returns the whole history for the character up to the specified depth, if the depth
 * is 0, returns all history.
 *
 * Both observer perspectives read publicly visible messages in the base perspective.
 * The psychic observer also sees thoughts within those messages.
 * 
 * TODO something for optimizing long histories, like summarization of non-pseudo conversations
 * when it starts to get too long, even sumarization of many conversations into a single summary message
 * this will ensure the LLM can handle the context window properly without losing important information
 * 
 * @param {import("../index.js").DEngine} engine
 * @param {DECompleteCharacterReference} character
 * @param {{
 *      excludeFrom?: string[] | null,
 *      includeRejectedMessages?: boolean | null,
 *      useExponentialShrinkingSelectiveContextWindowStrategy?: boolean,
 *      enrichedMode?: boolean,
 *      asObservedBy: "character" | "story-master" | "average-observer",
 * }} options
 * @return {AsyncGenerator<DEObjectMessageGeneratorResult, void, boolean>}
 */
export async function* getHistory(engine, character, options) {
    if (!engine.deObject) {
        throw new Error("DEngine not initialized");
    } else if (!engine.deObject.stateFor[character.id]) {
        throw new Error(`Character state for ${character.id} not found.`);
    } else if (!engine.pseudoConversationSummaryGenerator) {
        // TODO reenable this error once we have a proper LLM integration
        // throw new Error("Pseudo conversation summary generator not initialized.");
    }

    if (options.useExponentialShrinkingSelectiveContextWindowStrategy && options.includeRejectedMessages) {
        throw new Error("useExponentialShrinkingSelectiveContextWindowStrategy cannot be used with includeRejectedMessages");
    }

    if (options.useExponentialShrinkingSelectiveContextWindowStrategy && options.enrichedMode === false) {
        throw new Error("useExponentialShrinkingSelectiveContextWindowStrategy cannot be used with enrichedMode set to an explicit false");
    }

    if (options.useExponentialShrinkingSelectiveContextWindowStrategy && options.asObservedBy !== "character") {
        throw new Error("useExponentialShrinkingSelectiveContextWindowStrategy can only be used with asObservedBy set to character");
    }

    const characterState = engine.deObject.stateFor[character.id];
    const isCharacterPerspective = options.asObservedBy === "character";
    const isAverageObserver = options.asObservedBy === "average-observer";
    let currentConversationId = characterState.conversationId;

    while (currentConversationId) {
        const currentConversationObject = await engine.dataManager?.getConversation(currentConversationId);

        if (!currentConversationObject) {
            return;
        }

        // process the conversation messages
        const conversationMessages = currentConversationObject.messages.filter(msg => (options.includeRejectedMessages || !msg.isRejectedMessage) &&
            (options.asObservedBy === "story-master" || !msg.canOnlyBeSeenByCharacters ||
                (isCharacterPerspective && msg.canOnlyBeSeenByCharacters.includes(character.id))));

        const conversationLocation = currentConversationObject.locations[character.id];
        const conversationLocationId = conversationLocation.locationId;
        const conversationLocationName = conversationLocation.locationNameAtTheTime;
        const conversationStartTime = currentConversationObject.startTime;
        const firstMessageIsStoryMaster = conversationMessages.length > 0 && conversationMessages[0].isStoryMasterMessage;

        if ((currentConversationObject.pseudoConversationSummary || currentConversationObject.pseudoConversation) && options.enrichedMode) {
            if (!currentConversationObject.pseudoConversationSummary) {
                // generate summary, it doesn't exist yet, but we need to have a conversation for what this
                // character has been through and been doing
                // @ts-ignore
                currentConversationObject.pseudoConversationSummary = await this.pseudoConversationSummaryGenerator(
                    engine.deObject,
                    currentConversationObject.participants.map((v) => engine.deObject?.characters[v]),
                    currentConversationObject,
                );
            }
            const participantsExcludingCharacter = currentConversationObject.participants.filter(p => p !== character.id);
            const locationClockSystem = conversationLocationId ? engine.deObject.world.locations[conversationLocationId]?.clockSystem || engine.deObject.world.clockSystem : engine.deObject.world.clockSystem;
            const timeMark = makeTimestamp(engine.deObject, locationClockSystem, conversationStartTime, false);

            /**
             * @type {Array<DEConversationMessageNarrationFragment>}
             */
            const summaryFragments = [
                (timeMark === "Now" ? "Right Now" : "At " + timeMark) + ", ",
                {
                    type: "identifier",
                    text: engine.getDEObject().utils.templates.formatCharacterName(character, null, { type: "definite" }),
                    identifiers: [character.id],
                    foundAs: "single-character",
                },
                " is at ",
                !conversationLocationId ? "an Unknown Location" : {
                    type: "identifier",
                    text: conversationLocationName,
                    identifiers: [conversationLocationId],
                    foundAs: "single-location",
                },
                " "
            ];

            if (participantsExcludingCharacter.length === 0) {
                summaryFragments.push("on their own");
            } else {
                summaryFragments.push("with ");
                summaryFragments.push(...buildCharacterListNarrationFragments(engine, character, participantsExcludingCharacter));
            }

            summaryFragments.push(". The interaction happened as follows:\n\n" + currentConversationObject.pseudoConversationSummary);

            const expectedId = `story-master-${currentConversationId}-summary`;
            const keepgoing = yield {
                name: "Story Master",
                content: [
                    {
                        id: crypto.randomUUID(),
                        type: "narration",
                        objectiveFragments: summaryFragments,
                    },
                ],
                perspectiveContent: {},
                characterId: null,
                id: null,
                conversationId: currentConversationId,
                conversationParticipants: currentConversationObject.participants,
                rejected: false,
                storyMaster: true,
                gid: expectedId,
                emotion: null,
                emotionalRange: null,
                untimed: true,
                processed: true,
                onlySeenByCharacterIdNames: null,
                perspectiveId: null,
            };
            if (!keepgoing) {
                return;
            }
        } else {
            for (const message of conversationMessages.reverse()) {
                const isOmnicientUser = character.id === engine.getDEObject().user && engine.getDEObject().userMode === "storymaster";
                if (
                    (
                        (
                            isCharacterPerspective && (
                                (!isOmnicientUser &&
                                    (
                                        message.characterId &&
                                        options.excludeFrom &&
                                        options.excludeFrom.includes(message.characterId)
                                    )) || !message.perspectiveMessageByCharacterId[character.id] || message.perspectiveMessageByCharacterId[character.id].length === 0
                            )
                        )
                    )
                ) {
                    continue;
                }

                let content = message.content;
                /**
                 * @type {Record<string, {name: string; content: Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination>}>}
                 */
                let perspectiveContent = {};
                let needsPerspectiveContent = true;

                if (isAverageObserver) {
                    content = content.filter(part => part.type !== "thought" && part.type !== "auditory-hallucination");
                    if (content.length === 0) {
                        continue;
                    }
                    needsPerspectiveContent = false;
                } else if (isCharacterPerspective && message.characterId !== character.id) {
                    content = message.perspectiveMessageByCharacterId[character.id] || content;
                    needsPerspectiveContent = false;
                }

                if (needsPerspectiveContent) {
                    for (const participantId of Object.keys(message.perspectiveMessageByCharacterId)) {
                        const participantChar = engine.getDEObject().characters[participantId];
                        const knownNameOfThatChar = getNameIdentificationForOneCharacterTowardsAnotherOnlyName(engine.getDEObject(), isCharacterPerspective ? character : participantChar, participantChar);
                        perspectiveContent[participantId] = {
                            name: knownNameOfThatChar,
                            content: message.perspectiveMessageByCharacterId[participantId],
                        }
                    }
                }

                const otherCharInfo = message.characterId ? engine.getDEObject().characters[message.characterId] : null;
                const knownName = message.isStoryMasterMessage ? "Story Master" : (!otherCharInfo ? "Unknown Entity" :
                    getNameIdentificationForOneCharacterTowardsAnotherOnlyName(engine.getDEObject(), isCharacterPerspective ? character : otherCharInfo, otherCharInfo));

                const canOnlyBeSeenByCharacters = message.canOnlyBeSeenByCharacters ? message.canOnlyBeSeenByCharacters.map(id => engine.getDEObject().characters[id]) : null;

                const keepgoing = yield ({
                    name: knownName,
                    content,
                    perspectiveContent,
                    id: message.id,
                    characterId: message.characterId,
                    conversationId: currentConversationId,
                    conversationParticipants: currentConversationObject.participants,
                    rejected: message.isRejectedMessage,
                    storyMaster: message.isStoryMasterMessage,
                    gid: message.id,
                    emotion: message.emotion,
                    emotionalRange: message.emotionalRange,
                    untimed: message.untimed || false,
                    processed: !message.isProcessingSideEffects,
                    onlySeenByCharacterIdNames: canOnlyBeSeenByCharacters ?
                        canOnlyBeSeenByCharacters.map(viewer => getNameIdentificationForOneCharacterTowardsAnother(engine.getDEObject(), isCharacterPerspective ? character : viewer, viewer)) : null,
                    perspectiveId: isCharacterPerspective ? (
                        message.perspectiveByCharacterId ? message.perspectiveByCharacterId[character.id].after || message.perspectiveByCharacterId[character.id].before || null : null
                    ) : null,
                });
                if (!keepgoing) {
                    return;
                }
            }

            if (!firstMessageIsStoryMaster && options.enrichedMode) {
                const participantsExcludingCharacter = currentConversationObject.participants.filter(p => p !== character.id);
                const conversationLocation = currentConversationObject.locations[character.id];
                const conversationClockSystem = conversationLocation.locationId ? engine.deObject.world.locations[conversationLocation.locationId]?.clockSystem || engine.deObject.world.clockSystem : engine.deObject.world.clockSystem;
                const timeMark = makeTimestamp(engine.deObject, conversationClockSystem, conversationStartTime, false);
                const timeMarkDetailed = timeMark === "Now" ? "right now" : "at " + timeMark;

                const characterName = getNameIdentificationForOneCharacterTowardsAnotherOnlyName(engine.deObject, character, character);

                /**
                 * @type {Array<DEConversationMessageNarrationFragment>}
                 */
                const interactionFragments = [
                    "The following interaction took place " + timeMarkDetailed + ", ",
                    {
                        type: "identifier",
                        text: characterName,
                        identifiers: [character.id],
                        foundAs: "single-character",
                    },
                    " is at ",
                    !conversationLocationId ? "an Unknown Location" : {
                        type: "identifier",
                        text: conversationLocationName,
                        identifiers: [conversationLocationId],
                        foundAs: "single-location",
                    },
                    " ",
                ];

                if (participantsExcludingCharacter.length === 0) {
                    interactionFragments.push("on their own");
                } else {
                    interactionFragments.push("with ");
                    interactionFragments.push(...buildCharacterListNarrationFragments(engine, character, participantsExcludingCharacter));
                }

                interactionFragments.push(".");

                const keepgoing = yield {
                    name: "Story Master",
                    content: [
                        {
                            id: crypto.randomUUID(),
                            type: "narration",
                            objectiveFragments: interactionFragments,
                        },
                    ],
                    perspectiveContent: {},
                    id: null,
                    characterId: null,
                    conversationId: currentConversationId,
                    conversationParticipants: currentConversationObject.participants,
                    rejected: false,
                    storyMaster: true,
                    gid: `story-master-${currentConversationId}-interaction-info`,
                    emotion: null,
                    emotionalRange: null,
                    untimed: true,
                    processed: true,
                    onlySeenByCharacterIdNames: null,
                    perspectiveId: null,
                };
                if (!keepgoing) {
                    return;
                }
            }
        }

        currentConversationId = currentConversationObject.previousConversationIdsPerParticipant?.[character.id] || null;
    }
}

/**
 * 
 * @param {DEConversationMessageNarrationFragment[]} pieces 
 * @returns {string}
 */
export function convertStoryFragmentNarrationPieceToText(pieces) {
    let message = "";
    for (const piece of pieces) {
        if (typeof piece === "string") {
            message += piece;
        } else if (piece.type === "identifier") {
            message += "<" + piece.identifiers.map(id => id).join(",") + ":" + piece.text + ">";
        }
    }
    return message;
}

/**
 * @param {DEConversationMessageDialogueFragment[]} pieces 
 * @returns {string}
 */
export function convertStoryFragmentDialoguePieceToText(pieces) {
    const fragmentsToDisplay = pieces;
    const resultPieces = [];
    for (const fragment of fragmentsToDisplay) {
        if (fragment.type === "sound") {
            const text = (fragment.text || "").trim();
            if (!text) {
                continue;
            }
            resultPieces.push("[" + text + "]");
        } else {
            let text = "";
            for (const subFragment of fragment.fragments) {
                if (typeof subFragment === "string") {
                    text += subFragment;
                } else if (subFragment.type === "identifier") {
                    text += "<" + subFragment.identifiers.map(id => id).join(",") + ":" + subFragment.text + ">";
                }
            }
            text = text.trim();
            if (!text) {
                continue;
            }
            if (fragment.type === "narration") {
                resultPieces.push("*" + text + "*");
            } else {
                resultPieces.push(text);
            }
        }
    }
    return resultPieces.join(" ");
}

/** @typedef {{ids: string, objectiveName: string, perceptiveName: string}} IdentifierMismatch */

/**
 * Return one mismatch per ID, or null if the text outside identifiers or the IDs differ.
 * @param {DEConversationMessageNarrationFragment[]} objective
 * @param {DEConversationMessageNarrationFragment[]} perceived
 * @returns {IdentifierMismatch[] | null}
 */
function checkIsOnlyIdentifierMismatchInNarration(objective, perceived) {
    if (objective.length !== perceived.length) {
        return null;
    }
    const changes = [];
    for (let i = 0; i < objective.length; i++) {
        const original = objective[i];
        const seen = perceived[i];
        if (original === seen) {
            continue;
        }
        if (typeof original === "string" || typeof seen === "string" ||
            original.identifiers.length !== seen.identifiers.length ||
            original.identifiers.some((id, index) => id !== seen.identifiers[index])) {
            return null;
        }
        if (original.text !== seen.text) {
            if (!original.identifiers.length) {
                return null;
            }
            changes.push({ ids: original.identifiers.join(","), objectiveName: original.text, perceptiveName: seen.text });
        }
    }
    return changes;
}

/**
 * @param {DEConversationMessageDialogueFragment[]} objective
 * @param {DEConversationMessageDialogueFragment[]} perceived
 * @returns {IdentifierMismatch[] | null}
 */
function checkIsOnlyIdentifierMismatchInNarrationBeats(objective, perceived) {
    if (objective.length !== perceived.length) {
        return null;
    }
    const changes = [];
    for (let i = 0; i < objective.length; i++) {
        const original = objective[i];
        const seen = perceived[i];
        if (original.type === "sound" || seen.type === "sound") {
            if (!deepEqual(original, seen)) {
                return null;
            }
        } else if (original.type === seen.type) {
            const beatChanges = checkIsOnlyIdentifierMismatchInNarration(original.fragments, seen.fragments);
            if (!beatChanges || (original.type === "dialogue" && beatChanges.length)) {
                return null;
            }
            changes.push(...beatChanges);
        } else {
            return null;
        }
    }
    return changes;
}

/**
 * @param {string} characterId
 * @param {string | null} name
 * @param {IdentifierMismatch[]} changes
 */
function formatRecognitionNote(characterId, name, changes) {
    const descriptions = changes.map(({ ids, objectiveName, perceptiveName }) =>
        `<${ids}:${objectiveName}> as <${ids}:${perceptiveName}>`);
    return ` (Keep in mind <${characterId}:${name}> recognizes ${[...new Set(descriptions)].join(", ")})`;
}

/**
 * @param {DEObject} deObject
 * @param {"objective" | "objective-no-perception-info" | "perception" | "display"} displayMode
 * @param {DEStoryFragment["messages"][number]} fragmentMessage
 * @param {boolean} isSuperObjective
 * @param {string | null} inPerspectiveOfCharacterId
 * @param {string | null} inPerspectiveOfCharacterName
 * @returns {Array<string>}
 */
export function convertStoryFragmentMessageToText(
    deObject,
    displayMode,
    fragmentMessage,
    isSuperObjective,
    inPerspectiveOfCharacterId,
    inPerspectiveOfCharacterName,
) {
    const commonLanguage = deObject.utils.world.getCommonLanguage();

    /**
     * @type {Array<string>}
     */
    const finalList = [];

    const storyMasterIsEmitterOfTheMessage = fragmentMessage.storyMaster;
    const characterIdEmitterOfTheMessage = fragmentMessage.characterId;
    const characterNameEmitterOfTheMessage = fragmentMessage.name;

    for (const contentPart of fragmentMessage.content) {
        if (contentPart.type === "narration" || contentPart.type === "thought") {
            let message = contentPart.type === "thought" ? "" : "*";
            const fragmentsToDisplay = (displayMode === "display" ? (contentPart.displayFragments ?? contentPart.perceivedFragments ?? contentPart.objectiveFragments) : displayMode === "perception" ? (contentPart.perceivedFragments ?? contentPart.objectiveFragments) : contentPart.objectiveFragments);
            const renderedNarration = convertStoryFragmentNarrationPieceToText(fragmentsToDisplay);
            message += renderedNarration;

            let perceptionInfo = "";
            if (displayMode === "objective") {
                if (isSuperObjective) {
                    for (const characterId of Object.keys(fragmentMessage.perspectiveContent)) {
                        const perspectiveCharacterInfo = fragmentMessage.perspectiveContent[characterId];
                        const perspectiveFragment = perspectiveCharacterInfo.content.find(part => part.type === contentPart.type && part.id === contentPart.id);
                        if (perspectiveFragment && (perspectiveFragment.type === "narration" || perspectiveFragment.type === "thought")) {
                            const perspectivePerceivedFragments = perspectiveFragment.perceivedFragments ?? perspectiveFragment.objectiveFragments;
                            const renderedNarrationPerceived = convertStoryFragmentNarrationPieceToText(perspectivePerceivedFragments);
                            if (renderedNarrationPerceived !== renderedNarration) {
                                const labelChanges = perspectiveFragment.type === "narration" && checkIsOnlyIdentifierMismatchInNarration(contentPart.objectiveFragments, perspectivePerceivedFragments);
                                if (labelChanges) {
                                    perceptionInfo += formatRecognitionNote(characterId, perspectiveCharacterInfo.name, labelChanges);
                                } else if (perspectiveFragment.type === "thought" && fragmentMessage.characterId !== characterId) {
                                    perceptionInfo += " (perceived by <" + characterId + ":" + perspectiveCharacterInfo.name + "> via psychic observation as: " + renderedNarrationPerceived + ")";
                                } else {
                                    perceptionInfo += " (perceived by <" + characterId + ":" + perspectiveCharacterInfo.name + "> as: " + renderedNarrationPerceived + ")";
                                }
                            } else if (perspectiveFragment.type === "thought" && fragmentMessage.characterId !== characterId) {
                                perceptionInfo += " (perceived by <" + characterId + ":" + perspectiveCharacterInfo.name + "> via psychic observation)";
                            }
                        } else {
                            perceptionInfo += " (not perceived by <" + characterId + ":" + perspectiveCharacterInfo.name + ">)";
                        }
                    }
                } else if (inPerspectiveOfCharacterId) {
                    const perspectiveFragments = contentPart.perceivedFragments ?? contentPart.objectiveFragments;
                    if (perspectiveFragments) {
                        const renderedNarrationPerceived = convertStoryFragmentNarrationPieceToText(perspectiveFragments);
                        if (renderedNarrationPerceived !== renderedNarration) {
                            const labelChanges = contentPart.type === "narration" && checkIsOnlyIdentifierMismatchInNarration(contentPart.objectiveFragments, perspectiveFragments);
                            if (labelChanges) {
                                perceptionInfo = formatRecognitionNote(inPerspectiveOfCharacterId, inPerspectiveOfCharacterName, labelChanges);
                            } else if (contentPart.type === "thought" && fragmentMessage.characterId !== inPerspectiveOfCharacterId) {
                                perceptionInfo = " (perceived by <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + "> via psychic observation as: " + renderedNarrationPerceived + ")";
                            } else {
                                perceptionInfo = " (perceived by <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + "> as: " + renderedNarrationPerceived + ")";
                            }
                        } else if (contentPart.type === "thought" && fragmentMessage.characterId !== inPerspectiveOfCharacterId) {
                            perceptionInfo = " (perceived by <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + "> via psychic observation)";
                        }
                    } else {
                        perceptionInfo = " (not perceived by <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + ">)";
                    }
                }
            }

            message += contentPart.type === "thought" ? "" : "*";
            const onlyNoticedBy = fragmentMessage.onlySeenByCharacterIdNames?.length ? " (only noticed by " + fragmentMessage.onlySeenByCharacterIdNames.join(", ") + ")" : "";

            if (contentPart.type === "thought") {
                finalList.push((storyMasterIsEmitterOfTheMessage ? ("Story Master: " + message) : ("<" + characterIdEmitterOfTheMessage + ":" + characterNameEmitterOfTheMessage + "> (thought): " + message)) + onlyNoticedBy + perceptionInfo);
            } else {
                finalList.push((message) + onlyNoticedBy + perceptionInfo);
            }
        } else if (contentPart.type === "dialogue" || contentPart.type === "auditory-hallucination") {
            const fragmentsToDisplay = (displayMode === "display" ? (contentPart.displayFragments ?? contentPart.perceivedFragments ?? contentPart.objectiveFragments) : displayMode === "perception" ? (contentPart.perceivedFragments ?? contentPart.objectiveFragments) : contentPart.objectiveFragments);

            let languageInfo = "";
            const isSoundsOnly = fragmentsToDisplay.every(fragment => fragment.type !== "dialogue");
            const language = contentPart.language;
            if (inPerspectiveOfCharacterId && language && language !== "*" && !isSoundsOnly) {
                const isCommonLanguage = language.toLowerCase().trim() === commonLanguage && !contentPart.signLanguage;
                const isSignLanguage = contentPart.signLanguage;
                const languageType = isSignLanguage ? "sign language" : "language";
                if (inPerspectiveOfCharacterId) {
                    const perspectiveCharacterState = deObject.stateFor[inPerspectiveOfCharacterId];
                    const doesNotUnderstandAnyLanguage = perspectiveCharacterState && perspectiveCharacterState.languages.length === 0;
                    if (doesNotUnderstandAnyLanguage) {
                        const isAnimal = deObject.characters[inPerspectiveOfCharacterId].speciesType === "animal";
                        if (isAnimal) {
                            languageInfo = " (+ <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + "> is an animal and incapable of understanding " + languageType + ") ";
                        } else {
                            languageInfo = " (+ <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + "> is incapable of understanding " + languageType + ") ";
                        }
                    } else {
                        const languageMatch = perspectiveCharacterState && perspectiveCharacterState.languages.find(lang => lang.name.toLowerCase() === language.toLowerCase());
                        if (languageMatch) {
                            if (languageMatch.native) {
                                if (isCommonLanguage) {
                                    // No message
                                } else {
                                    languageInfo = " (in the " + languageType + ": " + contentPart.language + " which is the native tongue of <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + ">) ";
                                }
                            } else if (languageMatch.fluency >= 0.9) {
                                if (isCommonLanguage) {
                                    // No message
                                } else {
                                    languageInfo = " (in the " + languageType + ": " + contentPart.language + " which <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + "> understands completely) ";
                                }
                            } else if (languageMatch.fluency >= 0.7) {
                                if (isCommonLanguage) {
                                    // No message
                                } else {
                                    languageInfo = " (in the " + languageType + ": " + contentPart.language + " which <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + "> understands well) ";
                                }
                            } else if (languageMatch.fluency >= 0.5) {
                                languageInfo = " (in the " + languageType + ": " + contentPart.language + " which <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + "> understands with some difficulty) ";
                            } else if (languageMatch.fluency >= 0.3) {
                                languageInfo = " (in the " + languageType + ": " + contentPart.language + " which <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + "> understands with great difficulty) ";
                            } else if (languageMatch.fluency >= 0.1) {
                                languageInfo = " (in the " + languageType + ": " + contentPart.language + " which <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + "> barely understands) ";
                            } else {
                                languageInfo = " (in the " + languageType + ": " + contentPart.language + " which <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + "> does not understand) ";
                            }
                        } else {
                            languageInfo = " (in a " + languageType + " not understood nor recognized by <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + ">) ";
                        }
                    }
                } else {
                    languageInfo = " (in the " + languageType + ": " + contentPart.language + ") ";
                }
            }

            const renderedDialogue = convertStoryFragmentDialoguePieceToText(fragmentsToDisplay);

            let perceptionInfo = "";
            if (displayMode === "objective") {
                if (isSuperObjective) {
                    for (const characterId of Object.keys(fragmentMessage.perspectiveContent)) {
                        const perspectiveCharacterInfo = fragmentMessage.perspectiveContent[characterId];
                        const perspectiveFragment = perspectiveCharacterInfo.content.find(part => part.type === contentPart.type && part.id === contentPart.id);
                        if (perspectiveFragment && (perspectiveFragment.type === "dialogue" || perspectiveFragment.type === "auditory-hallucination")) {
                            const perspectivePerceivedFragments = perspectiveFragment.perceivedFragments ?? perspectiveFragment.objectiveFragments;
                            const renderedDialoguePerceived = convertStoryFragmentDialoguePieceToText(perspectivePerceivedFragments);
                            if (renderedDialoguePerceived !== renderedDialogue) {
                                const labelChanges = perspectiveFragment.type === "dialogue" && checkIsOnlyIdentifierMismatchInNarrationBeats(contentPart.objectiveFragments, perspectivePerceivedFragments);
                                if (labelChanges) {
                                    perceptionInfo += formatRecognitionNote(characterId, perspectiveCharacterInfo.name, labelChanges);
                                } else if (perspectiveFragment.type === "auditory-hallucination" && characterIdEmitterOfTheMessage !== characterId) {
                                    perceptionInfo += " (perceived by <" + characterId + ":" + perspectiveCharacterInfo.name + "> via psychic observation as: " + renderedDialoguePerceived + ")";
                                } else {
                                    perceptionInfo += " (perceived by <" + characterId + ":" + perspectiveCharacterInfo.name + "> as: " + renderedDialoguePerceived + ")";
                                }
                            } else if (perspectiveFragment.type === "auditory-hallucination" && characterIdEmitterOfTheMessage !== characterId) {
                                perceptionInfo += " (perceived by <" + characterId + ":" + perspectiveCharacterInfo.name + "> via psychic observation)";
                            }
                        } else {
                            perceptionInfo += " (not perceived by <" + characterId + ":" + perspectiveCharacterInfo.name + ">)";
                        }
                    }
                } else if (inPerspectiveOfCharacterId) {
                    const perspectivePerceivedFragments = contentPart.perceivedFragments ?? contentPart.objectiveFragments;
                    if (perspectivePerceivedFragments) {
                        const renderedDialoguePerceived = convertStoryFragmentDialoguePieceToText(perspectivePerceivedFragments);
                        if (renderedDialoguePerceived !== renderedDialogue) {
                            const labelChanges = contentPart.type === "dialogue" && checkIsOnlyIdentifierMismatchInNarrationBeats(contentPart.objectiveFragments, perspectivePerceivedFragments);
                            if (labelChanges) {
                                perceptionInfo = formatRecognitionNote(inPerspectiveOfCharacterId, inPerspectiveOfCharacterName, labelChanges);
                            } else if (contentPart.type === "auditory-hallucination" && characterIdEmitterOfTheMessage !== inPerspectiveOfCharacterId) {
                                perceptionInfo = " (perceived by <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + "> via psychic observation as: " + renderedDialoguePerceived + ")";
                            } else {
                                perceptionInfo = " (perceived by <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + "> as: " + renderedDialoguePerceived + ")";
                            }
                        } else if (contentPart.type === "auditory-hallucination" && characterIdEmitterOfTheMessage !== inPerspectiveOfCharacterId) {
                            perceptionInfo = " (perceived by <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + "> via psychic observation)";
                        }
                    } else {
                        perceptionInfo = " (not perceived by <" + inPerspectiveOfCharacterId + ":" + inPerspectiveOfCharacterName + ">)";
                    }
                }
            }

            const onlyHeardBy = fragmentMessage.onlySeenByCharacterIdNames?.length ? " (only heard by " + fragmentMessage.onlySeenByCharacterIdNames.join(", ") + ")" : "";
            if (contentPart.type === "auditory-hallucination") {
                if (displayMode === "perception" || displayMode === "display") {
                    // they don't get information it was a hallucination, so we just show it as normal dialogue
                    finalList.push((storyMasterIsEmitterOfTheMessage ? ("Story Master: " + renderedDialogue) : ("<null:" + contentPart.voiceName + ">" + languageInfo + ": " + renderedDialogue)) + onlyHeardBy + perceptionInfo);
                } else {
                    // they get information it was a hallucination, so we show it as such, they are most likely a telepathic observer or psychic observer, so they know it was a hallucination
                    finalList.push((storyMasterIsEmitterOfTheMessage ? ("Story Master: " + renderedDialogue) : ("<null:" + contentPart.voiceName + "> (auditory hallucination by " + name + "): " + languageInfo + renderedDialogue)) + onlyHeardBy + perceptionInfo);
                }
            } else {
                finalList.push((storyMasterIsEmitterOfTheMessage ? ("Story Master: " + renderedDialogue) : ("<" + characterIdEmitterOfTheMessage + ":" + characterNameEmitterOfTheMessage + ">" + languageInfo + ": " + renderedDialogue)) + onlyHeardBy + perceptionInfo);
            }
        }
    }
    return finalList;
}

/**
 * @param {DEObject} deObject
 * @param {"objective" | "objective-no-perception-info" | "perception" | "display"} displayMode
 * @param {DEStoryFragment} fragment
 * @returns {Array<{message: string, author: string, storyMaster: boolean, unprocessed: boolean}>}
 */
export function convertStoryFragmentToText(deObject, displayMode, fragment) {
    if (displayMode === "perception" && fragment.asObservedBy !== "character") {
        throw new Error("Perception display mode can only be used with asObservedBy set to character, story-master and average-observer are objective perspectives");
    } else if (displayMode === "display" && fragment.asObservedBy !== "character") {
        throw new Error("Display display mode can only be used with asObservedBy set to character, story-master and average-observer are objective perspectives");
    }

    // objective + story-master is superobjective reality
    // objective + character is objective reality
    // perception + character is perceptive reality
    // display + character is lyrical reality

    // objective + average-observer is an alternative objective reality

    const isSuperObjective = displayMode === "objective" && fragment.asObservedBy === "story-master";

    const perspectiveCharacterId = fragment.asObservedBy === "character" ? fragment.characterId : null;
    const perspectiveCharacterName = fragment.asObservedBy === "character" ? deObject.utils.templates.formatCharacterName(fragment.characterId, fragment.characterId, {
        justName: true,
        type: "definite",
    }) : null;

    const accumulatedLists = fragment.messages.map(msg => {
        return convertStoryFragmentMessageToText(deObject, displayMode, msg, isSuperObjective, perspectiveCharacterId, perspectiveCharacterName).map(message => {
            return {
                message,
                author: msg.name,
                storyMaster: msg.storyMaster,
                unprocessed: msg.unprocessed,
            };
        });
    });
    return accumulatedLists.flat();
}

/**
 * @typedef {Object} GetStoryFragmentOptions
 * @property {string[] | null} [excludeFrom] - an array of character ids to exclude from the history, if any, otherwise null
 * @property {boolean | null} [includeRejectedMessages] - whether to include rejected messages in the history, if any, otherwise null
 * @property {"ALL_UNPROCESSED_MESSAGES_UNTIL_FIRST_PROCESSED_MESSAGE" | "ALL_UNTIMED_MESSAGES_UNTIL_FIRST_TIMED_MESSAGE" | "ALL" | "CUSTOM"} msgLimit - the limit of messages to include in the history
 * @property {(generatorValue: DEObjectMessageGeneratorResult, cycleCount: number) => {shouldAddMessage: boolean, shouldStopAddingMessages: boolean}} [customMsgLimitFunction] - a custom function to determine message inclusion and stopping criteria when msgLimit is set to CUSTOM
 * @property {boolean} [useExponentialShrinkingSelectiveContextWindowStrategy] - whether to use the exponential shrinking selective context window strategy, if any, otherwise false
 * @property {boolean} [enrichedMode] - whether to use enriched mode, if any, otherwise false
 * @property {"character" | "story-master" | "average-observer"} asObservedBy - the observer to use for the history
 * character: they get all the messages that they were among their senses including their own thoughts; this is the main mechanism to get the history, recommended to use to render objective, lyrical and perception from
 * that character's perspective, including their own thoughts and hallucinations, but no private messages from other characters.
 * 
 * story-master: they get all the messages in the history, everything included, including the thoughts of all characters. With this you are most certainly not
 * using the perception or lyrical mode rendering.
 * 
 * average-observer: they get a neutral perspective of the history, all public messages, but no thoughts or hallucinations, and no private messages. With this mode
 * it is not recommended to use the perception or lyrical mode rendering, but rather the objective mode rendering.
 */

/**
 * Returns a chunk of the history for the character up to the specified depth, if the depth
 * is 0, returns all history.
 * 
 * TODO implement useExponentialShrinkingSelectiveContextWindowStrategy
 * VERYIMPORTANT TODO
 * 
 * @param {import("../index.js").DEngine} engine
 * @param {DECompleteCharacterReference} character
 * @param {GetStoryFragmentOptions} options
 * @returns {Promise<DEStoryFragment>}
 */
export async function getStoryFragment(engine, character, options) {
    if (!engine.deObject) {
        throw new Error("DEngine not initialized");
    }

    if (options.enrichedMode && options.msgLimit !== "ALL") {
        throw new Error("enrichedMode can only be used with msgLimit set to ALL");
    }

    const allHistory = getHistory(engine, character, options);
    let generator = await allHistory.next();

    /** @type {DEStoryFragment["messages"]} */
    let messagesToAdd = [];
    /**
     * @type {string[]}
     */
    const conversingCharacters = [];
    /**
     * @type {string[]}
     */
    const mentionedCharacters = [];
    /**
     * @type {string[]}
     */
    const potentialActors = [];

    // TODO implement useExponentialShrinkingSelectiveContextWindowStrategy
    // if (options.useExponentialShrinkingSelectiveContextWindowStrategy) {
    //     throw new Error("useExponentialShrinkingSelectiveContextWindowStrategy is not yet implemented");
    // }

    let cycleCount = 0;
    /**
     * @type {string | null}
     */
    let lastPerspectiveId = null;
    while (!generator.done) {
        if (!generator.value.rejected) {
            let shouldAddMessage = false;
            let shouldStopAddingMessages = false;

            const content = generator.value.content;

            if (options.msgLimit === "ALL") {
                shouldStopAddingMessages = false;
                shouldAddMessage = true;
            } else if (options.msgLimit === "ALL_UNTIMED_MESSAGES_UNTIL_FIRST_TIMED_MESSAGE") {
                shouldAddMessage = generator.value.untimed;
                shouldStopAddingMessages = !generator.value.untimed;
            } else if (options.msgLimit === "ALL_UNPROCESSED_MESSAGES_UNTIL_FIRST_PROCESSED_MESSAGE") {
                shouldAddMessage = !generator.value.processed;
                shouldStopAddingMessages = generator.value.processed;
            } else if (options.msgLimit === "CUSTOM") {
                ({ shouldAddMessage, shouldStopAddingMessages } = options.customMsgLimitFunction ? options.customMsgLimitFunction(generator.value, cycleCount) : { shouldAddMessage: true, shouldStopAddingMessages: false });
            }

            if (generator.value.characterId === character.id) {
                cycleCount++;
            }

            if (shouldAddMessage) {
                if (!lastPerspectiveId && generator.value.perspectiveId) {
                    lastPerspectiveId = generator.value.perspectiveId;
                }
                messagesToAdd.push({
                    content: content,
                    perspectiveContent: generator.value.perspectiveContent,
                    name: generator.value.name,
                    characterId: generator.value.characterId,
                    storyMaster: generator.value.storyMaster,
                    id: generator.value.id,
                    conversationId: generator.value.conversationId,
                    onlySeenByCharacterIdNames: generator.value.onlySeenByCharacterIdNames,
                    unprocessed: !generator.value.processed,
                });

                if (generator.value.characterId) {
                    if (!generator.value.storyMaster) {
                        if (!conversingCharacters.includes(generator.value.characterId)) {
                            conversingCharacters.push(generator.value.characterId);
                        }
                        if (!potentialActors.includes(generator.value.characterId)) {
                            potentialActors.push(generator.value.characterId);
                        }
                        if (!mentionedCharacters.includes(generator.value.characterId)) {
                            mentionedCharacters.push(generator.value.characterId);
                        }
                    }
                }
                for (const charId of generator.value.conversationParticipants) {
                    if (!conversingCharacters.includes(charId)) {
                        conversingCharacters.push(charId);
                    }
                }
                for (const contentBit of generator.value.content) {
                    if (contentBit.type === "narration") {
                        for (const fragment of [...contentBit.objectiveFragments, ...(contentBit.perceivedFragments || [])]) {
                            if (typeof fragment !== "string" && fragment.type === "identifier") {
                                for (const identifier of fragment.identifiers) {
                                    if (identifier.startsWith("character-")) {
                                        if (!mentionedCharacters.includes(identifier)) {
                                            mentionedCharacters.push(identifier);
                                        }

                                        // story master mentioned characters could be potentially acting characters, so we add them to the actingCharacters list as well
                                        if (generator.value.storyMaster) {
                                            if (!potentialActors.includes(identifier)) {
                                                potentialActors.push(identifier);
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    } else if (contentBit.type === "dialogue") {
                        for (const fragment of [...contentBit.objectiveFragments, ...(contentBit.perceivedFragments || [])]) {
                            if (fragment.type === "narration") {
                                for (const subFragment of fragment.fragments) {
                                    if (typeof subFragment !== "string" && subFragment.type === "identifier") {
                                        for (const identifier of subFragment.identifiers) {
                                            if (identifier.startsWith("character-")) {
                                                if (!mentionedCharacters.includes(identifier)) {
                                                    mentionedCharacters.push(identifier);
                                                }

                                                // story master mentioned characters could be potentially acting characters, so we add them to the actingCharacters list as well
                                                if (generator.value.storyMaster) {
                                                    if (!potentialActors.includes(identifier)) {
                                                        potentialActors.push(identifier);
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            } else if (fragment.type === "dialogue") {
                                for (const subFragment of fragment.fragments) {
                                    if (typeof subFragment !== "string" && subFragment.type === "identifier") {
                                        for (const identifier of subFragment.identifiers) {
                                            if (identifier.startsWith("character-")) {
                                                if (!mentionedCharacters.includes(identifier)) {
                                                    mentionedCharacters.push(identifier);
                                                }

                                                // story master mentioned characters could be potentially acting characters, so we add them to the actingCharacters list as well
                                                if (generator.value.storyMaster) {
                                                    if (!potentialActors.includes(identifier)) {
                                                        potentialActors.push(identifier);
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            if (shouldStopAddingMessages) {
                await allHistory.return();
                break;
            }
        }
        generator = await allHistory.next(true);
    }

    messagesToAdd = messagesToAdd.reverse();

    return {
        asObservedBy: options.asObservedBy,
        characterId: character.id,
        messages: messagesToAdd,
        conversingCharacters,
        mentionedCharacters,
        potentialActors,
        lastPerspectiveId,
    }
}
