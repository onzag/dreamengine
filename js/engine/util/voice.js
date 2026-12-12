/** @param {DECompleteCharacterReference} character */
export async function resolveBaseVoices(character) {
    const { description, alternatives } = character.voices;
    const choices = [
        { label: "default", description },
        ...Object.entries(alternatives ?? {})
            .filter(([label]) => label !== "default")
            .map(([label, alternative]) => ({ label, description: alternative.description })),
    ];
    return Promise.all(choices.map(async ({ label, description }) => ({
        label,
        description: typeof description === "function" ? await description({ char: character }) : description ?? "",
    })));
}

/**
 * @param {DEVoiceDescription} a 
 * @param {DEVoiceDescription} b
 */
export function mergeVoicesFrom(a, b) {
    let descriptionOfHigherDominance = a.description;
    if ((b.descriptionDominance || 0) > (a.descriptionDominance || 0)) {
        descriptionOfHigherDominance = b.description;
    }

    let narrationStyleOfHigherDominance = a.narrationStyle;
    if ((b.narrationStyleDominance || 0) > (a.narrationStyleDominance || 0)) {
        narrationStyleOfHigherDominance = b.narrationStyle;
    }

    let muteOfHigherDominance = a.mute;
    if ((b.muteDominance || 0) > (a.muteDominance || 0)) {
        muteOfHigherDominance = b.mute;
    }

    let maxLyricism = a.narrationStyle?.lyricism || "none";
    if (b.narrationStyle?.lyricism) {
        const lyricismLevels = ["none", "auto", "low", "medium", "high"];
        if (lyricismLevels.indexOf(b.narrationStyle.lyricism) > lyricismLevels.indexOf(maxLyricism)) {
            maxLyricism = b.narrationStyle.lyricism;
        }
    }

    /**
     * @type {DEVoiceDescription}
     */
    const newOne = {
        mute: (a.muteDominance || 0) === (b.muteDominance || 0) ? (a.mute || b.mute) : muteOfHigherDominance,
        description: (a.descriptionDominance || 0) === (b.descriptionDominance || 0) ? (async (info) => {
            const aDesc = (a.description ? typeof a.description === "function" ? await a.description(info) : a.description : "").trim();
            const bDesc = (b.description ? typeof b.description === "function" ? await b.description(info) : b.description : "").trim();

            if (aDesc && bDesc) {
                return aDesc + ", " + bDesc;
            }
            return aDesc || bDesc;
        }) : descriptionOfHigherDominance,
        narrationStyle: (a.narrationStyleDominance || 0) === (b.narrationStyleDominance || 0) ? {
            maxParagraphs: Math.max(a.narrationStyle?.maxParagraphs || 0, b.narrationStyle?.maxParagraphs || 0),
            narrativeBias: Math.max(a.narrationStyle?.narrativeBias || 0, b.narrationStyle?.narrativeBias || 0),
            minParagraphs: Math.max(a.narrationStyle?.minParagraphs || 0, b.narrationStyle?.minParagraphs || 0),
            narrativeEffects: [...new Set([...(a.narrationStyle?.narrativeEffects || []), ...(b.narrationStyle?.narrativeEffects || [])])],
            dialogueNarrativeBeatsBias: ((a.narrationStyle?.dialogueNarrativeBeatsBias ?? 0.5) + (b.narrationStyle?.dialogueNarrativeBeatsBias ?? 0.5)) / 2,
            dialogueSoundOnlyBias: ((a.narrationStyle?.dialogueSoundOnlyBias ?? 0) + (b.narrationStyle?.dialogueSoundOnlyBias ?? 0)) / 2,
            lyricism: maxLyricism,
            contagion: Math.max(a.narrationStyle?.contagion || 0, b.narrationStyle?.contagion || 0),
        } : narrationStyleOfHigherDominance,
        modes: a.modes,
        sounds: a.sounds,
        descriptionDominance: Math.max(a.descriptionDominance || 0, b.descriptionDominance || 0),
        narrationStyleDominance: Math.max(a.narrationStyleDominance || 0, b.narrationStyleDominance || 0),
        muteDominance: Math.max(a.muteDominance || 0, b.muteDominance || 0),
        soundsDominance: a.soundsDominance,
        modesDominance: a.modesDominance,
        dialogueLikelihood: {
            probability: Math.max(a.dialogueLikelihood?.probability ?? 1, b.dialogueLikelihood?.probability ?? 1),
            negationReason: (a.dialogueLikelihood?.negationReason && b.dialogueLikelihood?.negationReason) ? `${a.dialogueLikelihood.negationReason}, ${b.dialogueLikelihood.negationReason}` : (a.dialogueLikelihood?.negationReason || b.dialogueLikelihood?.negationReason || ""),
        },
        hallucinations: {
            voices: {
                ...a.hallucinations?.voices,
                ...b.hallucinations?.voices,
            },
        },
        thinkingEffect: (a.thinkingEffectDominance || 0) === (b.thinkingEffectDominance || 0) ? async (info) => {
            const aEffect = (a.thinkingEffect ? typeof a.thinkingEffect === "function" ? await a.thinkingEffect(info) : a.thinkingEffect : "").trim();
            const bEffect = (b.thinkingEffect ? typeof b.thinkingEffect === "function" ? await b.thinkingEffect(info) : b.thinkingEffect : "").trim();
            if (aEffect && bEffect) {
                return aEffect + ", " + bEffect;
            }
            return aEffect || bEffect;
        } : (a.thinkingEffectDominance || 0) > (b.thinkingEffectDominance || 0) ? a.thinkingEffect : b.thinkingEffect,
        thinkingEffectDominance: Math.max(a.thinkingEffectDominance || 0, b.thinkingEffectDominance || 0),
    };

    if ((newOne.soundsDominance || 0) < (b.soundsDominance || 0)) {
        newOne.sounds = b.sounds;
        newOne.soundsDominance = b.soundsDominance;
    } else if ((newOne.soundsDominance || 0) === (b.soundsDominance || 0)) {
        // delete duplicates and combine their likelihoods
        newOne.sounds = a.sounds.map(sound => ({ ...sound }));
        for (const sound of b.sounds) {
            const existing = newOne.sounds.find(s => s.label === sound.label);
            if (existing) {
                if (sound.alternatives?.length) {
                    existing.alternatives = [...new Set([...(existing.alternatives ?? []), ...sound.alternatives])];
                }
                existing.forcedLikelihood = (existing.forcedLikelihood || 0) + (sound.forcedLikelihood || 0);
                if (!existing.relatedToEmotion) existing.relatedToEmotion = {};
                for (const key of Object.keys(sound.relatedToEmotion || {})) {
                    // @ts-ignore
                    if (!existing.relatedToEmotion[key]) existing.relatedToEmotion[key] = {};
                    // @ts-ignore
                    existing.relatedToEmotion[key].forcedLikelihood = (existing.relatedToEmotion[key]?.forcedLikelihood || 0) + (sound.relatedToEmotion[key]?.forcedLikelihood || 0);
                }
                if (!existing.relatedToState) existing.relatedToState = {};
                for (const key of Object.keys(sound.relatedToState || {})) {
                    // @ts-ignore
                    if (!existing.relatedToState[key]) existing.relatedToState[key] = {};
                    // @ts-ignore
                    existing.relatedToState[key].forcedLikelihood = (existing.relatedToState[key]?.forcedLikelihood || 0) + (sound.relatedToState[key]?.forcedLikelihood || 0);
                }
            } else {
                newOne.sounds.push(sound);
            }
        }
    }

    if ((newOne.modesDominance || 0) < (b.modesDominance || 0)) {
        newOne.modes = b.modes;
        newOne.modesDominance = b.modesDominance;
    } else if ((newOne.modesDominance || 0) === (b.modesDominance || 0)) {
        newOne.modes = a.modes.map(mode => ({ ...mode }));
        for (const mode of b.modes) {
            const existing = newOne.modes.find(m => m.label === mode.label);
            if (existing) {
                if (mode.alternatives?.length) {
                    existing.alternatives = [...new Set([...(existing.alternatives ?? []), ...mode.alternatives])];
                }
                existing.forcedLikelihood = (existing.forcedLikelihood || 0) + (mode.forcedLikelihood || 0);
                if (!existing.relatedToEmotion) existing.relatedToEmotion = {};
                for (const key of Object.keys(mode.relatedToEmotion || {})) {
                    // @ts-ignore
                    if (!existing.relatedToEmotion[key]) existing.relatedToEmotion[key] = {};
                    // @ts-ignore
                    existing.relatedToEmotion[key].forcedLikelihood = (existing.relatedToEmotion[key]?.forcedLikelihood || 0) + (mode.relatedToEmotion[key]?.forcedLikelihood || 0);
                }
                if (!existing.relatedToState) existing.relatedToState = {};
                for (const key of Object.keys(mode.relatedToState || {})) {
                    // @ts-ignore
                    if (!existing.relatedToState[key]) existing.relatedToState[key] = {};
                    // @ts-ignore
                    existing.relatedToState[key].forcedLikelihood = (existing.relatedToState[key]?.forcedLikelihood || 0) + (mode.relatedToState[key]?.forcedLikelihood || 0);
                }
            } else {
                newOne.modes.push(mode);
            }
        }
    }

    return newOne;
}

