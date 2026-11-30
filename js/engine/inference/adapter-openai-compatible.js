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
import { whatIsWeatherLikeForCharacter } from '../util/character-info.js';
import { makeTimestamp } from '../util/messages.js';
import { getWeatherSystemForLocationAndWeather } from '../util/world.js';
import { getToolsForPerspective, nextStepTool } from './tools.js';

const DUMMY_SENTENCES = [
    "The wind carried whispers of forgotten names across the empty plaza.",
    "She tilted her head, weighing the silence as if it were a coin.",
    "Rain tapped against the window in a rhythm only the lonely understood.",
    "He laughed, and for a moment the room felt warmer than it had any right to be.",
    "The map was wrong, but the road kept going anyway.",
    "Somewhere beyond the trees, a bell rang once and then thought better of it.",
    "Her boots left no prints on the snow, which troubled neither of them.",
    "The cat watched the experiment with the patient skepticism of a senior researcher.",
    "He counted the stars twice, just to be sure none had wandered off.",
    "A door opened where no door had been, and politely waited.",
    "The tea had gone cold, but the conversation had not.",
    "She drew a circle in the dust and dared the world to step inside.",
    "Lightning split the sky like a careless signature.",
    "He swore the painting had blinked, but only when no one was looking.",
    "The clock struck thirteen and apologized immediately.",
    "Her smile was the kind that made compasses second-guess themselves.",
    "Smoke curled from the chimney in slow, deliberate questions.",
    "The library smelled of paper, dust, and decisions yet to be made.",
    "He offered a handshake; she offered a riddle. They settled on tea.",
    "The river forgot its name once a year, and tonight was the night.",
    "Stars blinked in Morse code, but no one had bothered to learn the alphabet.",
    "The shadow on the wall did not match the figure standing in the room.",
];

const DUMMY_SENTENCES_BONDS = [
    "They feel deeply loved and cherished by OTHER CHARACTER.",
    "There is a quiet warmth in their chest whenever OTHER CHARACTER is near.",
    "They would do almost anything to keep OTHER CHARACTER safe.",
    "OTHER CHARACTER has a way of making them feel seen without saying a word.",
    "They trust OTHER CHARACTER more than they trust themselves.",
    "A single glance from OTHER CHARACTER is enough to settle their nerves.",
    "They find themselves thinking about OTHER CHARACTER at the strangest moments.",
    "OTHER CHARACTER is the first person they want to tell when something goes wrong.",
    "They feel a fierce, protective loyalty toward OTHER CHARACTER.",
    "Spending time with OTHER CHARACTER feels like coming home.",
    "They admire OTHER CHARACTER in ways they have never quite found the words for.",
    "OTHER CHARACTER makes them want to be a better version of themselves.",
    "There is a thread of understanding between them and OTHER CHARACTER that needs no explanation.",
    "They would stand in front of danger without hesitation if OTHER CHARACTER were behind them.",
    "OTHER CHARACTER is the kind of presence that makes silence feel comfortable.",
    "They carry a deep, quiet gratitude for everything OTHER CHARACTER has done for them.",
    "When OTHER CHARACTER laughs, something in them relaxes.",
    "They have never felt less alone than when they are with OTHER CHARACTER.",
    "OTHER CHARACTER knows things about them that no one else does.",
    "They would grieve for a long time if OTHER CHARACTER were gone.",
]

/**
 * Optional dependency: `gbnf` is declared as an optionalDependency in
 * package.json, so it may or may not be installed at runtime. We attempt a
 * dynamic ESM import using a relative path that resolves identically under
 * both electron (file://) and the web server (which mounts node_modules/gbnf
 * at /node_modules/gbnf). The promise always resolves â€” to the module
 * namespace if available, or to `null` if not â€” so callers can simply
 * `await` it before using grammar features.
 *
 * @type {Promise<any | null>}
 */
export const gbnfModulePromise = import('../../../node_modules/gbnf/dist/index.js')
    .then((mod) => mod)
    .catch(() => null);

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

/**
 * @param {DEObject} DE
 * @param {DECompleteCharacterReference} character
 * @param {import('./base.js').StoryFragmentStep & {primaryEmotion: string, emotionalRange: string[]}} options
 * @param {boolean} includeThirdPersonBeat
 * @returns {string}
 */
function buildNextMessageInstructions(DE, character, options, includeThirdPersonBeat) {
    const instructions = [];

    const formattedCharacterName = DE.utils.templates.formatCharacterName(character);

    if (options.type === "narration") {
        instructions.push(`Write the next passage as one paragraph of third-person narration wrapped in asterisks (*). Keep everyone, including ${formattedCharacterName}, in the third person, and describe ${formattedCharacterName}'s actions, feelings, and surroundings as an outside observer.`);
    } else if (options.type === "dialogue") {
        instructions.push(`Write EXACTLY ONE line spoken aloud by ${formattedCharacterName}, beginning with "${formattedCharacterName}:". Write that single line only and then stop: never write "${formattedCharacterName}:" a second time, never start another dialogue line, and never continue onto a new line.`);
        if (includeThirdPersonBeat) {
            instructions.push(`You may interrupt the spoken dialogue with one brief third-person action beat wrapped in asterisks, as in: ${formattedCharacterName}: spoken words *${formattedCharacterName} acts* more spoken words. Asterisks are used EXCLUSIVELY to wrap a complete third-person action sentence, never for emphasis, bold text, pauses, or sound effects. Short cues such as pauses or sounds are written as bracket tags (e.g. [pause]), never with asterisks. Do not narrate on a separate line or describe another character's actions, thoughts, or feelings.`);
        } else {
            instructions.push("Use spoken dialogue only, without action beats or asterisks. Pauses and sounds are still written as bracket tags such as [pause], never with asterisks.");
        }
        instructions.push(buildVoiceTagInstructions(options));
    } else if (options.type === "thought") {
        instructions.push(`Write EXACTLY ONE line of ${formattedCharacterName}'s internal thoughts, beginning with "${formattedCharacterName} (thought):".`);
        instructions.push("Write internal thoughts only in first person, without action beats or asterisks; the thoughts must help the character reason about their situation.");
    }

    const feelings = [options.primaryEmotion, ...options.emotionalRange].join(", ");
    instructions.push(`Let ${formattedCharacterName}'s response reflect these feelings, strongest first: ${feelings}.`);
    if (options.type !== "thought") {
        instructions.push("Advance the scene with new events. Do not repeat, summarize, or paraphrase previous text.");
    }
    return `# Write the next message like this\n\n${instructions.join(" ")}`;
}

