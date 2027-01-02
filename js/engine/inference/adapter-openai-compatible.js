/**
 * Base adapter for OpenAI-compatible HTTP inference servers (e.g. vLLM, llama.cpp
 * with --api-server, text-generation-webui OpenAI extension, etc.).
 *
 * Concrete adapters should extend this class and override methods as needed.
 */

import { DEngine } from '../index.js';
import { accessValidationCache } from './model-validation-cache.js';
import { BaseInferenceAdapter } from './base.js';
import { emotions, mergeEmotionSuggestions } from '../util/emotions.js';
import { generateGrammarForVoice, generateNarrativeGrammar } from '../util/grammar.js';
import { parseDialogue, parseNarration } from '../util/narration-and-dialogue.js';
import { findBestIdentifier, matchIdentifierMarkers } from '../util/identifiers.js';
import { whatIsWeatherLikeForCharacter } from '../util/character-info.js';
import { makeTimestamp } from '../util/messages.js';
import { getWeatherSystemForLocationAndWeather } from '../util/world.js';
import { getToolsForPerspective, nextStepTool } from './tools.js';

const basicLyricismWords = new Set((
    "about after again also because been before being both could does down each from have having here into " +
    "just like more most much must only other over should some such than that their them then there these " +
    "they this those through under until upon very were what when where which while will with would your"
).split(" "));

/**
 * @param {DEConversationMessageNarrationFragment[]} paragraph
 * @param {Record<string, string>} referAs
 */
function referenceDirections(paragraph, referAs) {
    const ids = new Set(paragraph.flatMap(part => typeof part === "string" ? [] : part.identifiers));
    return Object.entries(referAs)
        .filter(([id, label]) => ids.has(id) && label.trim())
        .map(([id, label]) => `When referring explicitly to ${id}, use this label: ${label}. Apply any parenthetical direction to the prose and keep it out of the marker text.`)
        .join("\n");
}

const referenceOnlyInstruction = "Rewrite only the character references and grammar needed to follow the naming directions. Preserve the wording and meaning elsewhere.";

const identifierInstruction = `Mark every occurrence of a reference to a story character, object, or location in narration, dialogue, and thoughts, even after a speaker prefix or an earlier marker. Write <id:name> using the exact story ID and the words the reader should see after the colon. Characters see only those words. Entities with the same name can have different IDs.

Mark names, descriptions, personal pronouns, reflexives, and possessives. Give the possessor and the possession separate markers, as in "<character-1:She> picked up <character-2:his> <item-wallet-32:wallet>." Use the actual owner's ID even when someone else performs the action.

For a group, write <id,id,...:name> with every intended member's ID exactly once and one shared phrase. Resolve the membership for each mention. "Everyone" includes everyone meant in that exchange. Plural "you" includes every addressee, "we" includes the speaker and the others meant, and "their" identifies the owners. For example, when one member of a group of three addresses the other two: "<character-1,character-2,character-3:Everyone> is ready. Are <character-2,character-3:you> bringing <character-2,character-3:your> <item-wallet-32,item-keys-7:things>?"

Mark indirect references even when the speaker uses vague words. For example, "<character-2:Someone> left <item-wallet-32:something> <location-common-area-1:here>." Apply the same rule to "this", "that", "those", "there", and "home". Use the ID when the story establishes the referent, even if the speaker does not know its name. Leave genuinely unspecified references unmarked. Never guess an ID or list possible candidates as a group.`;

/**
 * Restore the original identifier objects, including grouped IDs and their display metadata.
 * @param {string} text
 * @param {Map<string, DEConversationMessageFragmentIdentifier[]>} identifiers
 * @param {(ids: string, name: string) => Promise<DEConversationMessageFragmentIdentifier>} [resolvePerceivedMarker]
 * @returns {Promise<DEConversationMessageNarrationFragment[] | null>}
 */
async function restoreRewriteIdentifiers(text, identifiers, resolvePerceivedMarker) {
    /** @type {DEConversationMessageNarrationFragment[]} */
    const fragments = [];
    let offset = 0;
    for (const match of matchIdentifierMarkers(text)) {
        const { ids, name } = match;
        const original = identifiers.get(ids)?.shift();
        const identifier = original && name && original.text !== name ? { ...original, text: name }
            : original ?? await resolvePerceivedMarker?.(ids, name);
        if (!identifier) return null;
        if (match.index > offset) fragments.push(text.slice(offset, match.index));
        fragments.push(identifier);
        offset = match.index + match.length;
    }
    if (!resolvePerceivedMarker && [...identifiers.values()].some(matches => matches.length > 0)) return null;
    if (offset < text.length) fragments.push(text.slice(offset));
    return fragments;
}

/**
 * @param {DEConversationMessageNarrationFragment[]} paragraph
 * @param {string} instruction
 * @param {(ids: string, name: string) => Promise<DEConversationMessageFragmentIdentifier>} [resolvePerceivedMarker]
 * @returns {Generator<InferenceStep, DEConversationMessageNarrationFragment[]>}
 */
function* rewriteParagraph(paragraph, instruction, resolvePerceivedMarker) {
    /** @type {Map<string, DEConversationMessageFragmentIdentifier[]>} */
    const identifiers = new Map();
    const source = paragraph.map(fragment => {
        if (typeof fragment === "string") return fragment;
        const ids = fragment.identifiers.join(",");
        const matches = identifiers.get(ids) ?? [];
        matches.push(fragment);
        identifiers.set(ids, matches);
        return `<${ids}:${fragment.text}>`;
    }).join("");
    if (!source.trim()) return paragraph;

    let display = paragraph;
    const maxSafetyCharacters = Math.max(1000, source.length * 4);
    yield {
        userMessage: instruction + "\n" + identifierInstruction + "\n\n" + source,
        maxParagraphs: 1,
        maxSafetyCharacters,
        continueOnError: true,
        async acceptReply(reply) {
            const text = reply.content.trim();
            if (!text || reply.content.length >= maxSafetyCharacters || /[\r\n]/u.test(text)
                || text.startsWith("*") || text.endsWith("*")) return false;
            const leadingSpace = source.match(/^\s*/u)?.[0] ?? "";
            const trailingSpace = source.match(/\s*$/u)?.[0] ?? "";
            const rewritten = await restoreRewriteIdentifiers(leadingSpace + text + trailingSpace, identifiers, resolvePerceivedMarker);
            if (!rewritten) return false;
            display = rewritten;
            return true;
        },
    };
    return display;
}

/**
 * @param {string[]} forcedSounds
 * @returns {string}
 */
function describeForcedSounds(forcedSounds) {
    /** @type {Map<string, number>} */
    const counts = new Map();
    for (const sound of forcedSounds) {
        counts.set(sound, (counts.get(sound) || 0) + 1);
    }

    return Array.from(counts.entries()).map(([sound, count]) => {
        const countDescription = count === 1 ? "once" : count === 2 ? "twice" : `${count} times`;
        return `[${sound}] ${countDescription}`;
    }).join(", ");
}

/**
 * @param {string[]} tags
 * @returns {string}
 */
function formatVoiceTags(tags) {
    return tags.map((tag) => `[${tag}]`).join(", ");
}

/** @param {string} voiceName */
function hallucinationSpeaker(voiceName) {
    return `<null:${voiceName}>`;
}

/** @typedef {DEStateForCharacter["languages"][number]} SpokenLanguage */

/**
 * @param {SpokenLanguage} language
 * @param {SpokenLanguage[]} languages
 */
function dialogueLanguageGuidance({ name, native, fluency, sign }, languages) {
    const instructions = [sign
        ? `This dialogue takes place in sign language (${name}). Render the signed meaning as direct dialogue in English. In action beats use "signs" instead of "says". Sounds can accompany signing and use the usual bracket tags.`
        : `The character is speaking ${name}.`];
    if (!sign && name.trim().toLowerCase() !== "english") {
        instructions.push("This is the language within the story. Render every spoken word in English.");
    }
    instructions.push(fluency >= 0.9 ? "Fluency is excellent. Use natural, idiomatic English."
        : fluency >= 0.7 ? "Fluency is good. Allow an occasional awkward expression or minor grammar slip."
        : fluency >= 0.5 ? "Fluency is intermediate. Use straightforward sentences with some tense or word-choice errors."
        : fluency >= 0.3 ? "Fluency is poor. Use short phrases, limited vocabulary and frequent grammatical mistakes."
        : fluency >= 0.1 ? "Fluency is very limited. Use isolated words and hesitant, incomplete phrases."
        : "Fluency is minimal. Rely on a few familiar words or memorized expressions.");
    if (!native && !sign) {
        const motherTongue = languages.find(other => other.native && !other.sign);
        instructions.push(motherTongue
            ? `Let the speaker's native ${motherTongue.name} subtly influence the rhythm and phrasing of their accent.`
            : "Convey a non-native accent subtly through rhythm and phrasing.");
    }
    return instructions.join(" ");
}

/**
 * @param {DEObject} DE
 * @param {DECompleteCharacterReference} character
 * @param {import('./base.js').StoryFragmentStep & {primaryEmotion: string, emotionalRange: string[], dialoguePrefix: string, signLanguage: boolean, languageGuidance: string}} options
 * @param {boolean} includeThirdPersonBeat
 * @param {boolean} soundOnly - Whether the dialogue should be sound-only
 * @returns {Promise<string>}
 */
async function buildNextMessageInstructions(DE, character, options, includeThirdPersonBeat, soundOnly) {
    const instructions = [];

    const formattedCharacterName = DE.utils.templates.formatCharacterName(character);
    const { dialoguePrefix: prefix, signLanguage } = options;
    const signed = signLanguage && !soundOnly;

    if (options.type === "auditory-hallucination") {
        instructions.push(`Write exactly one line beginning with "${prefix}: ". Only ${formattedCharacterName} ${signed ? "sees" : "hears"} ${options.voiceName}. Write from the voice's perspective and leave the character's response for the next fragment.`);
        instructions.push(`Let this description guide the voice's personality, behavior, and delivery: ${options.voiceDescription}`);
        instructions.push("The voice has no physical presence. It can comment on the scene or draw attention to a person or object, but it cannot touch anything, change the surroundings, or decide how anyone reacts.");
        instructions.push(soundOnly
            ? "Use square-bracketed voice tags for a nonverbal reaction. Omit spoken words and spelled-out sounds."
            : signed ? "Write what the character sees the hallucinated figure sign."
            : "Write what the listener hears the voice say.");
        if (!soundOnly && options.languageGuidance) instructions.push(options.languageGuidance);
        instructions.push(includeThirdPersonBeat
            ? "You may insert one brief third-person beat between phrases or tags on the same line, wrapped in asterisks. Describe only a perceived cue, such as " + (signed ? "a hesitation in the figure's hand movements." : "a whisper seeming to come from beside someone.")
            : "Omit action beats and asterisks.");
        instructions.push(buildVoiceTagInstructions({ ...options, primaryEmotion: null }, soundOnly));
        return `# Write the next message like this\n\n${instructions.join(" ")}`;
    }

    if (options.type === "narration") {
        instructions.push(`Write the next passage as very concise one paragraph of third-person narration wrapped in asterisks (*). Keep everyone, including ${formattedCharacterName}, in the third person, and describe ${formattedCharacterName}'s actions, feelings, and surroundings as an outside observer.`);
    } else if (options.type === "dialogue") {
        if (soundOnly) {
            instructions.push(`Write exactly one line beginning with "${formattedCharacterName}:". Express ${formattedCharacterName}'s nonverbal vocal reaction through square-bracketed voice tags. Do not write spoken words, filled-in vocalizations such as "Ah!", or quoted speech.`);
            if (includeThirdPersonBeat) {
                instructions.push(`You may insert one brief, complete third-person sentence describing ${formattedCharacterName}'s action between groups of voice tags. Wrap the sentence in asterisks, then resume with more tags on the same line. The action beat is the only prose allowed after the speaker prefix. Example format: ${formattedCharacterName}: [stressed] [scream] *${formattedCharacterName} grips the railing.* [gasp]`);
            } else {
                instructions.push(`Keep the line short and stop after the tags. Use only space-separated voice tags after the speaker prefix, with no narration or asterisks. Example format: ${formattedCharacterName}: [stressed] [scream]`);
            }
        } else {
            instructions.push(`Write EXACTLY ONE line ${signed ? "signed" : "spoken aloud"} by ${formattedCharacterName}, beginning with "${prefix}:". Write that single line only and then stop: never write "${prefix}:" a second time, never start another dialogue line, and never continue onto a new line.`);
            if (options.languageGuidance) instructions.push(options.languageGuidance);
            if (includeThirdPersonBeat) {
                instructions.push(`You may interrupt the dialogue with one brief third-person action beat wrapped in asterisks, as in: ${prefix}: words *${formattedCharacterName} acts* more words. Asterisks are used EXCLUSIVELY to wrap a complete third-person action sentence, never for emphasis, bold text, pauses, or sound effects. Short cues such as pauses or sounds are written as bracket tags (e.g. [pause]), never with asterisks. Do not narrate on a separate line or describe another character's actions, thoughts, or feelings.`);
            } else {
                instructions.push("Use dialogue only, without action beats or asterisks. Pauses and sounds are still written as bracket tags such as [pause], never with asterisks.");
            }
        }
        instructions.push(buildVoiceTagInstructions(options, soundOnly));
        if (options.voice) {
            /**
             * @type {string | null}
             */
            let voiceDescription = null;
            if (!options.voice.mute) {
                if (options.voice.description) {
                    const description = typeof options.voice.description === "string" ? options.voice.description : await options.voice.description({
                        char: character,
                        // @ts-ignore
                        emotion: options.primaryEmotion,
                    });
                    if (description) {
                        voiceDescription = description;
                    }
                }
            }
            if (voiceDescription) {
                instructions.push(voiceDescription);
            }
        }
    } else if (options.type === "thought") {
        instructions.push(`Write EXACTLY ONE line of ${formattedCharacterName}'s internal thoughts, beginning with "${formattedCharacterName} (thought):".`);
        instructions.push("After the prefix, write only the character's private first-person reasoning about the situation. Stop immediately when the thought ends. Never add narration, actions, asterisks, voice tags, quoted speech or dialogue, even on the same line.");
    }

    const feelings = [options.primaryEmotion, ...options.emotionalRange].join(", ");
    instructions.push(`Let ${formattedCharacterName}'s response reflect these feelings, strongest first: ${feelings}.`);
    if (options.type !== "thought") {
        instructions.push("Advance the scene with new events. Do not repeat, summarize, or paraphrase previous text.");
    }

    const thinkingEffect = options.thinkingEffect || null;
    if (thinkingEffect) {
        instructions.push(`IMPORTANT: ${thinkingEffect}`);
    }
    return `# Write the next message like this\n\n${instructions.join(" ")}`;
}

/**
 * @param {{availableModes: string[]; availableSounds: string[]; forcedMode: string|null; forcedSounds: string[], primaryEmotion: string|null, emotionalRange: string[]}} options
 * @param {boolean} [soundOnly]
 * @returns {string}
 */