/**
 * 
 * @param {DEVoiceSound|undefined} sound 
 * @returns {DEVoiceSoundMin|undefined}
 */
export function minimizeSoundDescription(sound) {
    if (!sound) return undefined;
    return {
        label: sound.label,
        replacement: sound.replacement,
    }
}

/**
 * 
 * @param {DEVoiceMode|undefined} mode 
 * @returns {DEVoiceModeMin|undefined}
 */
export function minimizeModeDescription(mode) {
    if (!mode) return undefined;
    return {
        label: mode.label,
        instructions: mode.instructions,
    }
}

/**
 * 
 * @param {DEVoiceDescription} baseVoice
 * @param {DEEmotionNames | null} primaryEmotion
 * @param {DEEmotionNames[]} emotionalRange
 * @param {Array<{state: string; dominance: number;}>} activeStates
 * @returns {DEVoiceDescription}
 */
export function reweightVoiceForEmotion(baseVoice, primaryEmotion, emotionalRange, activeStates) {
    const relevantEmotions = new Set(emotionalRange);
    if (primaryEmotion) {
        relevantEmotions.add(primaryEmotion);
    }

    /**
     * @template {DEVoiceSound | DEVoiceMode} T
     * @param {T} item
     * @returns {T}
     */
    const reweightItem = (item) => {
        let forcedLikelihood = item.forcedLikelihood || 0;

        for (const emotion of relevantEmotions) {
            forcedLikelihood += item.relatedToEmotion?.[emotion]?.forcedLikelihood || 0;
        }

        for (const activeState of activeStates) {
            forcedLikelihood += item.relatedToState?.[activeState.state]?.forcedLikelihood || 0;
        }

        return {
            ...item,
            forcedLikelihood,
        };
    };

    const newVoice = {
        ...baseVoice,
        sounds: baseVoice.sounds.map(reweightItem),
        modes: baseVoice.modes.map(reweightItem),
    };

    return newVoice;
}