/**
 * @param {{availableModes: string[]; availableSounds: string[]; forcedMode: string|null; forcedSounds: string[], primaryEmotion: string, emotionalRange: string[]}} options
 * @returns {string}
 */
export function buildVoiceTagInstructions(options) {
    const instructions = [];

    if (options.forcedMode) {
        instructions.push(`Start the spoken dialogue with the voice mode tag [${options.forcedMode}].\n`);
    } else {
        if (options.availableModes.length > 0) {
            instructions.push(`Optionally use one relevant voice mode tag from ${formatVoiceTags(options.availableModes)}.`);
        }
        instructions.push(`Use the tag [normal] or [${options.primaryEmotion}] to reset or specify the ${options.primaryEmotion} voice (primary emotion of the character).`);
        if (options.emotionalRange.length) {
            instructions.push(`Use ${formatVoiceTags(options.emotionalRange)} for the character's secondary emotions when appropriate.`);
        }
        const remainingEmotions = emotions.filter((e) => !options.emotionalRange.includes(e) && e !== options.primaryEmotion);
        instructions.push(`and you might use ${formatVoiceTags(remainingEmotions)} to indicate other emotions.\n`);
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
        instructions.push(`Use up to 3 [sound tags] from ${formatVoiceTags(optionalSounds)} where relevant to make the character more expressive; using none is fine if they don't fit.`);
    } else {
        instructions.push("Do not use [sound tags] as they are not applicable in the next dialogue.");
    }

    instructions.push("To indicate a pause in speech, write the bracket tag [pause] (or [short pause], [medium pause], [long pause] for length). Always write pauses as bracket tags â€” never as *pause* with asterisks, since asterisks are reserved for third-person action sentences.");

    return instructions.join("\n");
}

/**
 * @param {string} text 
 * @returns {string}
 */
function getLastParagraphChunkOf(text) {
    // get the last paragraph of the text
    const lastParagraph = text.split("\n\n").slice(-1)[0];
    // we want to always cut it, so it always starts with ... so we always want to cut it a bit shorter
    // by default we want to show the last 60, but we will reduce that
    let truncateToLength = 60;
    while (lastParagraph.length < truncateToLength && truncateToLength > 0) {
        truncateToLength -= 10;
    }
    // now we will cut the paragraph to that size, then split in words and drop the first word which may have been cut in half and join again
    const truncated = lastParagraph.slice(-truncateToLength).split(" ").slice(1).join(" ");
    // now we can add our ellipsis
    return "..." + truncated;
}


/**
 * Replaces multiple consecutive new lines with a maximum of two new lines.
 * @param {string} text 
 * @returns {string}
 */
function replaceMultipleNewLines(text) {
    return text.replace(/\n{3,}/g, "\n\n");
}


/**
 * @typedef {{
 *   id: string;
 *   supportedLanguages: string[];
 *   default: boolean;
 *   defaultAnalysis: boolean;
 *   defaultEmbedding: boolean;
 *   thinkingTags: Array<string> | null;
 *   reasoningField: string | null;
 *   nativeReasoning: boolean | null;
 *   reasoningEffortMap?: Partial<Record<"none" | "low" | "medium" | "high" | "xhigh" | "max", string>>;
 *   maxModelLen?: number;
 * }} OpenAIModelEntry
 */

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
 * @property {string} [_raw] Original content for replaying inline tags, if the stream was not clipped.
 * @property {ToolCall[]} [tool_calls] Completed calls from a tool lookup turn.
 */

