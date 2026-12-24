/**
 * @param {DEObject} deObject
 * @param {DETimeDescription | null} time
 * @param {boolean} includeNowLabel
 * Rough clocks show only the hour; default and precise clocks include minutes.
 * Calendar types ending in "-only" include only that date component.
 * "no" omits the corresponding portion; omitting both returns an empty string.
 * @param {{
 *    clockType?: "default" | "rough" | "precise" | "no",
 *    calendarType?: "default" | "full" | "year-only" | "month-only" | "day-only" | "no",
 * }} options
 */
export function makeTimestamp(deObject, time, includeNowLabel = true, options = {}) {
    if (!time) {
        return "Now";
    }
    if (includeNowLabel && deObject?.currentTime.time === time.time) {
        return "Now";
    }
    if (options.clockType === "no" && options.calendarType === "no") {
        return "";
    }
    // We want something like; Monday, June 5th, 2023 at 3:45 PM
    // we expect utc time in milliseconds
    // even in the formatting
    const date = new Date(time.time);
    const fullCalendar = !options.calendarType || options.calendarType === "default" || options.calendarType === "full";
    // so we want to ensure offset 0
    return date.toLocaleString('en-US', {
        weekday: fullCalendar ? 'long' : undefined,
        year: fullCalendar || options.calendarType === "year-only" ? 'numeric' : undefined,
        month: fullCalendar || options.calendarType === "month-only" ? 'long' : undefined,
        day: fullCalendar || options.calendarType === "day-only" ? 'numeric' : undefined,
        hour: options.clockType === "no" ? undefined : 'numeric',
        minute: options.clockType === "rough" || options.clockType === "no" ? undefined : 'numeric',
        hour12: true,
        timeZone: 'UTC',
    });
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
 *      perspective: "character" | "story-master" | "average-observer"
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

    if (options.useExponentialShrinkingSelectiveContextWindowStrategy && options.perspective !== "character") {
        throw new Error("useExponentialShrinkingSelectiveContextWindowStrategy can only be used with perspective set to character");
    }

    const characterState = engine.deObject.stateFor[character.id];
    const isCharacterPerspective = options.perspective === "character";
    const isAverageObserver = options.perspective === "average-observer";
    let currentConversationId = characterState.conversationId;

    while (currentConversationId) {
        const currentConversationObject = await engine.dataManager?.getConversation(currentConversationId);

        if (!currentConversationObject) {
            return;
        }

        // process the conversation messages
        const conversationMessages = currentConversationObject.messages.filter(msg => (options.includeRejectedMessages || !msg.isRejectedMessage) &&
            (options.perspective === "story-master" || !msg.canOnlyBeSeenByCharacters ||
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
            const timeMark = makeTimestamp(engine.deObject, conversationStartTime);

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
                        type: "narration",
                        objectiveFragments: summaryFragments,
                    },
                ],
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
                if (isAverageObserver) {
                    content = content.filter(part => part.type !== "thought" && part.type !== "auditory-hallucination");
                    if (content.length === 0) {
                        continue;
                    }
                } else if (isCharacterPerspective && message.characterId !== character.id) {
                    content = message.perspectiveMessageByCharacterId[character.id] || content;
                }

                const otherCharInfo = message.characterId ? engine.getDEObject().characters[message.characterId] : null;
                const knownName = message.isStoryMasterMessage ? "Story Master" : (!otherCharInfo ? "Unknown Entity" :
                    getNameIdentificationForOneCharacterTowardsAnotherOnlyName(engine.getDEObject(), isCharacterPerspective ? character : otherCharInfo, otherCharInfo));

                const canOnlyBeSeenByCharacters = message.canOnlyBeSeenByCharacters ? message.canOnlyBeSeenByCharacters.map(id => engine.getDEObject().characters[id]) : null;

                const keepgoing = yield ({
                    name: knownName,
                    content,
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
                const timeMark = makeTimestamp(engine.deObject, conversationStartTime);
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
                            type: "narration",
                            objectiveFragments: interactionFragments,
                        },
                    ],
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
 * @param {DEObject} deObject
 * @param {"objective" | "perception" | "display"} displayMode
 * @param {Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination>} content
 * @param {string} name
 * @param {string|null} characterId
 * @param {boolean} storyMaster
 * @param {string[]|null} onlySeenByCharacterIdNames
 * @param {string | null} inPerspectiveOfCharacterId
 * @returns {Array<string>}
 */
export function convertContentToSimpleList(
    deObject,
    displayMode,
    content,
    name,
    characterId,
    storyMaster,
    onlySeenByCharacterIdNames,
    inPerspectiveOfCharacterId,
) {
    const commonLanguage = deObject.utils.world.getCommonLanguage();

    /**
     * @type {Array<string>}
     */
    const finalList = [];

    for (const contentPart of content) {
        if (contentPart.type === "narration" || contentPart.type === "thought") {
            let message = contentPart.type === "thought" ? "" : "*";
            const fragmentsToDisplay = (displayMode === "display" ? (contentPart.displayFragments ?? contentPart.perceivedFragments ?? contentPart.objectiveFragments) : displayMode === "perception" ? (contentPart.perceivedFragments ?? contentPart.objectiveFragments) : contentPart.objectiveFragments);
            for (const fragment of fragmentsToDisplay) {
                if (typeof fragment === "string") {
                    message += fragment;
                } else if (fragment.type === "identifier") {
                    message += "<" + fragment.identifiers.map(id => id).join(",") + ":" + fragment.text + ">";
                }
            }
            message += contentPart.type === "thought" ? "" : "*";
            const onlyNoticedBy = onlySeenByCharacterIdNames?.length ? " (only noticed by " + onlySeenByCharacterIdNames.join(", ") + ")" : "";

            if (contentPart.type === "thought") {
                finalList.push((storyMaster ? ("Story Master: " + message) : ("<" + characterId + ":" + name + "> (thought): " + message)) + onlyNoticedBy);
            } else {
                finalList.push((message) + onlyNoticedBy);
            }

        } else if (contentPart.type === "dialogue" || contentPart.type === "auditory-hallucination") {
            // Reconstruct the authored format: spoken words are plain, action-beat narration
            // goes back inside asterisks, and voice/sound tags back inside square brackets.
            // The stored fragments never contain these markers themselves.
            const pieces = [];
            const fragmentsToDisplay = (displayMode === "display" ? (contentPart.displayFragments ?? contentPart.perceivedFragments ?? contentPart.objectiveFragments) : displayMode === "perception" ? (contentPart.perceivedFragments ?? contentPart.objectiveFragments) : contentPart.objectiveFragments);

            let languageInfo = "";
            const isSoundsOnly = fragmentsToDisplay.every(fragment => fragment.type !== "dialogue");
            const language = contentPart.language;
            if (characterId && language && language !== "*" && !isSoundsOnly) {
                const isCommonLanguage = language.toLowerCase().trim() === commonLanguage && !contentPart.signLanguage;
                const isSignLanguage = contentPart.signLanguage;
                const languageType = isSignLanguage ? "sign language" : "language";
                if (inPerspectiveOfCharacterId) {
                    const perspectiveCharacterState = deObject.stateFor[inPerspectiveOfCharacterId];
                    const doesNotUnderstandAnyLanguage = perspectiveCharacterState && perspectiveCharacterState.languages.length === 0;
                    if (doesNotUnderstandAnyLanguage) {
                        const isAnimal = deObject.characters[inPerspectiveOfCharacterId].speciesType === "animal";
                        if (isAnimal) {
                            languageInfo = " (+ " + inPerspectiveOfCharacterId + " is an animal and incapable of understanding " + languageType + ") ";
                        } else {
                            languageInfo = " (+ " + inPerspectiveOfCharacterId + " is incapable of understanding " + languageType + ") ";
                        }
                    } else {
                        const languageMatch = perspectiveCharacterState && perspectiveCharacterState.languages.find(lang => lang.name.toLowerCase() === language.toLowerCase());
                        if (languageMatch) {
                            if (languageMatch.native) {
                                if (isCommonLanguage) {
                                    // No message
                                } else {
                                    languageInfo = " (in the " + languageType + ": " + contentPart.language + " which is the native tongue of " + inPerspectiveOfCharacterId + ") ";
                                }
                            } else if (languageMatch.fluency >= 0.9) {
                                if (isCommonLanguage) {
                                    // No message
                                } else {
                                    languageInfo = " (in the " + languageType + ": " + contentPart.language + " which " + inPerspectiveOfCharacterId + " understands completely) ";
                                }
                            } else if (languageMatch.fluency >= 0.7) {
                                if (isCommonLanguage) {
                                    // No message
                                } else {
                                    languageInfo = " (in the " + languageType + ": " + contentPart.language + " which " + inPerspectiveOfCharacterId + " understands well) ";
                                }
                            } else if (languageMatch.fluency >= 0.5) {
                                languageInfo = " (in the " + languageType + ": " + contentPart.language + " which " + inPerspectiveOfCharacterId + " understands with some difficulty) ";
                            } else if (languageMatch.fluency >= 0.3) {
                                languageInfo = " (in the " + languageType + ": " + contentPart.language + " which " + inPerspectiveOfCharacterId + " understands with great difficulty) ";
                            } else if (languageMatch.fluency >= 0.1) {
                                languageInfo = " (in the " + languageType + ": " + contentPart.language + " which " + inPerspectiveOfCharacterId + " barely understands) ";
                            } else {
                                languageInfo = " (in the " + languageType + ": " + contentPart.language + " which " + inPerspectiveOfCharacterId + " does not understand) ";
                            }
                        } else {
                            languageInfo = " (in a " + languageType + " not understood nor recognized by " + inPerspectiveOfCharacterId + ") ";
                        }
                    }
                } else {
                    languageInfo = " (in the " + languageType + ": " + contentPart.language + ") ";
                }
            }

            for (const fragment of fragmentsToDisplay) {
                if (fragment.type === "sound") {
                    const text = (fragment.text || "").trim();
                    if (!text) {
                        continue;
                    }
                    pieces.push("[" + text + "]");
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
                        pieces.push("*" + text + "*");
                    } else {
                        pieces.push(text);
                    }
                }
            }

            const onlyHeardBy = onlySeenByCharacterIdNames?.length ? " (only heard by " + onlySeenByCharacterIdNames.join(", ") + ")" : "";
            if (contentPart.type === "auditory-hallucination") {
                if (inPerspectiveOfCharacterId === characterId && (displayMode === "perception" || displayMode === "display")) {
                    // they don't get information it was a hallucination, so we just show it as normal dialogue
                    finalList.push((storyMaster ? ("Story Master: " + pieces.join(" ")) : ("<null:" + contentPart.voiceName + ">" + languageInfo + ": " + pieces.join(" "))) + onlyHeardBy);
                } else {
                    // they get information it was a hallucination, so we show it as such, they are most likely a telepathic observer or psychic observer, so they know it was a hallucination
                    finalList.push((storyMaster ? ("Story Master: " + pieces.join(" ")) : ("<null:" + contentPart.voiceName + "> (auditory hallucination by " + name + "): " + languageInfo + pieces.join(" "))) + onlyHeardBy);
                }
            } else {
                finalList.push((storyMaster ? ("Story Master: " + pieces.join(" ")) : ("<" + characterId + ":" + name + ">" + languageInfo + ": " + pieces.join(" "))) + onlyHeardBy);
            }
        }
    }
    return finalList;
}

/**
 * @param {DEObject} deObject
 * @param {"objective" | "perception" | "display"} displayMode
 * @param {Array<{content: Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination>, name: string, storyMaster: boolean, characterId: string | null, conversationId: string | null, onlySeenByCharacterIdNames: string[] | null, unprocessed: boolean}>} messages
 * @param {string | null} inPerspectiveOfCharacterId
 * @returns {Array<{message: string, author: string, storyMaster: boolean, unprocessed: boolean}>}
 */
export function convertMessagesToSimpleList(deObject, displayMode, messages, inPerspectiveOfCharacterId) {
    const accumulatedLists = messages.map(msg => {
        return convertContentToSimpleList(deObject, displayMode, msg.content, msg.name, msg.characterId, msg.storyMaster, msg.onlySeenByCharacterIdNames, inPerspectiveOfCharacterId).map(message => {
            return {
                message,
                author: msg.name,
                storyMaster: msg.storyMaster,
                unprocessed: msg.unprocessed,
            };
        })
    });
    return accumulatedLists.flat();
}

/**
 * @typedef {Object} GetStoryFragmentOptions
 * @property {string[] | null} [excludeFrom] - an array of character ids to exclude from the history, if any, otherwise null
 * @property {boolean | null} [includeRejectedMessages] - whether to include rejected messages in the history, if any, otherwise null
 * @property {"ALL_UNPROCESSED_MESSAGES_UNTIL_FIRST_PROCESSED_MESSAGE" | "ALL_UNTIMED_MESSAGES_UNTIL_FIRST_TIMED_MESSAGE" | "ALL"} msgLimit - the limit of messages to include in the history
 * @property {boolean} [useExponentialShrinkingSelectiveContextWindowStrategy] - whether to use the exponential shrinking selective context window strategy, if any, otherwise false
 * @property {boolean} [enrichedMode] - whether to use enriched mode, if any, otherwise false
 * @property {"character" | "story-master" | "average-observer"} perspective - the perspective to use for the history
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

    /**
     * @type {Array<{content: Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination>, name: string, characterId: string | null, storyMaster: boolean, id: string | null, conversationId: string | null, onlySeenByCharacterIdNames: string[] | null, unprocessed: boolean}>}
     */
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
            }

            if (generator.value.characterId === character.id) {
                cycleCount++;
            }

            generator.value.characterId

            if (shouldAddMessage) {
                if (!lastPerspectiveId && generator.value.perspectiveId) {
                    lastPerspectiveId = generator.value.perspectiveId;
                }
                messagesToAdd.push({
                    content: content,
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
        messages: messagesToAdd,
        conversingCharacters,
        mentionedCharacters,
        potentialActors,
        lastPerspectiveId,
    }
}
