import { debug } from "../debug.js";
import { DEngine } from "../index.js";
import { getInternalDescriptionOfCharacter } from "../util/character-info.js";
import { convertMessagesToSimpleList, getStoryFragment, getNameIdentificationForOneCharacterTowardsAnother } from "../util/messages.js";
import { getPerspective } from "../util/perspective.js";
import { mergeVoicesFrom, resolveBaseVoices, reweightVoiceForEmotion, selectForcedVoiceEffects } from "../util/voice.js";
import { markCharacterAsDeadEnded } from "../utils.js";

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
     * @type {Array<{
     *    effect: string;
     *    dominance: number;
     * }>}
     */
    let collectedNarrativeEffectsFromRemovedActions = [];

    let actions = options.injectedActions.map((action) => {
        const text = action.action;
        const narrativeAction = action.narrativeAction;
        const narrativeActionTrimmed = narrativeAction.trim();
        const trimmed = text.trim();

        if (!trimmed && !narrativeActionTrimmed) {
            if (action.narrativeEffect) {
                collectedNarrativeEffectsFromRemovedActions.push({
                    effect: action.narrativeEffect,
                    dominance: action.dominance || 0,
                });
            }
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
        // we will delete all of them, we don't care about these narrative effects anymore
        collectedNarrativeEffectsFromRemovedActions = [];
    }

    let voicesToMergeWithChosenBase = options.microVoices || [];
    let voiceDominance = 0;

    /**
     * @type {string[]}
     */
    let narrativeEffects = [];
    let narrativeEffectsDominance = 0;

    /**
     * @type {Array<{state: string, dominance: number}>}
     */
    const activeStates = [];

    for (const action of actions) {
        if (action.actionObject.voice && (voiceDominance < (action.actionObject.dominance || 0))) {
            voicesToMergeWithChosenBase = [action.actionObject.voice];
            voiceDominance = action.actionObject.dominance || 0;
        } else if (action.actionObject.voice && voiceDominance === (action.actionObject.dominance || 0)) {
            voicesToMergeWithChosenBase.push(action.actionObject.voice);
        }

        if (action.actionObject.narrativeEffect && narrativeEffectsDominance < (action.actionObject.dominance || 0)) {
            narrativeEffects = [action.actionObject.narrativeEffect];
            narrativeEffectsDominance = action.actionObject.dominance || 0;
        } else if (action.actionObject.narrativeEffect && narrativeEffectsDominance === (action.actionObject.dominance || 0)) {
            narrativeEffects.push(action.actionObject.narrativeEffect);
        }
    }

    for (const narrativeEffect of collectedNarrativeEffectsFromRemovedActions) {
        if (narrativeEffectsDominance < narrativeEffect.dominance) {
            narrativeEffects = [narrativeEffect.effect];
            narrativeEffectsDominance = narrativeEffect.dominance;
        } else if (narrativeEffectsDominance === narrativeEffect.dominance) {
            narrativeEffects.push(narrativeEffect.effect);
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

        if (state.stateInfo.voice && (stateDominance > voiceDominance)) {
            voicesToMergeWithChosenBase = [state.stateInfo.voice];
            voiceDominance = stateDominance;
        } else if (state.stateInfo.voice && stateDominance == voiceDominance) {
            voicesToMergeWithChosenBase.push(state.stateInfo.voice);
        }
    }

    /**
     * @type {typeof actions}
     * 
     * I couldn't figure how to omit action from the array
     */
    const actionsLeftToConsume = [...actions];

    // Pre narration and post narration injections
    for (const state of internalDescription.activeStates) {
        if (state.stateInfo.preNarration) {
            const probability = state.stateInfo.preNarration.likelihood ?? 1;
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
            const probability = state.stateInfo.postNarration.likelihood ?? 1;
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

    /**
     * @type {Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination>}
     */
    const generatedResults = [];
    const history = await getStoryFragment(engine, character, {
        includeRejectedMessages: false,
        msgLimit: "ALL",
        useExponentialShrinkingSelectiveContextWindowStrategy: true,
        perspective: "average-observer",
    });

    /**
     * @type {DEVoiceDescription}
     */
    let baseVoice;
    /**
     * @type {boolean}
     */
    let considerDelusional;

    const schizophreniaChance = character.schizophrenia?.objectiveEffectProbability || 0;
    considerDelusional = Math.random() < schizophreniaChance;

    // we only check the delusion trigger if the character is not already considered delusional, because if they are already delusional by random chance, we don't need to check for it again
    const delusionTrigger = considerDelusional ? null : ((typeof character.schizophrenia?.objectiveEffectTrigger === "function" ? await character.schizophrenia.objectiveEffectTrigger({
        char: character,
    }) : character.schizophrenia?.objectiveEffectTrigger) || null);

    const session = engine.inferenceAdapter.inferNextStoryFragmentFor(engine.deObject, character, {
        objectiveMessages: convertMessagesToSimpleList(engine.getDEObject(), "objective", history.messages, character.id),
        perceptionMessages: convertMessagesToSimpleList(engine.getDEObject(), "perception", history.messages, character.id),
        perspective: characterPerspective,
        narrativeEffects,
        mute: character.voices.considerMute,
        muteReasoning: character.voices.considerMuteReasoning ? (
            typeof character.voices.considerMuteReasoning === "string" ? character.voices.considerMuteReasoning : await character.voices.considerMuteReasoning({
                char: character,
            })
        ) : "",
        additionalInjections: options.microInjections,
        actionsExpected: actions,
        availableVoices: voiceDominance > 0
            ? [{ label: "default", description: "The voice is set by the current action or state." }]
            : await resolveBaseVoices(character),
        delusionTrigger,
    });

    /** @param {import("../inference/base.js").StoryFragmentStep} step */
    const generateFragment = async (step) => {
        // every time we want to generate a fragment we will check if we have a voice with delusion
        if (baseVoice.hallucinations && step.type !== "auditory-hallucination") {
            for (const voice of Object.keys(baseVoice.hallucinations.voices)) {
                const hallucination = baseVoice.hallucinations.voices[voice];
                const probabilityToTrigger = hallucination.probability ?? 0;
                if (Math.random() < probabilityToTrigger) {
                    const voiceDescription = typeof hallucination.description === "string" ? hallucination.description : await hallucination.description({
                        char: character,
                    });

                    const { value: fragment, done } = await session.next({
                        ...step,

                        // overwrites
                        type: "auditory-hallucination",
                        voice: hallucination,
                        voiceName: voice,
                        voiceDescription,
                        availableModes: hallucination.modes.map(mode => mode.label) || [],
                        availableSounds: hallucination.sounds.map(sound => sound.label) || [],
                        ...selectForcedVoiceEffects(hallucination),
                        thirdPersonBeatChance: hallucination.narrativeBeatsBias ?? engine.getDEObject().narrationStyle?.dialogueNarrativeBeatsBias ?? 0.5,
                        soundsOnlyChance: hallucination.soundOnlyBias ?? engine.getDEObject().narrationStyle?.dialogueSoundOnlyBias ?? 0.0,
                    });

                    if (done || !fragment || !("objectiveFragments" in fragment)) throw new Error(`Expected a ${step.type} fragment for ${character.id}.`);
                    generatedResults.push(fragment);

                    // break do not trigger more than one hallucination per fragment generation
                    break;
                }
            }
        }

        const { value: fragment, done } = await session.next(step);
        if (done || !fragment || !("objectiveFragments" in fragment)) throw new Error(`Expected a ${step.type} fragment for ${character.id}.`);
        generatedResults.push(fragment);
    };

    try {
        // Prime once. The adapter retains the tool results and each generated fragment.
        // we are going to pass the history rewritter using the perception during our initial prime
        const { value, done } = await session.next();
        if (done || !value || !("primaryEmotion" in value)) {
            throw new Error(`Expected emotions after priming for ${character.id}.`);
        }
        const { primaryEmotion, emotionalRange, baseVoiceLabel, delusionTriggered } = value;
        charState.primaryEmotion = primaryEmotion;
        charState.emotionalRange = emotionalRange;
        if (delusionTriggered) {
            considerDelusional = true;
        }

        const conversationObject = await engine.dataManager.getConversation(charState.conversationId);

        let activeContagiedEffect = engine.deObject.lastContagiedNarrationStyle || null;
        if (activeContagiedEffect && activeContagiedEffect.byCharacterId === character.id) {
            // the character cannot adquire it from themselves
            // and we in fact reset the contagion
            engine.deObject.lastContagiedNarrationStyle = null;
            activeContagiedEffect = null;
        } else if (activeContagiedEffect && (!conversationObject || !conversationObject.participants.includes(activeContagiedEffect.byCharacterId))) {
            // the character causing that effect is gone from the conversation, so we reset the contagion
            engine.deObject.lastContagiedNarrationStyle = null;
            activeContagiedEffect = null;
        }

        if (voiceDominance > 0) {
            baseVoice = voicesToMergeWithChosenBase.reduce(mergeVoicesFrom);
        } else {
            const selectedVoice = baseVoiceLabel === "default" ? character.voices.base
                : character.voices.alternatives?.[baseVoiceLabel]?.voice ?? character.voices.base;
            baseVoice = voicesToMergeWithChosenBase.reduce(mergeVoicesFrom, selectedVoice);
        }

        if (activeContagiedEffect && !baseVoice.narrationStyle ) {
            baseVoice.narrationStyle = activeContagiedEffect.narrationStyle;
        } else if (activeContagiedEffect && (baseVoice.narrationStyle?.contagion || 0) < activeContagiedEffect.narrationStyle.contagion) {
            baseVoice.narrationStyle = activeContagiedEffect.narrationStyle;
        }

        const likelihood = baseVoice.dialogueLikelihood;
        const probability = likelihood?.probability ?? 1;
        const failedDialogueRoll = !baseVoice?.mute && probability < 1 && (probability === 0 || Math.random() >= probability);
        let likelihoodBlockedDialogue = false;

        if (baseVoice.narrationStyle?.narrativeEffects) {
            narrativeEffects.push(...baseVoice.narrationStyle.narrativeEffects);
        }
        let narrationStyle = engine.deObject.narrationStyle;
        if (baseVoice.narrationStyle) {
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
            const hasPendingAction = actionsLeftToConsume.length > 0;
            let toConsume = actionsLeftToConsume.shift() || null;
            if (!toConsume && lastActionConsumed) {
                toConsume = lastActionConsumed;
            }
            lastActionConsumed = toConsume;

            const narrativeAction = toConsume && toConsume.narrativeAction ? toConsume.narrativeAction : null;
            const action = toConsume ? toConsume.action : null;

            const requiredType = toConsume?.actionObject.actionMustBe;
            const allowsDialogue = requiredType !== "narration";
            const canDeliverThroughDialogue = allowsDialogue && !baseVoice?.mute && !failedDialogueRoll;
            if (allowsDialogue && failedDialogueRoll) {
                likelihoodBlockedDialogue = true;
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

            const reachedTarget = generated.length >= totalToGenerate;
            const needsDialogue = reachedTarget && !generated.includes("dialogue") && canDeliverThroughDialogue;
            if (reachedTarget && !needsDialogue && !hasPendingAction) {
                return null;
            }

            /** @type {"dialogue" | "narration"} */
            let nextType = "narration";
            if (canDeliverThroughDialogue) {
                const last = generated[generated.length - 1];
                const consecutiveNarration = last === "narration" && generated[generated.length - 2] === "narration";
                if (needsDialogue || requiredType === "dialogue" || (last === "narration" &&
                    (reachedTarget || consecutiveNarration || Math.random() >= narrationStyle.narrativeBias))) {
                    nextType = "dialogue";
                }
            }
            generated.push(nextType);
            if (narrativeAction) {
                generated.push("narration");
            }

            if (!considerDelusional && toConsume?.actionObject.actionIsDelusional) {
                considerDelusional = true;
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

                const isBottomNaked = await engine.deObject.utils.characterInfo.isBottomNaked(participantId);
                const isTopNaked = await engine.deObject.utils.characterInfo.isTopNaked(participantId);
                const isFullyNaked = isBottomNaked && isTopNaked;

                const andIsAStranger = engine.deObject.utils.bonds.isStrangersWith(character.id, participantId);

                const participantName = getNameIdentificationForOneCharacterTowardsAnother(engine.deObject, character, participantCharacterObject);

                const isAStrangerMessage = andIsAStranger ? `, and ${participantName} is a stranger to ${ourCharacterName}` : "";

                if (theyJustStartedTalkingToCharacter) {
                    if (isHumanoid && isFullyNaked) {
                        narrativeEffects.push(`Keep in mind that ${participantName} is currently fully naked${isAStrangerMessage}, and ${ourCharacterName} MUST react and point that fact.`);
                    } else if (isHumanoid && isBottomNaked) {
                        // TODO? this needs to be generalized, to some nakedness reactivity or something, this is not good
                        // potentially have a firstImpressionReactions or something in the character object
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
            if (character.voices.considerMute === "physically-always") {
                muteConsideration = "physically-usually-not-now";
            } else if (
                (
                    character.voices.considerMute === "socially-always" ||
                    character.voices.considerMute === "socially-sometimes"
                )
            ) {
                muteConsideration = "socially-usually-not-now";
            } else {
                muteConsideration = "no";
            }
        } else {
            if (character.voices.considerMute === "physically-always") {
                muteConsideration = "physically-always";
            } else if (baseVoice.mute) {
                muteConsideration = "physically-now";
            } else if (likelihoodBlockedDialogue && probability === 0) {
                muteConsideration = baseVoice.dialogueLikelihood?.probability === 0 ? "socially-always" : "socially-now";
            } else {
                muteConsideration = "socially-now";
            }
        }

        let muteReasoning = "";
        if (likelihoodBlockedDialogue) {
            muteReasoning = baseVoice.dialogueLikelihood?.negationReason ?? (baseVoice.dialogueLikelihood?.negationIsNarrativeEffect ? "focus on narration" : "shyness");
        } else if (muteConsideration === "socially-usually-not-now") {
            muteReasoning = baseVoice.dialogueLikelihood?.negationReason ?? "";
        }

        const reweightedVoice = reweightVoiceForEmotion(baseVoice, primaryEmotion, emotionalRange, activeStates);

        for (const [stepIndex, nextToGenerate] of nextToGenerateResolved.entries()) {
            const { type, action, narrativeAction, think } = nextToGenerate;
            if (think) {
                let dialogueReasoning = "";
                if (!willGenerateDialogue) {
                    if (muteConsideration === "physically-now") {
                        dialogueReasoning = "Keep in mind that the character will not generate dialogue in any step, as they are physically unable to talk at this moment";
                    } else if (muteConsideration === "physically-always") {
                        dialogueReasoning = "Keep in mind that the character will not generate dialogue in any step, as they are physically unable to talk";
                    } else {
                        dialogueReasoning = "The character will only generate narration this turn" + (muteReasoning ? ", reason: " + muteReasoning : ".");
                    }
                } else if (type === "dialogue") {
                    dialogueReasoning = "The character will speak immediately after this thought.";
                } else if (nextToGenerateResolved.slice(stepIndex + 1).some(entry => entry.type === "dialogue")) {
                    dialogueReasoning = "The character will narrate next and speak later this turn.";
                }

                /**
                 * @type {string | null}
                 */
                let thinkingEffect = null;
                if (considerDelusional) {
                    thinkingEffect = "Keep in mind that the character is currently delusional, and their thoughts may not reflect reality.";

                    const specificBehaviour = character.schizophrenia?.thinkingEffect || "";
                    if (specificBehaviour) {
                        thinkingEffect += ` Specifically, ${typeof specificBehaviour === "string" ? specificBehaviour : await specificBehaviour({ char: character })}`;
                    }
                } else {
                    // add standard thinking effects from base voice
                    const specificWayToReason = baseVoice.thinkingEffect || "";
                    if (specificWayToReason) {
                        thinkingEffect = typeof specificWayToReason === "string" ? specificWayToReason : await specificWayToReason({ char: character });
                    }
                }

                let followingAction = action
                    ? `${ourCharacterName} must think about the following action they will take next: ${action}.`
                    : `${ourCharacterName} must think about what action they will take next.`;

                if (dialogueReasoning) {
                    followingAction += " " + dialogueReasoning;
                }
                await generateFragment({
                    type: "thought",
                    followingAction,
                    thinkingEffect,
                    mute: muteConsideration,
                    muteReasoning,
                    willNotGenerateDialogue: !willGenerateDialogue,
                });
            }

            let followingAction = action ? `${ourCharacterName} must take the following action next: ${action}` : null;
            /**
             * @type {string | null}
             */
            let activeDelusionalEffect = null;
            if (considerDelusional) {
                activeDelusionalEffect = "Keep in mind that the character is currently delusional, and their actions may not reflect reality.";

                const specificBehaviour = character.schizophrenia?.objectiveEffect || "";
                if (specificBehaviour) {
                    activeDelusionalEffect += ` Specifically, ${typeof specificBehaviour === "string" ? specificBehaviour : await specificBehaviour({ char: character })}`;
                }
            }
            if (type === "dialogue") {
                await generateFragment({
                    type,
                    followingAction,
                    availableModes: baseVoice?.modes.map(mode => mode.label) || [],
                    voice: baseVoice,
                    availableSounds: baseVoice?.sounds.map(sound => sound.label) || [],
                    ...selectForcedVoiceEffects(reweightedVoice),
                    thirdPersonBeatChance: baseVoice.narrationStyle?.dialogueNarrativeBeatsBias ?? engine.deObject.narrationStyle?.dialogueNarrativeBeatsBias ?? 0.5,
                    soundsOnlyChance: baseVoice.narrationStyle?.dialogueSoundOnlyBias ?? engine.deObject.narrationStyle?.dialogueSoundOnlyBias ?? 0.0,
                    thinkingEffect: activeDelusionalEffect,
                    mute: muteConsideration,
                    muteReasoning,
                    willNotGenerateDialogue: !willGenerateDialogue,
                });
            } else {
                await generateFragment({
                    type,
                    followingAction,
                    thinkingEffect: activeDelusionalEffect,
                    mute: muteConsideration,
                    muteReasoning,
                    willNotGenerateDialogue: !willGenerateDialogue,
                });
            }

            if (narrativeAction) {
                await generateFragment({
                    type: "narration",
                    followingAction: narrativeAction,
                    thinkingEffect: activeDelusionalEffect,
                    mute: muteConsideration,
                    muteReasoning,
                    willNotGenerateDialogue: !willGenerateDialogue,
                });
            }
        }
    } finally {
        await session.next(null);
    }

    let lyricism = baseVoice.narrationStyle?.lyricism ?? engine.deObject.narrationStyle?.lyricism ?? "none";
    if (lyricism === "auto") {
        lyricism = engine.deObject.narrationStyle?.lyricism || "none";
    }

    await engine.deObject.utils.conversations.addMessageIntoCharactersConversation(character.id, {
        canOnlyBeSeenByCharacters: null,
        characterId: character.id,
        content: generatedResults,
        emotion: charState.primaryEmotion || "neutral",
        emotionalRange: charState.emotionalRange || [],
        isCharacter: true,
        isRejectedMessage: false,
        isStoryMasterMessage: false,
        metadata: {},
    }, {
        lyricism: lyricism,
        lyricalEffects: [...(baseVoice.narrationStyle?.lyricalEffects || []), ...(engine.deObject.narrationStyle?.lyricalEffects || [])],
        delusionalCharacters: {
            effect: "auto-add",
            // this will force a perception rewrite for the delusional characters, so that they will see the world as they perceive it, and not as it actually is
            // and our delusional character will be perspective rewritten for sure
            characters: considerDelusional ? [character.id] : [],
        },
    });

    if (deadEndAction) {
        console.log(`Finalizing dead end action for character ${character.id}`);
        await markCharacterAsDeadEnded(engine.deObject, character, deadEndAction.action ? "Executing action: " + deadEndAction.action : "Unknown reason", deadEndAction.actionObject.deadEndIsDeath || false);
    }

    if (baseVoice.narrationStyle?.contagion) {
        const currentActiveContagiedEffectContagion = engine.deObject.lastContagiedNarrationStyle?.narrationStyle.contagion;
        if (!currentActiveContagiedEffectContagion || currentActiveContagiedEffectContagion < baseVoice.narrationStyle.contagion) {
            engine.deObject.lastContagiedNarrationStyle = {
                byCharacterId: character.id,
                narrationStyle: baseVoice.narrationStyle,
            };
        }
    }

    await engine.informDEObjectUpdated();
}