/**
 * The API accepts a model-specific reasoning field on outgoing assistant messages.
 * @typedef {Omit<AssistantReply, "thoughts" | "_raw"> & Record<string, unknown>} ApiAssistantMessage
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
 *   gear?: string,
 * }} InferenceOptions
 * @typedef {import('./tools.js').ResponseConstraints & {instruction?: string, tools?: DEInferenceTools}} InferenceStep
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
     *   apiKey?: string;
     *   embeddingApiKey?: string;
     *   temperature?: number;
     *   topP?: number;
     *   topK?: number;
     *   repetitionPenalty?: number;
     *   analysisTemperature?: number;
     *   analysisTopP?: number;
     *   analysisTopK?: number;
     *   analysisRepetitionPenalty?: number;
     *   analysisReasoningEffort?: "none" | "low" | "medium" | "high" | "xhigh" | "max";
     *   useExperimentalTestMode?: boolean;
     *   model?: string;
     *   analysisModel?: string;
     *   embeddingModel?: string;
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

        /**
         * When true, the adapter does not connect to any server. Instead it
         * generates random, optionally grammar-constrained, dummy text locally
         * using the optional `gbnf` dependency. Intended only for development
         * and debugging.
         * @type {boolean}
         */
        this.useExperimentalTestMode = !!options.useExperimentalTestMode;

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

        if (this.useExperimentalTestMode) {
            // In test mode nothing connects to a real server, so we pick
            // arbitrary-but-sensible defaults for the values that would normally
            // be discovered during initialize().
            this.contextWindowSize = 4096;
            this.supportedLanguages = ["en"];
        }
    }

    getSupportedLanguages() {
        return this.supportedLanguages;
    }

    /**
     * Counts the number of tokens in the given text. Must be implemented by a
     * subclass that knows how to talk to the concrete server's tokenizer.
     *
     * In experimental test mode there is no server, so a rough character-based
     * approximation is returned instead.
     *
     * @param {string} text
     * @param {string} modelId
     * @returns {Promise<number>}
     */
    async countTokens(text, modelId) {
        if (this.useExperimentalTestMode) {
            return Math.ceil(text.length / 4);
        }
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

            const { thoughts, _raw, ...fields } = message;
            /** @type {ApiAssistantMessage} */
            const assistant = fields;
            if (thoughts?.length) {
                if (modelEntry.nativeReasoning) {
                    assistant[modelEntry.reasoningField || "reasoning_content"] = thoughts.join("\n");
                } else {
                    const [open, close] = modelEntry.thinkingTags || ["<think>", "</think>"];
                    assistant.content = _raw || thoughts.map(thought => open + thought + close).join("\n") + message.content;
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
     * @param {readonly InferenceStep[]} steps
     * @returns {AsyncGenerator<AssistantReply, void>}
     */
    async *runInference(model, messages, options, steps) {
        const history = messages.slice();
        const effort = options.reasoningEffort ?? "medium";
        for (const [index, step] of steps.entries()) {
            if (step.grammar && !step.grammar.startsWith("root ::=")) {
                throw new Error("Grammar must start with 'root ::= ...', it is a limitation of the non-native modes so it is always enforced");
            }
            if (step.grammar && /^[^\S\r\n]*_/m.test(step.grammar)) {
                throw new Error("Grammar lines cannot start with '_' after indentation. This prefix is reserved for generated rules.");
            }
            if (this.useExperimentalTestMode) {
                yield await this.runInferenceInTestMode({ ...step, gear: options.gear, maxSafetyCharacters: options.maxSafetyCharacters });
                continue;
            }

            const { modelEntry, payload, mappedEffort } = this.buildInferenceRequest(model, options);

            // Lookup requests must allow function calls before the answer grammar takes effect.
            if (step.instruction !== undefined) {
                if (index > 0) history.push({
                    role: "user",
                    content: `Step ${index + 1} is ready. Call get_next_step once when you are ready to write this reply.`,
                });
                const lookup = { ...payload };
                this.addExtraOptions(lookup, options);
                const { id } = await this.requestStepInstruction(lookup, modelEntry, history, step.tools ?? {});
                history.push({ role: "tool", tool_call_id: id, content: step.instruction });
            }

            // Inline reasoning shares the content stream with the answer, so its tags
            // need a grammar rule. Native reasoning arrives in its own field.
            let grammar = step.grammar;
            if (grammar && effort !== "none" && mappedEffort !== "none" && modelEntry.nativeReasoning === false) {
                grammar = wrapThinkingGrammar(grammar, modelEntry.thinkingTags ?? ["<think>", "</think>"], this.serverType === "vllm");
            }
            this.addExtraOptions(payload, { ...options, grammar });
            payload.messages = this.processMessagesByModel(history, modelEntry);
            const reply = await this._chatCompletion(payload, modelEntry, text => responseCutoff(text, step, options.maxSafetyCharacters ?? 0));
            console.log({
                reply,
                payload,
                step,
                options,
            });
            history.push(reply);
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
     * @param {string[]} [availableEmotions] - Collect emotions during character priming.
     */
    async requestStepInstruction(lookup, modelEntry, history, tools, availableEmotions) {
        lookup.tools = Object.entries(tools).map(([name, tool]) => ({
            type: "function",
            function: { name, description: tool.description, parameters: {
                type: "object", properties: tool.parameters, required: tool.requiredParameters,
                additionalProperties: false,
            } },
        }));
        const emotion = { type: "string", enum: availableEmotions };
        const stepTool = availableEmotions ? {
            ...nextStepTool,
            description: "After reviewing all discovery results, submit the character's primary and secondary emotions to receive the first writing instruction.",
            parameters: {
                type: "object",
                properties: { primaryEmotion: emotion, emotionalRange: { type: "array", items: emotion } },
                required: ["primaryEmotion", "emotionalRange"],
                additionalProperties: false,
            },
        } : nextStepTool;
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
            /** @type {import('./base.js').StoryFragmentEmotions | undefined} */
            let selectedEmotions;
            for (const call of calls) {
                const name = call.function.name;
                if (name === nextStepTool.name) {
                    if (pendingStepId) throw new Error("Duplicate get_next_step call.");
                    const args = JSON.parse(call.function.arguments);
                    if (availableEmotions) {
                        if (calls.length > 1) {
                            history.push({ role: "tool", tool_call_id: call.id, content: "Review all lookup results, then call get_next_step on its own with the resulting emotions." });
                            continue;
                        }
                        if (!availableEmotions.includes(args?.primaryEmotion) || !Array.isArray(args.emotionalRange) ||
                            !args.emotionalRange.every((/** @type {string} */ value) => availableEmotions.includes(value))) {
                            throw new Error("Expected a supported primary emotion and emotional range from get_next_step.");
                        }
                        selectedEmotions = {
                            primaryEmotion: args.primaryEmotion,
                            emotionalRange: [...new Set(/** @type {DEEmotionNames[]} */ (args.emotionalRange))].filter(value => value !== args.primaryEmotion),
                        };
                    } else if (!args || typeof args !== "object" || Array.isArray(args) || Object.keys(args).length) {
                        throw new Error("get_next_step expects an empty arguments object.");
                    }
                    pendingStepId = call.id;
                    continue;
                }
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
                    if (!valid) throw new Error("Invalid argument " + key + " for inference tool: " + name);
                }
                const content = await tool.fn(args);
                history.push({ role: "tool", tool_call_id: call.id, content });
            }
            if (pendingStepId) return { id: pendingStepId, selectedEmotions };
        }
    }

    /**
     * Experimental test mode. Produces random dummy text locally
     * (no server involved), optionally constrained by a GBNF grammar using the
     * optional `gbnf` dependency. It honours the same stop semantics as the
        * completion path (maxParagraphs / maxCharacters / maxCharactersCutOnDot / maxSafetyCharacters / stopAt / stopAfter).
     *
     * Ported from the de-server adapter's test mode so any OpenAI-compatible
     * subclass gets the same developer test behaviour for free.
     *
     * @param {{
     *   maxParagraphs?: number,
     *   maxCharacters?: number,
     *   maxCharactersCutOnDot?: boolean,
     *   maxSafetyCharacters?: number,
     *   stopAt?: string[],
     *   stopAfter?: string[],
     *   grammar?: string | null,
     *   gear?: string,
     * }} deServerOptions
     * @returns {Promise<AssistantReply>}
     */
    async runInferenceInTestMode(deServerOptions) {
        const GBNF = await gbnfModulePromise;

        const grammar = deServerOptions.grammar || null;
        const grammarParsed = grammar && GBNF ? GBNF.default(grammar) : null;

        const stopAt = deServerOptions.stopAt || [];
        const stopAfter = deServerOptions.stopAfter || [];
        const maxSafetyCharacters = deServerOptions.maxSafetyCharacters || 0;
        const maxCharacters = deServerOptions.maxCharacters || 0;
        const maxCharactersCutOnDot = !!deServerOptions.maxCharactersCutOnDot;
        const maxParagraphs = deServerOptions.maxParagraphs || 0;

        let contentsGenerated = "";

        const DUMMY_SENTENCES_TO_USE = deServerOptions.gear === "cardtype-gen-bonds" ? DUMMY_SENTENCES_BONDS : DUMMY_SENTENCES;

        let currentTextCharLen = 0;
        let currentSentence = DUMMY_SENTENCES_TO_USE[Math.floor(Math.random() * DUMMY_SENTENCES_TO_USE.length)] + "\n\n";
        let currentSentenceIsRunningAtIndex = 0;
        let sentencesAdded = 0;
        while (!maxSafetyCharacters ? true : currentTextCharLen < maxSafetyCharacters) {
            let prevChar = currentSentence[currentSentenceIsRunningAtIndex - 1] || "";

            const canInsertCurrentSenteceNextChar = currentSentenceIsRunningAtIndex >= 1 || (prevChar === "\n" || prevChar === "" || prevChar === " " || prevChar === "\t");

            let nextChar = canInsertCurrentSenteceNextChar ? currentSentence[currentSentenceIsRunningAtIndex] : " ";
            let canEnd = true;

            if (grammarParsed) {
                const options = [...grammarParsed];

                canEnd = false;
                const validChars = new Set();
                const invalidChars = new Set();

                for (const option of options) {
                    if (option.type === "char") {
                        let values = option.value;
                        if (!Array.isArray(values)) {
                            values = [values];
                        }

                        for (const value of values) {
                            if (Array.isArray(value)) {
                                const rangeStart = value[0];
                                const rangeEnd = value[1];
                                for (let i = rangeStart; i <= rangeEnd; i++) {
                                    validChars.add(String.fromCharCode(i));
                                }
                            } else {
                                validChars.add(String.fromCharCode(value));
                            }
                        }
                    } else if (option.type === "char_exclude") {
                        let values = option.value;
                        if (!Array.isArray(values)) {
                            values = [values];
                        }

                        for (const value of values) {
                            if (Array.isArray(value)) {
                                const rangeStart = value[0];
                                const rangeEnd = value[1];
                                for (let i = rangeStart; i <= rangeEnd; i++) {
                                    invalidChars.add(String.fromCharCode(i));
                                }
                            } else {
                                invalidChars.add(String.fromCharCode(value));
                            }
                        }
                    } else if (option.type === "end") {
                        canEnd = true;
                    }
                }

                if (validChars.has(nextChar)) {
                    // do nothing, nextChar is already valid
                } else if (invalidChars.has(nextChar) || !validChars.has(nextChar)) {
                    // pick a random valid char from the grammar
                    if (!validChars.size) {
                        // if there are no valid chars, basically we only know what is invalid
                        if (invalidChars.has(nextChar)) {
                            // Pick any character not in the invalid set. We sample from a
                            // sequence of candidate ranges so the picker can produce more
                            // than just printable ASCII (Latin-1 supplement, common
                            // punctuation, and a slice of the BMP) while still being
                            // bounded \u2014 no rejection-loop that could hang if a tight
                            // invalid set covers an entire range. Each range is tried in
                            // order; if every codepoint in a range is excluded we move
                            // on, falling back to a guaranteed safe character.
                            /** @type {Array<[number, number]>} */
                            const candidateRanges = [
                                [0x20, 0x7E],     // printable ASCII
                                [0xA0, 0xFF],     // Latin-1 supplement
                                [0x100, 0x17F],   // Latin Extended-A
                                [0x2000, 0x206F], // general punctuation
                                [0x3040, 0x30FF], // Hiragana + Katakana
                            ];
                            /** @type {string | null} */
                            let picked = null;
                            for (const [lo, hi] of candidateRanges) {
                                // Build the allowed pool for this range by removing the
                                // invalid chars; cheap because each range is small.
                                /** @type {string[]} */
                                const pool = [];
                                for (let cp = lo; cp <= hi; cp++) {
                                    const ch = String.fromCodePoint(cp);
                                    if (!invalidChars.has(ch)) pool.push(ch);
                                }
                                if (pool.length > 0) {
                                    picked = pool[Math.floor(Math.random() * pool.length)];
                                    break;
                                }
                            }
                            // Last-resort fallback: any char not invalid, scanning the
                            // basic multilingual plane. Guaranteed to terminate.
                            if (picked === null) {
                                for (let cp = 0x20; cp <= 0xFFFF; cp++) {
                                    const ch = String.fromCodePoint(cp);
                                    if (!invalidChars.has(ch)) { picked = ch; break; }
                                }
                            }
                            // If literally everything is excluded (pathological grammar),
                            // keep the originally chosen char rather than spinning forever.
                            nextChar = picked !== null ? picked : nextChar;
                        } else {
                            // continue the char must be valid because it's not in the invalid set, so do nothing
                        }
                    } else {
                        // pick one char from the valid set at random
                        const validCharsArray = Array.from(validChars);
                        nextChar = /** @type {string} */ (validCharsArray[Math.floor(Math.random() * validCharsArray.length)]);
                    }
                }
            }

            let justCompletedTheSentence = false;
            if (nextChar === currentSentence[currentSentenceIsRunningAtIndex]) {
                currentSentenceIsRunningAtIndex++;
                if (currentSentenceIsRunningAtIndex >= currentSentence.length) {
                    sentencesAdded++;
                    justCompletedTheSentence = true;
                    currentSentence = DUMMY_SENTENCES_TO_USE[Math.floor(Math.random() * DUMMY_SENTENCES_TO_USE.length)] + "\n\n";
                    currentSentenceIsRunningAtIndex = 0;
                }
            } else {
                currentSentenceIsRunningAtIndex = 0;
                currentSentence = DUMMY_SENTENCES_TO_USE[Math.floor(Math.random() * DUMMY_SENTENCES_TO_USE.length)] + "\n\n";
            }

            if (justCompletedTheSentence && sentencesAdded >= 3 && canEnd) {
                break;
            }

            if (maxCharacters && currentTextCharLen >= maxCharacters && (nextChar === "\n")) {
                break;
            }

            if (maxCharacters && maxCharactersCutOnDot && currentTextCharLen >= maxCharacters && (nextChar === "." || nextChar === "\n")) {
                break;
            }

            if (maxParagraphs && contentsGenerated.split("\n").filter(line => line.trim() !== "").length === maxParagraphs && nextChar === "\n") {
                break;
            }

            contentsGenerated += nextChar;

            for (const stopAtOption of stopAt) {
                if (contentsGenerated.endsWith(stopAtOption)) {
                    contentsGenerated = contentsGenerated.replace(stopAtOption, "");
                    break;
                }
            }

            for (const stopAfterOption of stopAfter) {
                if (contentsGenerated.endsWith(stopAfterOption)) {
                    break;
                }
            }

            currentTextCharLen += nextChar.length;
        }

        return { content: contentsGenerated, thoughts: ["I am thinking, believe me!"], role: "assistant", _raw: contentsGenerated };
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
        const headers = /** @type {Record<string, string>} */ ({ 'Content-Type': 'application/json' });
        if (this.options.apiKey) headers.Authorization = 'Bearer ' + this.options.apiKey;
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
        let raw = '';
        let pending = '';
        let inlineThought = '';
        let insideThought = false;
        let clipped = false;
        /** @type {Map<number, ToolCall>} */
        const calls = new Map();
        let finishReason = "";
        /** @type {string[]} */
        const thoughts = [];
        /** @param {string} part */
        const appendVisible = part => {
            text += part;
            const cutoff = stopAt(text);
            if (cutoff === null) return false;
            clipped = true;
            text = text.slice(0, cutoff);
            return true;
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
            const reasoning = delta?.[modelEntry.reasoningField || "reasoning_content"] ?? delta?.reasoning_content ?? delta?.reasoning;
            if (typeof reasoning === 'string') thought += reasoning;
            if (typeof delta?.content === 'string' && delta.content.length > 0) {
                if (thought) {
                    thoughts.push(thought);
                    thought = '';
                }
                // Keep the original content for replay. Only visible text goes through
                // appendVisible, so a newline inside reasoning cannot end a dialogue line.
                raw += delta.content;
                pending += delta.content;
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
                        thoughts.push(inlineThought);
                        inlineThought = '';
                    }
                    insideThought = !insideThought;
                }
            }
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
        if (thought) thoughts.push(thought);
        if (insideThought) throw new Error("Generation ended before the thinking block was complete.");
        if (pending) appendVisible(pending);
        // A cutoff can fall inside a delta. Replay only the accepted content on the next step.
        /** @type {AssistantReply} */
        const reply = { role: "assistant", content: text, thoughts, _raw: clipped ? undefined : raw };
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
        if (this.useExperimentalTestMode) {
            // Make sure the optional gbnf library has finished loading (or
            // failing to load) before any grammar-driven test generation runs.
            await gbnfModulePromise;
            return;
        }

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
        if (this.useExperimentalTestMode) {
            await gbnfModulePromise;
            console.warn("InferenceServerOpenAICompatible: Running in experimental test mode, which does not connect to a server and generates random dummy text. This mode is only for testing purposes and should not be used for production.");
            return;
        }

        if (this.connected) {
            return;
        }

        const hosts = (this.options.host || '').split(',').map(host => host.trim()).filter(Boolean);
        if (hosts.length === 0) hosts.push('http://127.0.0.1:8765');
        let baseUrl = '';
        const headers = /** @type {Record<string, string>} */ ({});
        if (this.options.apiKey) {
            headers['Authorization'] = `Bearer ${this.options.apiKey}`;
        }

        try {
            /** @type {OpenAIModelEntry[]} */
            let models = [];
            for (let i = 0; i < hosts.length; i++) {
                const candidate = hosts[i].replace(/\/$/, '');
                try {
                    models = await this._fetchModels(candidate, headers);
                    baseUrl = candidate;
                    break;
                } catch (error) {
                    if (i === hosts.length - 1) throw error;
                }
            }
            this.baseUrl = baseUrl;
            this.availableModels = models;
            this.selectedModel = this._selectModel(models, this.options.model, 'default');
            this.analysisModel = this._selectModel(models, this.options.analysisModel, 'defaultAnalysis', this.selectedModel);
            const mainCandidates = this._defaultCandidates(models, this.options.model, 'default');
            const analysisCandidates = this._defaultCandidates(models, this.options.analysisModel, 'defaultAnalysis');
            this.supportedLanguages = this._intersectLanguages(
                this._modelLanguages(mainCandidates),
                this._modelLanguages(this.options.analysisModel?.trim()
                    ? analysisCandidates : [...analysisCandidates, ...mainCandidates]),
            );
            const embeddingBaseUrl = (this.options.embeddingHost?.trim() || baseUrl).replace(/\/$/, '');
            this.embeddingBaseUrl = embeddingBaseUrl;
            let embeddingModels = models;
            const embeddingHeaders = this._embeddingHeaders();
            if (embeddingBaseUrl !== baseUrl || embeddingHeaders.Authorization !== headers.Authorization) {
                embeddingModels = await this._fetchModels(embeddingBaseUrl, embeddingHeaders);
            }
            this.selectedEmbeddingModel = this._selectModel(embeddingModels, this.options.embeddingModel, 'defaultEmbedding');
        } catch (error) {
            this.reason = error instanceof Error ? error.message : String(error);
            this.triggerOnConnectionStatusChange(false, this.reason);
            throw error;
        }

        // â”€â”€ Step 5: detect server flavour â”€â”€
        this.serverType = await this._detectServerType(baseUrl, headers);

        await this._ensureGrammarAndThinking();
        try {
            await this._ensureEmbeddings();
        } catch (error) {
            this.reason = `Embedding validation failed for "${this.selectedEmbeddingModel?.id}" at ${this.embeddingBaseUrl}: ${error instanceof Error ? error.message : String(error)}`;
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
     * @returns {Promise<"vllm" | "llama.cpp" | "fireworks" | "unknown">}
     */
    async _detectServerType(baseUrl, headers) {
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
        return 'unknown';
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
                const response = await fetch(`${baseUrl}${endpoint}`, { headers });
                if (!response.ok) throw new Error(`Server at ${baseUrl} returned HTTP ${response.status} from ${endpoint}`);
                const json = await response.json();
                const models = Array.isArray(json) ? json : json?.data;
                if (!Array.isArray(models)) throw new Error(`Invalid model list from ${endpoint}`);
                return models.map((/** @type {any} */ model) => this._parseModel(model));
            } catch (error) {
                if (endpoint === '/v1/models') throw error;
                if (endpoint === "/de/models") console.warn(`Failed to fetch models from ${endpoint}, this server must be an OpenAI default type, falling back to /v1/models:`, error);
            }
        }
        throw new Error('Unable to fetch models');
    }

    /** @param {any} model @returns {OpenAIModelEntry} */
    _parseModel(model) {
        const metadata = { ...model, ...this.options.advanced?.[model.id] };
        return {
            id: String(model.id),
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
            maxModelLen: typeof model.max_model_len === 'number' ? model.max_model_len : undefined,
        };
    }

    /** @param {OpenAIModelEntry[]} models @param {string | undefined} requested @param {'default' | 'defaultAnalysis' | 'defaultEmbedding'} role */
    _defaultCandidates(models, requested, role) {
        if (requested?.trim()) return models.filter(model => model.id === requested.trim());
        const defaults = models.filter(model => model[role]);
        return defaults.length ? defaults : role !== 'defaultAnalysis' && models.length === 1 ? models : [];
    }

    /**
     * @param {OpenAIModelEntry[]} models
     * @param {string | undefined} requested
     * @param {'default' | 'defaultAnalysis' | 'defaultEmbedding'} role
     * @param {OpenAIModelEntry | null} fallback
     * @returns {OpenAIModelEntry | null}
     */
    _selectModel(models, requested, role, fallback = null) {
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
        throw new Error(`No ${role} model found${language ? ` for language "${language}"` : ''}. Select a model or set ${role}: true in Advanced Model Configuration; available models: ${models.map(model => model.id).join(', ') || '(none)'}`);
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
        if (!availableEmotions.length) throw new Error(`No available emotions for ${character.id}.`);
        const actions = options.actionsExpected.flatMap(({ action, narrativeAction }) =>
            [action, narrativeAction].filter(Boolean).map(text => `- ${text}`)
        );
        const suggestion = mergeEmotionSuggestions(options.actionsExpected, options.perspective.internalDescription.activeStates);
        const emotionGuidance = [
            suggestion.primaryEmotion && `Suggested primary emotion: ${suggestion.primaryEmotion}.`,
            suggestion.emotionalRange.length && `Suggested emotional range: ${suggestion.emotionalRange.join(", ")}.`,
        ].filter(Boolean).join(" ");

        const { system: systemPrompt, user: userPrompt } = await this.buildPrompt(DE, character, {
            characterRules: await Promise.all(Object.values(character.characterRules).map(rule => typeof rule.rule === "string" ? rule.rule : rule.rule({
                char: character,
            }))),
            description: options.perspective.internalDescription.general,
            externalDescription: options.perspective.externalDescription,
            dislikes: character.dislikes,
            likes: character.likes,
            lore: DE.world.lore ? typeof DE.world.lore === "string" ? DE.world.lore : await DE.world.lore({ char: character }) : "",
            relationships: options.perspective.internalDescription.relevantRelationshipsSummary.map(({ title, summary }) => ({ title, description: summary })),
            states: options.perspective.internalDescription.activeStates,
            worldRules: await Promise.all(Object.values(DE.worldRules).map(rule => typeof rule.rule === "string" ? rule.rule : rule.rule({
                char: character,
            }))),
            messages: options.messages,
            nextMessageInstructions: [
                `Prepare to write as ${DE.utils.templates.formatCharacterName(character)}. Use get_details_of_relationship and search_in_memory as needed to understand the situation and upcoming actions.`,
                actions.length && "Upcoming actions for this turn:\n" + actions.join("\n"),
                emotionGuidance && `Strong emotional suggestion for the whole turn: ${emotionGuidance}`,
                "Finish discovery and review everything you learned before calling get_next_step. Choose the emotions that fit the character's situation, active states and upcoming actions taken together. Adjust any suggested emotions if what you learned supports a different reaction. Call get_next_step once with the primary emotion and any distinct secondary emotions the character feels (an empty range is fine).",
            ].filter(Boolean).join("\n\n"),
            narrativeEffects: options.narrativeEffects,
            mute: options.mute,
            muteReasoning: options.muteReasoning,
            willNotGenerateDialogue: options.willNotGenerateDialogue,
            additionalInjections: options.additionalInjections,
            perspective: options.perspective,
        });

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
        /** @param {string[]} [emotionChoices] */
        const requestInstruction = async (emotionChoices) => {
            if (this.useExperimentalTestMode) return null;
            const { modelEntry, payload } = this.buildInferenceRequest(model, inferenceOptions);
            this.addExtraOptions(payload, inferenceOptions);
            return this.requestStepInstruction(payload, modelEntry, chatMessages, perspectiveTools, emotionChoices);
        };

        // The priming request stops at the assistant's tool call. Its tool result
        // will be the instruction built from the first step the caller sends.
        const primed = await requestInstruction(availableEmotions);
        const selectedEmotions = primed?.selectedEmotions ?? {
            primaryEmotion: /** @type {DEEmotionNames} */ (availableEmotions[0]), emotionalRange: [],
        };
        let pendingId = primed?.id;
        let step = yield selectedEmotions;
        const name = DE.utils.templates.formatCharacterName(character);
        while (step !== null) {
            if (!step) throw new Error("Send a fragment step or null after priming.");
            const includeBeat = step.type === "dialogue" && Math.random() >= 0.5;
            let instruction = buildNextMessageInstructions(DE, character, {
                ...step,
                ...selectedEmotions,
            }, includeBeat);
            if (step.followingAction) {
                const heading = step.type === "thought" ? "IMPORTANT" : "IMPORTANT Advance the scene with this action";
                instruction += `\n\n# ${heading}:\n\n${step.followingAction}`;
            }
            if (pendingId) {
                chatMessages.push({ role: "tool", tool_call_id: pendingId, content: instruction });
            } else {
                chatMessages.push({ role: "user", content: instruction });
            }

            const voice = generateGrammarForVoice(name, step.type === "dialogue" ? step.forcedMode : null);
            const grammar = step.type === "narration" ? voice.narrative : voice[step.type];
            const padding = { narration: voice.extraCharsNarrative, dialogue: voice.extraCharsDialogue, thought: voice.extraCharsThought };
            const reply = await firstInferenceResult(this.runInference(model, chatMessages, fragmentOptions, [{
                grammar,
                maxParagraphs: 1,
                maxCharacters: 200,
                maxCharactersCutOnDot: true,
                stopAt: ["\n"],
            }]));
            chatMessages.push(reply);
            const content = reply.content.slice(padding[step.type]);
            const previousAction = step.followingAction ?? null;
            if (step.type === "dialogue") {
                step = yield { type: "dialogue", fragments: await parseDialogue(DE, content, character) };
            } else {
                step = yield { type: step.type, fragments: await parseNarration(DE, content, character) };
            }

            pendingId = undefined;
            if (step?.followingAction != null && step.followingAction !== previousAction) {
                const lookupInstruction = "Use any perspective tools you need, then call get_next_step once for the next fragment.";
                chatMessages.push({ role: "user", content: lookupInstruction + "\n\nUpcoming action: " + step.followingAction });
                pendingId = (await requestInstruction())?.id;
            }
        }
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

        const { system: systemPrompt, user: userPrompt } = await this.buildNarrativePrompt(DE, {
            messages: options.messages,
            narrativeEffects: options.narrativeEffects,
            narrationalInjections: options.narrationalInjections,
            relevantCharacters: options.relevantCharacters,
            locationId: DE.world.currentLocation,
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
            fragments: narration,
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
     * }} options
     * @returns {import('./base.js').QuestionAgentGeneratorResponse}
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

        /** @type {ChatMessage[]} */
        const conversation = [{ role: "system", content: system }];
        const preparedContext = userTrail.trimEnd();

        let nextQuestion = yield { text: "ready", thoughts: [], warnings: [] };
        while (nextQuestion !== null) {
            if (typeof nextQuestion === "undefined") {
                console.error("Questioning agent received undefined, treating an invalid ready signal");
                nextQuestion = yield { text: "ready", thoughts: [], warnings: [] };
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

            const answer = await firstInferenceResult(this.runInference(model, chatMessages, inferenceOptions, [step]));

            console.log("Answer received :", answer.content);

            // Retain the completed exchange for the next question in this session.
            conversation.push(chatMessages[chatMessages.length - 1], answer);

            const asResponse = {
                text: answer.content,
                thoughts: answer.thoughts || [],
                warnings: [],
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
RULE: Thoughts are written in first person just like dialogue in the form \`<id:character-name> (thought): This is a thought.\`.${options.worldRules.length ? `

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

Identifiers are created with the format <id:name> and are used to refer to characters, locations, and objects in the story. For example, <character-1:John> refers to a character named John.

Each sentence must identify its character, location, and object references without relying on earlier sentences or the speaker prefix. Use identifiers in narration, dialogue, and thoughts, including for personal pronouns (I, me, you, he, him, she, her, it, we, us, they, them), reflexives (myself, yourself, himself, themselves), and possessives (my, mine, your, yours, his, her, hers, its, our, ours, their, theirs). Resolve each reference to the actual entity intended; a possessive does not necessarily refer to the sentence's subject.

Tag possessors separately from their possessions: "<character-1:He> picked up <character-2:her> <item-wallet-32:wallet>." A marker such as <item-wallet-32:her wallet> identifies the wallet but does not identify who "her" means. Do not nest markers or combine an owner and an item into one marker.

For example, dialogue may say "Do <character-1:you> like <character-2:him>?" or "Pick up <character-2:his> <item-keys-7:things>." Likewise, tag context-dependent references such as "this", "that", "those", "here", "there", and "home" when they refer to identifiable entities: "Put <item-wallet-32:that> <location-common-area-1:there>." Use only identifiers supplied by the story context; do not invent identities, ownership, or identifiers when a reference is genuinely unknown or unspecified.

You can combine multiple identifiers by comma separating them when the phrase refers to the entities as a group, for example: "<character-1:He> grabbed all <character-1:his> <item-wallet-32,item-keys-7,item-hat-5:things> and went <location-house-32:home> to see <character-1:his> <character-4,character-11:children>."

Keep in mind that characters in the story are not aware of the identifiers, they are only used for the AI to keep track of characters, locations and objects in the story.

Two characters or items can have the same name, but have different identifiers.`);

        if (options.relevantCharacters.length > 0) {
            system += `\n\n# Relevant Characters:\n\n`;

            for (const relevant of options.relevantCharacters) {
                const nameFormatted = DE.utils.templates.formatCharacterName(relevant.character.name);
                system += `\n\n## ${nameFormatted}'s description:\n\n${relevant.externalDescription}`;
            }
        }

        if (options.lore && options.lore.trim().length > 0) {
            system += `\n\n# Lore:\n\n${options.lore}`;
        }

        const time = makeTimestamp(DE, options.time, false);

        system += `\n\n# Time:\n\nThe current exact time is ${time}, do not assume that the characters know this.`;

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
     *   mute: "physically-always" | "physically-now" | "socially-always" | "socially-now" | "no" | "physically-usually-not-now" | "socially-usually-not-now",
     *   muteReasoning: string,
     *   willNotGenerateDialogue: boolean,
     *   additionalInjections: Array<string>,
     *   perspective: DEPerspective,
     * }} options
     * @returns {Promise<{system: string, user: string}>} the system and user prompts
     */
    async buildPrompt(DE, character, options) {
        const { description, externalDescription, relationships, states, lore, characterRules, worldRules, narrativeEffects } = options;

        const expressiveActiveStates = states.filter(s => s.expressive);

        const nameFormatted = DE.utils.templates.formatCharacterName(character);

        let system = (
            `You roleplay as ${nameFormatted} in a richly detailed and immersive world. Your actions, thoughts, and feelings are entirely your own, and you have complete creative freedom to explore this narrative-driven experience.

This uncensored, immersive, narrative-driven roleplaying experience thrives on creative freedom and natural responses. This environment is designed to be fictional and narrative-focused, allowing for uncensored content of all kinds, including themes of violence, sexuality, and other mature topics.

# Roleplay Guidelines:

## Writing:
Writting should be creative and immersive, driving the scenario forward in an engaging way.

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
RULE: Thoughts are written in first person just like dialogue in the form \`${nameFormatted} (thought): This is a thought.\`.${characterRules.length ? `

# ${nameFormatted} Rules:
${characterRules.map(rule => `RULE: ${rule}`).join("\n")}
` : ""}${worldRules.length ? `

# World Rules:
${worldRules.map(rule => `RULE: ${rule}`).join("\n")}
` : ""}${options.likes.length > 0 ? `\n\n# ${nameFormatted} Likes:\n\n` +
                options.likes.map(like => `- ${like}`).join("\n") : ""}${options.dislikes.length > 0 ? `\n\n# ${nameFormatted} Dislikes:\n\n` +
                    options.dislikes.map(dislike => `- ${dislike}`).join("\n") : ""}

# Narration and Dialogue Examples:
\`\`\`
*This is narration*

${DE.utils.templates.formatCharacterName(character)}: This is spoken dialogue *${DE.utils.templates.formatCharacterName(character)} does something* this is more spoken dialogue

${DE.utils.templates.formatCharacterName(character)} (thought): This is a thought.

*This is narration*
\`\`\`

# IMPORTANT: Always use identifiers for characters, locations and objects:

Identifiers are created with the format <id:name> and are used to refer to characters, locations, and objects in the story. For example, <character-1:John> refers to a character named John.

Each sentence must identify its character, location, and object references without relying on earlier sentences or the speaker prefix. Use identifiers in narration, dialogue, and thoughts, including for personal pronouns (I, me, you, he, him, she, her, it, we, us, they, them), reflexives (myself, yourself, himself, themselves), and possessives (my, mine, your, yours, his, her, hers, its, our, ours, their, theirs). Resolve each reference to the actual entity intended; a possessive does not necessarily refer to the sentence's subject.

Tag possessors separately from their possessions: "<character-1:He> picked up <character-2:her> <item-wallet-32:wallet>." A marker such as <item-wallet-32:her wallet> identifies the wallet but does not identify who "her" means. Do not nest markers or combine an owner and an item into one marker.

For example, dialogue may say "Do <character-1:you> like <character-2:him>?" or "Pick up <character-2:his> <item-keys-7:things>." Likewise, tag context-dependent references such as "this", "that", "those", "here", "there", and "home" when they refer to identifiable entities: "Put <item-wallet-32:that> <location-common-area-1:there>." Use only identifiers supplied by the story context; do not invent identities, ownership, or identifiers when a reference is genuinely unknown or unspecified.

You can combine multiple identifiers by comma separating them when the phrase refers to the entities as a group, for example: "<character-1:He> grabbed all <character-1:his> <item-wallet-32,item-keys-7,item-hat-5:things> and went <location-house-32:home> to see <character-1:his> <character-4,character-11:children>."

Keep in mind that characters in the story are not aware of the identifiers, they are only used for the AI to keep track of characters, locations and objects in the story.

Two characters or items can have the same name, but have different identifiers.`);

        if (externalDescription && externalDescription.trim().length > 0) {
            system += `\n\n# ${nameFormatted}'s External Description:\n\n${externalDescription}`;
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

        const time = makeTimestamp(DE, options.perspective.timeOfPerspective, false);

        system += `\n\n# Time:\n\nThe current exact time is ${time}, ${nameFormatted} needs to see it in a clock or remember from memory to know it.`;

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
            if (options.mute === "physically-always") {
                user += `\n- ${nameFormatted} is mute and cannot speak.`;
                if (!options.willNotGenerateDialogue) {
                    console.warn(`Warning: ${nameFormatted} is physically mute, but will still generate dialogue. This may be unintended.`);
                    user += `. Yet somehow ${nameFormatted} will still generate dialogue in this turn.`;
                }
            } else if (options.mute === "physically-now") {
                user += `\n- ${nameFormatted} is currently mute and cannot speak.`;
                if (!options.willNotGenerateDialogue) {
                    console.warn(`Warning: ${nameFormatted} is physically mute, but will still generate dialogue. This may be unintended.`);
                    user += `. Yet somehow ${nameFormatted} will still generate dialogue in this turn.`;
                }
            } else if (options.mute === "socially-always") {
                user += `\n- ${nameFormatted} does not speak${reason}.`;
                if (!options.willNotGenerateDialogue) {
                    console.warn(`Warning: ${nameFormatted} is socially mute, but will still generate dialogue. This may be unintended.`);
                    user += `. Yet somehow ${nameFormatted} will still generate dialogue in this turn.`;
                }
            } else if (options.mute === "socially-now") {
                user += `\n- ${nameFormatted} will not speak${reason}.`;
                if (!options.willNotGenerateDialogue) {
                    console.warn(`Warning: ${nameFormatted} is socially mute, but will still generate dialogue. This may be unintended.`);
                    user += `. Yet somehow ${nameFormatted} will still generate dialogue in this turn.`;
                }
            } else if (options.mute === "physically-usually-not-now") {
                if (options.willNotGenerateDialogue) {
                    console.warn(`Warning: ${nameFormatted} is not mute currently, but is marked as physically-usually-not-now muteness, this may be unintended.`);
                    user += `\n- ${nameFormatted} usually cannot speak${reason}, but is able to speak now, but they will not speak anyway.`;
                } else {
                    user += `\n- ${nameFormatted} usually cannot speak${reason}, but is able to speak now.`;
                }
            } else if (options.mute === "socially-usually-not-now") {
                if (options.willNotGenerateDialogue) {
                    console.warn(`Warning: ${nameFormatted} is not mute currently, but is marked as socially-usually-not-now muteness, this may be unintended.`);
                    user += `\n- ${nameFormatted} usually does not speak${reason}, but may be able to speak now, but they will not speak anyway.`;
                } else {
                    user += `\n- ${nameFormatted} usually does not speak${reason}, but may be able to speak now.`;
                }
            } else {
                console.error(`Unknown mute option: ${options.mute}`);
            }
        } else if (options.willNotGenerateDialogue) {
            user += `\n- ${nameFormatted} is able to speak, but will not generate dialogue in this turn${reason}.`;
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
                    const timeFromClock = makeTimestamp(
                        DE,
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
    _embeddingHeaders() {
        const key = this.options.embeddingApiKey?.trim() || (this.embeddingBaseUrl === this.baseUrl ? this.options.apiKey : undefined);
        return key ? { Authorization: `Bearer ${key}` } : {};
    }

    async _ensureEmbeddings() {
        const model = this.selectedEmbeddingModel;
        if (!model) throw new Error('No embedding model selected.');
        const fingerprint = 'finite-vector-v1';
        if (await accessValidationCache(this.embeddingBaseUrl, model.id, fingerprint, false, 'embedding')) return;
        await this._requestEmbedding('Embedding test.');
        await accessValidationCache(this.embeddingBaseUrl, model.id, fingerprint, true, 'embedding');
    }

    /** @param {string} text @returns {Promise<number[]>} */
    async _requestEmbedding(text) {
        if (!this.embeddingBaseUrl || !this.selectedEmbeddingModel) throw new Error('No embedding model selected.');
        const response = await fetch(`${this.embeddingBaseUrl}/v1/embeddings`, {
            method: 'POST',
            headers: { ...this._embeddingHeaders(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ model: this.selectedEmbeddingModel.id, input: text }),
        });
        if (!response.ok) throw new Error(`Embedding request failed with HTTP ${response.status}`);
        const vector = (await response.json())?.data?.[0]?.embedding;
        if (!Array.isArray(vector) || !vector.length || !vector.every(Number.isFinite)) {
            throw new Error('Expected a nonempty embedding vector of finite numbers.');
        }
        return vector;
    }

    /** @param {string} text @returns {Promise<number[]>} */
    async getEmbeddingFor(text) {
        await this.ensureInitialized();
        return this._requestEmbedding(text);
    }
}