export function buildVoiceTagInstructions(options, soundOnly = false) {
    const instructions = [];

    if (options.forcedMode) {
        instructions.push(`Start the ${soundOnly ? "sound-only reaction" : "dialogue"} with the voice mode tag [${options.forcedMode}].\n`);
    } else {
        if (options.availableModes.length > 0) {
            instructions.push(`Optionally use one relevant voice mode tag from ${formatVoiceTags(options.availableModes)}.`);
        }
        if (options.primaryEmotion === null) {
            instructions.push(`Use [normal] to reset the voice, or choose an emotion tag that fits its personality and delivery: ${formatVoiceTags(emotions)}.`);
        } else {
            instructions.push(`Use the tag [normal] or [${options.primaryEmotion}] to reset or specify the ${options.primaryEmotion} voice (primary emotion of the character).`);
            if (options.emotionalRange.length) {
                instructions.push(`Use ${formatVoiceTags(options.emotionalRange)} for the character's secondary emotions when appropriate.`);
            }
            const remainingEmotions = emotions.filter((e) => !options.emotionalRange.includes(e) && e !== options.primaryEmotion);
            instructions.push(`and you might use ${formatVoiceTags(remainingEmotions)} to indicate other emotions.\n`);
        }
    }

    const forcedSounds = options.forcedSounds.slice(0, 3);
    const forcedSoundNames = new Set(forcedSounds);
    const optionalSounds = Array.from(new Set(options.availableSounds.filter((sound) => !forcedSoundNames.has(sound))));

    if (forcedSounds.length > 0) {
        instructions.push(`Use at most 3 [sound tags] total. Include ${describeForcedSounds(forcedSounds)}.`);
        const remainingSoundSlots = 3 - forcedSounds.length;
        if (remainingSoundSlots > 0 && optionalSounds.length > 0) {
            instructions.push(`Where relevant, use up to ${remainingSoundSlots} [sound tags] more from ${formatVoiceTags(optionalSounds)} to make the character more expressive, if not relevant, using none is fine if they don't fit.`);
        }
    } else if (optionalSounds.length > 0) {
        if (soundOnly) {
            instructions.push(`Choose 1 to 3 [sound tags] from ${formatVoiceTags(optionalSounds)} to express the reaction.`);
        } else {
            instructions.push(`Use up to 3 [sound tags] from ${formatVoiceTags(optionalSounds)} where relevant to make the character more expressive; using none is fine if they don't fit.`);
        }
    } else if (soundOnly) {
        instructions.push("Use the available voice mode or emotion tags to express the reaction when no sound tags are configured.");
    } else {
        instructions.push("Do not use [sound tags] as they are not applicable in the next dialogue.");
    }

    instructions.push("Use [pause], [short pause], [medium pause] or [long pause] for pauses. Reserve asterisks for third-person action sentences.");

    return instructions.join("\n");
}


/**
 * @typedef {{
 *   id: string;
 *   type: string | null;
 *   supportedLanguages: string[];
 *   default: boolean;
 *   defaultAnalysis: boolean;
 *   defaultEmbedding: boolean;
 *   defaultNLIClassifier: boolean;
 *   thinkingTags: Array<string> | null;
 *   reasoningField: string | null;
 *   nativeReasoning: boolean | null;
 *   reasoningEffortMap?: Partial<Record<"none" | "low" | "medium" | "high" | "xhigh" | "max", string>>;
 *   maxModelLen?: number;
 *   ranges?: {
 *      one: 1;
 *      strong: number;
 *      medium: number;
 *      weak: number;
 *      zero: 0;
 *   }
 * }} OpenAIModelEntry
 */

/** @typedef {import('./base.js').NLIResult} NLIResult */

/** @param {OpenAIModelEntry} model */
function isNLIOnlyModel(model) {
    return model.type === 'nli' ||
        (model.defaultNLIClassifier && !model.default && !model.defaultAnalysis && !model.defaultEmbedding);
}

/**
 * Messages in the local conversation history. Only assistant turns carry reasoning.
 * @typedef {{ role: "system" | "user", content: string }} PromptMessage
 * @typedef {{ role: "tool", tool_call_id: string, content: string }} ToolResultMessage
 * @typedef {PromptMessage | AssistantReply | ToolResultMessage} ChatMessage
 */

/**
 * @typedef {object} ToolCall
 * @property {string} id Used to associate this call with its tool result.
 * @property {"function"} type
 * @property {{ name: string, arguments: string }} function Arguments are JSON text until dispatch.
 */

/**
 * @typedef {object} AssistantReply
 * @property {"assistant"} role
 * @property {string} content Visible answer after reasoning extraction and step cutoffs.
 * @property {string[]} thoughts Reasoning blocks in arrival order.
 * @property {ToolCall[]} [tool_calls] Completed calls from a tool lookup turn.
 */

/**
 * The API accepts a model-specific reasoning field on outgoing assistant messages.
 * @typedef {Omit<AssistantReply, "thoughts"> & Record<string, unknown>} ApiAssistantMessage
 * @typedef {PromptMessage | ToolResultMessage | ApiAssistantMessage} ApiChatMessage
 */

/**
 * Shared across all lookup and answer requests in one run.
 * @typedef {{
 *   temperature?: number,
 *   topP?: number,
 *   topK?: number,
 *   repetitionPenalty?: number,
 *   maxTokens?: number,
 *   reasoningEffort?: "none" | "low" | "medium" | "high" | "xhigh" | "max",
 *   maxSafetyCharacters?: number,
 * }} InferenceOptions
 * @typedef {import('./tools.js').ResponseConstraints & {
 *   instruction?: string,
 *   tools?: DEInferenceTools,
 *   userMessage?: string,
 *   maxSafetyCharacters?: number,
 *   acceptReply?: (reply: AssistantReply) => boolean | Promise<boolean>,
 *   continueOnError?: boolean,
 * }} InferenceStep
 */

/** @param {string} grammar @param {string[]} tags @param {boolean} useUnderscores */
function wrapThinkingGrammar(grammar, [open, close], useUnderscores) {
    if (!open || !close) throw new Error("Thinking grammar requires nonempty opening and closing tags.");
    // llama.cpp only accepts letters, digits and hyphens in rule names.
    let prefix = useUnderscores ? "_DE_THINKING" : "de-thinking";
    if (!useUnderscores) {
        while (grammar.includes(prefix)) prefix += "-x";
    }
    const answer = prefix + (useUnderscores ? "_ANSWER" : "-answer");
    // Rename references as well as the definition, leaving literals, classes and comments intact.
    const renamed = grammar.replace(/"(?:\\.|[^"\\])*"|\[(?:\\.|[^\]\\])*\]|#[^\n]*|[\w-]+/g,
        token => token === "root" ? answer : token);

    // State i has matched i characters of the closing tag. Only its first full
    // match can end the block, even when delimiter prefixes overlap.
    const chars = Array.from(close);
    const alphabet = [...new Set(chars)];
    const excluded = alphabet.map(c => {
        const point = c.codePointAt(0);
        if (point === undefined) throw new Error("Expected a closing tag character.");
        return "\\U" + point.toString(16).padStart(8, "0");
    }).join("");
    /** @param {number} i */
    const state = i => useUnderscores
        ? (i === 0 ? "_DE_THINKING_TAG" : `_DE_THINKING_TAG_${i}`)
        : prefix + "-tag" + "-part".repeat(i);
    const rules = [`root ::= ${JSON.stringify(open)} ${state(0)} ${answer}`, renamed];
    const prefixes = chars.map((_, i) => chars.slice(0, i).join(""));
    for (let i = 0; i < chars.length; i++) {
        const choices = [`[^${excluded}] ${state(0)}`];
        for (const c of alphabet) {
            const suffix = prefixes[i] + c;
            let term = JSON.stringify(c);
            if (suffix !== close) {
                let next = Math.min(i + 1, chars.length - 1);
                while (!suffix.endsWith(prefixes[next])) next--;
                term += " " + state(next);
            }
            choices.push(term);
        }
        rules.push(`${state(i)} ::= ${choices.join(" | ")}`);
    }
    return rules.join("\n");
}

/** @param {string} text @param {import('./tools.js').ResponseConstraints} step @param {number} maxSafetyCharacters */
function responseCutoff(text, step, maxSafetyCharacters) {
    let cutoff = Infinity;
    for (const stop of step.stopAt || []) {
        const index = stop ? text.indexOf(stop) : -1;
        if (index !== -1) cutoff = Math.min(cutoff, index);
    }
    for (const stop of step.stopAfter || []) {
        const index = stop ? text.indexOf(stop) : -1;
        if (index !== -1) cutoff = Math.min(cutoff, index + stop.length);
    }
    const maxParagraphs = step.maxParagraphs || 0;
    if (maxParagraphs > 0) {
        let boundary = -2;
        for (let count = 0; count < maxParagraphs; count++) {
            boundary = text.indexOf("\n\n", boundary + 2);
            if (boundary === -1) break;
        }
        if (boundary >= 0) cutoff = Math.min(cutoff, boundary);
    }
    const maxCharacters = step.maxCharacters || 0;
    if (maxCharacters > 0 && text.length >= maxCharacters) {
        const boundary = text.slice(maxCharacters).search(step.maxCharactersCutOnDot ? /[.\n]/ : /\n/);
        if (boundary !== -1) {
            const index = maxCharacters + boundary;
            cutoff = Math.min(cutoff, index + (text[index] === "." ? 1 : 0));
        }
    }
    if (maxSafetyCharacters > 0 && text.length >= maxSafetyCharacters) {
        cutoff = Math.min(cutoff, maxSafetyCharacters);
    }
    return Number.isFinite(cutoff) ? cutoff : null;
}

/** @param {DEInferenceTools} tools */
function inferenceToolDefinitions(tools) {
    return Object.entries(tools).map(([name, tool]) => ({
        type: "function",
        function: {
            name,
            description: tool.description,
            parameters: {
                type: "object",
                properties: tool.parameters,
                required: tool.requiredParameters,
                additionalProperties: false,
            }
        },
    }));
}

/**
 * @param {DEInferenceTools} tools
 * @param {ToolCall} call
 * @param {AssistantReply} assistant
 * @param {ChatMessage[]} history
 */
async function executeInferenceTool(tools, call, assistant, history) {
    const name = call.function.name;
    if (!Object.prototype.hasOwnProperty.call(tools, name)) throw new Error("Unknown inference tool: " + name);
    const args = JSON.parse(call.function.arguments);
    const tool = tools[name];
    if (!args || typeof args !== "object" || Array.isArray(args) ||
        tool.requiredParameters.some(key => !Object.prototype.hasOwnProperty.call(args, key))) {
        throw new Error("Invalid arguments for inference tool: " + name);
    }
    for (const [key, value] of Object.entries(args)) {
        const parameter = tool.parameters[key];
        const valid = parameter?.type === "array"
            ? Array.isArray(value) && value.every(item => typeof item === parameter.items.type)
            : typeof value === parameter?.type;
        if (!valid || (parameter.type === "string" && parameter.enum && !parameter.enum.includes(value))) {
            throw new Error("Invalid argument " + key + " for inference tool: " + name);
        }
    }
    const result = await tool.fn(args);
    const content = typeof result === "string" ? result : result.response;
    history.push({ role: "tool", tool_call_id: call.id, content });
    const interrupt = typeof result !== "string" && result.interrupt;
    if (interrupt) {
        // A resumed session can replay only calls that have matching tool results.
        const completedIds = new Set(history.slice(history.lastIndexOf(assistant) + 1)
            .flatMap(message => message.role === "tool" ? [message.tool_call_id] : []));
        assistant.tool_calls = assistant.tool_calls?.filter(call => completedIds.has(call.id));
    }
    return {
        interrupt,
        toolCall: { name, args, response: content, thoughts: assistant.thoughts, warnings: [] },
    };
}

/** @template T @param {AsyncIterable<T>} results @returns {Promise<T>} */
export async function firstInferenceResult(results) {
    for await (const result of results) return result;
    throw new Error("Inference ended without producing a result.");
}

export class InferenceServerOpenAICompatible extends BaseInferenceAdapter {
    /**
     * @param {DEngine} parent
     * @param {{
     *   host?: string; // Comma-separated hosts, tried in order during initialization.
     *   embeddingHost?: string;
     *   nliClassifierHost?: string;
     *   apiKey?: string; // One shared key or comma-separated keys in host order.
     *   embeddingApiKey?: string;
     *   nliClassifierApiKey?: string;
     *   fallbackServerType?: "vllm" | "llama.cpp" | "fireworks" | "unknown";
     *   temperature?: number;
     *   topP?: number;
     *   topK?: number;
     *   repetitionPenalty?: number;
     *   analysisTemperature?: number;
     *   analysisTopP?: number;
     *   analysisTopK?: number;
     *   analysisRepetitionPenalty?: number;
     *   analysisReasoningEffort?: "none" | "low" | "medium" | "high" | "xhigh" | "max";
     *   model?: string;
     *   analysisModel?: string;
     *   embeddingModel?: string;
     *   nliClassifierModel?: string;
     *   reasoningEffort?: "none" | "low" | "medium" | "high" | "xhigh" | "max";
     *   advanced: Record<string, {
     *    thinkingTags?: string[] | null;
     *    reasoningField?: string | null;
     *    nativeReasoning?: boolean | null;
     *    reasoningEffortMap?: Partial<Record<"none" | "low" | "medium" | "high" | "xhigh" | "max", string>>;
     *    supportedLanguages?: string[];
     *    default?: boolean;
     *    defaultAnalysis?: boolean;
     *    defaultEmbedding?: boolean;
     *    defaultNLIClassifier?: boolean;
     *   }>
     * }} options
     */
    constructor(parent, options) {
        super(parent);
        /** @type {typeof options} */
        this.options = options;

        /**
         * Base URL selected during initialization and reused for all requests.
         * @type {string | null}
         */
        this.baseUrl = null;
        this.selectedApiKey = '';

        this.connected = false;

        /**
         * @type {string | null}
         */
        this.reason = null;

        /**
         * Detected server flavour. Populated during initialize().
         * @type {"vllm" | "llama.cpp" | "fireworks" | "unknown" | null}
         */
        this.serverType = null;

        /**
         * All models returned by the server, populated during initialize().
         * @type {Array<OpenAIModelEntry>}
         */
        this.availableModels = [];
        /** @type {string[]} */
        this.embeddingModelIds = [];
        /** @type {string[]} */
        this.nliModelIds = [];

        /**
         * The model that was selected after initialization.
         * @type {OpenAIModelEntry | null}
         */
        this.selectedModel = null;

        /**
         * The model used for analysis / questioning agent calls. Resolved during
         * initialization from the `analysisModel` option, language-specific
         * defaultAnalysis metadata, or the main selected model as a fallback.
         * @type {OpenAIModelEntry | null}
         */
        this.analysisModel = null;

        /**
         * The model used for embeddings. Resolved during initialization from the
         * `embeddingModel` option or defaultEmbedding metadata on the embedding
         * host, or the only model listed by that host.
         * @type {OpenAIModelEntry | null}
         */
        this.selectedEmbeddingModel = null;

        /**
         * Base URL of the embedding server, resolved during initialization from
         * the `embeddingHost` option (falling back to the main host).
         * @type {string | null}
         */
        this.embeddingBaseUrl = null;

        /** @type {OpenAIModelEntry | null} */
        this.selectedNLIClassifierModel = null;

        /** @type {string | null} */
        this.nliClassifierBaseUrl = null;

        /**
         * Languages supported by the available main and analysis defaults.
         * Populated during initialize().
         * @type {Array<string>}
         */
        this.supportedLanguages = [];

        /** @type {string | null} */
        this.language = null;

        /**
         * In-flight initialize() promise, used by ensureInitialized() to
         * avoid issuing multiple concurrent probe requests.
         * @type {Promise<void> | null}
         */
        this._initializePromise = null;

        /**
         * Context window size of the selected model. Defaults to a conservative
         * value and may be refined after initialization.
         * @type {number}
         */
        this.contextWindowSize = 4096;

        /**
         * @type {Array<{
         *   payload: *,
         *   id: string,
         * }>}
         */
        this.__debug_last10TalkPayloads = [];
    }