/**
 * Randomly orders the available voice effects and rolls for one mode and up to
 * three sounds. Each sound roll starts from the beginning of the randomized
 * list, so the same sound can be selected more than once.
 *
 * @param {DEVoiceDescription | DEVoiceHallucinationDescription} voice
 * @returns {{forcedMode: string | null; forcedSounds: string[]}}
 */
export function selectForcedVoiceEffects(voice) {
    /**
     * @template T
     * @param {T[]} items
     * @returns {T[]}
     */
    const shuffled = (items) => {
        const result = [...items];
        for (let i = result.length - 1; i > 0; i--) {
            const swapIndex = Math.floor(Math.random() * (i + 1));
            [result[i], result[swapIndex]] = [result[swapIndex], result[i]];
        }
        return result;
    };

    /**
     * @template {DEVoiceSound | DEVoiceMode} T
     * @param {T[]} items
     * @returns {T | null}
     */
    const rollForFirstWinner = (items) => {
        for (const item of items) {
            const likelihood = item.forcedLikelihood || 0;
            if (likelihood >= 1 || Math.random() < likelihood) {
                return item;
            }
        }
        return null;
    };

    const modes = shuffled(voice.modes);
    const sounds = shuffled(voice.sounds);
    const selectedMode = rollForFirstWinner(modes);
    /** @type {string[]} */
    const forcedSounds = [];

    for (let i = 0; i < 3; i++) {
        const selectedSound = rollForFirstWinner(sounds);
        if (selectedSound) {
            forcedSounds.push(selectedSound.label);
        }
    }

    return {
        forcedMode: selectedMode?.label || null,
        forcedSounds,
    };
}
