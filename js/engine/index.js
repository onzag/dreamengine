import { loadItemChildren } from "./util/items.js";
import { emotions } from "./util/emotions.js";
import { consumeAccumulatedSideEffectsReadyFunctions, deEngineUtilsFn } from "./utils.js";
import { commands } from "./commands.js";
import { BaseInferenceAdapter } from "./inference/base.js";
import calculateStateChange from "./gears/state-change.js";
import calculateBondsChange from "./gears/bond-change.js";
import learnNames from "./gears/name-learn.js";
import { getCharacterVolume, getCharacterWeight, getItemVolume, getItemWeight } from "./util/weight-and-volume.js";
import { DEJSEngine } from "../jsengine/index.js";
import calculatePostureChange from "./gears/posture-change.js";
import { rerollWorldWeather, timeForwardsToNewTime } from "./gears/time-forwards.js";
import { talk } from "./gears/talk.js";
import { millisecondsToTime } from "./util/time.js";
import { regenerateDEFromSavedDE, removeUnnecessaryPropertiesFromDE } from "./util/save-de.js";
import runAllTriggersFor from "./gears/triggers-run.js";
import deleteTemp from "./gears/temp.js";
import { giveCharacterRandomClothing } from "./util/clothing.js";
import { BaseDataManager } from "./data-management/base.js";
import timeForwardsUsingUntimedMessages from "./gears/time-forwards.js";
import { getStoryFragment, makeTimestamp } from "./util/messages.js";
import calculatePhysicalChanges from "./gears/physical-changes.js";
import { calculateEmotionForCharacter } from "./gears/emotional-update.js";
import { getInternalDescriptionOfCharacter } from "./util/character-info.js";
import { debug } from "./debug.js";

const INVALID_NAMES = ["system", "assistant", "user", "everyone", "nobody",
    "anyone", "somebody", "narrator", "observer", "admin", "moderator",
    "game master", "gm", "storyteller", "dungeon master", "dm", "host",
    "player", "players", "character", "characters", "npc", "npcs",
    "they", "them", "their", "theirs", "he", "him", "his", "she", "her", "hers",
    "it", "its", "i", "me", "my", "mine", "we", "us", "our", "ours", "you", "your", "yours",
    "everyone else", "everybody else", "anyone else", "anybody else",
    "somebody else", "somebodyelse", "nobody else", "nobody", "story master", "storymaster", "story", "master",
    "ooc"];

/**

/**
 * @typedef {Object} DEngineFollowup
 * @property {Record<string, {
 *     microInjections: string[],
 *     microVoices: DEVoiceDescription[],
 *     injectedActions: Array<{
 *       action: DEActionPromptInjection<DEStringTemplateCharOnlyForAction>,
 *       cycle: number,
 *     }>,
 * }>} followup
 * @property {(omit: string[]) => Promise<void>} emotionalUpdate
 * @property {Array<{
 *     characterId: string,
 *     potential: number,
 * }>} potentialYappers
 */

/**
 * @param {Partial<DEMinimalCharacterReference>} character 
 * @return {DEMinimalCharacterReference}
 */
export function repairPotentialUserWithDefaults(character) {
    const speciesType = character.speciesType || "humanoid";
    const sex = character.sex || "intersex";
    return ({
        ...character,

        id: character.id || "???",
        clothing: character.clothing || "auto",
        metadata: character.metadata || {},
        script: character.script || "",
        unknownName: character.unknownName || "Unknown Creature",
        unknownSelfName: character.unknownSelfName || "Unnamed Creature",
        startsWithoutName: typeof character.startsWithoutName === "boolean" ? character.startsWithoutName : false,
        initialLanguages: character.initialLanguages?.length ? character.initialLanguages : ["english"],
        languageAdquisitionRate: character.languageAdquisitionRate ?? 0.0001,
        scriptGivenId: character.scriptGivenId || "",
        attention: typeof character.attention === "number" ? character.attention : 0,

        ageYears: character.ageYears || 30,
        attractiveness: typeof character.attractiveness === "number" ? character.attractiveness : 0.5,
        carryingCapacityKg: typeof character.carryingCapacityKg === "number" ? character.carryingCapacityKg : 20,
        carryingCapacityLiters: typeof character.carryingCapacityLiters === "number" ? character.carryingCapacityLiters : 20,
        charisma: typeof character.charisma === "number" ? character.charisma : 0.5,
        genderAppearance: typeof character.genderAppearance === "number" ? character.genderAppearance : 0.5,
        genderAppearanceByExternals: typeof character.genderAppearanceByExternals === "number" ? character.genderAppearanceByExternals : (typeof character.genderAppearance === "number" ? character.genderAppearance : 0.5),
        pronouns: character.pronouns || (sex === "male" ? "male" : (sex === "female" ? "female" : "ambiguous")),
        groupBelonging: character.groupBelonging || [],
        heightCm: character.heightCm || 170,
        locomotionSpeedMetersPerSecond: typeof character.locomotionSpeedMetersPerSecond === "number" ? character.locomotionSpeedMetersPerSecond : 1.4,
        maintenanceCaloriesPerDay: character.maintenanceCaloriesPerDay || 2000,
        maintenanceHydrationLitersPerDay: character.maintenanceHydrationLitersPerDay || 2,
        name: character.name || "Player",
        perception: typeof character.perception === "number" ? character.perception : 0.5,
        powerGrowthRate: typeof character.powerGrowthRate === "number" ? character.powerGrowthRate : 1,
        race: character.race || null,
        rangeMeters: typeof character.rangeMeters === "number" ? character.rangeMeters : 10000,
        sex: character.sex || "intersex",
        shortDescription: character.shortDescription || "An odd humanoid creature with indistinguishable features a body covered by stars looking like a cosmic entity and no face",
        shortDescriptionBottomNakedAdd: character.shortDescriptionBottomNakedAdd || (
            sex === "male" ? "showing exposed male genitalia" :
                (
                    sex === "female" ? "showing exposed female genitalia" :
                        (sex === "intersex" ? "showing exposed unclear genitalia" :
                            "showing no genitals or anus")
                )
        ),
        shortDescriptionTopNakedAdd: character.shortDescriptionTopNakedAdd || (
            character.sex === "male" && speciesType === "humanoid" ? "showing a flat toned male chest" :
                (character.sex === "female" && speciesType === "humanoid" ? "showing small breasts" :
                    (speciesType === "humanoid" ? "showing no male or female characteristics" : (
                        character.sex === "male" ? "showing male characteristics" :
                            character.sex === "female" ? "showing female characteristics" :
                                "showing no male or female characteristics"
                    )))
        ),
        species: character.species || "unknown",
        speciesType,
        stealth: typeof character.stealth === "number" ? character.stealth : 0.5,
        tier: character.tier || "galactic",
        tierValue: typeof character.tierValue === "number" ? character.tierValue : 100,
        weightKg: typeof character.weightKg === "number" ? character.weightKg : 70,
        blindness: character.blindness === "full" || character.blindness === "partial-good" || character.blindness === "partial-bad" || character.blindness === "no" ? character.blindness : "no",
        deafness: character.deafness === "full" || character.deafness === "partial-good" || character.deafness === "partial-bad" || character.deafness === "no" ? character.deafness : "no",
    });
}

/**
 * @param {DEMinimalCharacterReference} user
 * @returns {DECompleteCharacterReference}
 */
export function createCharacterFromUser(user) {
    return {
        id: user.id,
        script: user.script,
        scriptGivenId: user.scriptGivenId,
        attention: user.attention || 0,
        unknownName: user.species === "human" ? "Stranger" : "Unknown Creature",
        startsWithoutName: user.startsWithoutName || false,
        initialLanguages: user.initialLanguages?.length ? user.initialLanguages : ["english"],
        languageAdquisitionRate: user.languageAdquisitionRate ?? 0.0001,
        unknownSelfName: user.unknownSelfName || (user.species === "human" ? "Unnamed Person" : "Unnamed Creature"),
        adventurousness: 0,
        antagonism: 0,
        combat: [],
        correctiveness: 0,
        clothing: user.clothing || "auto",
        metadata: user.metadata || {},
        curiosity: 0,
        skepticism: 0,
        apparentTier: user.apparentTier,
        apparentTierValue: user.apparentTierValue,
        name: user.name,
        autism: 0,
        genderAppearance: user.genderAppearance,
        genderAppearanceByExternals: user.genderAppearanceByExternals,
        pronouns: user.pronouns,
        heightCm: user.heightCm,
        weightKg: user.weightKg,
        ageYears: user.ageYears,
        carryingCapacityLiters: user.carryingCapacityLiters,
        carryingCapacityKg: user.carryingCapacityKg,
        characterRules: {},
        actionPromptInjection: [],
        locomotionSpeedMetersPerSecond: user.locomotionSpeedMetersPerSecond,
        maintenanceCaloriesPerDay: user.maintenanceCaloriesPerDay,
        maintenanceHydrationLitersPerDay: user.maintenanceHydrationLitersPerDay,
        rangeMeters: user.rangeMeters,
        generalCharacterDescriptionInjection: {},
        thinkBeforeAct: 0,
        deductiveness: 0,
        inquisitiveness: 0,
        speculativeness: 0,
        memorySystem: {
            interactions: {
                speciesBecomesCommonAfterNInteractions: 20,
                speciesFirstContact: "",
                speciesSubsequentEarlyContact: "",
                speciesSubsequentLaterContact: "",
                itemBecomesCommonAfterNInteractions: 20,
                itemFirstContact: "",
                itemSubsequentEarlyContact: "",
                itemSubsequentLaterContact: "",
                fewMemories: "",
                noMemories: "",
                noMemoriesButBond: "",
                anySpeciesFirstContact: "",
                missingOwnNameCuriosityResponse: "",
                sameSpeciesFirstContact: "",
                sameSpeciesKnownNameCuriosityResponse: "",
                sameSpeciesSubsequentEarlyContact: "",
                sameSpeciesSubsequentLaterContact: "",
                sameSpeciesUnknownNameCuriosityResponse: "",
                selfSpeciesFirstContact: "",
                selfSpeciesKnownNameCuriosityResponse: "",
                selfSpeciesSubsequentEarlyContact: "",
                selfSpeciesSubsequentLaterContact: "",
                selfSpeciesUnknownNameCuriosityResponse: "",
                speciesKnownNameCuriosityResponse: "",
                speciesUnknownNameCuriosityResponse: "",
            },
        },
        bondSystem: {
            system: "UNKNOWN",
            rankRelationship: () => 0,
            takesNotice: () => false,
            firstImpressions: {
                baseline: {},
                modifiers: [],
            },
            matrix: {},
            writeBond: () => ({
                overview: {
                    title: "",
                    info: "",
                },
                all: {
                    title: "",
                    info: "",
                },
            }),
            fineTune: 1.0,
            negativityBiasMultiplier: 1.0,
            positivityBiasMultiplier: 10,
            romanceGraduation: () => "noRomanticInterest",
            bondGraduation: () => "strangerNeutral",
            establishMemorability: () => [0, 0],
            isStranger: () => true,
        },
        shortDescription: user.shortDescription,
        shortDescriptionBottomNakedAdd: user.shortDescriptionBottomNakedAdd,
        shortDescriptionTopNakedAdd: user.shortDescriptionTopNakedAdd,
        general: "",
        initiative: 1,
        state: {},
        temp: {},
        schizophrenia: null,
        stateDefinitions: {},
        sex: user.sex,
        strangerInitiative: 1,
        strangerRejection: 0,
        emotions: {},
        heroism: 0,
        stealth: user.stealth,
        perception: user.perception,
        tier: user.tier,
        tierValue: user.tierValue,
        powerGrowthRate: user.powerGrowthRate,
        speciesType: user.speciesType,
        attractions: [],
        dislikes: [],
        likes: [],
        species: user.species,
        attractiveness: user.attractiveness,
        dislikesSpecies: [],
        objectiveFamilyTies: {},
        charisma: user.charisma,
        socialSimulation: {
            gossipTendency: 1,
        },
        triggers: [],
        violence: 0,
        libido: 0,
        race: null,
        groupBelonging: [],
        voices: {
            considerMute: "no",
            description: "",
            base: { mute: false, description: "", modes: [], sounds: [] },
        },
        blindness: user.blindness || "no",
        deafness: user.deafness || "no",
    }
}