    getSummary() {
        if (!this.connected) return null;
        return {
            Generation: {
                Model: this.selectedModel?.id ?? null,
                Server: this.baseUrl,
                Backend: this.serverType,
                "Context window (tokens)": this.contextWindowSize,
                Language: this.language,
                Sampling: this._standardOpenAIOptions(),
            },
            "Analysis and questioning gears": {
                Model: this.analysisModel?.id ?? null,
                Server: this.baseUrl,
                Sampling: this._analysisOpenAIOptions(),
            },
            Embeddings: { Model: this.selectedEmbeddingModel?.id ?? null, Server: this.embeddingBaseUrl },
            "NLI classifier": this.selectedNLIClassifierModel
                ? { Model: this.selectedNLIClassifierModel.id, Server: this.nliClassifierBaseUrl }
                : "Unavailable",
            "Advertised models": {
                "Generation and analysis server": this.availableModels.map(model => model.id),
                "Embedding server": this.embeddingModelIds.slice(),
                "NLI classifier candidates": this.nliModelIds.slice(),
            },
        };
    }

    getSupportedLanguages() {
        return this.supportedLanguages;
    }

    /**
     * Counts the number of tokens in the given text. Must be implemented by a
     * subclass that knows how to talk to the concrete server's tokenizer.
     *
     * @param {string} text
     * @param {string} modelId
     * @returns {Promise<number>}
     */
    async countTokens(text, modelId) {
        throw new Error("Method 'countTokens()' must be implemented.");
    }

    /**
     * Serialize the local transcript for the selected model's chat template.
     * Tool calls and results keep their matching IDs across requests.
     * @param {readonly ChatMessage[]} messages
     * @param {OpenAIModelEntry} modelEntry
     * @returns {ApiChatMessage[]}
     */
    processMessagesByModel(messages, modelEntry) {
        return messages.map(message => {
            if (message.role === "tool") return { ...message };
            if (message.role !== "assistant") return { role: message.role, content: message.content };

            const { thoughts, ...fields } = message;
            /** @type {ApiAssistantMessage} */
            const assistant = fields;
            if (thoughts?.length) {
                if (modelEntry.nativeReasoning) {
                    assistant[modelEntry.reasoningField || "reasoning_content"] = thoughts.join("\n");
                } else {
                    const [open, close] = modelEntry.thinkingTags || ["<think>", "</think>"];
                    assistant.content = thoughts.map(thought => open + thought + close).join("\n") + message.content;
                }
            }
            return assistant;
        });
    }

    /**
     * Each step produces one visible assistant answer. All HTTP requests for the run
     * share a local transcript. A tool-enabled step first gathers context into that
     * transcript, then sends a separate request with the step's answer grammar.
     * Yielding here lets the caller stop before any requests for the next step.
     * 
     * @param {string} model
     * @param {ChatMessage[]} messages
     * @param {InferenceOptions} options
     * @param {Iterable<InferenceStep>} steps
     * @returns {AsyncGenerator<AssistantReply, void>}
     */
    async *runInference(model, messages, options, steps) {
        const history = messages.slice();
        const effort = options.reasoningEffort ?? "medium";
        let index = -1;
        for (const step of steps) {
            index++;
            const previousHistoryLength = history.length;
            if (step.grammar && !step.grammar.startsWith("root ::=")) {
                throw new Error("Grammar must start with 'root ::= ...', it is a limitation of the non-native modes so it is always enforced");
            }
            if (step.grammar && /^[^\S\r\n]*_/m.test(step.grammar)) {
                throw new Error("Grammar lines cannot start with '_' after indentation. This prefix is reserved for generated rules.");
            }

            const { modelEntry, payload, mappedEffort } = this.buildInferenceRequest(model, options);
            if (step.userMessage !== undefined) history.push({ role: "user", content: step.userMessage });

            // Lookup requests must allow function calls before the answer grammar takes effect.
            if (step.instruction !== undefined) {
                if (index > 0) history.push({
                    role: "user",
                    content: `Step ${index + 1} is ready. Call get_next_step once when you are ready to write this reply.`,
                });
                const lookup = { ...payload };
                this.addExtraOptions(lookup, options);
                const pending = await this.requestStepInstruction(lookup, modelEntry, history, step.tools ?? {});
                if (!pending) throw new Error("Inference steps do not support tool interruption.");
                history.push({ role: "tool", tool_call_id: pending.id, content: step.instruction });
            }

            // Inline reasoning shares the content stream with the answer, so its tags
            // need a grammar rule. Native reasoning arrives in its own field.
            let grammar = step.grammar;
            if (grammar && effort !== "none" && mappedEffort !== "none" && modelEntry.nativeReasoning === false) {
                grammar = wrapThinkingGrammar(grammar, modelEntry.thinkingTags ?? ["<think>", "</think>"], this.serverType === "vllm");
            }
            this.addExtraOptions(payload, { ...options, grammar });
            payload.messages = this.processMessagesByModel(history, modelEntry);
            let reply;
            try {
                reply = await this._chatCompletion(payload, modelEntry,
                    text => responseCutoff(text, step, step.maxSafetyCharacters ?? options.maxSafetyCharacters ?? 0));
            } catch (error) {
                if (!step.continueOnError) throw error;
                console.warn("Inference step failed", error);
                history.length = previousHistoryLength;
                continue;
            }
            console.log({
                reply,
                payload,
                step,
                options,
            });
            if (!step.acceptReply || await step.acceptReply(reply)) history.push(reply);
            else history.length = previousHistoryLength;
            yield reply;
        }
    }

    /** @param {string} model @param {InferenceOptions} options */
    buildInferenceRequest(model, options) {
        const effort = options.reasoningEffort ?? "medium";
        const modelEntry = this.availableModels.find(m => m.id === model);
        if (!modelEntry) throw new Error(`Model "${model}" not found`);
        /** @type {Record<string, any>} */
        const payload = { model, stream: true };
        if (options.temperature != null) payload.temperature = options.temperature;
        if (options.topP != null) payload.top_p = options.topP;
        if (options.topK != null) payload.top_k = options.topK;
        if (options.repetitionPenalty != null) payload.repetition_penalty = options.repetitionPenalty;
        if (options.maxTokens != null) payload.max_tokens = options.maxTokens;
        const mappedEffort = modelEntry.reasoningEffortMap?.[effort] ?? effort;
        this.setReasoningEffort(payload, mappedEffort);
        return { modelEntry, payload, mappedEffort };
    }

    /**
     * Append each assistant call and its matching tool result to the transcript.
     * Perspective lookups execute immediately. Return the pending get_next_step ID
     * so the caller can supply its instruction before asking for a constrained answer.
     * @param {Record<string, any>} lookup
     * @param {OpenAIModelEntry} modelEntry
     * @param {ChatMessage[]} history
     * @param {DEInferenceTools} tools
     * @param {{availableEmotions: string[], availableVoices: Array<{ label: string, description: string }>, languages: SpokenLanguage[], delusionTrigger?: string | null}} [priming]
     * @param {DEInferenceResponse["toolCalls"]} [toolCalls]
     */
    async requestStepInstruction(lookup, modelEntry, history, tools, priming, toolCalls) {
        const { availableEmotions, availableVoices, languages = [], delusionTrigger } = priming ?? {};
        lookup.tools = inferenceToolDefinitions(tools);
        const chooseEmotions = availableEmotions && availableEmotions.length > 1;
        const chooseVoice = availableVoices && availableVoices.length > 1;
        /** @type {Record<string, object>} */
        const properties = {};
        if (chooseEmotions) {
            const emotion = { type: "string", enum: availableEmotions };
            properties.primaryEmotion = emotion;
            properties.emotionalRange = { type: "array", items: emotion };
        }
        if (chooseVoice) {
            properties.baseVoiceLabel = {
                type: "string",
                enum: availableVoices.map(voice => voice.label),
                description: "Choose the voice that fits the situation:\n" +
                    availableVoices.map(voice => `${voice.label}: ${voice.description}`).join("\n"),
            };
        }
        if (languages.length > 1) {
            properties.language = {
                type: "string",
                enum: languages.map(language => language.name),
                description: "Choose the reply language for this turn based on the conversation, listener and character's abilities.\n" +
                    languages.map(language => `${language.name}${language.sign ? " (sign language)" : ""}: ${Math.round(language.fluency * 100)}% fluent${language.native ? " (native)" : ""}`).join("\n"),
            };
        }
        const trigger = delusionTrigger?.trim();
        if (trigger) {
            properties.delusionTriggered = {
                type: "boolean",
                description: `Return true if the current situation meets this character's delusion trigger, or false otherwise. Trigger: ${trigger}`,
            };
        }
        const required = Object.keys(properties);
        const stepTool = {
            ...nextStepTool,
            parameters: { ...nextStepTool.parameters, properties, required },
        };

        while (Object.prototype.hasOwnProperty.call(tools, stepTool.name)) stepTool.name += "_";
        lookup.tools.push({ type: "function", function: stepTool });
        lookup.tool_choice = "required";
        lookup.parallel_tool_calls = false;
        while (true) {
            lookup.messages = this.processMessagesByModel(history, modelEntry);
            const assistant = await this._chatCompletion(lookup, modelEntry);
            const calls = assistant.tool_calls;
            if (!calls?.length) throw new Error("Expected a tool call while preparing the next step.");
            history.push(assistant);
            let pendingStepId;
            /** @type {DEEmotionNames[]} */
            let emotionalRange = [];
            let primaryEmotion = availableEmotions?.[0];
            let baseVoiceLabel = availableVoices?.[0]?.label;
            let language = languages[0];
            let delusionTriggered = false;
            for (const call of calls) {
                const name = call.function.name;
                if (name === stepTool.name) {
                    if (pendingStepId) throw new Error("Duplicate get_next_step call.");
                    const args = JSON.parse(call.function.arguments);
                    if (priming && calls.length > 1) {
                        history.push({ role: "tool", tool_call_id: call.id, content: "Review all lookup results, then call get_next_step on its own." });
                        continue;
                    }
                    if (!args || typeof args !== "object" || Array.isArray(args) || Object.keys(args).some(key => !required.includes(key))) {
                        throw new Error("Unexpected arguments for get_next_step.");
                    }
                    if (chooseEmotions) {
                        if (!availableEmotions.includes(args?.primaryEmotion) || !Array.isArray(args.emotionalRange) ||
                            !args.emotionalRange.every((/** @type {string} */ value) => availableEmotions.includes(value))) {
                            throw new Error("Expected a supported primary emotion and emotional range from get_next_step.");
                        }
                        primaryEmotion = args.primaryEmotion;
                        emotionalRange = [...new Set(/** @type {DEEmotionNames[]} */(args.emotionalRange))].filter(value => value !== primaryEmotion);
                    }
                    if (chooseVoice) {
                        if (!availableVoices.some(voice => voice.label === args.baseVoiceLabel)) {
                            throw new Error("Expected an available base voice label from get_next_step.");
                        }
                        baseVoiceLabel = args.baseVoiceLabel;
                    }
                    if (languages.length > 1) {
                        const selected = languages.find(candidate => candidate.name === args.language);
                        if (!selected) throw new Error("Expected an available language from get_next_step.");
                        language = selected;
                    }
                    if (trigger) {
                        if (typeof args.delusionTriggered !== "boolean") {
                            throw new Error("Expected a boolean delusionTriggered from get_next_step.");
                        }
                        delusionTriggered = args.delusionTriggered;
                    }
                    pendingStepId = call.id;
                    continue;
                }
                const result = await executeInferenceTool(tools, call, assistant, history);
                toolCalls?.push(result.toolCall);
                if (result.interrupt) return null;
            }
            if (pendingStepId) return { id: pendingStepId, primaryEmotion, emotionalRange, baseVoiceLabel, language, delusionTriggered };
        }
    }

