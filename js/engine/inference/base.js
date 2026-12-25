import { DEngine } from "../index.js";

/**
 * @typedef {Object} WordRejectionSettings
 * @property {Array<string>} rejectedWordsInNarration - The words to reject in narration.
 * @property {string | null} postRejectedWordInNarrationGrammar - The grammar to use after a rejected word in narration.
 * @property {Array<string>} rejectedWordsInDialogue - The words to reject in dialogue.
 * @property {string | null} postRejectedWordInDialogueGrammar - The grammar to use after a rejected word in dialogue.
 * @property {Array<string>} delimiters - The delimiters to use for splitting the text into words.
 * @property {boolean} startsInDialogue - Whether the text starts in dialogue or not.
 */

/**
 * @typedef {Object} DEServerPayload
 * @property {Array<{role: "system" | "user" | "assistant", content: string}>} messages
 * @property {number} maxParagraphs
 * @property {number} maxCharacters
 * @property {boolean} maxCharactersCutOnDot - Whether to cut on dot when max characters is reached, not just newline, default false
 * @property {number} maxSafetyCharacters
 * @property {WordRejectionSettings} wordRejection
 * @property {Array<string>} stopAfter
 * @property {Array<string>} stopAt
 * @property {string|null} grammar
 */

/**
 * @typedef {{text: string, thoughts: string[], warnings: string[]}} InferenceResponse
 */

/**
 * @typedef {object} StoryFragmentContext
 * @property {Array<{label: string, description: string}>} availableVoices
 * @property {string | null} [delusionTrigger]
 * @property {{message: string, author: string, storyMaster: boolean, unprocessed: boolean}[]} objectiveMessages
 * @property {{message: string, author: string, storyMaster: boolean, unprocessed: boolean}[]} perceptionMessages
 * @property {DEPerspective} perspective
 * @property {string[]} narrativeEffects
 * @property {{actionObject: DEResolvedActionPromptInjection, action: string | null, narrativeAction: string | null}[]} actionsExpected
 * @property {string[]} additionalInjections
 * @property {"physically-always" | "socially-always" | "socially-sometimes" | "no"} mute
 * @property {string} muteReasoning
 */

/**
 * @typedef {object} LyricismSettings
 * @property {Record<string, string>} [referAs] - Explicit character labels by ID, optionally including narrative-person instructions
 * @property {NonNullable<"none" | "low" | "medium" | "high">} lyricism - Narrative effect for narration and eligible dialogue beats
 * @property {string[]} lyricalEffects - Narrative lyrical effects
 * @property {string[]} avoidWords - Words to avoid in the generated text
 * @property {string[]} useWords - Words to use in the generated text
 */

/**
 * @typedef {object} PerceptionFilterSettings
 * @property {Record<string, string>} [referAs] - Explicit character labels by ID, optionally including narrative-person instructions
 * @property {string[]} perceptionEffects - General perception effects
 * @property {string | null} narrationRewriteInstruction - Narrative perception effects that only apply to narration
 * @property {boolean} affectDialogue - Whether to affect dialogue or not
 */

/**
 * @typedef {object} DialogueStep
 * @property {"dialogue"} type
 * @property {DEVoiceDescription} voice
 * @property {string[]} availableModes
 * @property {string[]} availableSounds
 * @property {string | null} forcedMode
 * @property {string[]} forcedSounds
 * @property {number} thirdPersonBeatChance
 * @property {number} soundsOnlyChance
 */

/**
 * @typedef {object} AuditoryHallucinationStep
 * @property {"auditory-hallucination"} type
 * @property {DEVoiceHallucinationDescription} voice
 * @property {string} voiceName
 * @property {string} voiceDescription
 * @property {string[]} availableModes
 * @property {string[]} availableSounds
 * @property {string | null} forcedMode
 * @property {string[]} forcedSounds
 * @property {number} thirdPersonBeatChance
 * @property {number} soundsOnlyChance
 */

