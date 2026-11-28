import { debug } from "../debug.js";
import { DEngine } from "../index.js";
import { getExternalDescriptionOfCharacter, getInternalDescriptionOfCharacter } from "../util/character-info.js";
import { emotions } from "../util/emotions.js";
import { createGrammarFromList, generateGrammarForVoice, parseListFromGrammarResponse } from "../util/grammar.js";
import { convertMessagesToSimpleList, getHistoryFragment, getNameIdentificationForOneCharacterTowardsAnother } from "../util/messages.js";
import { getPerspective } from "../util/perspective.js";
import { minimizeSoundDescription, minimizeModeDescription } from "../util/voice.js";
import { mergeVoicesFrom, reweightVoiceForEmotion, selectForcedVoiceEffects } from "../util/voice.js";
import { markCharacterAsDeadEnded } from "../utils.js";
import { calculateEmotionForCharacter } from "./emotional-update.js";

/**
 * @param {DEngine} engine 
 * @param {DECompleteCharacterReference} character
 * @param {{
 *   injectedActions: Array<DEResolvedActionPromptInjection>,
 *   microInjections: string[], // these are messages that are injected into the context of the inference adapter for this talk, but are not shown to the story master, they are meant to be used for micro-injections of information that the character would know but the story master doesn't need to know, such as "I see a monster in the bushes" or "I have a knife in my pocket", which can then be used by the inference adapter to generate more accurate dialogue and narration, but doesn't need to be shown to the story master
 *   microVoices: DEVoiceDescription[] // limits for the micro-injections voice
 *   internalState: DEInternalDescriptionOfCharacter,
 * }} options
 */