    /**
     * Buffers server deltas into one reply, cancelling as soon as a limit is met.
     * @param {Record<string, any>} payload
     * @param {OpenAIModelEntry} modelEntry
     * @param {(text: string) => number | null} [stopAt]
     * @returns {Promise<AssistantReply>}
     */
    async _chatCompletion(payload, modelEntry, stopAt = () => null) {
        const baseUrl = this.baseUrl;
        const headers = { ...this._authorizationHeaders(), 'Content-Type': 'application/json' };
        const controller = new AbortController();
        const response = await fetch(baseUrl + '/v1/chat/completions', {
            method: 'POST',
            headers,
            body: JSON.stringify({ ...payload, stream: true }),
            signal: controller.signal,
        });
        if (!response.ok || !response.body) {
            const errText = await response.text().catch(() => '');
            throw new Error('Chat completion request failed with HTTP ' + response.status + ': ' + errText);
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let text = '';
        let thought = '';
        const open = modelEntry.thinkingTags?.[0] || '<think>';
        const close = modelEntry.thinkingTags?.[1] || '</think>';
        let pending = '';
        let inlineThought = '';
        let insideThought = false;
        /** @type {Map<number, ToolCall>} */
        const calls = new Map();
        let finishReason = "";
        /** @type {string[]} */
        const thoughts = [];
        // A server can leave delimiters in a reasoning field or repeat the inline
        // opener. Normalize complete blocks, since a tag can span multiple deltas.
        /** @param {string} block */
        const recordThought = block => {
            while (block.trimStart().startsWith(open)) block = block.trimStart().slice(open.length);
            while (block.trimEnd().endsWith(close)) block = block.trimEnd().slice(0, -close.length);
            thoughts.push(block);
        };
        /** @param {string} part */
        const appendVisible = part => {
            text += part;
            const cutoff = stopAt(text);
            if (cutoff === null) return false;
            text = text.slice(0, cutoff);
            return true;
        };
        // Some servers keep streaming the answer in the reasoning field after
        // the closing tag. A later content field may repeat it or continue it.
        let content = "";
        /** @param {string} chunk @param {boolean} [final] */
        const consumeContent = (chunk, final = false) => {
            content += chunk;
            if (thought) {
                const boundary = (thought + content.slice(0, close.length)).indexOf(close);
                if (boundary < 0) {
                    // Wait if the closing tag could straddle the field boundary.
                    if (!final && content.length < close.length) {
                        for (let i = 0; i < close.length; i++) {
                            if (thought.endsWith(close.slice(0, i)) && close.slice(i).startsWith(content)) return false;
                        }
                    }
                    recordThought(thought);
                } else {
                    const after = boundary + close.length;
                    const answer = thought.slice(after);
                    if (!final && content.length < answer.length && answer.startsWith(content)) return false;
                    recordThought(thought.slice(0, boundary));
                    if (after > thought.length) content = content.slice(after - thought.length);
                    else if (!content.startsWith(answer)) content = answer + content;
                }
                thought = "";
            }
            // Only visible text goes through appendVisible, so a newline inside
            // reasoning cannot end a dialogue line.
            pending += content;
            content = "";
            while (pending) {
                const tag = insideThought ? close : open;
                const match = pending.indexOf(tag);
                let end = match;
                if (match < 0) {
                    // Hold only a possible delimiter prefix for the next delta.
                    let held = Math.min(tag.length - 1, pending.length);
                    while (held && !pending.endsWith(tag.slice(0, held))) held--;
                    end = pending.length - held;
                }
                const part = pending.slice(0, end);
                pending = pending.slice(match < 0 ? end : end + tag.length);
                if (insideThought) inlineThought += part;
                else if (part && appendVisible(part)) {
                    pending = '';
                    return true;
                }
                if (match < 0) break;
                if (insideThought) {
                    recordThought(inlineThought);
                    inlineThought = '';
                }
                insideThought = !insideThought;
            }
            return false;
        };
        /** @param {string} data */
        const consume = (data) => {
            if (data === '[DONE]') return true;
            const json = JSON.parse(data);
            if (json.error) {
                const err = json.error;
                const message = typeof err === 'string' ? err : (err.message || JSON.stringify(err));
                throw new Error('Chat completion returned an error: ' + message);
            }
            const choice = json.choices?.[0];
            const delta = choice?.delta;
            if (choice?.finish_reason) finishReason = choice.finish_reason;
            // Servers may split a call's name and JSON arguments across several events.
            // Keep fragments grouped by call index until the turn finishes.
            for (const part of delta?.tool_calls || []) {
                const index = part.index ?? 0;
                const call = calls.get(index) || { id: "", type: "function", function: { name: "", arguments: "" } };
                call.id += part.id || "";
                call.function.name += part.function?.name || "";
                call.function.arguments += part.function?.arguments || "";
                calls.set(index, call);
            }
            const field = modelEntry.reasoningField;
            const reasoning = (field && field !== "content" ? delta?.[field] : undefined)
                ?? delta?.reasoning_content ?? delta?.reasoning;
            if (typeof reasoning === "string") thought += reasoning;
            if (typeof delta?.content === "string" && delta.content && consumeContent(delta.content)) return true;
            return choice?.finish_reason != null;
        };
        try {
            let stopped = false;
            while (!stopped) {
                const { done, value } = await reader.read();
                buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
                // SSE events may span transport chunks and contain multiple data lines.
                let match;
                while ((match = /\r?\n\r?\n/.exec(buffer))) {
                    const event = buffer.slice(0, match.index);
                    buffer = buffer.slice(match.index + match[0].length);
                    const data = event.split(/\r?\n/).filter(line => line.startsWith('data:'))
                        .map(line => line.slice(5).replace(/^ /, '')).join('\n');
                    if (data && consume(data)) {
                        stopped = true;
                        break;
                    }
                }
                if (done) {
                    if (!stopped && buffer.trim()) {
                        const data = buffer.split(/\r?\n/).filter(line => line.startsWith('data:'))
                            .map(line => line.slice(5).replace(/^ /, '')).join('\n');
                        if (data) consume(data);
                    }
                    break;
                }
            }
        } finally {
            controller.abort();
            await reader.cancel().catch(() => { });
            reader.releaseLock();
        }
        consumeContent("", true);
        if (insideThought) throw new Error("Generation ended before the thinking block was complete.");
        if (pending) appendVisible(pending);
        /** @type {AssistantReply} */
        const reply = { role: "assistant", content: text, thoughts };
        if (calls.size) {
            if (finishReason !== "tool_calls") throw new Error("Tool call stream ended before completion.");
            reply.tool_calls = [...calls.entries()].sort(([a], [b]) => a - b).map(([, call]) => call);
            if (reply.tool_calls.some(call => !call.id || !call.function.name)) throw new Error("Incomplete streamed tool call.");
        }
        return reply;
    }

    /**
     * Hook for subclasses to attach server-specific fields to the outgoing
     * chat completion payload (for example, how GBNF grammar / guided decoding
     * is expressed, which differs between vLLM and llama.cpp).
     *
     * The base implementation is a no-op so that a plain OpenAI-compatible
     * server works without grammar support.
     *
     * @param {Record<string, any>} _payload the payload about to be sent (mutate in place)
     * @param {{ grammar?: string | null } & Record<string, any>} _deServerOptions
     * @returns {void}
     */
    addExtraOptions(_payload, _deServerOptions) {
        // no-op by default
    }

    /**
     * 
     * @param {Record<string, any>} payload
     * @param {string} effort
     */
    setReasoningEffort(payload, effort) {
        // no-op by default
    }

    async ensureInitialized() {
        if (this.connected) {
            return;
        }

        // If initialization is already in progress, wait for it rather than
        // starting a second concurrent probe.
        if (this._initializePromise) {
            await this._initializePromise;
            return;
        }

        this._initializePromise = this.initialize().finally(() => {
            this._initializePromise = null;
        });
        await this._initializePromise;
    }

    async initialize() {
        if (this.connected) {
            return;
        }

        const keys = (this.options.apiKey || '').split(',').map(key => key.trim());
        const hosts = (this.options.host || '').split(',')
            .map((host, index) => ({
                host: host.trim().replace(/\/+$/, ''),
                key: (keys.length === 1 ? keys[0] : keys[index]) ?? '',
            }))
            .filter(({ host }) => host);
        if (hosts.length === 0) hosts.push({ host: 'http://127.0.0.1:8765', key: keys[0] });
        let baseUrl = '';
        /** @type {Record<string, string>} */
        let headers = {};

        try {
            /** @type {OpenAIModelEntry[]} */
            let models = [];
            for (let i = 0; i < hosts.length; i++) {
                const { host, key } = hosts[i];
                const candidateHeaders = this._authorizationHeaders(key);
                try {
                    models = await this._fetchModels(host, candidateHeaders);
                    baseUrl = host;
                    this.selectedApiKey = key;
                    headers = candidateHeaders;
                    break;
                } catch (error) {
                    if (i === hosts.length - 1) throw error;
                }
            }
            this.baseUrl = baseUrl;
            this.availableModels = models;
            const chatModels = models.filter(model => !isNLIOnlyModel(model));
            this.selectedModel = this._selectModel(baseUrl, chatModels, this.options.model, 'default');
            this.analysisModel = this._selectModel(baseUrl, chatModels, this.options.analysisModel, 'defaultAnalysis', this.selectedModel);
            const mainCandidates = this._defaultCandidates(chatModels, this.options.model, 'default');
            const analysisCandidates = this._defaultCandidates(chatModels, this.options.analysisModel, 'defaultAnalysis');
            this.supportedLanguages = this._intersectLanguages(
                this._modelLanguages(mainCandidates),
                this._modelLanguages(this.options.analysisModel?.trim()
                    ? analysisCandidates : [...analysisCandidates, ...mainCandidates]),
            );
            const embeddingBaseUrl = (this.options.embeddingHost?.trim() || baseUrl).replace(/\/+$/, '');
            this.embeddingBaseUrl = embeddingBaseUrl;
            let embeddingModels = models;
            const embeddingHeaders = this._embeddingHeaders();
            if (embeddingBaseUrl !== baseUrl || embeddingHeaders.Authorization !== headers.Authorization) {
                embeddingModels = await this._fetchModels(embeddingBaseUrl, embeddingHeaders);
            }
            this.embeddingModelIds = embeddingModels.map(model => model.id);
            this.selectedEmbeddingModel = this._selectModel(
                this.embeddingBaseUrl,
                embeddingModels.filter(model => !isNLIOnlyModel(model)), this.options.embeddingModel, 'defaultEmbedding',
            );
        } catch (error) {
            this.reason = error instanceof Error ? error.message : String(error);
            this.triggerOnConnectionStatusChange(false, this.reason);
            throw error;
        }

        // Step 5: detect server flavour
        this.serverType = await this._detectServerType(baseUrl, headers, this.options.fallbackServerType || "unknown");

        await this._ensureGrammarAndThinking();
        try {
            await this._ensureEmbeddings();
        } catch (error) {
            this.reason = `Embedding validation failed for "${this.selectedEmbeddingModel?.id}" at ${this.embeddingBaseUrl}: ${error instanceof Error ? error.message : String(error)}`;
            this.triggerOnConnectionStatusChange(false, this.reason);
            throw new Error(this.reason);
        }

        try {
            await this._ensureNLI();
        } catch (error) {
            this.reason = `NLI validation failed at ${this.nliClassifierBaseUrl}: ${error instanceof Error ? error.message : String(error)}`;
            this.triggerOnConnectionStatusChange(false, this.reason);
            throw new Error(this.reason);
        }

        // â”€â”€ Step 6: resolve the model's context window size â”€â”€
        await this._resolveContextWindowSize(baseUrl, headers);

        this.connected = true;
        this.reason = null;
        this.triggerOnConnectionStatusChange(true);
        console.log(`InferenceServerOpenAICompatible: Connected to ${baseUrl}, server type: ${this.serverType}, context window: ${this.contextWindowSize}`);
    }

    async _ensureGrammarAndThinking() {
        // no-op by default; subclasses may override to fetch grammar and thinking metadata from the server
    }

    /**
     * Resolves the context window size of the selected model and stores it in
     * `this.contextWindowSize`. The generic implementation uses the
     * `max_model_len` field that OpenAI-compatible servers (notably vLLM)
     * expose in /v1/models. Subclasses may override to add server-specific
     * probes (e.g. llama.cpp /props) and should call super() as a fallback.
     *
     * @param {string} _baseUrl
     * @param {Record<string, string>} _headers
     * @returns {Promise<void>}
     */
    async _resolveContextWindowSize(_baseUrl, _headers) {
        if (this.selectedModel && typeof this.selectedModel.maxModelLen === 'number' && this.selectedModel.maxModelLen > 0) {
            this.contextWindowSize = this.selectedModel.maxModelLen;
        }
    }

    /**
     * Probes well-known server-specific endpoints to identify whether the
     * remote is vLLM, llama.cpp, Fireworks, or an unrecognised OpenAI-compatible server.
     *
     * @param {string} baseUrl
     * @param {Record<string, string>} headers
     * @param {"vllm" | "llama.cpp" | "fireworks" | "unknown"} fallbackServerType - If provided, this type is returned without probing.
     * @returns {Promise<"vllm" | "llama.cpp" | "fireworks" | "unknown">}
     */
    async _detectServerType(baseUrl, headers, fallbackServerType) {
        if (this._isFireworksHost(baseUrl)) {
            console.log('InferenceServerOpenAICompatible: Identified server as Fireworks');
            return 'fireworks';
        }
        // llama.cpp server exposes /props with vocab / context-window metadata.
        try {
            const r = await fetch(`${baseUrl}/props`, { headers });
            if (r.ok) {
                console.log('InferenceServerOpenAICompatible: Identified server as llama.cpp (/props endpoint present)');
                return 'llama.cpp';
            }
        } catch { /* not llama.cpp */ }

        // vLLM exposes /version.
        try {
            const r = await fetch(`${baseUrl}/version`, { headers });
            if (r.ok) {
                console.log('InferenceServerOpenAICompatible: Identified server as vLLM (/version endpoint present)');
                return 'vllm';
            }
        } catch { /* not vllm */ }

        // Add more adapters here as needed
        console.log('InferenceServerOpenAICompatible: Server type unknown');
        console.log(`InferenceServerOpenAICompatible: Using manual server type override: ${fallbackServerType}`);
        return fallbackServerType;
    }

    /** @param {string} baseUrl */
    _isFireworksHost(baseUrl) {
        return new URL(baseUrl).hostname === 'api.fireworks.ai';
    }

    /** @param {string} language */
    setLanguage(language) {
        if (this.language === language) return;
        this.language = language;
        this.connected = false;
    }

    /**
     * /de/models accepts an array or an OpenAI-style {data: [...]} list.
     * Fireworks uses /v1/models directly; its model metadata is configured manually.
     * Overrides supply metadata without adding unavailable models.
     * @param {string} baseUrl
     * @param {Record<string, string>} headers
     * @returns {Promise<OpenAIModelEntry[]>}
     */
    async _fetchModels(baseUrl, headers) {
        const endpoints = this._isFireworksHost(baseUrl) ? ['/v1/models'] : ['/de/models', '/v1/models'];
        for (const endpoint of endpoints) {
            try {
                return await this._fetchModelList(baseUrl, headers, endpoint);
            } catch (error) {
                if (endpoint === '/v1/models') throw error;
                if (endpoint === "/de/models") console.warn(`Failed to fetch models from ${endpoint}, this server must be an OpenAI default type, falling back to /v1/models:`, error);
            }
        }
        throw new Error('Unable to fetch models');
    }

    /**
     * @param {string} baseUrl
     * @param {Record<string, string>} headers
     * @param {string} endpoint
     * @param {AbortSignal} [signal]
     * @returns {Promise<OpenAIModelEntry[]>}
     */
    async _fetchModelList(baseUrl, headers, endpoint, signal) {
        const response = await fetch(`${baseUrl}${endpoint}`, { headers, signal });
        if (!response.ok) throw new Error(`Server at ${baseUrl} returned HTTP ${response.status} from ${endpoint}`);
        const json = await response.json();
        const models = Array.isArray(json) ? json : json?.data;
        if (!Array.isArray(models)) throw new Error(`Invalid model list from ${endpoint}`);
        return models.map((/** @type {any} */ model) => this._parseModel(model));
    }

    /** @param {any} model @returns {OpenAIModelEntry} */
    _parseModel(model) {
        const metadata = { ...model, ...this.options.advanced?.[model.id] };
        return {
            id: String(model.id),
            type: typeof metadata.type === 'string' ? metadata.type : null,
            nativeReasoning: typeof metadata.nativeReasoning === 'boolean' ? metadata.nativeReasoning : null,
            reasoningEffortMap: metadata.reasoningEffortMap && typeof metadata.reasoningEffortMap === 'object'
                ? Object.fromEntries(Object.entries(metadata.reasoningEffortMap).filter(([key, value]) =>
                    ['none', 'low', 'medium', 'high', 'xhigh', 'max'].includes(key) && typeof value === 'string'))
                : undefined,
            reasoningField: typeof metadata.reasoningField === 'string' ? metadata.reasoningField : null,
            thinkingTags: Array.isArray(metadata.thinkingTags) ? metadata.thinkingTags.map(String) : null,
            supportedLanguages: Array.isArray(metadata.supportedLanguages) ? metadata.supportedLanguages.map(String) : ['*'],
            default: metadata.default === true,
            defaultAnalysis: metadata.defaultAnalysis === true,
            defaultEmbedding: metadata.defaultEmbedding === true,
            defaultNLIClassifier: (metadata.defaultNLIClassifier ?? metadata.defaultEntailment) === true,
            maxModelLen: typeof model.max_model_len === 'number' ? model.max_model_len : undefined,
            ranges: typeof metadata.ranges === 'object' && metadata.ranges !== null ? metadata.ranges : undefined,
        };
    }

    getEmbeddingRanges() {
        if (!this.selectedEmbeddingModel) throw new Error("No embedding model selected");
        if (!this.selectedEmbeddingModel.ranges) throw new Error(`Embedding model "${this.selectedEmbeddingModel.id}" does not provide ranges, you might want to add them manually in Advanced Model Configuration by setting the "ranges" field for this model, ${this.selectedEmbeddingModel?.id}: { "ranges": { "one": 1, "strong": 0.7, "medium": 0.5, "weak": 0.3, "zero": 0 } }`);
        return this.selectedEmbeddingModel?.ranges;
    }

    getNLIRanges() {
        if (!this.selectedNLIClassifierModel) throw new Error("No NLI classifier model selected");
        if (!this.selectedNLIClassifierModel.ranges) throw new Error(`NLI classifier model "${this.selectedNLIClassifierModel.id}" does not provide ranges, you might want to add them manually in Advanced Model Configuration by setting the "ranges" field for this model ${this.selectedNLIClassifierModel?.id} : { "ranges": { "one": 1, "strong": 0.7, "medium": 0.5, "weak": 0.3, "zero": 0 } }`);
        return this.selectedNLIClassifierModel?.ranges;
    }

    /** @param {OpenAIModelEntry[]} models @param {string | undefined} requested @param {'default' | 'defaultAnalysis' | 'defaultEmbedding' | 'defaultNLIClassifier'} role */
    _defaultCandidates(models, requested, role) {
        if (requested?.trim()) return models.filter(model => model.id === requested.trim());
        const defaults = models.filter(model => model[role]);
        return defaults.length ? defaults : role !== 'defaultAnalysis' && models.length === 1 ? models : [];
    }

    /**
     * @param {string} endpoint
     * @param {OpenAIModelEntry[]} models
     * @param {string | undefined} requested
     * @param {'default' | 'defaultAnalysis' | 'defaultEmbedding' | 'defaultNLIClassifier'} role
     * @param {OpenAIModelEntry | null} fallback
     * @returns {OpenAIModelEntry}
     */
    _selectModel(endpoint, models, requested, role, fallback = null) {
        const candidates = this._defaultCandidates(models, requested, role);
        if (requested?.trim()) {
            if (candidates.length) return candidates[0];
            throw new Error(`Requested ${role} model "${requested.trim()}" was not found on the server. Available models: ${models.map(model => model.id).join(', ') || '(none)'}`);
        }
        const language = this.language;
        const selected = language
            ? candidates.find(model => model.supportedLanguages.includes(language))
            || candidates.find(model => model.supportedLanguages.includes('*'))
            : candidates[0];
        if (selected) return selected;
        if (fallback) return fallback;
        throw new Error(`No ${role} model found${language ? ` for language "${language}"` : ''} at endpoint ${endpoint}. Select a model or set ${role}: true in Advanced Model Configuration; available models: ${models.map(model => model.id).join(', ') || '(none)'}`);
    }

    /** @param {OpenAIModelEntry[]} models @returns {string[]} */
    _modelLanguages(models) {
        const languages = [...new Set(models.flatMap(model => model.supportedLanguages))];
        return languages.includes('*') ? ['*'] : languages;
    }

    /**
     * Intersects two supported-language lists, honouring the "*" universal
     * wildcard: a list containing "*" matches every language in the other list.
     *
     * @param {Array<string>} a
     * @param {Array<string>} b
     * @returns {Array<string>}
     */
    _intersectLanguages(a, b) {
        const aUniversal = a.includes("*");
        const bUniversal = b.includes("*");
        if (aUniversal && bUniversal) return ["*"];
        if (aUniversal) return b.slice();
        if (bUniversal) return a.slice();
        const bSet = new Set(b);
        return a.filter(lang => bSet.has(lang));
    }

    /**
     * Collects the standard OpenAI sampling options from the adapter options.
     *
     * @returns {{ temperature?: number, topP?: number, topK?: number, repetitionPenalty?: number, reasoningEffort?: "none" | "low" | "medium" | "high" | "xhigh" | "max" }} The standard OpenAI sampling options.
     */
    _standardOpenAIOptions() {
        const out = {};
        if (typeof this.options.temperature === 'number') out.temperature = this.options.temperature;
        if (typeof this.options.topP === 'number') out.topP = this.options.topP;
        if (typeof this.options.topK === 'number') out.topK = this.options.topK;
        if (typeof this.options.repetitionPenalty === 'number') out.repetitionPenalty = this.options.repetitionPenalty;
        if (typeof this.options.reasoningEffort === 'string') out.reasoningEffort = this.options.reasoningEffort;
        return out;
    }

    /**
     * Collects the analysis sampling options from the adapter options. These are
     * separate from the standard sampling options and are used for analysis /
     * questioning agent calls.
     *
     * @returns {{ temperature?: number, topP?: number, topK?: number, repetitionPenalty?: number, reasoningEffort?: "none" | "low" | "medium" | "high" | "xhigh" | "max" }} The analysis OpenAI sampling options.
     */
    _analysisOpenAIOptions() {
        const out = {};
        if (typeof this.options.analysisTemperature === 'number') out.temperature = this.options.analysisTemperature;
        if (typeof this.options.analysisTopP === 'number') out.topP = this.options.analysisTopP;
        if (typeof this.options.analysisTopK === 'number') out.topK = this.options.analysisTopK;
        if (typeof this.options.analysisRepetitionPenalty === 'number') out.repetitionPenalty = this.options.analysisRepetitionPenalty;
        if (typeof this.options.analysisReasoningEffort === 'string') out.reasoningEffort = this.options.analysisReasoningEffort;
        return out;
    }

    canCountTokens() {
        // No-op by default; subclasses may override to provide a token-counting implementation.
        return true;
    }

    /**
     * Prime the character's perspective once, then accept one fragment description
     * per next(step). Tool results and generated fragments share the same history.
     * @param {DEObject} DE
     * @param {DECompleteCharacterReference} character
     * @param {import('./base.js').StoryFragmentContext} options
     * @returns {import('./base.js').StoryFragmentGenerator}
     */
    async *inferNextStoryFragmentFor(DE, character, options) {
        await this.ensureInitialized();

        const model = this.selectedModel?.id;
        if (!model) throw new Error('Adapter is not initialized, no model selected');

        const unavailable = Object.entries(character.emotions).filter(([, definition]) => definition.unable).map(([name]) => name);
        const availableEmotions = emotions.filter(emotion => !unavailable.includes(emotion));

        const availableVoices = options.availableVoices;
        const languages = DE.stateFor[character.id].languages;

        if (!availableEmotions.length) throw new Error(`No available emotions for ${character.id}.`);
        if (!availableVoices.length) throw new Error(`No available voices for ${character.id}.`);
        const actions = options.actionsExpected.flatMap(({ action, narrativeAction }) =>
            [action, narrativeAction].filter(Boolean).map(text => `- ${text}`)
        );
        const suggestion = mergeEmotionSuggestions(options.actionsExpected, options.perspective.internalDescription.activeStates);
        const emotionGuidance = [
            suggestion.primaryEmotion && `Suggested primary emotion: ${suggestion.primaryEmotion}.`,
            suggestion.emotionalRange.length && `Suggested emotional range: ${suggestion.emotionalRange.join(", ")}.`,
        ].filter(Boolean).join(" ");

        const outstandingList = [...options.perspective.self.outstandingInfo];
        for (const char of options.perspective.perspectiveCharacters) {
            if (char.perceptionForm !== "invisible") {
                for (const info of char.outstandingInfo) {
                    if (!outstandingList.includes(info)) {
                        outstandingList.push(info);
                    }
                }
            }
        }
        for (const slot of options.perspective.ownLocation.slots) {
            if (!slot.canSeeItems) continue;
            for (const item of slot.items) {
                for (const info of item.outstandingInfo) {
                    if (!outstandingList.includes(info)) {
                        outstandingList.push(info);
                    }
                }
            }
        }

        /**
         * @param {typeof options.perceptionMessages} messages
         */
        const buildPromptWithMessages = async (messages) => {
            return await this.buildPrompt(DE, character, {
                characterRules: await Promise.all(Object.values(character.characterRules).map(rule => typeof rule.rule === "string" ? rule.rule : rule.rule({
                    char: character,
                }))),
                description: options.perspective.internalDescription.general,
                bio: options.perspective.internalDescription.bio,
                doesNotHaveAName: options.perspective.ownNameIsUnknown,
                externalDescription: options.perspective.externalDescription,
                dislikes: character.dislikes,
                likes: character.likes,
                lore: DE.world.lore ? typeof DE.world.lore === "string" ? DE.world.lore : await DE.world.lore({ char: character }) : "",
                relationships: options.perspective.internalDescription.relevantRelationshipsSummary.map(({ title, summary }) => ({ title, description: summary })),
                states: options.perspective.internalDescription.activeStates,
                worldRules: await Promise.all(Object.values(DE.worldRules).map(rule => typeof rule.rule === "string" ? rule.rule : rule.rule({
                    char: character,
                }))),
                messages: messages,
                nextMessageInstructions: [
                    `Prepare to write as ${DE.utils.templates.formatCharacterName(character)}. Use get_details_of_relationship and search_in_memory as needed to understand the situation and upcoming actions.`,
                    actions.length && "Upcoming actions for this turn:\n" + actions.join("\n"),
                    availableEmotions.length > 1 && emotionGuidance && `Strong emotional suggestion for the whole turn: ${emotionGuidance}`,
                    availableEmotions.length > 1 && "Choose the primary emotion and any distinct secondary emotions that fit the character's situation, active states and upcoming actions. Adjust suggested emotions based on discovery. An empty secondary range is fine.",
                    "Review all discovery results, then call get_next_step once.",
                ].filter(Boolean).join("\n\n"),
                narrativeEffects: options.narrativeEffects,
                mute: options.mute,
                muteReasoning: options.muteReasoning,
                additionalInjections: options.additionalInjections,
                perspective: options.perspective,
                outstandingList,
            });
        }

        const { system: systemPrompt, user: userPrompt } = await buildPromptWithMessages(options.perceptionMessages);

        if (this.canCountTokens()) {
            let tokensExhaustedApprox = 512; // initial buffer
            const contextWindowSize = this.contextWindowSize;

            // wiggle room for system prompt
            tokensExhaustedApprox += await this.countTokens(systemPrompt, model);

            if (tokensExhaustedApprox >= contextWindowSize) {
                throw new Error("System prompt is too long for the model's context window");
            }

            tokensExhaustedApprox += await this.countTokens(userPrompt, model);

            if (tokensExhaustedApprox >= contextWindowSize) {
                throw new Error("User prompt is too long for the model's context window");
            }
        }

        /** @type {ChatMessage[]} */
        const chatMessages = [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
        ];

        const inferenceOptions = { ...this._standardOpenAIOptions(), maxSafetyCharacters: 1000 };
        const lowerEffort = /** @type {const} */ ({
            none: "none", low: "none", medium: "low", high: "medium", xhigh: "high", max: "xhigh",
        });
        const fragmentOptions = { ...inferenceOptions, reasoningEffort: lowerEffort[inferenceOptions.reasoningEffort ?? "medium"] };
        const perspectiveTools = getToolsForPerspective(DE, options.perspective);
        const requestInstruction = async (priming = false) => {
            const { modelEntry, payload } = this.buildInferenceRequest(model, inferenceOptions);
            this.addExtraOptions(payload, inferenceOptions);
            const pending = await this.requestStepInstruction(payload, modelEntry, chatMessages, perspectiveTools, priming ? {
                availableEmotions, availableVoices, languages, delusionTrigger: options.delusionTrigger,
            } : undefined);
            if (!pending) throw new Error("inferNextStoryFragmentFor does not support tool interruption.");
            return pending;
        };

        // The priming request stops at the assistant's tool call. Its tool result
        // will be the instruction built from the first step the caller sends.
        const primed = await requestInstruction(true);
        const language = primed.language;
        const languageNotCommon = language && (language.sign || language.name.trim().toLowerCase() !== DE.utils.world.getCommonLanguage())
            ? language.name : null;
        const languageGuidance = language && (languageNotCommon || language.fluency < 0.9)
            ? dialogueLanguageGuidance(language, languages) : "";

        const { system: secondSystemPrompt, user: secondUserPrompt } = await buildPromptWithMessages(options.objectiveMessages);

        // rewrite the prompt to use the objective messages to continue the story
        chatMessages[0] = { role: "system", content: secondSystemPrompt };
        chatMessages[1] = { role: "user", content: secondUserPrompt };

        const selection = {
            primaryEmotion: /** @type {DEEmotionNames} */ (primed.primaryEmotion),
            emotionalRange: primed.emotionalRange,
            baseVoiceLabel: primed.baseVoiceLabel ?? availableVoices[0].label,
            language: language?.name ?? null,
            signLanguage: language?.sign ?? false,
            delusionTriggered: primed.delusionTriggered,
        };
        /** @type {string | undefined} */
        let pendingId = primed.id;
        let step = yield selection;
        let firstFragment = true;
        let warnedAboutMissingLanguage = false;
        const name = DE.utils.templates.formatCharacterName(character);
        while (step !== null) {
            if (!step) throw new Error("Send a fragment step or null after priming.");
            const dialogueStep = step.type === "dialogue" || step.type === "auditory-hallucination" ? step : null;
            const includeBeat = dialogueStep !== null && Math.random() < dialogueStep.thirdPersonBeatChance;
            const forceSounds = dialogueStep !== null && !language;
            if (forceSounds && !warnedAboutMissingLanguage) {
                console.warn(`Character ${character.id} has no available languages. Forcing sound-only dialogue this turn.`);
                warnedAboutMissingLanguage = true;
            }
            const soundOnly = forceSounds || (dialogueStep !== null && Math.random() < dialogueStep.soundsOnlyChance);
            const speaker = step.type === "auditory-hallucination" ? hallucinationSpeaker(step.voiceName) : name;
            const voice = generateGrammarForVoice(speaker,
                dialogueStep && !soundOnly ? languageNotCommon : null,
                dialogueStep?.forcedMode ?? null,
                selection.signLanguage
            );
            let instruction = await buildNextMessageInstructions(DE, character, {
                ...step,
                ...selection,
                dialoguePrefix: voice.dialoguePrefix,
                languageGuidance,
            }, includeBeat, soundOnly);
            if (firstFragment && step.type !== "thought") {
                const speech = !language ? "has no language" : selection.signLanguage ? "communicates by signing" : {
                    "physically-always": "is physically unable to speak",
                    "physically-now": "is currently physically unable to speak",
                    "physically-usually-not-now": "is usually physically unable to speak but can speak now",
                    "socially-always": "never speaks",
                    "socially-now": "is staying silent now",
                    "socially-usually-not-now": "usually stays silent but can speak now",
                    "no": "can speak",
                }[step.mute];
                const reason = step.muteReasoning ? ` (${step.muteReasoning})` : "";
                const dialogue = !language && !step.willNotGenerateDialogue ? "The character can only make nonverbal sounds"
                    : step.type === "auditory-hallucination"
                    ? `${name} will ${step.willNotGenerateDialogue ? "have no" : "have"} dialogue`
                    : step.willNotGenerateDialogue ? "There will be no dialogue" : "There will be dialogue";
                instruction = `With the selected voice "${selection.baseVoiceLabel}", ${name} ${speech}${reason}. ${dialogue} this turn.\n\n${instruction}`;
                firstFragment = false;
            }
            if (step.followingAction) {
                const heading = step.type === "auditory-hallucination" ? "Upcoming action for the listener (context only)"
                    : step.type === "thought" ? "Context for the thought only. Do not narrate or perform this action" : "IMPORTANT Advance the scene with this action";
                instruction += `\n\n# ${heading}:\n\n${step.followingAction}`;
            }
            if (pendingId) {
                chatMessages.push({ role: "tool", tool_call_id: pendingId, content: instruction });
            } else {
                chatMessages.push({ role: "user", content: instruction });
            }

            const grammar = step.type === "narration" ? voice.narrative : voice[step.type === "auditory-hallucination" ? "dialogue" : step.type];
            const padding = { narration: voice.extraCharsNarrative, dialogue: voice.extraCharsDialogue, thought: voice.extraCharsThought };
            const reply = await firstInferenceResult(this.runInference(model, chatMessages, fragmentOptions, [{
                grammar,
                maxParagraphs: 1,
                maxCharacters: 200,
                maxCharactersCutOnDot: true,
                stopAt: step.type === "thought" ? ["\n", "*"] : ["\n"],
            }]));
            const prefixLength = padding[step.type === "auditory-hallucination" ? "dialogue" : step.type];
            let content = reply.content.slice(prefixLength);
            if (forceSounds) {
                // Keep only voice tags and permitted action beats, including in the next step's history.
                const tags = content.match(/\[[^\]\n]+\]|\*[^*\n]+\*/gu) ?? [];
                content = tags.filter(tag => includeBeat || tag.startsWith("[")).join(" ") || "[pause]";
            }
            chatMessages.push(forceSounds ? { ...reply, content: reply.content.slice(0, prefixLength) + content } : reply);
            const previousAction = step.followingAction ?? null;
            if (step.type === "dialogue" || step.type === "auditory-hallucination") {
                const dialogue = {
                    language: selection.language,
                    signLanguage: selection.signLanguage,
                    objectiveFragments: await parseDialogue(DE, content, character, step.voice),
                };
                if (step.type === "auditory-hallucination") {
                    step = yield { type: "auditory-hallucination", voiceName: step.voiceName, ...dialogue, id: crypto.randomUUID() };
                } else {
                    step = yield { type: "dialogue", ...dialogue, id: crypto.randomUUID() };
                }
            } else {
                const parsed = await parseNarration(DE, content, character);
                step = yield { type: step.type, objectiveFragments: parsed, id: crypto.randomUUID(), };
            }

            pendingId = undefined;
            if (step?.followingAction != null && step.followingAction !== previousAction) {
                const lookupInstruction = "Use any perspective tools you need, then call get_next_step once for the next fragment.";
                chatMessages.push({ role: "user", content: lookupInstruction + "\n\nUpcoming action: " + step.followingAction });
                pendingId = (await requestInstruction()).id;
            }
        }
    }