/**
 * @typedef {Partial<Pick<DEObject, "playMode" | "userMode">> & Pick<DENarrationStyle, "lyricism" | "lyricalEffects"> & { lyricismAppliesTo?: "user" | "party" }} EngineInitializeOptions
 */

export class DEngine {
    constructor() {
        /**
         * @type {DEObject | null}
         */
        this.deObject = null;
        /**
         * @type {DEObject | null}
         */
        this.deObjectSafeBackup = null;

        this.simulating = false;

        this.talkingTurnRequested = false;

        /**
         * @type {DEngineFollowup | null}
         */
        this.lastInterruptedFollowup = null;
        this.lastInterruptedCycle = 0;
        /**
         * @type {string[][]}
         */
        this.lastInterruptedAccumulatedInterrupters = [];

        /**
         * @type {((deObject: DEObject, characters: DECompleteCharacterReference, conversation: DEConversation) => Promise<string>) | null}
         */
        this.pseudoConversationSummaryGenerator = null;

        /**
         * @type {((obj: DEObject) => void | Promise<void>)[]}
         */
        this.listeners = [];
        /**
         * @type {((level: "info" | "warning" | "error", message: string) => void)[]}
         */
        this.informListeners = [];
        /**
         * @type {((thinking: boolean, characterId: string | null, noMoreCharactersToTalk: boolean) => void)[]}
         */
        this.thinkingListeners = [];

        /**
         * @type {BaseInferenceAdapter | null}
         */
        this.inferenceAdapter = null;

        /**
         * @type {BaseDataManager | null}
         */
        this.dataManager = null;

        /**
         * @type {DEJSEngine | null}
         */
        this.jsEngine = null;

        /**
         * @type {boolean}
         * 
         * mainly meant for debugging purposes, when true it will disable all world rules checks
         * this speeds up things greatly when testing other parts of the engine
         */
        this.disabledWorldRules = false;

        this.getDEObject = this.getDEObject.bind(this);
    }