export async function talk(engine, character, options) {
    if (!engine.deObject) {
        throw new Error("DEngine not initialized");
    } else if (!engine.inferenceAdapter) {
        throw new Error("Inference adapter not initialized");
    } else if (!engine.deObject.characters[character.id]) {
        throw new Error(`Character ${character.id} not found in the engine`);
    } else if (!engine.dataManager) {
        throw new Error("Data manager not initialized");
    }

    if (!debug.ENABLED_TALK) {
        return {
            hasDeadEnded: false,
            hasDied: false,
            /** @type {DEEmotionNames} */
            // @ts-ignore
            primaryEmotion: null,
            /** @type {DEEmotionNames[]} */
            // @ts-ignore
            emotionalRange: [],
            message: "",
        };
    }

    const charState = engine.deObject.stateFor[character.id];

    if (charState.dead) {
        throw new Error(`Character ${character.id} is dead and cannot talk.`);
    } else if (charState.deadEnded) {
        throw new Error(`Character ${character.id} is in a dead end scenario and cannot talk.`);
    } else if (!charState.conversationId) {
        throw new Error(`Character ${character.id} is not currently in a conversation and cannot talk.`);
    }

    const ourCharacterName = getNameIdentificationForOneCharacterTowardsAnother(engine.deObject, character, character);
    const storedPerspective = await engine.deObject.database.getLastPerspectiveOfCharacter(character.id);
    const characterPerspective = storedPerspective?.perspectiveCharacters.every(entry => entry.relationship)
        && storedPerspective.rememberedCharacters.every(entry => entry.relationship)
        ? storedPerspective : await getPerspective(engine.deObject, character.id, [], undefined, storedPerspective);
    const internalDescription = await getInternalDescriptionOfCharacter(engine.deObject, character.id,
        characterPerspective.perspectiveCharacters, characterPerspective.rememberedCharacters);

    /**
     * @type {string[]}
     */
    const narrativeEffects = [];

    let actions = options.injectedActions.map((action) => {
        const text = action.action;
        const narrativeAction = action.narrativeAction;
        const narrativeEffect = action.narrativeEffect;
        const narrativeActionTrimmed = narrativeAction.trim();
        const trimmed = text.trim();

        if (narrativeEffect) {
            // narrative effects are separate
            narrativeEffects.push(narrativeEffect);
        }

        if (!trimmed && !narrativeActionTrimmed) {
            return null;
        }

        return {
            actionObject: action,
            action: trimmed || null,
            narrativeAction: narrativeActionTrimmed || null,
        }
    }).filter((action) => !!action);

    const deadEndAction = actions.find((action) => action.actionObject.isDeadEndScenario);

    let characterHasDied = false;
    if (deadEndAction) {
        console.log(`Dead end scenario detected for character ${ourCharacterName} with action: ${deadEndAction.action}`);
        if (deadEndAction.actionObject.deadEndIsDeath) {
            characterHasDied = true;
        }
        // limiting to that one only
        actions = [deadEndAction];
    }

    let microInjectionsAsText = "";
    if (!deadEndAction && options.microInjections && options.microInjections.length > 0) {
        microInjectionsAsText = "# Additionally:\n\n - " + options.microInjections.join("\n - ");
    }

    let baseVoice = engine.deObject.characters[character.id].voice;
    for (const microVoice of options.microVoices || []) {
        baseVoice = baseVoice ? mergeVoicesFrom(baseVoice, microVoice) : microVoice;
    }
    let voiceDominance = 0;

    let narrativeEffectsDominance = 0;

    /**
     * @type {Array<{state: string, dominance: number}>}
     */
    const activeStates = [];

    for (const action of actions) {
        if (action.actionObject.voice && (voiceDominance < (action.actionObject.dominance || 0) || !baseVoice)) {
            baseVoice = action.actionObject.voice;
            voiceDominance = action.actionObject.dominance || 0;
        } else if (action.actionObject.voice && voiceDominance === (action.actionObject.dominance || 0) && baseVoice) {
            mergeVoicesFrom(baseVoice, action.actionObject.voice);
        }

        if (action.actionObject.narrativeEffect && narrativeEffectsDominance < (action.actionObject.dominance || 0)) {
            narrativeEffects.push(action.actionObject.narrativeEffect);
            narrativeEffectsDominance = action.actionObject.dominance || 0;
        } else if (action.actionObject.narrativeEffect && narrativeEffectsDominance === (action.actionObject.dominance || 0)) {
            narrativeEffects.push(action.actionObject.narrativeEffect);
        }
    }

    for (const state of internalDescription.activeStates) {
        activeStates.push({
            state: state.applyingState.state,
            dominance: state.stateInfo.dominance,
        });

        let stateDominance = state.stateInfo.dominance;
        if (state.stateInfo.relieving && typeof state.stateInfo.dominanceAfterRelief === "number") {
            stateDominance = state.stateInfo.dominanceAfterRelief;
        }

        if (state.stateInfo.voice && (stateDominance > voiceDominance || !baseVoice)) {
            baseVoice = state.stateInfo.voice;
            voiceDominance = stateDominance;
        } else if (state.stateInfo.voice && stateDominance == voiceDominance && baseVoice) {
            mergeVoicesFrom(baseVoice, state.stateInfo.voice);
        }
    }

    const { primaryEmotion, emotionalRange } = await calculateEmotionForCharacter(engine, character, actions, microInjectionsAsText);

    let considerMute = false;
    if (baseVoice?.mute || baseVoice?.dialogueLikelihood?.probability === 0) {
        considerMute = true;
    } else {
        if (baseVoice?.description) {
            const description = typeof baseVoice.description === "string" ? baseVoice.description : await baseVoice.description({
                char: character,
                emotion: primaryEmotion,
            });
            if (description) {
                narrativeEffects.push(`'${character}' voice description: ${description}`);
            }
        }
    }

    if (baseVoice?.narrationStyle?.narrativeEffects) {
        narrativeEffects.push(...baseVoice.narrationStyle.narrativeEffects);
    }

    /**
     * @type {typeof actions}
     * 
     * I couldn't figure how to omit action from the array
     */
    const actionsLeftToConsume = actions;

    // Pre narration and post narration injections
    for (const state of internalDescription.activeStates) {
        if (state.stateInfo.preNarration) {
            const probability = state.stateInfo.preNarration.likelihood || 1;
            if (Math.random() < probability) {
                const isRelieving = state.applyingState.relieving;
                const preNarrationOrigin = isRelieving ? state.stateInfo.preNarration.afterRelief : state.stateInfo.preNarration.narration;
                if (preNarrationOrigin) {
                    const preNarrationText = typeof preNarrationOrigin === "string" ? preNarrationOrigin : await preNarrationOrigin({
                        char: character,
                        causes: state.applyingState.causes || null,
                    });
                    const trimmed = preNarrationText.trim();
                    if (trimmed) {
                        actionsLeftToConsume.unshift({
                            actionObject: {
                                deadEndIsDeath: false,
                                emotionalRange: [],
                                isDeadEndScenario: false,
                                primaryEmotion: "neutral",
                                action: "",
                                narrativeAction: "",
                                narrativeEffect: "",
                            },
                            narrativeAction: trimmed,
                            action: null,
                        })
                    }
                }
            }
        }

        if (state.stateInfo.postNarration) {
            const probability = state.stateInfo.postNarration.likelihood || 1;
            if (Math.random() < probability) {
                const isRelieving = state.applyingState.relieving;
                const postNarrationOrigin = isRelieving ? state.stateInfo.postNarration.afterRelief : state.stateInfo.postNarration.narration;
                if (postNarrationOrigin) {
                    const postNarrationText = typeof postNarrationOrigin === "string" ? postNarrationOrigin : await postNarrationOrigin({
                        char: character,
                        causes: state.applyingState.causes || null,
                    });
                    const trimmed = postNarrationText.trim();
                    if (trimmed) {
                        actionsLeftToConsume.push({
                            actionObject: {
                                deadEndIsDeath: false,
                                emotionalRange: [],
                                isDeadEndScenario: false,
                                primaryEmotion: "neutral",
                                action: "",
                                narrativeAction: "",
                                narrativeEffect: "",
                            },
                            narrativeAction: trimmed,
                            action: null,
                        })
                    }
                }
            }
        }
    }

    let narrationStyle = engine.deObject.narrationStyle;
    if (baseVoice?.narrationStyle) {
        narrationStyle = baseVoice.narrationStyle;
    }

    let totalToGenerate = narrationStyle.minParagraphs + Math.floor(Math.random() * (narrationStyle.maxParagraphs - narrationStyle.minParagraphs + 1));

    /**
     * @type {Array<"narration" | "dialogue">}
     */
    const generated = [];

    /**
     * @type {{value: {
     * actionObject: DEResolvedActionPromptInjection;
     * action: string | null;
     * narrativeAction: string | null;
     * } | null} | null}
     */
    let lastActionThatReceivedAThought = null;

    /**
     * @type {{
     * actionObject: DEResolvedActionPromptInjection;
     * action: string | null;
     * narrativeAction: string | null;
     * } | null}
     */
    let lastActionConsumed = null;

    /**
     * @type {() => ({
     *    type: "narration" | "dialogue",
     *    action: string | null,
     *    narrativeAction: string | null,
     *    think: boolean,
     * } | null)}
     */
    const getNextToGenerate = () => {
        let toConsume = actionsLeftToConsume.shift() || null;
        if (!toConsume && lastActionConsumed) {
            toConsume = lastActionConsumed;
        }
        lastActionConsumed = toConsume;

        const narrativeAction = toConsume && toConsume.narrativeAction ? toConsume.narrativeAction : null;
        const action = toConsume ? toConsume.action : null;

        let canDeliverThroughDialogue = !considerMute ?
            (toConsume ? (toConsume.actionObject.actionMustBe === "dialogue" || toConsume.actionObject.actionMustBe === "any" || !toConsume.actionObject.actionMustBe) : true) : false;

        const canDeliverThroughNarration = toConsume ?
            (toConsume.actionObject.actionMustBe === "narration" || toConsume.actionObject.actionMustBe === "any" || !toConsume.actionObject.actionMustBe) : true;

        if (canDeliverThroughDialogue && baseVoice && typeof baseVoice.dialogueLikelihood === "number") {
            canDeliverThroughDialogue = Math.random() <= baseVoice.dialogueLikelihood;
        }

        // only think again if it not the same action as before, including the "non-action"
        let willThink = lastActionThatReceivedAThought ? lastActionThatReceivedAThought.value !== toConsume : true;
        if (willThink) {
            // subject it to probability now
            willThink = Math.random() <= character.thinkBeforeAct;
        }
        if (willThink) {
            lastActionThatReceivedAThought = {
                value: toConsume || null,
            };
        }

        if (generated.length >= totalToGenerate) {
            if (!generated.includes("dialogue") && canDeliverThroughDialogue) {
                // force dialogue if we haven't generated any yet
                generated.push("dialogue");
                if (narrativeAction) {
                    generated.push("narration");
                }

                return {
                    type: "dialogue",
                    action,
                    narrativeAction,
                    think: willThink,
                }
            } else if (actionsLeftToConsume.length > 0) {
                if (canDeliverThroughDialogue && !canDeliverThroughNarration) {
                    generated.push("dialogue");
                } else if (!canDeliverThroughDialogue && canDeliverThroughNarration) {
                    generated.push("narration");
                } else {
                    // if both are possible, choose based on whatever was previously generated, preferring to weave
                    const previousType = generated[generated.length - 1];
                    if (previousType === "dialogue") {
                        generated.push("narration");
                    } else if (previousType === "narration") {
                        generated.push("dialogue");
                    } else {
                        // otherwise, just randomly choose
                        generated.push(Math.random() < 0.5 ? "dialogue" : "narration");
                    }
                }
                if (narrativeAction) {
                    generated.push("narration");
                }
                return {
                    type: "narration",
                    action,
                    narrativeAction,
                    think: willThink,
                }
            }
            return null;
        }

        const lastGenerated = generated.length > 0 ? generated[generated.length - 1] : null;

        // always switch from dialogue to narration, and always start in narration
        if ((lastGenerated && lastGenerated === "dialogue") || generated.length === 0) {
            generated.push("narration");
            if (narrativeAction) {
                generated.push("narration");
            }
            return {
                type: "narration",
                action,
                narrativeAction,
                think: willThink,
            }
        }

        const areLastTwoElementsNarration = generated.length >= 2 && generated[generated.length - 1] === "narration" && generated[generated.length - 2] === "narration";
        const nextType = considerMute ? "narration" : (areLastTwoElementsNarration ? "dialogue" : (Math.random() < narrationStyle.narrativeBias ? "narration" : "dialogue"));
        generated.push(nextType);
        if (narrativeAction) {
            generated.push("narration");
        }
        return {
            type: nextType,
            action,
            narrativeAction,
            think: willThink,
        };
    }

    /**
     * @type {Array<{
     *    type: "narration" | "dialogue",
     *    action: string | null,
     *    narrativeAction: string | null,
     *    think: boolean,
     * }>}
     */
    const nextToGenerateResolved = [];

    let nextGenerated = getNextToGenerate();
    while (nextGenerated) {
        nextToGenerateResolved.push(nextGenerated);
        nextGenerated = getNextToGenerate();
    }

    const conversationObject = await engine.dataManager.getConversation(charState.conversationId);

    const participantsThatJustStartedTalkingTo = [];
    if (conversationObject) {
        for (const participantName of conversationObject.participants) {
            if (participantName === character.id) {
                continue;
            }
            if (await engine.getDEObject().utils.bonds.justStartedTalkingToEachOther(character.id, participantName)) {
                participantsThatJustStartedTalkingTo.push(participantName);
            }
        }

        for (const participantId of conversationObject.participants) {
            const participantCharacterObject = engine.deObject.characters[participantId];

            const theyJustStartedTalkingToCharacter = participantsThatJustStartedTalkingTo.includes(participantId);

            const isHumanoid = participantCharacterObject.speciesType === "humanoid";

            const isBottomNaked = engine.deObject.utils.characterInfo.isBottomNaked(participantId);
            const isTopNaked = engine.deObject.utils.characterInfo.isTopNaked(participantId);
            const isFullyNaked = isBottomNaked && isTopNaked;

            const andIsAStranger = engine.deObject.utils.bonds.isStrangerTowards(character.id, participantId);

            const participantName = getNameIdentificationForOneCharacterTowardsAnother(engine.deObject, character, participantCharacterObject);

            const isAStrangerMessage = andIsAStranger ? `, and ${participantName} is a stranger to ${ourCharacterName}` : "";

            if (theyJustStartedTalkingToCharacter) {
                if (isHumanoid && isFullyNaked) {
                    narrativeEffects.push(`Keep in mind that ${participantName} is currently fully naked${isAStrangerMessage}, and ${ourCharacterName} MUST react and point that fact.`);
                } else if (isHumanoid && isBottomNaked) {
                    // TODO? this needs to be generalized, to some nakedness reactivity or something, this is not good
                    narrativeEffects.push(`Keep in mind ${participantName} is currently not wearing any pants or underwear${isAStrangerMessage}, and ${ourCharacterName} MUST react and point that fact.`);
                }
            }
        }
    }

    const willGenerateDialogue = nextToGenerateResolved.filter((entry) => entry.type === "dialogue").length > 0;
    /**
     * @type {"physically-now" |
     *    "physically-always" |
     *    "socially-now" |
     *    "socially-always" |
     *    "physically-usually-not-now" |
     *    "socially-usually-not-now" |
     *    "no"
     * }
     */
    let muteConsideration = "no";
    if (willGenerateDialogue) {
        if (character.voice.mute) {
            muteConsideration = "physically-usually-not-now";
        } else if ((character.voice.dialogueLikelihood?.probability || 1) < 0.75 && !(character.voice.dialogueLikelihood?.negationIsNarrativeEffect || false)) {
            muteConsideration = "socially-usually-not-now";
        } else {
            muteConsideration = "no";
        }
    } else {
        if (character.voice.mute) {
            muteConsideration = "physically-always";
        } else if (baseVoice?.mute) {
            muteConsideration = "physically-now";
        } else if ((character.voice.dialogueLikelihood?.probability || 1) === 0 && !(character.voice.dialogueLikelihood?.negationIsNarrativeEffect || false)) {
            muteConsideration = "socially-always";
        } else if ((baseVoice?.dialogueLikelihood?.probability || 1) === 0 && !(baseVoice?.dialogueLikelihood?.negationIsNarrativeEffect || false)) {
            muteConsideration = "socially-now";
        } else {
            // why did he not generate dialogue then? this should not happen
            // well now there is a possibility, we only got narration to generate either by dialogueLikelihood or the action to generate last could
            // only be delivered through narration and it consumed all paragraphs, so even when it wasn't mute, it didn't generate dialogue at all
            muteConsideration = "no";
        }
    }

    const muteReasoning = baseVoice?.dialogueLikelihood?.negationReason ?? (
        baseVoice?.dialogueLikelihood?.negationIsNarrativeEffect ? "focus on narration" : "shyness"
    );

    /**
     * @type {Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought>}
     */
    const generatedResults = [];
    if (nextToGenerateResolved.length > 0) {
        const history = await getHistoryFragment(engine, character, {
            includeRejectedMessages: false,
            msgLimit: "ALL",
            useExponentialShrinkingSelectiveContextWindowStrategy: true,
            perspective: "character",
        });
        const session = engine.inferenceAdapter.inferNextStoryFragmentFor(engine.deObject, character, {
            messages: convertMessagesToSimpleList(history.messages),
            perspective: characterPerspective,
            narrativeEffects,
            primaryEmotion: primaryEmotion || "neutral",
            emotionalRange,
            mute: muteConsideration,
            muteReasoning: muteReasoning,
            willNotGenerateDialogue: !willGenerateDialogue,
            additionalInjections: options.microInjections,
        });
        const reweightedVoice = reweightVoiceForEmotion(baseVoice, primaryEmotion, emotionalRange, activeStates);

        /** @param {import("../inference/base.js").StoryFragmentStep} step */
        const generateFragment = async (step) => {
            const { value: fragment, done } = await session.next(step);
            if (done || !fragment) throw new Error(`Expected a ${step.type} fragment for ${character.id}.`);
            generatedResults.push(fragment);
        };

        try {
            // Prime once. The adapter retains the tool results and each generated fragment.
            await session.next();
            for (const nextToGenerate of nextToGenerateResolved) {
                const { type, action, narrativeAction, think } = nextToGenerate;
                if (think) {
                    let dialogueReasoning = "";
                    if (!willGenerateDialogue) {
                        if (muteConsideration === "physically-now") {
                            dialogueReasoning = "Keep in mind that the character will not generate dialogue in any step, as they are physically unable to talk at this moment";
                        } else if (muteConsideration === "physically-always") {
                            dialogueReasoning = "Keep in mind that the character will not generate dialogue in any step, as they are physically unable to talk";
                        } else if (muteConsideration === "socially-now" || muteConsideration === "socially-always") {
                            dialogueReasoning = "Keep in mind that the character will not generate dialogue in any step, reason: " + muteReasoning;
                        } else {
                            if (muteConsideration === "physically-usually-not-now") {
                                // this should not happen, it says not-now
                                console.warn(`Unexpected mute consideration for character ${character.id}: ${muteConsideration}; they don't have dialogue in any step`);
                                dialogueReasoning = "Keep in mind that the character will not generate dialogue in any step, as they are physically unable to talk at this moment";
                            } else if (muteConsideration === "socially-usually-not-now") {
                                console.warn(`Unexpected mute consideration for character ${character.id}: ${muteConsideration}; they don't have dialogue in any step`);
                                dialogueReasoning = "Keep in mind that the character will not generate dialogue in any step, reason: " + muteReasoning;
                            } else {
                                dialogueReasoning = "Keep in mind that the character will not generate dialogue in any step, reason: " + muteReasoning;
                            }
                        }
                    } else {
                        const thisStepIndex = nextToGenerateResolved.findIndex((entry) => entry !== nextToGenerate);
                        const nextStepAfterThis = nextToGenerateResolved[thisStepIndex + 1];
                        const secondNextStepAfterThis = nextToGenerateResolved[thisStepIndex + 2];
                        if (nextStepAfterThis && nextStepAfterThis.type === "dialogue") {
                            dialogueReasoning = "Our character is expected to generate dialogue right after this step";
                        } else if (nextStepAfterThis && secondNextStepAfterThis && secondNextStepAfterThis.type === "dialogue" && nextStepAfterThis.type === "narration") {
                            dialogueReasoning = "Our character is expected to generate narration in the next step, followed by dialogue after that";
                        } else {
                            dialogueReasoning = "Our character is expected generate dialogue at some later step.";
                        }
                    }

                    let followingAction = action
                        ? `${ourCharacterName} must think about the following action they will take next: ${action}. ${dialogueReasoning}`
                        : `${ourCharacterName} must think about what action they will take next. ${dialogueReasoning}`;
                    await generateFragment({ type: "thought", followingAction });
                }

                const followingAction = action ? `${ourCharacterName} must take the following action next: ${action}` : null;
                if (type === "dialogue") {
                    await generateFragment({
                        type,
                        followingAction,
                        availableModes: baseVoice?.modes.map(mode => mode.label) || [],
                        availableSounds: baseVoice?.sounds.map(sound => sound.label) || [],
                        ...selectForcedVoiceEffects(reweightedVoice),
                    });
                } else {
                    await generateFragment({ type, followingAction });
                }
                if (narrativeAction) {
                    await generateFragment({ type: "narration", followingAction: narrativeAction });
                }
            }
        } finally {
            await session.next(null);
        }
    }

    await engine.deObject.utils.conversations.addMessageIntoCharactersConversation(character.id, {
        canOnlyBeSeenByCharacters: null,
        characterId: character.id,
        content: generatedResults,
        emotion: primaryEmotion || "neutral",
        emotionalRange,
        isCharacter: true,
        isRejectedMessage: false,
        isStoryMasterMessage: false,
        metadata: {},
        rumors: [],
        singleSummary: null,
        summariesByCharacterId: {},
    });

    if (deadEndAction) {
        console.log(`Finalizing dead end action for character ${character.id}`);
        markCharacterAsDeadEnded(engine.deObject, character, deadEndAction.action ? "Executing action: " + deadEndAction.action : "Unknown reason", deadEndAction.actionObject.deadEndIsDeath || false);
    }

    await engine.informDEObjectUpdated();
}