/**
 * @typedef {({type: "narration"} | DialogueStep | AuditoryHallucinationStep | {type: "thought"}) & {
 * followingAction?: string | null,
 * thinkingEffect?: string | null,
 * mute: "physically-always" | "physically-now" | "socially-always" | "socially-now" | "no" | "physically-usually-not-now" | "socially-usually-not-now"
 * muteReasoning: string,
 * willNotGenerateDialogue: boolean,
 * }} StoryFragmentStep
 */

/**
 * @typedef {{primaryEmotion: DEEmotionNames, emotionalRange: DEEmotionNames[], baseVoiceLabel: string, language: string | null, signLanguage: boolean, delusionTriggered: boolean}} StoryFragmentEmotions
 */

/**
 * The first next() yields the emotions selected after discovery, with get_next_step pending.
 * Each next(step) yields its fragment. Send next(null) to close the conversation.
 * @typedef {AsyncGenerator<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination | StoryFragmentEmotions, void, StoryFragmentStep | null>} StoryFragmentGenerator
 */

/** @typedef {"no" | "only" | "always"} NLIReverseMode */

/**
 * @typedef {{
 *   index: number;
 *   contradiction?: number;
 *   entailment?: number;
 *   neutral?: number;
 *   reverseContradiction?: number;
 *   reverseEntailment?: number;
 *   reverseNeutral?: number;
 * }} NLIResult
 */

/**
 * @typedef {{
 *   one: 1;
 *   strong: number;
 *   medium: number;
 *   weak: number;
 *   zero: 0;
 * }} ModelRanges
 */

export class BaseInferenceAdapter {
    /**
     * @param {DEngine} parent
     */
    constructor(parent) {
        if (new.target === BaseInferenceAdapter) {
            throw new TypeError("Cannot construct BaseInferenceAdapter instances directly");
        }
        this.engine = parent;

        this.engine.setInferenceAdapter(this);

        /**
         * @type {Array<(status: {connected: boolean, reason?: string}) => void>}
         */
        this.onConnectionStatusChangeFns = [];
        /**
         * @type {Array<[() => void, (err: string) => void]>}
         */
        this.onConnectionStatusChangePromises = [];
    }
    
    async initialize() {
        throw new Error("Method 'initialize()' must be implemented.");
    }

    /**
     * @param {string} premise
     * @param {string[]} hypotheses
     * @param {NLIReverseMode} [calculateReverses]
     * @returns {Promise<NLIResult[]>}
     */
    async getNLIFor(premise, hypotheses, calculateReverses = "no") {
        throw new Error("This inference adapter does not support NLI.");
    }

    /**
     * @returns {ModelRanges}
     */
    getNLIRanges() {
        throw new Error("This inference adapter does not support NLI.");
    }

    /**
     * @returns {ModelRanges}
     */
    getEmbeddingRanges() {
        throw new Error("This inference adapter does not support embeddings.");
    }

    /** A displayable JSON snapshot, or null until one is available. @returns {DEInferenceSummary} */
    getSummary() {
        return null;
    }

    async ensureInitialized() {
        throw new Error("Method 'ensureInitialized()' must be implemented.");
    }

    /** @param {string[]} texts @param {AbortSignal} [signal] @returns {Promise<number[][]>} */
    async getEmbeddingFor(texts, signal) {
        if (texts.length === 0) return [];
        throw new Error("This inference adapter does not support embeddings.");
    }

    /** @returns {string | null} */
    getEmbeddingModelName() {
        throw new Error("This inference adapter does not support embeddings.");
    }

    /**
     * @returns {Array<string>} the list of supported languages
     */
    getSupportedLanguages() {
        throw new Error("Method 'getSupportedLanguages()' must be implemented.");
    }

    /** @param {string} language */
    setLanguage(language) {
        // Adapters with language-specific defaults can override this hook.
    }