    /**
     * A number from 0 to 1 representing how stable the simulation is
     * don't know why you would want to make it unstable, but it makes for
     * a nice gimmick
     * 
     * @param {number} stability 
     */
    setStability(stability) {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        }
        // TODO implement deliberate low stability effects
        this.deObject.stability = stability;
        this.backupDEObject();
    }

    getDEObject() {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        }
        return this.deObject;
    }

    /**
     * @param {boolean} disabled 
     */
    setWorldRulesDisabled(disabled) {
        this.disabledWorldRules = disabled;
    }

    /**
     * @param {BaseInferenceAdapter} adapter
     */
    setInferenceAdapter(adapter) {
        this.inferenceAdapter = adapter;
    }

    /**
     * @param {BaseDataManager} dataManager 
     */
    setDataManager(dataManager) {
        this.dataManager = dataManager;
    }

    /**
     * 
     * @param {DEJSEngine} jsEngine 
     */
    setJSEngine(jsEngine) {
        this.jsEngine = jsEngine;
    }

    /**
     * @param {((deObject: DEObject, characters: DECompleteCharacterReference, conversation: DEConversation) => Promise<string>)} pseudoConversationSummaryGenerator
     */
    setPseudoConversationGenerator(pseudoConversationSummaryGenerator) {
        this.pseudoConversationSummaryGenerator = pseudoConversationSummaryGenerator;
    }

    /**
     * @param {string} namespace
     * @param {string} scriptId
     * @param {string} saveFile
     * @returns {Promise<void>}
     */
    initializeFromStoredState(namespace, scriptId, saveFile) {
        return this.startInitialization(async (signal) => {
            if (this.initialized) {
                throw new Error("DEngine already initialized");
            } else if (!this.dataManager) {
                throw new Error("Data manager not set, cannot initialize from stored state");
            }

            await this.dataManager.loadSaveFile(namespace, scriptId, saveFile);
            const deObjectJSON = await this.dataManager.getDEObject();
            this.deObject = deObjectJSON;
            if (!this.deObject) {
                throw new Error("Invalid DEObject JSON");
            } else if (!this.jsEngine) {
                throw new Error("JS Engine not set, cannot import scripts");
            }

            this.deObject = regenerateDEFromSavedDE(this, this.deObject);
            const scriptOrder = await this.dataManager.getScriptOrder();

            for (const script of scriptOrder || []) {
                await this.jsEngine.importScript("@ROOT", script.split("/")[0] || '', script.split("/")[1] || '');
            }

            await this.runInitializationScripts(false, signal);
        });
    }

    /**
     * @param {string} namespace
     * @param {string} scriptId
     * @param {string} saveFile
     * @param {any} [metadata] 
     * @returns {Promise<void>}
     */
    async saveCurrentState(namespace, scriptId, saveFile, metadata) {
        if (!this.dataManager) {
            throw new Error("Data manager not set, cannot save current state");
        } else if (!this.jsEngine) {
            throw new Error("JS Engine not set, cannot get last safe state");
        } else if (!this.deObject) {
            throw new Error("DEngine not initialized, cannot save current state");
        }

        if (this.hasActiveBackup()) {
            throw new Error("Cannot save current state. Changes are occurring and the state is not stable.");
        }

        const dirtyReason = this.getDirtyReason();
        if (dirtyReason) {
            throw new Error(`Cannot save current state. Reason: ${dirtyReason}`);
        }

        const lastSafe = removeUnnecessaryPropertiesFromDE(this.deObject);
        const scriptOrder = this.jsEngine.scriptOrder;

        await this.dataManager.setDEObject(lastSafe);
        await this.dataManager.setScriptOrder(scriptOrder);
        return this.dataManager.saveCurrentDatabase(namespace, scriptId, saveFile, metadata);
    }

    getDirtyReason() {
        if (!this.deObject) {
            throw new Error("DEngine not initialized, cannot check dirty reason");
        }

        if (this.lastInterruptedFollowup) {
            return "There are actions a character is wanting to take that have not been resolved yet (They have been interrupted). You need to let them complete them or leave the conversation before saving.";
        }

        return null;
    }

    /**
     * @param {Omit<DEMinimalCharacterReference, "id" | "scriptGivenId" | "script"> | null} user
     * @param {EngineInitializeOptions} [options]
     */
    initialize(user, options = {}) {
        return this.startInitialization(async (signal) => {
            if (this.initialized) {
                throw new Error("DEngine already initialized");
            }

            if (!this.dataManager) {
                throw new Error("Data manager not set, cannot initialize");
            }

            /**
             * @type {DETimeDescription}
             */
            const defaultTimeDEFormat = millisecondsToTime(Date.now());
            this.deObject = {
                user: "",
                party: [],
                lyricismAppliesTo: options.lyricismAppliesTo || "user",
                world: {
                    metadata: {},
                    name: "Unnamed World",
                    connections: {},
                    scenes: {},
                    initialScenes: [],
                    locations: {},
                    lore: "",
                    state: {},
                    selectedScene: null,
                    temp: {},
                    clockSystem: null,
                },
                characters: {},
                bonds: {},
                worldNames: {
                    mal: [],
                    fem: [],
                    amb: [],
                },
                stateFor: {},
                initialTime: defaultTimeDEFormat,
                currentTime: { ...defaultTimeDEFormat },
                worldRules: {},
                narrationStyle: {
                    maxParagraphs: 2,
                    minParagraphs: 2,
                    narrativeBias: 0.2,
                    lyricism: options.lyricism ?? "none",
                    lyricalEffects: [...(options.lyricalEffects || [])],
                    contagion: 0,
                },
                lastContagiedNarrationStyle: null,
                playMode: options.playMode ?? "instruct",
                importantEvents: {},
                interests: {},
                internalState: {},
                state: {},
                stability: 0,
                counters: {
                    characters: 0,
                    locationId: {},
                },
                userMode: options.userMode ?? "standard",
                utils:  /** @type {*} */ (/** @type {unknown} */ (null)),
                database: this.dataManager.getDatabaseForDEObject(),
            };

            await this.dataManager.newDatabase();

            this.deObject.utils = deEngineUtilsFn(this.deObject, this);

            const userValue = user ? repairPotentialUserWithDefaults(user) : repairPotentialUserWithDefaults({ name: "Player" });
            const actualUserId = this.deObject.utils.id.characterIdGenerator(userValue.name);
            this.deObject.user = actualUserId;

            userValue.id = actualUserId;
            userValue.scriptGivenId = "@engine-" + actualUserId;
            userValue.script = "@engine";

            if (user) {
                await this.addCharacter(createCharacterFromUser(userValue));
            }

            if (!this.jsEngine) {
                throw new Error("JS Engine not set, cannot import scripts");
            }

            await this.runInitializationScripts(true, signal);
        });
    }

    /** @type {{ controller: AbortController, pending: Promise<void> } | null} */
    initialization = null;

    /** @param {(signal: AbortSignal) => Promise<void>} start */
    async startInitialization(start) {
        if (this.initialization) throw new Error("DEngine initialization already in progress");
        const controller = new AbortController();
        const pending = start(controller.signal);
        this.initialization = { controller, pending };
        try {
            await pending;
        } finally {
            this.initialization = null;
        }
    }

    async endSimulation() {
        const initialization = this.initialization;
        if (initialization) {
            initialization.controller.abort();
            // The caller of initialize receives any failure. Drain writes before closing SQLite.
            await Promise.allSettled([initialization.pending]);
        }

        if (this.dataManager) {
            await this.dataManager.closeCurrentDatabase();
        }

        this.deObject = null;
        this.deObjectSafeBackup = null;
        this.initialized = false;
        this.disabledWorldRules = false;
        this.simulating = false;
        this.talkingTurnRequested = false;
    }

    /**
     * @param {string} characterId 
     */
    assumeCharacterIdentity(characterId) {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        }

        if (!this.deObject.characters[characterId]) {
            throw new Error(`Character with id ${characterId} does not exist so its identity cannot be assumed.`);
        }

        this.deObject.user = characterId;

        this.informDEObjectUpdated();
    }

    /**
     * @param {string} scriptGivenId 
     */
    assumeCharacterIdentityByScriptGivenId(scriptGivenId) {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        }

        const characterId = Object.keys(this.deObject.characters).find((charId) => this.getDEObject().characters[charId].scriptGivenId === scriptGivenId);
        if (!characterId) {
            throw new Error(`Character with scriptGivenId ${scriptGivenId} does not exist so its identity cannot be assumed.`);
        }

        this.assumeCharacterIdentity(characterId);
    }

    hasActiveBackup() {
        return !!this.deObjectSafeBackup;
    }

    async backupDEObject() {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        } else if (!this.jsEngine) {
            throw new Error("JS Engine not set, cannot backup DEObject");
        } else if (!this.dataManager) {
            throw new Error("Data manager not set, cannot backup DEObject");
        }

        if (this.deObjectSafeBackup) {
            throw new Error("DEngine safe state already exists, cannot backup DEObject again without restoring first");
        }

        this.deObjectSafeBackup = deepCopy(this.deObject);
        await this.dataManager.newTransaction();
    }

    async restoreDEObjectFromBackup() {
        if (!this.deObjectSafeBackup) {
            throw new Error("DEngine safe state not found");
        } else if (!this.jsEngine) {
            throw new Error("JS Engine not set, cannot restore DEObject from backup");
        } else if (!this.dataManager) {
            throw new Error("Data manager not set, cannot restore DEObject from backup");
        }

        this.deObject = this.deObjectSafeBackup;
        this.deObject.utils = deEngineUtilsFn(this.deObject, this);
        this.deObjectSafeBackup = null;
        await this.dataManager.rollbackTransaction();
    }

    async clearBackupDEObject() {
        if (!this.deObjectSafeBackup) {
            throw new Error("DEngine safe state not found");
        } else if (!this.jsEngine) {
            throw new Error("JS Engine not set, cannot clear DEObject backup");
        } else if (!this.dataManager) {
            throw new Error("Data manager not set, cannot clear DEObject backup");
        }

        this.deObjectSafeBackup = null;
        await this.dataManager.commitTransaction();
    }

    /**
     * 
     * @param {string} characterId 
     * @returns 
     */
    addCharacterToParty(characterId) {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        }
        if (!this.deObject.characters[characterId]) {
            throw new Error(`Character with id ${characterId} does not exist so it cannot be added to the party.`);
        }
        if (this.deObject.party.includes(characterId)) {
            return; // already in party
        }
        const deadEndedCharacter = this.deObject.stateFor[characterId]?.deadEnded;
        if (deadEndedCharacter) {
            throw new Error(`Character with id ${characterId} has dead-ended and cannot be added to the party.`);
        }
        this.deObject.party.push(characterId);

        this.informDEObjectUpdated();
    }

    /**
     * @param {string} scriptGivenId
     */
    addCharacterToPartyByScriptGivenId(scriptGivenId) {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        }
        const characterId = Object.keys(this.deObject.characters).find((charId) => this.getDEObject().characters[charId].scriptGivenId === scriptGivenId);
        if (!characterId) {
            throw new Error(`Character with scriptGivenId ${scriptGivenId} does not exist so it cannot be added to the party.`);
        }

        this.addCharacterToParty(characterId);
    }

    /**
     * @param {DEScriptExposedStateInjection} values
     */
    applyExposedProperties(values) {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        }

        const { world, characters, user } = values;
        if (world) {
            this.deObject.world.state = {
                ...this.deObject.world.state,

                ...world,
            };
        }

        if (characters) {
            for (const charScriptGivenId in characters) {
                const charState = characters[charScriptGivenId];
                for (const charId in this.deObject.characters) {
                    if (this.deObject.characters[charId].scriptGivenId === charScriptGivenId) {
                        this.deObject.characters[charId].state = {
                            ...this.deObject.characters[charId].state,
                            ...charState,
                        };
                    }
                }
            }
        }

        if (user) {
            const userCharacter = this.deObject.characters[this.deObject.user];
            if (userCharacter) {
                userCharacter.state = {
                    ...userCharacter.state,
                    ...user,
                };
            }
        }
    }

    /**
     * @param {Array<{script: DEScript, scriptKey: string}>} scripts
     * @param {(script: {script: DEScript, scriptKey: string}) => string} loopMessage
     * @param {string} functionName
     * @param {{untilTrue: boolean}} options
     * @param  {...any} args 
     * @returns {Promise<{handled: boolean}>}
     */
    async callFunctionInScripts(scripts, loopMessage, functionName, options, ...args) {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        }
        let handled = false;
        for (const script of scripts) {
            let breakCycle = false;
            if (script.script[functionName]) {
                console.log(loopMessage(script));
                const value = await script.script[functionName](...args);

                if (options.untilTrue && value === true) {
                    breakCycle = true;
                    handled = true;
                }
            }
            if (breakCycle) {
                break;
            }
        }

        return { handled };
    }

    /**
     * Initialization and standalone commands can access items outside a scene turn.
     * @template T
     * @param {() => Promise<T>} operation
     */
    async withEngineTransaction(operation) {
        const db = this.getDEObject().database;
        if (db.hasActiveTransaction()) return operation();
        await db.newTransaction();
        try {
            const result = await operation();
            await db.commitTransaction();
            return result;
        } catch (error) {
            if (db.hasActiveTransaction()) await db.rollbackTransaction();
            throw error;
        }
    }

    /** @param {boolean} isNewGame @param {AbortSignal} [signal] */
    async runInitializationScripts(isNewGame, signal) {
        signal?.throwIfAborted();
        if (!this.dataManager) {
            throw new Error("Data manager not set, cannot run initialization scripts");
        } else if (!this.jsEngine) {
            throw new Error("JS Engine not set, cannot run initialization scripts");
        } else if (!this.deObject) {
            throw new Error("DEngine not initialized, cannot run initialization scripts");
        }

        await this.withEngineTransaction(() => this.initializeWorld(isNewGame));

        // Keeping this for testing purposes, commented out because it is not part of the actual initialization process
        // /**
        //  * @param {number} ms 
        //  * @returns {Promise<void>}
        //  */
        // const fakeWait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
        // let waitCount = 0;
        // while (true) {
        //     signal?.throwIfAborted();
        //     await fakeWait(3000);
        //     this.inform("info", `Test wait... ${waitCount * 3} seconds elapsed`);
        //     waitCount++;
        // }

        // Keep long-running embedding requests outside the world setup transaction.
        signal?.throwIfAborted();
        for await (const { current, outOf, targetEmbedding } of this.dataManager.rebuildMemoryEmbeddings(signal)) {
            signal?.throwIfAborted();
            this.inform("info", `Rebuilding collective memory with ${targetEmbedding}: ${current}/${outOf} (${Math.round(current / outOf * 100)}%)`);
        }
        signal?.throwIfAborted();
        this.initialized = true;

        // Keeping this for testing purposes, commented out because it is not part of the actual initialization process, just some fake notifications
        // (async () => {
        //     /**
        //      * @param {number} ms 
        //      * @returns {Promise<void>}
        //      */
        //     const fakeWait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
        //     let waitCount = 0; 
        //     while (true) {
        //         await fakeWait(3000);
        //         this.inform("info", `Test wait... ${waitCount * 3} seconds elapsed`);
        //         waitCount++;
        //     }
        // })();
    }

    /** @param {boolean} isNewGame */
    async initializeWorld(isNewGame) {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        } else if (!this.jsEngine) {
            throw new Error("JS Engine not set, cannot run initialization scripts");
        }
        const orderOfExecution = [
            "world",
            "characters",
            "world-mechanic",
            "character-mechanic",
            "misc",
        ];

        const needsAtLeastOne = [
            "world",
        ];

        for (const type of orderOfExecution) {
            /**
             * @type {Array<{script: DEScript, scriptKey: string}>}
             */
            const scripts =
                // @ts-ignore typescript bugs
                this.jsEngine.scriptOrder.map(scriptKey => ({ script: this.jsEngine.scriptCache[scriptKey], scriptKey })).filter(script => script.script.type === type);

            if (needsAtLeastOne.includes(type) && scripts.length === 0) {
                throw new Error(`At least one script of type ${type} is required.`);
            }

            await this.callFunctionInScripts(scripts, (script) => `Initializing script ${script.scriptKey} of type ${type}`, "initialize", { untilTrue: false }, this.deObject, isNewGame);

            for (const charId in this.deObject.characters) {
                const character = this.deObject.characters[charId];
                if (INVALID_NAMES.includes(character.name.toLowerCase())) {
                    throw new Error(`Character name ${character.name} is invalid or reserved.`);
                }

                // ensure the character name starts with a capital letter and is a-z with spaces only
                if (!/^[A-Z][a-zA-Z ]*$/.test(character.name)) {
                    throw new Error(`Character name ${character.name} is invalid. It must start with a capital letter and contain only letters and spaces.`);
                }

                this.deObject.stateFor[charId] ??= initialCharacterState(character);
                this.deObject.bonds[charId] ??= { list: [] };
            }
        }

        // On load, assign a random slot to each character still unplaced after scripts run.
        if (!isNewGame) {
            const db = this.deObject.database;
            for (const id of await db.getUnplacedCharacters()) {
                const { location, locationSlot } = await this.pickRandomLocationForCharacter(this.deObject.characters[id]);
                await db.moveCharacterToLocationSlot(id, location, locationSlot);
            }
        }

        // delete invalid characters that have not been owned by a script
        for (const charName in this.deObject.characters) {
            const character = this.deObject.characters[charName];
            if (INVALID_NAMES.includes(character.name.toLowerCase())) {
                throw new Error(`Character name ${character.name} is invalid or reserved.`);
            }

            if (!this.deObject.stateFor[charName] || !character.name) {
                delete this.deObject.stateFor[charName];
                delete this.deObject.bonds[charName];
                delete this.deObject.characters[charName];
            }
        }

        for (const type of orderOfExecution) {
            /**
             * @type {Array<{script: DEScript, scriptKey: string}>}
             */
            const scripts =
                // @ts-ignore typescript bugs
                this.jsEngine.scriptOrder.map(scriptKey => ({ script: this.jsEngine.scriptCache[scriptKey], scriptKey })).filter(script => script.script.type === type);


            await this.callFunctionInScripts(scripts, (script) => `Calling onWorldInitialized script ${script.scriptKey} of type ${type}`, "onWorldInitialized", { untilTrue: false }, this.deObject);
        }

        if (!isNewGame && this.deObject.world.selectedScene) {
            /**
             * @type {Array<{script: DEScript, scriptKey: string}>}
             */
            const allScripts =
                // @ts-ignore typescript bugs
                this.jsEngine.scriptOrder.map(scriptKey => ({ script: this.jsEngine.scriptCache[scriptKey], scriptKey }));
            await this.callFunctionInScripts(allScripts, (script) => `Running onWorldClockReady for script ${script.scriptKey}`, "onWorldClockReady", { untilTrue: false }, this.deObject);
        }
    }

    /**
     * @param {DEMinimalCharacterReference} char 
     * @returns 
     */
    async pickRandomLocationForCharacter(char) {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        }
        const locationIds = Object.keys(this.deObject.world.locations);
        if (locationIds.length === 0) {
            throw new Error("No locations found in world to pick from.");
        }

        const charHeight = char.heightCm;

        const viableLocations = (await Promise.all(locationIds.map(async locationId => {
            // @ts-ignore
            const allSlots = this.deObject.world.locations[locationId].slots;
            const viableSlots = [];
            for (const slotName in allSlots) {
                const slot = allSlots[slotName];
                if (slot.maxHeightCm && charHeight > slot.maxHeightCm) {
                    continue;
                } else if (slot.maxWeightKg && char.weightKg > slot.maxWeightKg) {
                    continue;
                } else if (slot.maxVolumeLiters && char.carryingCapacityLiters > slot.maxVolumeLiters) {
                    continue;
                }

                if (!slot.maxHeightCm && !slot.maxWeightKg && !slot.maxVolumeLiters) {
                    viableSlots.push(slotName);
                    continue;
                }

                let allItemWeight = 0;
                let allItemVolume = 0;

                const DE = this.getDEObject();
                const db = DE.database;
                const items = await db.getItemsDirectlyAtLocationSlot(locationId, slotName);
                const children = await loadItemChildren(db, items);
                for (const item of items) {
                    const weight = await getItemWeight(DE, item, children);
                    allItemWeight += weight.completeWeight;
                    const volume = await getItemVolume(DE, item, children);
                    allItemVolume += volume.completeVolume;
                }

                for (const charId of await db.getAllCharactersAtLocationSlot(locationId, slotName)) {
                    // Item and carrier totals already include their occupants.
                    if ((await db.getCharacterPlacement(charId))?.relation !== "slot") continue;
                    allItemWeight += (await getCharacterWeight(DE, charId)).weight;
                    allItemVolume += (await getCharacterVolume(DE, charId)).volume;
                }

                const remainingWeight = slot.maxWeightKg - allItemWeight;
                const remainingVolume = slot.maxVolumeLiters - allItemVolume;

                if (slot.maxWeightKg && char.weightKg > remainingWeight) {
                    continue;
                } else if (slot.maxVolumeLiters && char.carryingCapacityLiters > remainingVolume) {
                    continue;
                }

                viableSlots.push(slotName);
            }

            return {
                location: locationId,
                viableSlots,
            };
        }))).filter(loc => loc.viableSlots.length > 0);

        const randomViableLocation = viableLocations[Math.floor(Math.random() * viableLocations.length)];

        const doFallback = () => {
            if (!this.deObject) {
                // stupid typescript
                throw new Error("DEngine not initialized");
            }
            console.warn(`No viable slots found for character ${char.name} with id ${char.id}, picking random slot without checking viability.`);
            const locationIds = Object.keys(this.deObject.world.locations);
            if (locationIds.length === 0) {
                throw new Error(`No locations found in world to pick from for fallback.`);
            }
            const randomLocationId = locationIds[Math.floor(Math.random() * locationIds.length)];
            if (!randomLocationId) {
                throw new Error(`No locations found in world to pick from for fallback.`);
            }
            const location = this.deObject.world.locations[randomLocationId];
            if (!location) {
                throw new Error(`Location ${randomLocationId} not found in world for fallback.`);
            }
            const slotIds = Object.keys(location.slots);
            if (!slotIds || slotIds.length === 0) {
                throw new Error(`No slots found in location ${randomLocationId} to pick from for fallback.`);
            }
            const randomSlotName = slotIds[Math.floor(Math.random() * slotIds.length)];
            if (!randomSlotName) {
                throw new Error(`No valid slot found in location ${randomLocationId} for fallback.`);
            }
            return { location: randomLocationId, locationSlot: randomSlotName };
        }

        if (!randomViableLocation) {
            return doFallback();
        }

        const randomSlot = randomViableLocation.viableSlots[Math.floor(Math.random() * randomViableLocation.viableSlots.length)];
        return { location: randomViableLocation.location, locationSlot: randomSlot };
    }

    /**
     * @param {DECompleteCharacterReference} character
     * @param {string|null} [location]
     * @param {string|null} [locationSlot]
     */
    async addCharacter(character, location = null, locationSlot = null) {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        }

        if (INVALID_NAMES.includes(character.name.toLowerCase())) {
            throw new Error(`Character name ${character.name} is invalid or reserved.`);
        }

        // ensure the character name starts with a capital letter and is a-z with spaces only
        if (!/^[A-Z][a-zA-Z ]*$/.test(character.name)) {
            throw new Error(`Character name ${character.name} is invalid. It must start with a capital letter and contain only letters and spaces.`);
        }

        // check all the emotion names are in our rolling emotion list
        for (const emotionName in character.emotions) {
            // @ts-ignore
            if (!emotions.includes(emotionName)) {
                throw new Error(`Character ${character.name} has invalid emotion name ${emotionName}.`);
            }
        }

        const DE = this.deObject;
        if (DE.characters[character.id]) throw new Error("Character already exists.");
        if ((location === null) !== (locationSlot === null)) throw new Error("A location and slot must be supplied together.");
        DE.characters[character.id] = character;
        try {
            await this.withEngineTransaction(() => location === null || locationSlot === null
                ? DE.database.moveCharacterToUnplaced(character.id)
                : DE.database.moveCharacterToLocationSlot(character.id, location, locationSlot));
        } catch (error) {
            delete DE.characters[character.id];
            throw error;
        }
        DE.bonds[character.id] = { list: [] };
        DE.stateFor[character.id] = initialCharacterState(character);
    }

    /**
     * Process one cycle of character reactions. A speaking turn can trigger further reactions,
     * so follow-up continues until no character has a reason or requirement to speak.
     *
     * @param {DEngineFollowup} followup
     *   Pending reactions keyed by character ID. microInjections supply prompt text,
     *   microVoices supply voice descriptions, and injectedActions pair action templates
     *   with the cycle they became pending. emotionalUpdate(omit) updates eligible
     *   participants, skipping the supplied character IDs.
     * @param {Record<string, Array<{action: DEResolvedActionPromptInjection, cycle: number}>>} previousInternalStateActions
     *   Per-character history of resolved actions seen in internal state during this chain.
     *   Each entry carries the cycle the action became pending. A recurring action uses
     *   its earliest matching cycle to account for the wait and intervening actors.
     * @param {Record<string, Array<{action: DEResolvedActionPromptInjection, cycle: number}>>} accumulatedExecutedActions
     *   Per-character history of resolved actions used in earlier turns of this chain,
     *   paired with the cycle of execution. Matching action and narrativeAction text is
     *   suppressed on later turns. A narrativeEffect may apply again in a later cycle.
     * @param {number} currentCycle
     *   Zero-based index of the cycle being processed in this follow-up chain.
     * @param {string[][]} interrupters
     *   Character IDs that acted in each completed cycle, indexed by cycle number.
     * 
     * @returns {Promise<void>}
     *   Resolves when the chain finishes or talk is disabled.
     */
    async runFollowUpInteractions(
        followup,
        previousInternalStateActions,
        accumulatedExecutedActions,
        currentCycle,
        interrupters,
    ) {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        } else if (!this.inferenceAdapter) {
            throw new Error("Inference adapter not set");
        } else if (!this.jsEngine) {
            throw new Error("JS Engine not set");
        } else if (!this.dataManager) {
            throw new Error("Data manager not set");
        }

        if (!debug.ENABLED_TALK) {
            console.error("Talk is disabled due to a debug flag, the simulation cannot continue. Please enable talk in the debug settings for further simulation.");
            return;
        }

        /**
         * Working set for speaker selection. Each character has current internal state
         * and successfully resolved actions alongside the templates they came from.
         * @type {Record<string, {
         *     characterStillPresent: boolean,
         *     microInjections: string[],
         *     microVoices: DEVoiceDescription[],
         *     internalState: DEInternalDescriptionOfCharacter,
         *     injectedActions: Array<{
         *         resolvedAction: DEResolvedActionPromptInjection,
         *         action: DEActionPromptInjection<DEStringTemplateCharOnlyForAction>,
         *         cycle: number,
         *         fromInternalState: boolean,
         *      }>,
         *   }>}
         */
        const cleanedFollowup = {};

        /**
         * Read the current internal state for this character. Its action templates start
         * at this cycle until resolution identifies one already pending in the history.
         * @param {string} charId
         */
        const getInternalStateActionsForChar = async (charId) => {
            const internalState = (await getInternalDescriptionOfCharacter(this.getDEObject(), charId, [], []));

            const additionalActions = internalState.actions.map(action => {
                const result = {
                    action,
                    cycle: currentCycle,
                    fromInternalState: true,
                };

                return result;
            });

            return {
                additionalActions,
                internalState,
            }
        }

        /**
         * Each history entry contains the characters that acted during that cycle.
         * @param {number} cycle The cycle when the action first became pending.
         * @param {string} forCharacterId The character for which we want to get the interrupters.
         * @returns {string[]}
         */
        const getInterruptersSinceCycle = (cycle, forCharacterId) => {
            return [...new Set(interrupters.slice(cycle, currentCycle).flat().filter(interrupterId => interrupterId !== forCharacterId))];
        };

        /**
         * 
         * Resolve the template using its age and the other actors who have acted since
         * it became pending. Return null if the template cannot resolve for this character.
         * @param {DECompleteCharacterReference} character 
         * @param {{
         *    action: DEActionPromptInjection<DEStringTemplateCharOnlyForAction>,
         *    cycle: number,
         *    fromInternalState?: boolean,
         * }} injectedAction 
         * @returns 
         */
        const resolveInjectedAction = async (character, injectedAction) => {
            let cyclesAgo = Math.abs(currentCycle - injectedAction.cycle);
            /**
             * @type {number | null}
             */
            let modifiedCycle = null;

            let resolvedAction = await this.resolveAction(injectedAction.action, character, cyclesAgo, getInterruptersSinceCycle(injectedAction.cycle, character.id));
            if (!resolvedAction) {
                console.warn(`Injected action for character ${character.id} could not be resolved, skipping.`, injectedAction);
                return null;
            }

            if (injectedAction.fromInternalState) {
                const previouslySeenActionsForCharacter = previousInternalStateActions[character.id] || [];
                // Match by action or narrativeAction text. A shared narrativeEffect alone
                // does not identify a recurring action.
                const foundSimilarMatches = previouslySeenActionsForCharacter.filter(prev => {
                    // this can never happen but typescript is wrong
                    if (!resolvedAction) {
                        return false;
                    }
                    return (
                        prev.action.action && prev.action.action === resolvedAction.action ||
                        prev.action.narrativeAction && prev.action.narrativeAction === resolvedAction.narrativeAction
                    );
                });

                if (foundSimilarMatches.length > 0) {
                    const youngestCycle = Math.min(...foundSimilarMatches.map(match => match.cycle));
                    cyclesAgo = Math.abs(currentCycle - youngestCycle);
                    modifiedCycle = youngestCycle;
                    // recalculate the resolved action with the new cyclesAgo and interrupters, because the previous one was skipped and we need to see if it can be resolved now
                    resolvedAction = await this.resolveAction(injectedAction.action, character, cyclesAgo, getInterruptersSinceCycle(youngestCycle, character.id));
                }
            }

            if (!resolvedAction) {
                console.warn(`Injected action for character ${character.id} could not be resolved, skipping.`, injectedAction);
                return null;
            }
            return {
                ...injectedAction,
                resolvedAction,
                cycle: modifiedCycle !== null ? modifiedCycle : injectedAction.cycle,
                fromInternalState: !!injectedAction.fromInternalState,
            };
        };

        for (const charId in followup.followup) {
            const character = this.deObject.characters[charId];
            if (!character) {
                console.warn(`Character with id ${charId} not found in DEObject, skipping followup.`);
                continue;
            }

            const charFollowup = followup.followup[charId];

            const { additionalActions, internalState } = await getInternalStateActionsForChar(charId);

            cleanedFollowup[charId] = {
                // make sure they are still being observed by the user in the same conversation
                characterStillPresent: this.deObject.stateFor[charId].conversationId === this.deObject.stateFor[this.deObject.user].conversationId,
                microInjections: charFollowup.microInjections,
                microVoices: charFollowup.microVoices,
                internalState,
                injectedActions: (await Promise.all([...additionalActions, ...charFollowup.injectedActions].map(resolveInjectedAction.bind(this, character)))).filter(action => action !== null),
            };
        }

        /**
         * Snapshot resolved internal-state actions before deduplication clears fields.
         * The next cycle needs the original text to recognize actions that recur.
         * @type {Record<string, Array<{action: DEResolvedActionPromptInjection, cycle: number }>>}
         */
        const internalStateActions = {
            ...previousInternalStateActions,
        };
        for (const charId in cleanedFollowup) {
            const newInternalStateActions = cleanedFollowup[charId].injectedActions.filter((a) => a.fromInternalState).map((a) => ({ action: { ...a.resolvedAction }, cycle: a.cycle }));
            internalStateActions[charId] = internalStateActions[charId] ? [...internalStateActions[charId], ...newInternalStateActions] : newInternalStateActions;
        }

        // remove repeats in all those lists
        for (const charId in cleanedFollowup) {
            const charFollowup = cleanedFollowup[charId];

            // microInjections are primitives, a Set is sufficient
            charFollowup.microInjections = [...new Set(charFollowup.microInjections)];

            // microVoices just merge — no deduplication

            // injectedActions: for each of action, narrativeAction there must be no
            // two repeated non-empty values, including values executed in previous cycles. Previously
            // executed values always win; otherwise keep the entry with the largest cycle.
            // Then drop any entry left with all three fields empty.
            for (const field of /** @type {Array<"action" | "narrativeAction" | "narrativeEffect">} */(["action", "narrativeAction", "narrativeEffect"])) {
                const executedValues = new Set((accumulatedExecutedActions[charId] || []).map(entry => entry.action[field]).filter(Boolean));
                const seen = new Map();
                for (const entry of charFollowup.injectedActions) {
                    const value = entry.resolvedAction[field];
                    if (!value) {
                        continue;
                    }
                    // narrativeEffect can be repeated from historic, but action and narrativeAction cannot be repeated
                    if (executedValues.has(value) && field !== "narrativeEffect") {
                        entry.resolvedAction[field] = "";
                        continue;
                    }

                    // but none of them can be repeated in the same cleanedFollow up
                    // basically image there is action, punch someone, narrativeAction, describe how the punch looks, and narrativeEffect being "be poetic"
                    // we don't want to have two actions punching twice, or two narrativeActions describing the same thing between different
                    // cycles as it "character punches", then "character punches again", is generated...; but we can have two narrativeEffects being poetic applied
                    // no problem, one after another; the reason we remove it within the same cycle is that we don't want to say "be poetic" twice in a row in the prompt
                    // that is a waste of tokens and will make the prompt worse, but we can have it in cycle 1 and then again in cycle 3 (unlike actions)
                    // but not historic ones, because we want to be able to say "be poetic" again in the future if it is relevant again
                    // just not repeat actions or narrativeActions within cycle groups
                    const existing = seen.get(value);
                    if (!existing) {
                        seen.set(value, entry);
                        continue;
                    }
                    // blank the field on the entry with the smallest cycle, keep the other as the representative
                    if (entry.cycle < existing.cycle) {
                        entry.resolvedAction[field] = "";
                    } else {
                        existing.resolvedAction[field] = "";
                        seen.set(value, entry);
                    }
                }
            }

            // remove any injectedActions that have all three fields empty
            // even if they might still carry data, this is an action nightmare I know it is possible
            // for an action to render something else in another cycle, but then this means we are accumulating a bunch of actions
            charFollowup.injectedActions = charFollowup.injectedActions.filter(entry =>
                entry.resolvedAction.action || entry.resolvedAction.narrativeAction || entry.resolvedAction.narrativeEffect
            );
        }

        // now we have a clean list for this cycle...

        // fuzz a character's initiative so higher-initiative characters tend to go first, but not always.
        // initiative is a value from 0 to 1; the fuzz window (-0.1 to +0.3) biases upward slightly while
        // still allowing a lower-initiative character to occasionally overtake a higher one.
        /**
         * @param {string} characterId 
         * @returns {number}
         */
        const fuzzRealInitiative = (characterId) => {
            const character = this.getDEObject().characters[characterId];
            const realInitiative = followup.potentialYappers.find(entry => entry.characterId === characterId)?.potential || (
                character.initiative * 0.5
            );
            const fuzz = Math.random() * 0.5 - 0.1;
            return realInitiative + fuzz;
        };

        // Okay so this should all be completed in a single cycle somehow, but we can have actions from
        // many characters that are all trying to do something at once, and then we have all these characters
        // that are also supposed to talk and do something

        // we need to tell apart injectedActions from microVoices and microInjections
        // because injectedActions are "immediate" actions that are supposed to be performed by the character
        // while microVoices and microInjections are more like "personal side effects" to how the character felt for something
        // that happened, and they don't necessarily need an immediate effect, but we might consider them to be more important to talk

        // So we need to take in for the next cycle before processing in priority; WE WILL FUZZ INITIAIVE SLIGTLY
        // 1. An injected action that can be combined into a single narrative process for all the characters involved wins.
        // 2. The character that has something with actions and the highest initiative wins, it takes at least 1 action to be considered for this.
        // 3. The character that has microInjections and the highest initiative wins, it takes at least 1 microInjection to be considered for this.
        // 4. The character that has microVoices and the highest initiative wins, it takes at least 1 microVoice to be considered for this.
        // 5. Pick a random one from charactersToForceTalk sorting by fuzzed initiative and if they had been mentioned in the last unprocessed cycle

        // if no character comes out of this, or we don't get the combination, the follow up is completed and it is the user's turn to talk
        // otherwise we run the talk, we calculate side effects and then run follow up again!... until it is all exhaused

        // we will also have an interrupt for the user in case, they can after all, go in a forever loop of talking

        // 1. The combined narrative action
        /**
         * @type {Array<{
         *    characterId: string,
         *    resolvedAction: DEResolvedActionPromptInjection,
         *    indexOrigin: number,
         *    originalAction: DEActionPromptInjection<DEStringTemplateCharOnlyForAction>,
         *  }>}
         */
        let foundPotentiallyCombinableActions = [];

        for (const charId in cleanedFollowup) {
            const charFollowup = cleanedFollowup[charId];
            for (let i = 0; i < charFollowup.injectedActions.length; i++) {
                if (!charFollowup.characterStillPresent) {
                    continue;
                }
                const injectedAction = charFollowup.injectedActions[i];
                if (
                    // an action that can be delivered through narration
                    (injectedAction.resolvedAction.action && injectedAction.resolvedAction.actionMustBe !== "dialogue") ||
                    // or a narrative action without an action
                    (injectedAction.resolvedAction.narrativeAction && !injectedAction.resolvedAction.action)
                ) {
                    foundPotentiallyCombinableActions.push({
                        characterId: charId,
                        resolvedAction: injectedAction.resolvedAction,
                        indexOrigin: i,
                        originalAction: injectedAction.action,
                    });
                }
            }
        }

        if (foundPotentiallyCombinableActions.length >= 2) {
            const characters = new Set(foundPotentiallyCombinableActions.map(entry => entry.characterId));
            if (characters.size >= 2) {
                // we have at least two characters with a combinable narrative action, those now take priority over any other action

                // will be the same because they won't talk in this hybrid action
                const nextInterrupters = [...interrupters, [...characters]];
                const nextCycle = currentCycle + 1;

                // build a fresh followup for the next cycle instead of reusing the reference.
                // this is important because we are about to strip the combined action/narrativeAction
                // fields, and the original action objects may be referenced elsewhere in the app/game
                // state. mutating them in place would corrupt that deep source, so we only ever touch
                // our own shallow copies here.
                /** @type {DEngineFollowup} */
                const nextFollowup = {
                    followup: {},
                    emotionalUpdate: async (omit) => { },
                    potentialYappers: followup.potentialYappers,
                };
                for (const charId in followup.followup) {
                    const charFollowup = followup.followup[charId];
                    nextFollowup.followup[charId] = {
                        ...charFollowup,
                        injectedActions: charFollowup.injectedActions.map(injectedAction => ({ ...injectedAction })),
                    };
                }

                const nextExecutedActions = {
                    ...accumulatedExecutedActions,
                };

                // this is where it gets interesting, we must remove the actions that were combined but leave them
                // if they have narrative effects
                for (const entry of foundPotentiallyCombinableActions) {
                    // Only the combined action fields were executed; the narrative effect remains pending.
                    nextExecutedActions[entry.characterId] = [
                        ...(nextExecutedActions[entry.characterId] || []),
                        {
                            action: { ...entry.resolvedAction, narrativeEffect: "" },
                            cycle: currentCycle,
                        },
                    ];

                    const charNextFollowup = nextFollowup.followup[entry.characterId];
                    if (!charNextFollowup) {
                        // the action originated from internalState.actions, which is stateful and dies off
                        // this cycle; it is never carried into the next followup, so there is nothing to strip
                        continue;
                    }

                    const target = charNextFollowup.injectedActions.find(injectedAction => injectedAction.action === entry.originalAction);
                    if (!target) {
                        // same situation as above: this action isn't part of the carried-over followup
                        continue;
                    }

                    // strip the combined fields on a fresh shallow copy of the action so the deep source
                    // in the game state is left untouched, while keeping any narrativeEffect intact
                    const strippedAction = { ...target.action };
                    delete strippedAction.action;
                    delete strippedAction.narrativeAction;
                    target.action = strippedAction;
                }

                // do the emotional update omitting those who have combinable actions, because they will update
                // in that combined action
                await followup.emotionalUpdate(Array.from(characters));

                throw new Error("TODO: implement combined narrative action execution");

                // TODO make brand new special mode narration talk
                // TODO run side effects and alter nextFollowup accordingly
                // TODO run follow up again until exhausted
                return await this.runFollowUpInteractions(nextFollowup, internalStateActions, nextExecutedActions, nextCycle, nextInterrupters);
            }
        }

        // A narrativeEffect can accompany a turn, but on its own it gives no action priority.
        const charactersWithActions = Object.keys(cleanedFollowup).filter(charId => cleanedFollowup[charId].characterStillPresent && cleanedFollowup[charId].injectedActions.filter((a) => a.resolvedAction.action || a.resolvedAction.narrativeAction).length > 0);
        let winner = "";

        if (charactersWithActions.length > 0) {
            const initiative = charactersWithActions.map(charId => ({ charId, fuzzedInitiative: fuzzRealInitiative(charId) }));
            winner = initiative.sort((a, b) => b.fuzzedInitiative - a.fuzzedInitiative)[0].charId;
        }

        if (!winner) {
            const charactersWithMicroInjections = Object.keys(cleanedFollowup).filter(charId => cleanedFollowup[charId].characterStillPresent && cleanedFollowup[charId].microInjections.length > 0);
            if (charactersWithMicroInjections.length > 0) {
                const initiative = charactersWithMicroInjections.map(charId => ({ charId, fuzzedInitiative: fuzzRealInitiative(charId) }));
                winner = initiative.sort((a, b) => b.fuzzedInitiative - a.fuzzedInitiative)[0].charId;
            }
        }

        if (!winner) {
            const charactersWithMicroVoices = Object.keys(cleanedFollowup).filter(charId => cleanedFollowup[charId].characterStillPresent && cleanedFollowup[charId].microVoices.length > 0);
            if (charactersWithMicroVoices.length > 0) {
                const initiative = charactersWithMicroVoices.map(charId => ({ charId, fuzzedInitiative: fuzzRealInitiative(charId) }));
                winner = initiative.sort((a, b) => b.fuzzedInitiative - a.fuzzedInitiative)[0].charId;
            }
        }

        let winnerWasYapper = false;
        if (!winner) {
            const initiative = followup.potentialYappers.map(yap => ({ charId: yap.characterId, fuzzedInitiative: fuzzRealInitiative(yap.characterId) }));
            if (initiative.length > 0) {
                winnerWasYapper = true;
                winner = initiative.sort((a, b) => b.fuzzedInitiative - a.fuzzedInitiative)[0].charId;
            }
        }

        // Get rid of any characters that are no longer present in the conversation, so they don't get to act or update their emotions.
        for (const charId in cleanedFollowup) {
            if (!cleanedFollowup[charId].characterStillPresent) {
                // TODO, feed unresolved actions to wander to see what it wants to do about them, or maybe just drop them, but for now we will just drop them
                // we are thinking about potential broadcasts and message broadcasts on unobserved characters
            }
        }

        // user's turn
        if (!winner || winner === this.deObject.user || this.talkingTurnRequested) {

            // With no speaker to handle separately, or the speaker being the user, apply all eligible emotional updates.
            if (!winner) {
                // this is a full solve
                await followup.emotionalUpdate([]);
                this.lastInterruptedFollowup = null;
                this.lastInterruptedAccumulatedInterrupters = [];
                this.lastInterruptedCycle = 0;
            } else {
                // whichever mode, we don't want to update the user, so we omit them from the emotional update.
                await followup.emotionalUpdate([winner]);

                // we can assume there are no unresolved actions if the winner was a yapper, because yappers don't have actions, so we only need to check for unresolved actions if the winner was not a yapper.
                // realistically it is possible that there are follow up actions in the followup but that did not make it to cleanedFollowup
                // because they were not resolved, for some reason; so by checking that they were not a yapper we can assume that everything
                // was resolved before handing it to the user
                const hasUnresolvedActions = !winnerWasYapper && Object.keys(followup.followup).some(charId => cleanedFollowup[charId].characterStillPresent && followup.followup[charId].injectedActions.length > 0);
                if (hasUnresolvedActions) {
                    this.lastInterruptedFollowup = {
                        ...followup,
                    };
                    this.lastInterruptedFollowup.followup = { ...followup.followup };

                    for (const charId of Object.keys(cleanedFollowup)) {
                        if (!cleanedFollowup[charId].characterStillPresent) {
                            delete this.lastInterruptedFollowup.followup[charId];
                        }
                    }

                    this.lastInterruptedAccumulatedInterrupters = [...interrupters, [winner]];
                    this.lastInterruptedCycle = currentCycle + 1;
                } else {
                    this.lastInterruptedFollowup = null;
                    this.lastInterruptedAccumulatedInterrupters = [];
                    this.lastInterruptedCycle = 0;
                }
            }
            // we are done
            return;
        }

        // The speaking turn handles the winner separately from the other participants.
        await followup.emotionalUpdate([winner]);

        // single character mode...
        const winnerFollowup = cleanedFollowup[winner] || {
            injectedActions: [],
            internalState: await getInternalDescriptionOfCharacter(this.deObject, winner, [], []),
            microInjections: [],
            microVoices: [],
        };

        // Future action resolutions count this speaker among the actors in this cycle.
        const nextInterrupters = [...interrupters, [winner]];
        const nextCycle = currentCycle + 1;

        /**
         * @type {typeof followup}
         */
        const nextFollowup = {
            followup: {
                ...followup.followup
            },
            emotionalUpdate: async (omit) => { },
            potentialYappers: [],
        };

        // Clear the prompts consumed by this turn. Other characters keep their pending prompts.
        nextFollowup.followup[winner] = {
            injectedActions: [],
            microInjections: [],
            microVoices: [],
        };

        for (const charId of Object.keys(nextFollowup.followup)) {
            if (!cleanedFollowup[charId].characterStillPresent) {
                delete nextFollowup.followup[charId];
            }
        }

        await talk(this, this.deObject.characters[winner], {
            injectedActions: winnerFollowup.injectedActions.map(entry => entry.resolvedAction),
            internalState: winnerFollowup.internalState,
            microInjections: winnerFollowup.microInjections,
            microVoices: winnerFollowup.microVoices,
        });

        // Record the resolved fields supplied to talk, tagged with the cycle they were used.
        const nextExecutedActions = {
            ...accumulatedExecutedActions,
            [winner]: [
                ...(accumulatedExecutedActions[winner] || []),
                ...winnerFollowup.injectedActions.map(entry => ({ action: { ...entry.resolvedAction }, cycle: currentCycle })),
            ],
        };

        const sideEffectsFollowUp = await this.calculateSideEffects({ moveTimeForwards: true }, nextCycle, nextInterrupters, winner);

        // Append reactions triggered by this turn to any prompts still waiting for that character.
        for (const charId of Object.keys(sideEffectsFollowUp.followup)) {
            if (!sideEffectsFollowUp.followup[charId]) {
                nextFollowup.followup[charId] = sideEffectsFollowUp.followup[charId];
            } else {
                nextFollowup.followup[charId] = {
                    injectedActions: [
                        ...(nextFollowup.followup[charId]?.injectedActions || []),
                        ...(sideEffectsFollowUp.followup[charId].injectedActions || []),
                    ],
                    microInjections: [
                        ...(nextFollowup.followup[charId]?.microInjections || []),
                        ...(sideEffectsFollowUp.followup[charId].microInjections || []),
                    ],
                    microVoices: [
                        ...(nextFollowup.followup[charId]?.microVoices || []),
                        ...(sideEffectsFollowUp.followup[charId].microVoices || []),
                    ],
                }
            }
        }

        // The next cycle applies emotional updates for the conversation after this turn.
        nextFollowup.emotionalUpdate = sideEffectsFollowUp.emotionalUpdate;
        nextFollowup.potentialYappers = sideEffectsFollowUp.potentialYappers;

        return await this.runFollowUpInteractions(nextFollowup, internalStateActions, nextExecutedActions, nextCycle, nextInterrupters);
    }

    /**
     * 
     * @param {DEActionPromptInjection<DEStringTemplateCharOnlyForAction>} action
     * @param {DECompleteCharacterReference} character
     * @param {number} cycles
     * @param {string[]} interrupters
     * @return {Promise<DEResolvedActionPromptInjection | null>}
     */
    async resolveAction(action, character, cycles, interrupters) {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        }

        if (!action.action && !action.narrativeAction && !action.narrativeEffect) {
            console.warn(`Action has no action, narrativeAction or narrativeEffect. Skipping.`, action);
            return null;
        }

        const stringResolvedAction = action.action ? (
            typeof action.action === "string" ? action.action : await action.action({
                char: character,
                cycles,
                interrupters,
            })
        ) : "";

        const stringResolvedNarrativeAction = action.narrativeAction ? (
            typeof action.narrativeAction === "string" ? action.narrativeAction : await action.narrativeAction({
                char: character,
                cycles,
                interrupters,
            })
        ) : "";

        const stringResolvedNarrativeEffect = action.narrativeEffect ? (
            typeof action.narrativeEffect === "string" ? action.narrativeEffect : await action.narrativeEffect({
                char: character,
                cycles,
                interrupters,
            })
        ) : "";

        if (!stringResolvedAction && !stringResolvedNarrativeAction && !stringResolvedNarrativeEffect) {
            console.warn(`Action has no resolved action, narrativeAction or narrativeEffect. Skipping.`, action);
            return null;
        }

        return {
            action: stringResolvedAction,
            narrativeAction: stringResolvedNarrativeAction,
            narrativeEffect: stringResolvedNarrativeEffect,
            deadEndIsDeath: action.deadEndIsDeath || false,
            emotionalRange: action.emotionalRange || [],
            isDeadEndScenario: action.isDeadEndScenario || false,
            primaryEmotion: action.primaryEmotion || null,
            actionMustBe: action.actionMustBe,
            dominance: action.dominance,
            voice: action.voice,
        }
    }

    /**
     * 
     * @param {{moveTimeForwards: boolean}} options
     * @param {number} cycle
     * @param {string[][]} interruptersAccumulated
     * @param {string | null} characterIdThatJustTalked
     */
    async calculateSideEffects(
        options,
        cycle,
        interruptersAccumulated,
        characterIdThatJustTalked = null,
    ) {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        } else if (!this.inferenceAdapter) {
            throw new Error("Inference adapter not set");
        } else if (!this.jsEngine) {
            throw new Error("JS Engine not set");
        } else if (!this.dataManager) {
            throw new Error("Data manager not set");
        }

        if (options.moveTimeForwards) {
            await timeForwardsUsingUntimedMessages(this);
        }

        const lastMessages = await getStoryFragment(this, this.deObject.characters[this.deObject.user], {
            msgLimit: "ALL_UNPROCESSED_MESSAGES_UNTIL_FIRST_PROCESSED_MESSAGE",
            asObservedBy: "story-master",
        });

        const { destroyedItems } = await calculatePhysicalChanges(this);

        /**
         * @type {Array<{
         *    potential: number,
         *    characterId: string,
         * }>}
         * 
         * these will be high initiative characters, either they are just awfully highly social. 0.5 out of their initiative, aka 50%
         * if they are mentioned in dialogue they get +0.5 yap potential, if they are mentioned in narrative they get +0.25 yap potential
         */
        const potentialYappers = [];

        for (const characterId of lastMessages.conversingCharacters) {
            const character = this.getDEObject().characters[characterId];
            if (character.id === characterIdThatJustTalked) {
                continue;
            }

            const lastMessagesFromThisCharactersPerspective = await getStoryFragment(this, character, {
                msgLimit: "ALL_UNPROCESSED_MESSAGES_UNTIL_FIRST_PROCESSED_MESSAGE",
                asObservedBy: "character",
            });

            const mentionedCharactersInNarration = new Set();
            const mentionedCharactersInDialogue = new Set();

            for (const message of lastMessagesFromThisCharactersPerspective.messages) {
                for (const fragment of message.content) {
                    if (fragment.type === "narration" || fragment.type === "thought") {
                        // psychic powers, they are reading other characters' minds, so they can be mentioned in thoughts too
                        // we treat it as if mentioned in narration, because it is not a direct dialogue, but it is still a mention
                        const fragmentData = fragment.perceivedFragments ?? fragment.objectiveFragments;
                        for (const subFragment of fragmentData) {
                            if (typeof subFragment === "object" && subFragment.identifiers.includes(characterId)) {
                                mentionedCharactersInNarration.add(characterId);
                            }
                        }
                    } else if (fragment.type === "dialogue" || fragment.type === "auditory-hallucination") {
                        // psychic powers, they are reading other characters' minds, so they can be mentioned in thoughts because
                        // a voice mentioned them directly, so we treat it as if mentioned in dialogue, because it is a direct dialogue, but it is still a mention
                        const fragmentData = fragment.perceivedFragments ?? fragment.objectiveFragments;
                        for (const subFragment of fragmentData) {
                            if (subFragment.type === "dialogue") {
                                for (const subSubFragment of subFragment.fragments) {
                                    if (typeof subSubFragment === "object" && subSubFragment.identifiers.includes(characterId)) {
                                        mentionedCharactersInDialogue.add(characterId);
                                    }
                                }
                            } else if (subFragment.type === "narration") {
                                for (const subSubFragment of subFragment.fragments) {
                                    if (typeof subSubFragment === "object" && subSubFragment.identifiers.includes(characterId)) {
                                        mentionedCharactersInNarration.add(characterId);
                                    }
                                }
                            }
                        }
                    }
                }
            }

            let yapPotential = 0;
            if (mentionedCharactersInDialogue.has(characterId)) {
                yapPotential += 0.5;
            } else if (mentionedCharactersInNarration.has(characterId)) {
                yapPotential += 0.25;
            }

            if (character.id !== this.getDEObject().user && this.getDEObject().playMode === "instruct") {
                // we don't want to make the user talk more, if they are in the
                // instruct mode, because their initative will fully depend on request talking
                // turn button
                yapPotential += character.initiative * 0.5;
            }

            potentialYappers.push({
                potential: yapPotential,
                characterId,
            });
        }

        /**
         * @param {string[]} omit
         */
        const emotionalUpdate = async (omit) => {
            for (const characterId of lastMessages.conversingCharacters) {
                const character = this.getDEObject().characters[characterId];

                if (character.id === characterIdThatJustTalked || omit.includes(character.id)) {
                    continue;
                }

                // the character was already dead ended, so we don't need to process them
                const isDeadEndedAndNotDead = this.getDEObject().stateFor[characterId]?.deadEnded && !this.getDEObject().stateFor[characterId]?.dead;
                if (isDeadEndedAndNotDead) {
                    continue;
                }

                // we do this at first so that characters can all have their emotions updated first
                if (characterId !== this.getDEObject().user) {
                    await calculateEmotionForCharacter(this, character);
                }
            }
        }

        /**
         * @type {DEngineFollowup}
         */
        const results = {
            followup: {

            },
            emotionalUpdate,
            potentialYappers,
        }

        await learnNames(this);

        // this will include everyone involved in the conversation
        for (const characterId of lastMessages.conversingCharacters) {
            const character = this.deObject.characters[characterId];

            // the character was already dead ended, so we don't need to process them
            const isDeadEndedAndNotDead = this.deObject.stateFor[characterId]?.deadEnded && !this.deObject.stateFor[characterId]?.dead;
            if (isDeadEndedAndNotDead) {
                continue;
            }

            // run the triggers and calculate things
            // this can kill the character
            const triggersOutcome = await runAllTriggersFor(this, character);

            const nextActionsProduced = this.deObject.internalState.NEXT_ACTIONS || [];
            delete this.deObject.internalState.NEXT_ACTIONS;

            /**
             * @type {Array<{characterId: string, action: DEActionPromptInjection<DEStringTemplateCharOnlyForAction>}>}
             */
            const allNextActions = [...nextActionsProduced];

            for (const nextAction of allNextActions) {
                if (nextAction.characterId !== characterId) {
                    console.warn(`Next action was produced for character ${nextAction.characterId} but we are processing character ${characterId}. Adding anyway, but this may be a bug in the script that produced the next action.`);
                }

                // they can talk twice in a row for these injected actions
                if (!this.deObject.stateFor[characterId].dead) {
                    if (typeof nextAction.action.probability === "number" && nextAction.action.probability < Math.random()) {
                        console.log(`Next action for character ${characterId} was skipped due to probability check.`);
                        continue;
                    }

                    results.followup[characterId] = results.followup[characterId] || {
                        microInjections: [],
                        microVoices: [],
                        injectedActions: [],
                    };
                    results.followup[characterId].injectedActions.push({
                        action: nextAction.action,
                        cycle,
                    });
                } else {
                    console.log(`Next action for character ${characterId} was skipped because the character is dead.`);
                }
            }

            const isDeadEndedAndNotDeadNow = this.deObject.stateFor[characterId]?.deadEnded && !this.deObject.stateFor[characterId]?.dead;
            if (isDeadEndedAndNotDeadNow) {
                continue;
            }

            if (!this.deObject.stateFor[characterId].dead) {
                results.followup[characterId] = results.followup[characterId] || {
                    microInjections: [],
                    microVoices: [],
                    injectedActions: [],
                };
                results.followup[characterId].microInjections.push(...triggersOutcome.microInjections);
                results.followup[characterId].microVoices.push(...triggersOutcome.microVoices);
            }

            const isPotentiallyActingCharacter = lastMessages.potentialActors.includes(characterId);
            if (isPotentiallyActingCharacter) {
                await calculatePostureChange(this, character);
            }
            await calculateStateChange(this, character);
            await calculateBondsChange(this, character);
        }

        await deleteTemp(this);

        await consumeAccumulatedSideEffectsReadyFunctions(destroyedItems);
        await this.informDEObjectUpdated();

        return results;
    }

    /**
     * @param {string} optionName 
     */
    async startScene(optionName) {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        } else if (!this.inferenceAdapter) {
            throw new Error("Inference adapter not set");
        } else if (!this.jsEngine) {
            throw new Error("JS Engine not set, cannot run initialization scripts");
        } else if (!this.dataManager) {
            throw new Error("Data manager not set, cannot start scene");
        }

        let ownsSimulation = false;
        if (!this.simulating) {
            ownsSimulation = true;
            this.simulating = true;
        }

        let ownsBackup = false;
        if (!this.hasActiveBackup()) {
            await this.backupDEObject();
            ownsBackup = true;
        }

        try {
            this.informThinking(true, null, false);

            try {
                await this.inferenceAdapter.initialize();
            } catch (error) {
                console.warn("Inference adapter failed to initialize, continuing anyway. Error:", error);
            }

            const isInitialScene = !this.deObject.world.selectedScene;

            /**
             * @type {DEScene}
             */
            const scene = this.deObject.world.scenes[optionName];
            if (!scene) {
                throw new Error(`Scene with option name ${optionName} not found.`);
            }
            const sceneObject = scene.prepareScene ? await scene.prepareScene(scene) || scene : scene;

            let preselectedTimeAtSceneStart = false;

            // the scene has its own time, we need to check if it's in the past or future
            if (sceneObject.time) {
                // check that the time is in the future
                if (sceneObject.time.time < this.deObject.currentTime.time && this.deObject.world.selectedScene) {
                    // yes these warnings use simple seconds
                    console.warn(`Scene time ${sceneObject.time.time} is in the past compared to current time ${this.deObject.currentTime.time}.`);
                    this.inform("warning", `Scene time ${sceneObject.time.time} is in the past compared to current time ${this.deObject.currentTime.time}. This may cause unexpected behavior.`);
                } else {
                    // the scene time is in the future, we need to move time forwards to that point
                    // if we don't have a selected scene, it means this is our first scene
                    if (!this.deObject.world.selectedScene) {
                        this.deObject.initialTime = { ...sceneObject.time };
                        this.deObject.currentTime = { ...sceneObject.time };
                        rerollWorldWeather(this);
                    } else {
                        preselectedTimeAtSceneStart = true;
                        await timeForwardsToNewTime(this, sceneObject.time)
                    }
                }
            } else if (this.deObject.world.selectedScene) {

            } else {
                rerollWorldWeather(this);
            }

            const expectedParticipants = (sceneObject.engagedCharacters ? (
                typeof sceneObject.engagedCharacters === "function" ? sceneObject.engagedCharacters() : sceneObject.engagedCharacters
            ) : []).map((v) => typeof v === "string" ? v : v.id);
            if (!expectedParticipants.includes(this.deObject.user)) expectedParticipants.push(this.deObject.user);

            // ensure these are at the given location, if not, teleport them there
            for (const participantId of expectedParticipants) {
                if (!this.deObject.characters[participantId]) {
                    throw new Error(`Participant character ${participantId} not found in DEObject characters.`);
                }

                await this.deObject.database.moveCharacterToLocationSlot(participantId, sceneObject.location, sceneObject.locationSlot);
            }

            this.deObject.world.selectedScene = optionName;

            /**
             * @type {Array<{script: DEScript, scriptKey: string}>}
             */
            const allScripts =
                // @ts-ignore typescript bugs
                this.jsEngine.scriptOrder.map(scriptKey => ({ script: this.jsEngine.scriptCache[scriptKey], scriptKey }));

            if (isInitialScene) {
                await this.callFunctionInScripts(allScripts, (script) => `Running onWorldClockReady for script ${script.scriptKey} at the end of initialization`, "onWorldClockReady", { untilTrue: false }, this.deObject);

                const allCharactersThatWouldLikeTheirClothesModified = Object.keys(this.deObject.characters).filter(name => {
                    // @ts-ignore
                    return this.deObject.characters[name].clothing !== "custom";
                });

                for (const charName of allCharactersThatWouldLikeTheirClothesModified) {
                    const char = this.deObject.characters[charName];
                    const fitment = char.clothing === "auto-loose" ? "loose" : char.clothing === "auto-tight" ? "tight" : "normal";

                    const info = await this.callFunctionInScripts(allScripts, (script) => `Running onCharacterNeedsClothing for script ${script.scriptKey} for character ${charName}`, "onCharacterNeedsClothing", { untilTrue: true }, this.deObject, char, fitment);
                    if (!info.handled) {
                        // check if the character is naked and humanoid, if so try to find some clothes at least
                        if (char.speciesType === "humanoid") {
                            await giveCharacterRandomClothing(this.deObject, char, fitment);
                        }
                    }
                }
            }

            const narration = typeof sceneObject.narration === "string" ? sceneObject.narration : await sceneObject.narration({
                char: this.deObject.characters[this.deObject.user],
            });

            const objectiveNarration = sceneObject.objectiveNarration ? (typeof sceneObject.objectiveNarration === "string" ? sceneObject.objectiveNarration : await sceneObject.objectiveNarration({
                char: this.deObject.characters[this.deObject.user],
            })) : narration;

            const narrationParsed = await this.deObject.utils.narrationAndDialogue.parseNarration(narration, null);
            const objectiveNarrationParsed = narration !== objectiveNarration ? await this.deObject.utils.narrationAndDialogue.parseNarration(objectiveNarration, null) : narrationParsed;

            const conversation = await this.deObject.utils.conversations.newConversation({
                participants: expectedParticipants,
                pseudoConversation: false,
                communicators: {},
            }, {
                teleportParticipantsTo: sceneObject.location,
                unsafeMode: false,
            });

            await this.deObject.utils.conversations.addMessageToConversation(conversation.id, {
                canOnlyBeSeenByCharacters: null,
                content: [
                    {
                        id: crypto.randomUUID(),
                        type: "narration",
                        objectiveFragments: objectiveNarrationParsed,
                        displayFragments: objectiveNarrationParsed !== narrationParsed ? narrationParsed : undefined,
                    },
                ],
                characterId: null,
                isCharacter: false,
                isRejectedMessage: false,
                isStoryMasterMessage: true,
                emotion: null,
                emotionalRange: null,
                metadata: {},
            }, {
                lyricism: objectiveNarrationParsed !== narrationParsed ? "none" : "auto",
            });

            scene.sceneStarted && await scene.sceneStarted(scene);
            await this.callFunctionInScripts(allScripts, (script) => `Running onSceneStarted for script ${script.scriptKey} at the start of scene ${optionName}`, "onSceneStarted", { untilTrue: false }, this.deObject, scene);

            await this.informDEObjectUpdated();


            const charactersStart = sceneObject.whoStarts === "characters";

            this.inform("info", "Pre-calculating side effects...");
            const nextFollowUpInfo = await this.calculateSideEffects({
                moveTimeForwards: !preselectedTimeAtSceneStart,
            }, 0, [], null);

            await this.informDEObjectUpdated();

            if (charactersStart) {
                nextFollowUpInfo.potentialYappers = nextFollowUpInfo.potentialYappers.filter(yapper => yapper.characterId !== this.getDEObject().user);

                for (const characterId of conversation.participants) {
                    if (characterId !== this.getDEObject().user && !nextFollowUpInfo.potentialYappers.find(yapper => yapper.characterId === characterId)) {
                        const character = this.getDEObject().characters[characterId];
                        nextFollowUpInfo.potentialYappers.push({ characterId, potential: character.initiative * 0.5 });
                    }
                }
            }

            if (sceneObject.whoStarts !== "user") {
                await this.runFollowUpInteractions(nextFollowUpInfo, {}, {}, 0, []);
            }

            scene.sceneReady && await scene.sceneReady(scene);

            await this.callFunctionInScripts(allScripts, (script) => `Running onSceneReady for script ${script.scriptKey} at the end of scene ${optionName}`, "onSceneReady", { untilTrue: false }, this.deObject, scene);

            if (ownsBackup) {
                await this.clearBackupDEObject();
            }

            this.informThinking(false, null, true);

            // Game on :)
        } catch (error) {
            console.error("Error during scene initialization:", error);
            if (ownsBackup) {
                await this.restoreDEObjectFromBackup();
                await this.informDEObjectUpdated();
            }
            throw error;
        } finally {
            this.informThinking(false, null, true);

            if (ownsSimulation) {
                this.simulating = false;
            }
        }
    }

    async continueScene() {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        } else if (!this.inferenceAdapter) {
            throw new Error("Inference adapter not set");
        } else if (!this.jsEngine) {
            throw new Error("JS Engine not set, cannot run initialization scripts");
        } else if (!this.dataManager) {
            throw new Error("Data manager not set, cannot start scene");
        }

        let ownsSimulation = false;
        if (!this.simulating) {
            ownsSimulation = true;
            this.simulating = true;
        }

        let ownsBackup = false;
        if (!this.hasActiveBackup()) {
            await this.backupDEObject();
            ownsBackup = true;
        }

        try {
            this.informThinking(true, null, false);

            try {
                await this.inferenceAdapter.initialize();
            } catch (error) {
                console.warn("Inference adapter failed to initialize, continuing anyway. Error:", error);
            }

            this.inform("info", "Calculating side effects...");

            const nextFollowUpInfo = await this.calculateSideEffects({
                moveTimeForwards: true,
            }, this.lastInterruptedCycle, this.lastInterruptedAccumulatedInterrupters, this.deObject.user);

            if (this.lastInterruptedFollowup) {
                for (const charId of Object.keys(this.lastInterruptedFollowup)) {
                    if (!nextFollowUpInfo.followup[charId]) {
                        nextFollowUpInfo.followup[charId] = this.lastInterruptedFollowup.followup[charId];
                    } else {
                        nextFollowUpInfo.followup[charId] = {
                            injectedActions: [
                                ...(nextFollowUpInfo.followup[charId]?.injectedActions || []),
                                ...(this.lastInterruptedFollowup.followup[charId].injectedActions || []),
                            ],
                            microInjections: [
                                ...(nextFollowUpInfo.followup[charId]?.microInjections || []),
                                ...(this.lastInterruptedFollowup.followup[charId].microInjections || []),
                            ],
                            microVoices: [
                                ...(nextFollowUpInfo.followup[charId]?.microVoices || []),
                                ...(this.lastInterruptedFollowup.followup[charId].microVoices || []),
                            ],
                        }
                    }
                }
            }

            await this.informDEObjectUpdated();
            await this.runFollowUpInteractions(
                nextFollowUpInfo,
                // we are allowing here for repeat actions
                // I think it will be fine to let this happen and repeat
                // after the user has taken their turn.
                {},
                {},
                this.lastInterruptedCycle,
                this.lastInterruptedAccumulatedInterrupters,
            );

            if (ownsBackup) {
                await this.clearBackupDEObject();
            }

            this.informThinking(false, null, true);

            // Game on :)
        } catch (error) {
            console.error("Error during scene initialization:", error);
            if (ownsBackup) {
                await this.restoreDEObjectFromBackup();
                await this.informDEObjectUpdated();
            }
            throw error;
        } finally {
            this.informThinking(false, null, true);

            if (ownsSimulation) {
                this.simulating = false;
            }
        }
    }

    async informDEObjectUpdated() {
        await Promise.all(this.listeners.map(async (listener) => {
            try {
                // @ts-ignore
                await listener(this.deObject)
            } catch (e) {
                console.error("Error in listener:", e);
            }
        }));
    }

    /**
     * @param {"info" | "error" | "warning"} level
     * @param {string} message
     */
    inform(level, message) {
        for (const listener of this.informListeners) {
            try {
                listener(level, message);
            } catch (e) {
                console.error("Error in cycle state listener:", e);
            }
        }
    }

    /**
     * @param {boolean} thinking 
     * @param {string | null} characterId
     * @param {boolean} noMoreCharactersToTalk
     */
    informThinking(thinking, characterId, noMoreCharactersToTalk) {
        for (const listener of this.thinkingListeners) {
            try {
                listener(thinking, characterId, noMoreCharactersToTalk);
            } catch (e) {
                console.error("Error in thinking listener:", e);
            }
        }
    }

    /** @param {string} text */
    async submitTurn(text) {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        } else if (this.simulating) {
            throw new Error("Cannot submit turn while simulating");
        }

        this.talkingTurnRequested = false;

        const playMode = this.deObject.playMode || "instruct";
        throw new Error(`Play mode ${playMode} not supported yet`);
    }

    requestTurn() {
        this.talkingTurnRequested = true;
    }

    hasRequestedTurn() {
        return this.talkingTurnRequested;
    }

    /**
     * @param {(obj: DEObject) => void | Promise<void>} listener 
     */
    addDEObjectUpdatedListener(listener) {
        this.listeners.push(listener);
    }

    /**
     * @param {(obj: DEObject) => void | Promise<void>} listener 
     */
    removeDEObjectUpdatedListener(listener) {
        this.listeners = this.listeners.filter(l => l !== listener);
    }

    /**
     * @param {(level: "info" | "warning" | "error", message: string) => void} listener 
     */
    addInformListener(listener) {
        this.informListeners.push(listener);
    }

    /**
     * @param {(level: "info" | "warning" | "error", message: string) => void} listener 
     */
    removeInformListener(listener) {
        this.informListeners = this.informListeners.filter(l => l !== listener);
    }

    /**
     * @param {(thinking: boolean, character: string | null, noMoreCharactersToTalk: boolean) => void} listener 
     */
    addThinkingListener(listener) {
        this.thinkingListeners.push(listener);
    }

    /**
     * @param {(thinking: boolean, characterId: string | null, noMoreCharactersToTalk: boolean) => void} listener 
     */
    removeThinkingListener(listener) {
        this.thinkingListeners = this.thinkingListeners.filter(l => l !== listener);
    }

    /**
     * @param {string} commandText 
     */
    async executeCommand(commandText) {
        if (!this.deObject) {
            throw new Error("DEngine not initialized");
        }
        const command = commandText.slice(1).trim().split(" ")[0].toLowerCase();

        let message = "";
        if (command === "help") {
            message = "Available commands:\n\n"
                + "/help - Show this help message\n";

            for (const [commandName, commandValue] of Object.entries(commands)) {
                message += `/${commandName} ${commandValue.args.join(", ")} - ${commandValue.help}\n`;
            }
        } else if (commands[command]) {
            try {
                const args = commandText.split(" ").slice(1).join(" ").split(",").map(s => s.trim());
                message = await this.withEngineTransaction(() => commands[command].run(this, args));
            } catch (error) {
                // @ts-ignore
                message = `Error executing command /${command}: ${error.message}`;
                // @ts-ignore
                console.log(error.stack);
            }
        } else {
            message = "Unknown command /" + command + ". Type /help for a list of commands.";
        }

        this.inform("info", message);
    }
}