    /**
     * @param {DEObject} DE
     * @param {DECompleteCharacterReference} viewpoint Character receiving this version of the message
     * @param {DECompleteCharacterReference[]} characters Relevant characters, including the viewpoint character
     * @param {Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination>} fragments
     * @param {import('./base.js').LyricismSettings} options
     */
    async applyLyricism(DE, viewpoint, characters, fragments, { lyricism, lyricalEffects, avoidWords, useWords, referAs = {} }) {
        if ((lyricism === "none" && !Object.keys(referAs).length) || !fragments.length) return fragments;

        const style = lyricism === "high"
            ? "Use lavish, florid prose, layered figurative language, bold hyperbole, and sublime or mythic imagery. Let ordinary moments take on the grandeur of a legend."
            : "Use a measured lyrical style, with rhythmic prose, vivid imagery, and restrained figurative language or hyperbole.";
        const system = [
            "You are a literary editor. Follow the editing instructions for each passage. Keep its original language, point of view, and tense unless its naming directions call for a change.",
            "Preserve the same idea, events, participants, and their relationships. Use imagery and exaggeration as figures of speech without adding story facts.",
            "Preserve every marker ID, including grouped IDs and repeated occurrences. The label after the colon may change. Follow passage-specific naming and narrative-person directions.",
            "Avoid repeating distinctive words, images, and phrasing across passages. Keep essential terms and meaning even when a word cannot be avoided.",
            "Return only the rewritten text in one paragraph, without surrounding asterisks, a heading, or commentary.",
            `For passages that request embellishment: ${style}`,
            ...lyricalEffects.map(effect => `Stylistic direction: ${effect}`),
        ];

        const wordsToUse = new Set(useWords.join(" ").toLowerCase().match(/\p{L}{4,}/gu) ?? []);
        const wordsToAvoid = new Set(avoidWords.map(word => word.toLowerCase()));
        for (const word of useWords) wordsToAvoid.delete(word.toLowerCase());

        /** @param {DEConversationMessageNarrationFragment[]} paragraph */
        const rememberWords = paragraph => {
            for (const fragment of paragraph) {
                if (typeof fragment !== "string") continue;
                for (const word of fragment.toLowerCase().match(/\p{L}{4,}/gu) ?? []) {
                    if (!basicLyricismWords.has(word) && !wordsToUse.has(word)) wordsToAvoid.add(word);
                }
            }
            return paragraph;
        };

        /**
         * @param {DEConversationMessageNarrationFragment[]} paragraph
         * @param {boolean} isBeat
         * @param {string} directions
         */
        function embellish(paragraph, isBeat, directions) {
            return rewriteParagraph(paragraph, [
                `Embellish this ${isBeat ? "dialogue beat. Keep it brief." : "narration paragraph."}`,
                directions,
                wordsToAvoid.size && `Avoid these words where possible: ${[...wordsToAvoid].join(", ")}.`,
                useWords.length && `Use these words where they fit naturally: ${useWords.join(", ")}.`,
            ].filter(Boolean).join("\n\n"));
        }

        /** @type {typeof fragments} */
        const result = [];
        /** @returns {Generator<InferenceStep, void>} */
        function* rewrite() {
            for (const fragment of fragments) {
                if (fragment.type !== "dialogue" && fragment.type !== "auditory-hallucination") {
                    const paragraph = fragment.perceivedFragments ?? fragment.objectiveFragments;
                    const directions = referenceDirections(paragraph, referAs);
                    let displayFragments = paragraph;
                    if (fragment.type === "narration" && lyricism !== "none"
                        && (directions || lyricism !== "low" || Math.random() < 0.5)) {
                        displayFragments = yield* embellish(paragraph, false, directions);
                    } else if (directions) {
                        displayFragments = yield* rewriteParagraph(paragraph, referenceOnlyInstruction + "\n" + directions);
                    }
                    if (fragment.type === "narration") rememberWords(displayFragments);
                    result.push(displayFragments === paragraph ? fragment : { ...fragment, displayFragments });
                } else {
                    /** @type {DEConversationMessageDialogueFragment[]} */
                    const displayFragments = [];
                    let changed = false;
                    for (const part of fragment.perceivedFragments ?? fragment.objectiveFragments) {
                        if (part.type === "sound") {
                            displayFragments.push(part);
                            continue;
                        }
                        const directions = referenceDirections(part.fragments, referAs);
                        let paragraph = part.fragments;
                        if (part.type === "narration" && lyricism !== "none"
                            && (directions || lyricism === "high" || (lyricism === "medium" && Math.random() < 0.5))) {
                            paragraph = yield* embellish(part.fragments, true, directions);
                        } else if (directions) {
                            paragraph = yield* rewriteParagraph(part.fragments, referenceOnlyInstruction + "\n" + directions);
                        }
                        if (part.type === "narration") rememberWords(paragraph);
                        if (paragraph !== part.fragments) changed = true;
                        displayFragments.push(paragraph === part.fragments ? part : { ...part, fragments: paragraph });
                    }
                    result.push(changed ? { ...fragment, displayFragments } : fragment);
                }
            }
        }

        const steps = rewrite();
        const first = steps.next();
        if (first.done) return fragments;
        const firstStep = first.value;
        const allSteps = (function* () {
            yield firstStep;
            yield* steps;
        })();

        const relevant = [...new Map(characters.map(character => [character.id, character])).values()];
        const references = await Promise.allSettled(relevant.map(async character => {
            const description = (await DE.utils.characterInfo.getExternalDescriptionOfCharacter(
                character, viewpoint, true, true,
            )).trim();
            return description && `${DE.utils.templates.formatCharacterName(character, viewpoint)}: ${description}`;
        }));
        const descriptions = references.flatMap(reference => reference.status === "fulfilled" && reference.value ? [reference.value] : []);
        if (descriptions.length) system.push(
            "Character appearance reference only. Use these descriptions to understand the imagery and references already in the passage. Never introduce a character or appearance detail from this list unless it is already present in the passage.",
            ...descriptions,
        );

        try {
            await this.ensureInitialized();
            const model = this.selectedModel?.id;
            if (!model) throw new Error("Adapter is not initialized, no model selected");
            for await (const _ of this.runInference(model, [{ role: "system", content: system.join("\n") }],
                this._standardOpenAIOptions(), allSteps)) {
                // Advancing the run builds the next request from the accepted rewrite.
            }
        } catch (error) {
            console.warn("Could not finish applying lyricism to narration", error);
            return result.concat(fragments.slice(result.length));
        }
        return result;
    }