    /**
     * Infers the next message for a character narrative purposes
     * 
     * @param {DEObject} DE
     * @param {DECompleteCharacterReference} character
     * @param {StoryFragmentContext} options
     * @returns {StoryFragmentGenerator}
     */
    async *inferNextStoryFragmentFor(
        DE,
        character,
        options,
    ) {
        throw new Error("Method 'inferNextStoryFragmentFor()' must be implemented.");
    }

    /**
     * 
     * @param {DEObject} DE
     * @param {DECompleteCharacterReference} viewpoint Character receiving this version of the message
     * @param {DECompleteCharacterReference[]} characters Relevant characters, including the viewpoint character
     * @param {Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination>} fragments
     * @param {LyricismSettings} options
     * @returns {Promise<Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination>>}
     */
    async applyLyricism(
        DE,
        viewpoint,
        characters,
        fragments,
        options,
    ) {
        throw new Error("Method 'applyLyricism()' must be implemented.");
    }

    /**
     * 
     * @param {DEObject} DE
     * @param {DECompleteCharacterReference} viewpoint Character receiving this version of the message
     * @param {DECompleteCharacterReference[]} characters Relevant characters, including the viewpoint character
     * @param {Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination>} fragments
     * @param {PerceptionFilterSettings} options
     * @returns {Promise<Array<DEConversationMessageNarration | DEConversationMessageDialogue | DEConversationMessageThought | DEConversationMessageHallucination>>}
     */
    async applyPerceptionFilter(
        DE,
        viewpoint,
        characters,
        fragments,
        options,
    ) {
        throw new Error("Method 'applyPerceptionFilter()' must be implemented.");
    }

    /**
     * Infers the next message for a character narrative purposes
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
    async inferNextStoryFragmentForStoryMasterNarration(
        DE,
        options,
    ) {
        throw new Error("Method 'inferNextStoryFragmentForStoryMasterNarration()' must be implemented.");
    }

    /**
     * The questioning agent is used to create a persistent agent session that can be used to ask multiple questions,
     * this is what is used for bond questioning, what will the character do next, etc...
     * 
     * The initial yield is {text: "ready", thoughts: [], warnings: []}. Later yields contain complete replies. Giving it a next
     * question will make it keep ongoing, passing null will make it stop after the current answer and the generator will finish.
     * Questions share conversation history within this generator by default.
     * Pass newSession: true with a question to reset to the original system prompt and context.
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
    async *runQuestioningCustomAgentOn(
        gear,
        options,
    ) {
        throw new Error("Method 'runQuestioningCustomAgentOn()' must be implemented.");
    }

    /**
     * Builds a system prompt for an assistant to run a questioning agent
     * 
     * @param {string} description
     * @param {string[]} rules
     * @param {string[]|string|null} characterDescriptions
     * @returns {string}
     */
    buildSystemPromptForQuestioningAgent(description, rules, characterDescriptions) {
        throw new Error("Method 'buildSystemPromptForQuestioningAgent()' must be implemented.");
    }

    /**
     * Triggers the on connection status change event
     * @param {boolean} connected 
     * @param {string} [reason] 
     */
    triggerOnConnectionStatusChange(connected, reason) {
        const status = { connected, reason };
        this.onConnectionStatusChangeFns.forEach(fn => fn(status));
        this.onConnectionStatusChangePromises.forEach(([resolve, reject]) => {
            if (connected) {
                resolve();
            } else {
                reject(reason || "Unknown reason");
            }
        });
        this.onConnectionStatusChangePromises = [];
    }

    /**
     * @param {(status: {connected: boolean, reason?: string}) => any} callback
     */
    addEventListenerOnConnectStatusChange(callback) {
        this.onConnectionStatusChangeFns.push(callback);
    }

    /**
     * @param {(status: {connected: boolean, reason?: string}) => any} callback
     */
    removeEventListenerOnConnectStatusChange(callback) {
        this.onConnectionStatusChangeFns = this.onConnectionStatusChangeFns.filter(fn => fn !== callback);
    }
}