/**
 * 
 * @param {*} obj 
 */
// @ts-ignore
export function deepCopy(obj) {
    if (obj === null || typeof obj !== 'object') {
        return obj;
    } else if (Array.isArray(obj)) {
        // @ts-ignore
        return obj.map(item => deepCopy(item));
    }
    const copy = {};
    for (const key in obj) {
        const value = obj[key];
        // @ts-ignore
        copy[key] = deepCopy(value);
    }
    return copy;
}

/**
 * 
 * @param {*} obj 
 */
export function deepCopyNoHistory(obj) {
    if (obj === null || typeof obj !== 'object') {
        return obj;
    } else if (Array.isArray(obj)) {
        // @ts-ignore
        return obj.map(item => deepCopy(item));
    }
    const copy = {};
    for (const key in obj) {
        if (key === "history") {
            continue;
        }
        const value = obj[key];
        // @ts-ignore
        copy[key] = deepCopy(value);
    }
    return copy;
}


/**
 * @param {DECompleteCharacterReference} char
 * @returns {DEStateForCharacter}
 * */
function initialCharacterState(char) {
    return {
        hp: 100,
        dead: false,
        deadEnded: false,
        deadEndReason: null,
        states: [],
        conversationId: null,
        posture: "standing",
        emotionalRange: [],
        primaryEmotion: "neutral",
        heardIdentifiers: [],
        believedOwnName: char.startsWithoutName ? null : char.name,
        languages: (char.initialLanguages ?? []).map(language => ({
            ...(typeof language === "string" ? { name: language, native: true, fluency: 1, sign: false } : language),
            recognized: true,
            forcefullyRecognizedPhrases: [],
            heardWords: {},
        })),
    };
}