    /**
     * @param {DEObject} DE
     * @param {DECompleteCharacterReference} viewpoint Character receiving this version of the message
     * @param {DECompleteCharacterReference[]} characters Relevant characters, including the viewpoint character
     * @param {Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination>} fragments
     * @param {import('./base.js').PerceptionFilterSettings} options
     */
    async applyPerceptionFilter(DE, viewpoint, characters, fragments, { perceptionEffects = [], narrationRewriteInstruction, affectDialogue = false, referAs = {} }) {
        const effects = perceptionEffects.filter(effect => effect.trim());
        if ((!effects.length && !Object.keys(referAs).length && !narrationRewriteInstruction) || !fragments.length) return fragments;

        const observer = DE.utils.templates.formatCharacterName(viewpoint, viewpoint, { type: "definite" });
        const system = [
            `Rewrite each objective passage as ${observer} perceives it. Present that experience directly in the original language, narrative person, and tense unless the passage requests a change of person.`,
            "For passages that request a perceived rewrite, let the specified perception effects determine what seems different. For passages requesting only naming changes, preserve all other details.",
            "Use the source <id:name> markers to ground the perception in the scene. You may omit repeated mentions or change whom or what the character perceives when the effect calls for it.",
            "Return only the rewritten passage in one paragraph, without a heading, enclosing asterisks, or explanation.",
            ...effects.map(effect => `Perception effect: ${effect}`),
        ];

        /** @param {string} ids @param {string} name */
        const resolvePerceivedMarker = (ids, name) => findBestIdentifier(DE, ids, name, viewpoint.id);

        /**
         * @param {DEConversationMessageNarrationFragment[]} paragraph
         * @param {string} instruction
         * @param {boolean} applyEffects
         * @returns {Generator<InferenceStep, DEConversationMessageNarrationFragment[]>}
         */
        function* perceive(paragraph, instruction, applyEffects) {
            const directions = referenceDirections(paragraph, referAs);
            if (!applyEffects && !directions) return paragraph;
            return yield* rewriteParagraph(paragraph, [applyEffects ? instruction : referenceOnlyInstruction, directions]
                .filter(Boolean).join("\n"), resolvePerceivedMarker);
        }

        /** @type {typeof fragments} */
        const result = [];
        /** @returns {Generator<InferenceStep, void>} */
        function* rewrite() {
            for (const fragment of fragments) {
                if (fragment.type !== "dialogue" && fragment.type !== "auditory-hallucination") {
                    const perceivedFragments = yield* perceive(fragment.objectiveFragments, "Describe this objective narration as perceived." + (narrationRewriteInstruction ? ` ${narrationRewriteInstruction}` : ""),
                        effects.length > 0 && fragment.type === "narration");
                    result.push(perceivedFragments === fragment.objectiveFragments ? fragment : { ...fragment, perceivedFragments });
                } else {
                    // auditory hallucinations are always preserved as-is, since they are already a perception of the character
                    if (fragment.type === "auditory-hallucination") {
                        result.push(fragment);
                        continue;
                    }

                    /** @type {DEConversationMessageDialogueFragment[]} */
                    const perceivedFragments = [];
                    let changed = false;
                    for (const part of fragment.objectiveFragments) {
                        if (part.type === "sound") {
                            perceivedFragments.push(part);
                            continue;
                        }
                        const instruction = part.type === "dialogue"
                            ? "Return the words the viewpoint character understands in this objective speech (as they perceive it)."
                            : "Describe this objective dialogue beat as perceived." + (narrationRewriteInstruction ? ` ${narrationRewriteInstruction}` : "");
                        const perceived = yield* perceive(part.fragments, instruction, effects.length > 0 && (part.type === "narration" || affectDialogue));
                        perceivedFragments.push(perceived === part.fragments ? part : { ...part, fragments: perceived });
                        if (perceived !== part.fragments) changed = true;
                    }
                    result.push(changed ? { ...fragment, perceivedFragments } : fragment);
                }
            }
        }

        const steps = rewrite();
        const first = steps.next();
        if (first.done) return fragments;
        const firstStep = first.value;
        const allSteps = (function* () {
            yield firstStep;
            yield* steps;
        })();
        try {
            await this.ensureInitialized();
            const model = this.selectedModel?.id;
            if (!model) throw new Error("Adapter is not initialized, no model selected");
            for await (const _ of this.runInference(model, [{ role: "system", content: system.join("\n") }],
                this._standardOpenAIOptions(), allSteps)) {
                // Consuming the steps assembles the perceived fragments.
            }
        } catch (error) {
            console.warn("Could not finish applying perception effects", error);
            return result.concat(fragments.slice(result.length));
        }
        return result;
    }

    /**
     * Infers the next message for a character narrative purposes
     * 
     * TODO this is missing information from perspective about surroundings, as well as other tools that fetch information from perspective and
     * memory
     * 
     * @param {DEObject} DE
     * @param {{
     *   messages: Array<{message: string, author: string, storyMaster: boolean, unprocessed: boolean}>,
     *   narrativeEffects: string[],
     *   narrationalInjections: Array<string>,
     *   paragraphs: number,
     *   relevantCharacters: Array<{
     *      character: DECompleteCharacterReference,
     *      externalDescription: string,
     *   }>,
     * }} options
     * @returns {Promise<Array<DEConversationMessageNarration>>}
     */
    async inferNextStoryFragmentForStoryMasterNarration(DE, options) {
        await this.ensureInitialized();

        const model = this.selectedModel?.id;
        if (!model) throw new Error('Adapter is not initialized, no model selected');

        const grammarInfo = generateNarrativeGrammar(options.paragraphs);
        const narrativeGrammar = grammarInfo;

        let tokensExhaustedApprox = 512; // initial buffer
        const contextWindowSize = this.contextWindowSize;

        const locationId = await DE.utils.world.currentLocation();
        if (!locationId) throw new Error("Narration requires a placed user.");
        const { system: systemPrompt, user: userPrompt } = await this.buildNarrativePrompt(DE, {
            messages: options.messages,
            narrativeEffects: options.narrativeEffects,
            narrationalInjections: options.narrationalInjections,
            relevantCharacters: options.relevantCharacters,
            locationId,
            lore: DE.world.lore ? typeof DE.world.lore === "string" ? DE.world.lore : await DE.world.lore({ char: null }) : "",
            paragraphs: options.paragraphs,
            time: DE.currentTime,
            worldRules: await Promise.all(Object.values(DE.worldRules).map(rule => typeof rule.rule === "string" ? rule.rule : rule.rule({
                char: null,
            })))
        });

        // wiggle room for system prompt
        tokensExhaustedApprox += await this.countTokens(systemPrompt, model);

        if (tokensExhaustedApprox >= contextWindowSize) {
            throw new Error("System prompt is too long for the model's context window");
        }

        tokensExhaustedApprox += await this.countTokens(userPrompt, model);

        if (tokensExhaustedApprox >= contextWindowSize) {
            throw new Error("User prompt is too long for the model's context window");
        }

        /** @type {ChatMessage[]} */
        const chatMessages = [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
        ];

        const step = {
            maxParagraphs: options.paragraphs,
            maxCharacters: 1000,
            maxCharactersCutOnDot: false,
            stopAt: [],
            stopAfter: [],
            grammar: narrativeGrammar || undefined,
        };

        const result = await firstInferenceResult(this.runInference(model, chatMessages, { ...this._standardOpenAIOptions(), maxSafetyCharacters: 1500 }, [step]));
        const narrationsGenerated = result.content.split(/\n+/).filter(line => line.trim().length > 0);
        const parsed = await Promise.all(narrationsGenerated.map(paragraph => parseNarration(DE, paragraph, null)));

        return parsed.map(narration => ({
            type: "narration",
            objectiveFragments: narration,
            id: crypto.randomUUID(),
        }));
    }

    /**
     * Each generator owns its conversation. Questions append turns by default;
     * passing newSession: true with a question resets to the initial context.
     *
     * @param {string} gear the gear that is running this questioning agent
     * @param {{
     *   system: string,
     *   contextInfoBefore: string|null,
     *   messages: Array<{message: string, author: string, storyMaster: boolean, unprocessed: boolean}>,
     *   contextInfoAfter: string|null,
     *   remarkUnprocessedMessagesForAnalysis?: boolean,
     *   tools?: DEInferenceTools,
     * }} options
     * @returns {DEQuestionAgentGeneratorResponse}
     */
    async *runQuestioningCustomAgentOn(gear, options) {
        const { system, contextInfoBefore, messages, contextInfoAfter, remarkUnprocessedMessagesForAnalysis } = options;

        await this.ensureInitialized();

        const model = this.analysisModel?.id;
        if (!model) throw new Error('Adapter is not initialized, no analysis model selected');
        const standardOpenAIOptions = this._analysisOpenAIOptions();

        const before = (contextInfoBefore || "") + (contextInfoBefore ? "\n" : "");
        const after = (contextInfoAfter ? "\n" + contextInfoAfter : "");

        // Prepare the context once, for the first user turn of each conversation.
        let userTrail;

        if (messages.length) {
            if (!remarkUnprocessedMessagesForAnalysis) {
                const messagesFormatted = messages.map(m => m.message).join("\n\n");
                const story = messagesFormatted ? `# Story to Analyze:\n\n${messagesFormatted}\n\n` : "";
                userTrail = before + story + after;
            } else {
                // The latest fragment consists of the trailing unprocessed messages.
                let firstCurrentMessageIndex = messages.length;
                while (firstCurrentMessageIndex > 0 && messages[firstCurrentMessageIndex - 1].unprocessed) {
                    firstCurrentMessageIndex--;
                }
                const lastMessage = messages.slice(firstCurrentMessageIndex);
                const restMessages = messages.slice(0, firstCurrentMessageIndex);
                const restMessagesFormatted = restMessages.map(m => m.message).join("\n\n");
                const lastMessageFormatted = lastMessage.map(m => m.message).join("\n\n");

                if (restMessages.length > 0) {
                    userTrail = before + "# Previous Story:\n" + restMessagesFormatted + "\n\n# Last Story Fragment to Analyze (This is what is relevant):\n" + lastMessageFormatted + after;
                } else {
                    userTrail = before + "# Last Story Fragment to Analyze (This is what is relevant):\n" + lastMessageFormatted + after;
                }
            }
        } else {
            userTrail = before;
            if (!userTrail.endsWith("\n")) userTrail += "\n\n";
            userTrail += after;
        }

        /** @type {ChatMessage[]} */
        const conversation = [{ role: "system", content: system }];
        const preparedContext = userTrail.trimEnd();

        let nextQuestion = yield { text: "ready", thoughts: [], warnings: [], toolCalls: [], interrupted: false };
        while (nextQuestion !== null) {
            if (typeof nextQuestion === "undefined") {
                console.error("Questioning agent received undefined, treating an invalid ready signal");
                nextQuestion = yield { text: "ready", thoughts: [], warnings: [], toolCalls: [], interrupted: false };
                continue;
            }

            const questionText =
                (nextQuestion.contextInfo ? nextQuestion.contextInfo + "\n\n" : "") +
                "# Question:\n\n" + nextQuestion.nextQuestion +
                (nextQuestion.instructions ? ("\n\n# Instructions:\n\n" + nextQuestion.instructions) : "");

            if (nextQuestion.newSession === true) conversation.length = 1;

            // Keep previous turns unchanged for server prefix-cache reuse. Chat
            // completions still needs the full history on every HTTP request;
            // actual KV-cache retention is controlled by the server.
            /** @type {ChatMessage[]} */
            const chatMessages = [
                ...conversation,
                { role: "user", content: (conversation.length === 1 ? preparedContext + "\n\n" : "") + questionText },
            ];

            const step = {
                maxParagraphs: nextQuestion.maxParagraphs,
                maxCharacters: nextQuestion.maxCharacters,
                maxCharactersCutOnDot: nextQuestion.maxCharactersCutOnDot || false,
                stopAt: nextQuestion.stopAt,
                stopAfter: nextQuestion.stopAfter,
                grammar: nextQuestion.grammar || undefined,
            };
            const inferenceOptions = {
                ...standardOpenAIOptions,
                gear,
                maxSafetyCharacters: nextQuestion.maxSafetyCharacters,
                reasoningEffort: nextQuestion.reasoningEffort ?? standardOpenAIOptions.reasoningEffort,
            };

            console.log("Asking question :", nextQuestion.nextQuestion);

            /** @type {DEInferenceResponse["toolCalls"]} */
            const toolCalls = [];
            const tools = options.tools;
            let answer;
            let interrupted = false;
            if (tools && Object.keys(tools).length) {
                const { payload, modelEntry } = this.buildInferenceRequest(model, inferenceOptions);
                this.addExtraOptions(payload, inferenceOptions);
                if (step.grammar) {
                    // Constrained decoding applies only after the model finishes its lookups.
                    const pending = await this.requestStepInstruction(payload, modelEntry, chatMessages, tools, undefined, toolCalls);
                    if (pending) {
                        chatMessages.push({ role: "tool", tool_call_id: pending.id, content: "Answer the question using the requested format." });
                    } else {
                        interrupted = true;
                    }
                } else {
                    payload.tools = inferenceToolDefinitions(tools);
                    while (!interrupted) {
                        payload.messages = this.processMessagesByModel(chatMessages, modelEntry);
                        const reply = await this._chatCompletion(payload, modelEntry);
                        if (!reply.tool_calls?.length) {
                            // A tool-call turn can also contain text. Apply cutoffs only to the final answer.
                            const cutoff = responseCutoff(reply.content, step, inferenceOptions.maxSafetyCharacters ?? 0);
                            if (cutoff !== null) {
                                reply.content = reply.content.slice(0, cutoff);
                            }
                            answer = reply;
                            break;
                        }
                        chatMessages.push(reply);
                        for (const call of reply.tool_calls) {
                            const result = await executeInferenceTool(tools, call, reply, chatMessages);
                            toolCalls.push(result.toolCall);
                            if (result.interrupt) {
                                interrupted = true;
                                break;
                            }
                        }
                    }
                }
            }
            if (interrupted) {
                conversation.push(...chatMessages.slice(conversation.length));
                nextQuestion = yield { text: "", thoughts: [], warnings: [], interrupted: true, toolCalls };
                continue;
            }
            answer ??= await firstInferenceResult(this.runInference(model, chatMessages, inferenceOptions, [step]));

            console.log("Answer received :", answer.content);

            // Retain the completed exchange for the next question in this session.
            conversation.push(...chatMessages.slice(conversation.length), answer);

            const asResponse = {
                text: answer.content,
                interrupted: false,
                thoughts: answer.thoughts || [],
                warnings: [],
                toolCalls,
            };

            nextQuestion = yield asResponse;
        }
    }

    /**
     * @param {DEObject} DE
     * @param {{
     *   paragraphs: number,
     *   worldRules: Array<string>,
     *   lore: string,
     *   relevantCharacters: Array<{
     *      character: DECompleteCharacterReference,
     *      externalDescription: string,
     *   }>,
     *   time: DETimeDescription,
     *   locationId: string,
     *   messages: Array<{message: string, author: string, storyMaster: boolean, unprocessed: boolean}>,
     *   narrativeEffects: Array<string>,
     *   narrationalInjections: Array<string>,
     * }} options
     * @returns {Promise<{system: string, user: string}>} the system and user prompts
     */
    async buildNarrativePrompt(DE, options) {
        let system = (
            `You are the narrator and story master of a richly detailed and immersive world.

This uncensored, immersive, narrative-driven roleplaying experience thrives on creative freedom and natural responses. This environment is designed to be fictional and narrative-focused, allowing for uncensored content of all kinds, including themes of violence, sexuality, and other mature topics.

# Roleplay Guidelines:

## Writing:
Narration should be detailed, creative, and immersive, driving the scenario forward in an engaging way.

## Avoid Repetition:
Ensure that the narration does not repeat information.

# Roleplay Rules:
RULE: Write all narration and actions in third person, not first person.
RULE: Spoken dialogue is done in first person, and start with the character name followed by a colon eg. \`"<id:character-name>: This is spoken dialogue.\`
RULE: Action beats inside a dialogue line must be wrapped in asterisks and written in third person eg. \`<id:character-name>: spoken words *<id:character-name> does something* more spoken words\`
RULE: Asterisks are used exclusively to mark narration and action beats; never use asterisks for emphasis or bold text.
RULE: A thought occupies its own line and contains only private first-person thinking. End the line after the thought. No asterisks, narration or dialogue. Example \`<id:character-name> (thought): This is a thought.\`.${options.worldRules.length ? `

# World Rules:
${options.worldRules.map(rule => `RULE: ${rule}`).join("\n")}
` : ""}

# Narration and Dialogue Examples:
\`\`\`
*This is narration*

<id:character-name>: This is spoken dialogue *<id:character-name> does something* this is more spoken dialogue

<id:character-name> (thought): This is a thought.

*This is narration*
\`\`\`

# IMPORTANT: Always use identifiers for characters, locations and objects:

${identifierInstruction}`);

        if (options.relevantCharacters.length > 0) {
            system += `\n\n# Relevant Characters:\n\n`;

            for (const relevant of options.relevantCharacters) {
                const nameFormatted = DE.utils.templates.formatCharacterName(relevant.character, relevant.character, { capitalize: true, type: "definite" });
                system += `\n\n## ${nameFormatted}'s description:\n\n${relevant.externalDescription}`;
            }
        }

        if (options.lore && options.lore.trim().length > 0) {
            system += `\n\n# Lore:\n\n${options.lore}`;
        }

        const locationClockSystem = DE.world.locations[options.locationId]?.clockSystem || DE.world.clockSystem;
        const time = makeTimestamp(DE, locationClockSystem, options.time, false);
        const timeOfDay = locationClockSystem?.formatTimeOfTheDay(options.time.time);

        system += `\n\n# Time:\n\nThe current exact time is ${time}, do not assume that the characters know this.`;
        if (timeOfDay) system += `\nThe local time of day is ${timeOfDay}.`;

        const locationId = options.locationId;
        const loc = DE.world.locations[locationId];

        const locationDescription = typeof loc.description === "function" ? await loc.description({ char: null }) : loc.description;
        const locationName = loc.name;

        system += `\n\n# Location:\n\nwe are currently narrating at <${options.locationId}:${locationName}>. ${locationDescription}`;

        let user = `# Story To Continue:`;
        for (const msg of options.messages) {
            // author and storymaster are irrelevant
            // this already contains all the formatting too
            user += `\n\n${msg.message}`;
        }

        const weatherSystem = getWeatherSystemForLocationAndWeather(DE, options.locationId, null);
        if (weatherSystem) {
            user += `\n- The current weather at <${options.locationId}:${locationName}> is ${weatherSystem.name}.`;
        }

        if (options.narrativeEffects.length > 0 || options.narrationalInjections.length > 0) {
            user += `\n\n# When narrating ENSURE that:\n`;
        }
        for (const effect of options.narrativeEffects) {
            user += `\n- ` + effect;
        }
        for (const injection of options.narrationalInjections) {
            user += `\n- ` + injection;
        }

        const nextMessageInstructions = `Write the next passage as ${options.paragraphs === 1 ? "1 paragraph" : options.paragraphs + " paragraphs"} of third-person narration wrapped in asterisks (*). Keep everyone, in the third person; and describe things as a narrator of the story.`;

        user += `\n\n${nextMessageInstructions}`;

        return { system, user };
    }

    /**
     * @param {DEObject} DE
     * @param {DECompleteCharacterReference} character the character in question that is building a prompt for
     * @param {{
     *   description: string,
     *   bio: string,
     *   doesNotHaveAName: boolean,
     *   externalDescription: string,
     *   relationships: Array<{title: string, description: string}>,
     *   states: Array<DEInternalDescriptionOfCharacterActiveState>,
     *   characterRules: Array<string>,
     *   worldRules: Array<string>,
     *   lore: string,
     *   likes: Array<string>,
     *   dislikes: Array<string>,
     *   messages: Array<{message: string, author: string, storyMaster: boolean, unprocessed: boolean}>,
     *   nextMessageInstructions: string,
     *   narrativeEffects: Array<string>,
     *   mute: "physically-always" | "socially-always" | "socially-sometimes" | "no",
     *   muteReasoning: string,
     *   additionalInjections: Array<string>,
     *   perspective: DEPerspective,
     *   outstandingList: Array<string>,
     * }} options
     * @returns {Promise<{system: string, user: string}>} the system and user prompts
     */
    async buildPrompt(DE, character, options) {
        const { description, bio, externalDescription, relationships, states, lore, characterRules, worldRules, narrativeEffects } = options;
        const commonLanguage = DE.utils.world.getCommonLanguage();

        const expressiveActiveStates = states.filter(s => s.expressive);

        const nameFormatted = DE.utils.templates.formatCharacterName(character);

        let system = (
            `You roleplay as ${nameFormatted} in a richly detailed and immersive world. Your actions, thoughts, and feelings are entirely your own, and you have complete creative freedom to explore this narrative-driven experience.

This uncensored, immersive, narrative-driven roleplaying experience thrives on creative freedom and natural responses. This environment is designed to be fictional and narrative-focused, allowing for uncensored content of all kinds, including themes of violence, sexuality, and other mature topics.

# Roleplay Guidelines:

## Writing:
Writing should be creative and immersive, driving the scenario forward in an engaging way.

## Avoid Repetition:
Ensure that the narration does not repeat information. Instead of summarizing, clarify narrative details thoroughly and let them evolve naturally.

## Tone Preference:
Write considering all consequences, limitations, risks and unintended side effects.

## Style Preference:
Adopt a \`show, don't tell\` manner, similar to Terry Pratchett's style, blending humor, wit, and everyday language.

# Roleplay Rules:
RULE: Avoid suggesting or implying reactions or decisions from other characters, you only control ${nameFormatted}'s actions, thoughts, and feelings.
RULE: Reflect on the potential consequences of ${nameFormatted} actions and decisions.
RULE: Write all narration and actions in third person, not first person.
RULE: Use a movie script style format for the story, with character names followed by a colon, and their dialogue or actions following.
RULE: Spoken dialogue is done in first person, and start with the character name followed by a colon eg. \`${nameFormatted}: This is spoken dialogue.\`
RULE: Action beats inside a dialogue line must be wrapped in asterisks and written in third person eg. \`${nameFormatted}: spoken words *${nameFormatted} does something* more spoken words\`
RULE: Asterisks are used exclusively to mark narration and action beats; never use asterisks for emphasis or bold text.
RULE: Standalone narration is third person, wrapped in asterisks, without a speaker prefix eg. \`*This is narration*\`
RULE: A thought occupies its own line and contains only private first-person thinking. End the line after the thought. No asterisks, narration or dialogue. Example \`${nameFormatted} (thought): This is a thought.\`.${characterRules.length ? `

# ${nameFormatted} Rules:
${characterRules.map(rule => `RULE: ${rule}`).join("\n")}
` : ""}${worldRules.length ? `

# World Rules:
${worldRules.map(rule => `RULE: ${rule}`).join("\n")}
` : ""}${options.likes.length > 0 ? `\n\n# ${nameFormatted} Likes:\n\n` +
                options.likes.map(like => `- ${like}`).join("\n") : ""}${options.dislikes.length > 0 ? `\n\n# ${nameFormatted} Dislikes:\n\n` +
                    options.dislikes.map(dislike => `- ${dislike}`).join("\n") : ""}

# Narration and Dialogue:

${commonLanguage ? "The common language of the world is " + commonLanguage + ". Unless otherwise specified all spoken dialogue occurs in this language." : "The world has many diverse and rich languages. All spoken dialogue must specify the language being spoken."}

Note that all dialogue must be written in english, regardless of the language being spoken.

## Examples:
\`\`\`
*This is narration*

${DE.utils.templates.formatCharacterName(character)} ${commonLanguage ? "" : " (in the language: english)"}: This is spoken dialogue *${DE.utils.templates.formatCharacterName(character)} does something* this is more spoken dialogue

${DE.utils.templates.formatCharacterName(character)} (thought): This is a thought.

*This is narration*
\`\`\`

# IMPORTANT: Always use identifiers for characters, locations and objects:

${identifierInstruction}`);

        if (externalDescription && externalDescription.trim().length > 0) {
            system += `\n\n# ${nameFormatted}'s External Description:\n\n${externalDescription}`;
        }

        if (bio && bio.trim().length > 0) {
            system += `\n\n# ${nameFormatted}'s Biography:\n\n${bio}`;
        }

        if (options.doesNotHaveAName) {
            system += `\n\n# ${nameFormatted}'s Name:\n\n${nameFormatted} does not have a name that they are aware of or that they can remember.`;
        }

        if (description && description.trim().length > 0) {
            system += `\n\n# ${nameFormatted}'s Description:\n\n${description}`;
        }

        if (relationships.length > 0) {
            system += `\n\n# ${nameFormatted}'s Currently Most Relevant Relationships Summaries:`;
            for (const relationship of relationships) {
                system += `\n\n## ` + relationship.title + `\n\n` + relationship.description;
            }
        }

        if (lore && lore.trim().length > 0) {
            system += `\n\n# Lore:\n\n${lore}`;
        }

        const locationClockSystem = DE.world.locations[options.perspective.ownLocation.locationId]?.clockSystem || DE.world.clockSystem;
        const time = makeTimestamp(DE, locationClockSystem, options.perspective.timeOfPerspective, false);

        system += `\n\n# Time:\n\nThe current exact time is ${time}, ${nameFormatted} needs to see it in a clock or remember from memory to know it.`;
        if (options.perspective.formattedTimeOfTheDay) {
            system += `\nThe local time of day is ${options.perspective.formattedTimeOfTheDay}.`;
        }

        const locationName = options.perspective.ownLocationName;
        const locationDescription = options.perspective.ownLocation.description;

        const locationSlotName = options.perspective.ownLocationSlotName;
        const locationSlotDescription = options.perspective.ownLocation.slots.find(s => s.slotId === options.perspective.ownLocationSlotId)?.description || "";

        system += `\n\n# Location:\n\n${nameFormatted} is currently in <${options.perspective.ownLocation.locationId}:${locationName}>. ${locationDescription}\n\nSpecifically at <${options.perspective.ownLocationSlotId}:${locationSlotName}>: ${locationSlotDescription}`;

        let user = `# Story To Continue:`;
        for (const msg of options.messages) {
            // author and storymaster are irrelevant
            // this already contains all the formatting too
            user += `\n\n${msg.message}`;
        }

        user += `\n\n# Keep in mind:\n`;
        for (const state of expressiveActiveStates) {
            user += `\n- ` + `${nameFormatted} is ` + state.expressive + (state.injection ? `: ` + state.injection : ``);
        }
        const reason = options.muteReasoning ? `, reason: ${options.muteReasoning}` : "";
        if (options.mute !== "no") {
            user += "\n- Preliminary speech guidance pending voice selection:";
            if (options.mute === "physically-always") {
                user += `\n- ${nameFormatted} is mute and cannot speak.`;
            } else if (options.mute === "socially-always") {
                user += `\n- ${nameFormatted} does not speak${reason}.`;
            } else if (options.mute === "socially-sometimes") {
                user += `\n- ${nameFormatted} sometimes does not speak${reason}, but is able to speak now.`;
            } else {
                console.error(`Unknown mute option: ${options.mute}`);
            }
        }

        if (character.blindness === "full") {
            user += `\n- ${nameFormatted} is blind and cannot see.`;
        } else if (character.blindness === "partial-bad") {
            user += `\n- ${nameFormatted} is partially blind and has limited vision.`;
        } else if (character.blindness === "partial-good") {
            user += `\n- ${nameFormatted} is partially blind but still can make some details.`;
        }
        if (options.additionalInjections && options.additionalInjections.length > 0) {
            for (const injection of options.additionalInjections) {
                user += `\n- ${injection}`;
            }
        }

        const weatherLike = await whatIsWeatherLikeForCharacter(DE, character);
        if (weatherLike) {
            user += `\n- ${weatherLike}.`;
        }

        if (character.canReadThoughts) {
            user += `\n- ${nameFormatted} can read the thoughts of other characters as they are a psychic.`;
        }

        /**
         * @type {Record<string, DEItemInPerspective[]>}
         */
        const allClocksAndCalendars = {};

        /**
         * @param {DEItemInPerspective[]} items 
         */
        const findClocks = (items) => {
            for (const item of items) {
                if (item.otherProperties && (item.otherProperties.isClock || item.otherProperties.isCalendar)) {
                    const locationForClockSystem = item.otherProperties.clockOrCalendarClockSystemFromLocation || options.perspective.ownLocation.locationId;
                    const locationClockSystem = DE.world.locations[locationForClockSystem]?.clockSystem ||
                        DE.world.locations[options.perspective.ownLocation.locationId]?.clockSystem || DE.world.clockSystem;
                    const timeFromClock = makeTimestamp(
                        DE,
                        locationClockSystem,
                        item.otherProperties.clockOrCalendarStuckAt || options.perspective.timeOfPerspective,
                        false,
                        {
                            clockType: item.otherProperties.isClock || "no",
                            calendarType: item.otherProperties.isCalendar || "no",
                        }
                    );

                    allClocksAndCalendars[timeFromClock] = allClocksAndCalendars[timeFromClock] || [];
                    allClocksAndCalendars[timeFromClock].push(item);
                }
                if (item.containing) {
                    findClocks(item.containing);
                }
                if (item.ontop) {
                    findClocks(item.ontop);
                }
            }
        }

        for (const slot of options.perspective.ownLocation.slots) {
            findClocks(slot.items);
        }
        for (const character of options.perspective.perspectiveCharacters) {
            if (character.perceptionForm !== "invisible") {
                findClocks(character.wearingItems);
                findClocks(character.carryingItems);
            }
        }

        let hasClock = false;
        let hasCalendar = false;
        for (const clockTime in allClocksAndCalendars) {
            const deviceList = allClocksAndCalendars[clockTime];
            const firstDevice = deviceList[0];
            if (!firstDevice) {
                continue;
            }
            hasClock = !!firstDevice.otherProperties?.isClock;
            hasCalendar = !!firstDevice.otherProperties?.isCalendar;
            const giveThe = firstDevice.otherProperties?.isClock && firstDevice.otherProperties?.isCalendar ? "the time and date" : firstDevice.otherProperties?.isClock ? "the time" : "the date";
            user += `\n- The following devices are visible/accessible to ${nameFormatted} and give ${giveThe} of "${clockTime}": ${deviceList.map(c => "<" + c.ids.map(id => id).join(",") + ":" + c.name + ">").join(" ")}; `;
        }

        if (!hasClock) {
            user += `\n- ${nameFormatted} does not have any clocks visible/accessible to them, so they must rely on their own memory or perception to determine the current time.`;
        }

        if (!hasCalendar) {
            user += `\n- ${nameFormatted} does not have any calendars visible/accessible to them, so they must rely on their own memory or perception to determine the current date.`;
        }

        if (options.outstandingList && options.outstandingList.length > 0) {
            for (const outstanding of options.outstandingList) {
                user += `\n- ${outstanding}`;
            }
        }

        if (narrativeEffects.length > 0) {
            user += `\n\n# When narrating ENSURE that:\n`;
        }
        for (const effect of narrativeEffects) {
            user += `\n- ` + effect;
        }

        // TODO we should have item interactions eg. right now clocks and calendars are native, but who knows what other items might do
        // so we whould grab all perspective items, and check if they have any information extra added, because items are serializable, we need to use something
        // like class or something to grab some general DE item interaction manager that adds extra information to the prompt

        user += `\n\n${options.nextMessageInstructions}`;

        return { system, user };
    }

    /**
     * @param {string} description
     * @param {string[]} rules
     * @param {string[]|string|null} characterDescriptions
     * @returns string
     */
    buildSystemPromptForQuestioningAgent(description, rules, characterDescriptions) {
        let value = (
            description
        );

        if (rules.length > 0) {
            value += `\n\n# Rules:\n`;
        }
        for (const rule of rules) {
            value += `\nRule: ` + rule;
        }

        if (characterDescriptions) {
            if (Array.isArray(characterDescriptions)) {
                value += `\n\n# Character Descriptions:\n\n` + characterDescriptions.join("\n\n");
            } else {
                value += `\n\n# Character Description:\n\n` + characterDescriptions;
            }
        }

        return value;
    }

    /** @returns {Record<string, string>} */
    _authorizationHeaders(apiKey = this.selectedApiKey) {
        return apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
    }

    /** @returns {Record<string, string>} */
    _embeddingHeaders() {
        const key = this.options.embeddingApiKey?.trim() ||
            (this.embeddingBaseUrl === this.baseUrl ? this.selectedApiKey : '');
        return this._authorizationHeaders(key);
    }

    async _ensureEmbeddings() {
        const model = this.selectedEmbeddingModel;
        this.getEmbeddingRanges();
        if (!model) throw new Error('No embedding model selected.');
        const fingerprint = 'indexed-finite-vector-batch-v1';
        if (await accessValidationCache(this.embeddingBaseUrl, model.id, fingerprint, false, 'embedding')) return;
        await this._requestEmbedding(['The door is open.', 'A book is on the table.']);
        await accessValidationCache(this.embeddingBaseUrl, model.id, fingerprint, true, 'embedding');
    }

    /** @param {string[]} text @param {AbortSignal} [signal] @returns {Promise<number[][]>} */
    async _requestEmbedding(text, signal) {
        if (!this.embeddingBaseUrl || !this.selectedEmbeddingModel) throw new Error('No embedding model selected.');
        const response = await fetch(`${this.embeddingBaseUrl}/v1/embeddings`, {
            method: 'POST',
            signal,
            headers: { ...this._embeddingHeaders(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ model: this.selectedEmbeddingModel.id, input: text }),
        });
        if (!response.ok) throw new Error(`Embedding request failed with HTTP ${response.status}`);
        const results = (await response.json())?.data;
        if (!Array.isArray(results) || results.length !== text.length) {
            throw new Error('Expected one embedding result per input text.');
        }
        /** @type {number[][]} */
        const vectors = new Array(text.length);
        for (const result of results) {
            const index = result?.index;
            const vector = result?.embedding;
            if (!Number.isInteger(index) || index < 0 || index >= text.length || vectors[index] !== undefined) {
                throw new Error('Expected each embedding result to have a unique input index.');
            }
            if (!Array.isArray(vector) || !vector.length || !vector.every(Number.isFinite)) {
                throw new Error('Expected a nonempty embedding vector of finite numbers.');
            }
            vectors[index] = vector;
        }
        return vectors;
    }

    /** @param {string[]} text @param {AbortSignal} [signal] @returns {Promise<number[][]>} */
    async getEmbeddingFor(text, signal) {
        if (text.length === 0) return [];
        await this.ensureInitialized();
        return this._requestEmbedding(text, signal);
    }

    getEmbeddingModelName() {
        return this.selectedEmbeddingModel?.id || null;
    }

    /** @returns {Record<string, string>} */
    _nliHeaders() {
        const key = this.options.nliClassifierApiKey?.trim() ||
            (this.nliClassifierBaseUrl === this.baseUrl ? this.selectedApiKey : '');
        return this._authorizationHeaders(key);
    }

    async _ensureNLI() {
        this.selectedNLIClassifierModel = null;
        this.nliModelIds = [];
        if (!this.baseUrl) throw new Error('No inference host selected.');
        const configuredHost = this.options.nliClassifierHost?.trim();
        const requested = this.options.nliClassifierModel?.trim();
        const explicitlyConfigured = !!(configuredHost || requested || this.options.nliClassifierApiKey?.trim());
        this.nliClassifierBaseUrl = (configuredHost || this.baseUrl).replace(/\/+$/, '');

        const isNLIModel = (/** @type {OpenAIModelEntry} */ model) => model.type === 'nli' || model.defaultNLIClassifier;
        const advertisedOnMainHost = this.nliClassifierBaseUrl === this.baseUrl && this.availableModels.some(isNLIModel);
        let models;
        try {
            models = await this._fetchModelList(
                this.nliClassifierBaseUrl, this._nliHeaders(), '/de/models', AbortSignal.timeout(5000),
            );
        } catch (error) {
            if (explicitlyConfigured || advertisedOnMainHost) throw error;
            // An ordinary OpenAI-compatible host is allowed to lack DreamServer's NLI extension.
            return;
        }
        const nliModels = models.filter(isNLIModel);
        // A separate classifier host may expose a bare model list. A shared host must
        // advertise the role unless the user explicitly names the model to try.
        const separateHost = this.nliClassifierBaseUrl !== this.baseUrl;
        const candidates = requested || (separateHost && nliModels.length === 0) ? models : nliModels;
        this.nliModelIds = candidates.map(model => model.id);
        if (!explicitlyConfigured && !nliModels.some(model => !this.language ||
            model.supportedLanguages.includes(this.language) || model.supportedLanguages.includes('*'))) return;

        const model = this._selectModel(this.nliClassifierBaseUrl, candidates, requested, 'defaultNLIClassifier');
        this.selectedNLIClassifierModel = model;

        this.getNLIRanges();

        const fingerprint = 'directional-scores-v2';
        if (await accessValidationCache(this.nliClassifierBaseUrl, model.id, fingerprint, false, 'nli')) return;
        await this._requestNLI('The door is open.', ['The door is closed.', 'The door is open.'], 'only', AbortSignal.timeout(15000));
        await accessValidationCache(this.nliClassifierBaseUrl, model.id, fingerprint, true, 'nli');
    }

    /**
     * @param {string} premise
     * @param {string[]} hypotheses
     * @param {import("./base.js").NLIReverseMode} calculateReverses
     * @param {AbortSignal} [signal]
     * @returns {Promise<NLIResult[]>}
     */
    async _requestNLI(premise, hypotheses, calculateReverses, signal) {
        if (!this.nliClassifierBaseUrl || !this.selectedNLIClassifierModel) throw new Error('No NLI classifier model selected.');
        const response = await fetch(`${this.nliClassifierBaseUrl}/de/entailment`, {
            method: 'POST',
            headers: { ...this._nliHeaders(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ model: this.selectedNLIClassifierModel.id, premise, hypotheses, calculateReverses }),
            signal,
        });
        if (!response.ok) throw new Error(`NLI request failed with HTTP ${response.status}`);
        const results = (await response.json())?.results;
        const scoreFields = calculateReverses === 'only' ? [] : ['contradiction', 'entailment', 'neutral'];
        if (calculateReverses !== 'no') scoreFields.push('reverseContradiction', 'reverseEntailment', 'reverseNeutral');
        if (!Array.isArray(results) || results.length !== hypotheses.length || !results.every(
            (result, index) => result?.index === index && scoreFields.every(field => {
                const score = result[field];
                return Number.isFinite(score) && score >= 0 && score <= 1;
            }),
        )) {
            throw new Error(`Expected one ordered NLI result per comparison, each with ${scoreFields.length} scores between 0 and 1.`);
        }
        return results;
    }

    /**
     * @param {string} premise
     * @param {string[]} hypotheses
     * @param {import("./base.js").NLIReverseMode} [calculateReverses]
     * @returns {Promise<NLIResult[]>}
     */
    async getNLIFor(premise, hypotheses, calculateReverses = "no") {
        await this.ensureInitialized();
        return this._requestNLI(premise, hypotheses, calculateReverses);
    }
}
